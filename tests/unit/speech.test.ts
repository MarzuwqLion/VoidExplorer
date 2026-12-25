import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LOOKS } from '../../src/data/characters';
import { GAZE, SPEECH, VISEMES } from '../../src/data/speech';
import { EYEBALL, GUMS, animateFace } from '../../src/world/models/figureMaterial';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { Npc } from '../../src/world/npc';
import { Speech } from '../../src/world/speech';

/** Runs a line to its end and returns the lips at every frame. */
function speak(line: string, extra = 0): { open: number; wide: number; brow: number }[] {
  const s = new Speech(), out = [];
  s.say(line);
  for (let i = 0; i < 3000 && s.speaking; i++) out.push({ ...s.update(1 / 60) });
  for (let i = 0; i < extra; i++) out.push({ ...s.update(1 / 60) });
  return out;
}
const max = (l: ReturnType<typeof speak>, k: 'open' | 'wide' | 'brow'): number => Math.max(...l.map((f) => f[k])), min = (l: ReturnType<typeof speak>, k: 'wide'): number => Math.min(...l.map((f) => f[k]));

describe('speech', () => {
  it('shapes the mouth by letter: shut for m, open for a, pursed for o, spread for e', () => {
    expect(max(speak('mmmm bbpp'), 'open')).toBeLessThan(0.01);
    expect(max(speak('aaaa'), 'open')).toBeGreaterThan(0.4);
    expect(min(speak('oooo'), 'wide')).toBeLessThan(-0.45);
    expect(max(speak('eeee'), 'wide')).toBeGreaterThan(0.4);
    for (const [open, wide] of Object.values(VISEMES)) expect(open >= 0 && open <= 1 && Math.abs(wide) <= 1).toBe(true);
  });
  it('lasts as long as the line takes to say, rests at full stops, then closes', () => {
    const words = 'the seam is cold and the crew is tired', n = speak(words).length / 60;
    expect(n).toBeGreaterThan((words.length / SPEECH.pace) * 0.9);
    expect(n).toBeLessThan((words.length / SPEECH.pace) * 1.2);
    expect(speak('a. a. a. a').length).toBeGreaterThan(speak('a  a  a  a').length * 2);
    expect(speak(words, 60).at(-1)!.open).toBeLessThan(0.01);
  });
  it('lifts the brows toward the end of a question only', () => {
    expect(max(speak('are you with me?'), 'brow')).toBeGreaterThan(0.3);
    expect(max(speak('you are with me.'), 'brow')).toBe(0);
  });
  it('does not start over when told the same line again, and stops when the speaker turns away', () => {
    const s = new Speech();
    for (let i = 0; i < 120; i++) {
      s.say('a short line');
      s.update(1 / 60);
    }
    expect(s.speaking).toBe(false);
    const npc = new Npc('x', LOOKS.zhao, new THREE.Vector3(), 0);
    npc.faceToward(new THREE.Vector3(0, 1.6, -2));
    npc.update(1 / 60);
    expect(npc.speech.speaking).toBe(false);
    npc.speech.say('hello there, commander');
    expect(npc.speech.speaking).toBe(true);
    npc.faceToward(null);
    expect(npc.speech.speaking).toBe(false);
  });
});

describe('mouths and eyes', () => {
  it.each(['okonkwo', 'reyes', 'zhao', 'brandt'] as const)('%s: teeth stay behind closed lips, and both lips meet at the corners', (id) => {
    const h = buildHumanoid(LOOKS[id]), g = h.mesh.geometry, p = g.attributes.position, f = g.attributes.aFace;
    let teeth = 0, eyes = 0, front = 0, lips = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(f.getX(i) - GUMS) < 1e-3) {
        teeth++;
        front = Math.min(front, p.getZ(i));
      } else if (f.getX(i) === EYEBALL) eyes++;
      else if (Math.abs(p.getX(i)) < 0.004 && f.getY(i) === 0) lips = Math.min(lips, p.getZ(i) > -0.105 ? p.getZ(i) : 0);
    }
    expect(teeth).toBeGreaterThan(200);
    expect(eyes).toBeGreaterThan(100);
    expect(front).toBeGreaterThan(-0.0935);
    expect(lips).toBeLessThan(front - 0.004);
  });
  it('eyes dart within their limits and often rest straight ahead', () => {
    const h = buildHumanoid(LOOKS.reyes), side: number[] = [];
    for (let t = 0; t < 60; t += 0.05) {
      animateFace(h.face, t, 3);
      side.push(h.face!.gaze.x);
      expect(Math.abs(h.face!.gaze.x)).toBeLessThanOrEqual(GAZE.side);
      expect(Math.abs(h.face!.gaze.y)).toBeLessThanOrEqual(GAZE.up);
    }
    expect(Math.max(...side.map(Math.abs))).toBeGreaterThan(GAZE.side * 0.5);
    expect(side.filter((v) => Math.abs(v) < 1e-6).length / side.length).toBeGreaterThan(0.25);
  });
  it('distant faces leave the inside of the mouth out', () => {
    const h = buildHumanoid(LOOKS.reyes);
    h.setFar(true);
    const f = h.mesh.geometry.attributes.aFace;
    for (let i = 0; i < f.count; i++) expect(Math.abs(f.getX(i) - GUMS)).toBeGreaterThan(1e-3);
  });
});
