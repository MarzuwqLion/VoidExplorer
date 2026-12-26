import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LOOKS } from '../../src/data/characters';
import { COMBED } from '../../src/data/figures';
import { SURF } from '../../src/data/surfaces';
import { EYE, faceField } from '../../src/world/models/faceField';
import { STUBBLE } from '../../src/world/models/figureMaterial';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { Sculptor, evaluate } from '../../src/world/sculpt/sdf';

type Who = keyof typeof LOOKS;
const HAIR = [SURF.hair, SURF.coil] as number[], v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** How far hair is thinned out at a corner, 0 to 1, whether combed, massed or clipped. */
const bareness = (glow: number): number => (glow <= STUBBLE ? STUBBLE - glow : Math.max(0, -glow));

/** The head of a figure in its own frame, with a way to find out what is seen along a line. */
function head(who: Who) {
  const h = buildHumanoid(LOOKS[who]), g = h.mesh.geometry, bones = h.mesh.skeleton.bones, joint = v(0, 0, 0).setFromMatrixPosition(h.mesh.skeleton.boneInverses[bones.indexOf(h.head)].clone().invert());
  const pos = g.attributes.position, surf = g.attributes.aSurf, face = g.attributes.aFace, at = (i: number): THREE.Vector3 => v(0, 0, 0).fromBufferAttribute(pos as THREE.BufferAttribute, i).sub(joint);
  const kind = (i: number): number => Math.round(surf.getX(i)), tris: [number, number, number][] = [], idx = g.index!;
  for (let t = 0; t < g.drawRange.count; t += 3) if (pos.getY(idx.getX(t)) > joint.y - 0.06) tris.push([idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)]);
  const box = tris.map(([a, b, c]) => new THREE.Sphere().setFromPoints([at(a), at(b), at(c)])), ray = new THREE.Ray(), hit = v(0, 0, 0), bary = v(0, 0, 0);
  /** Surfaces met on a line, nearest first, without hair that has thinned to less than half. */
  const seen = (from: THREE.Vector3, to: THREE.Vector3): number[] => {
    ray.set(from, to.clone().sub(from).normalize());
    const met: { d: number; kind: number }[] = [];
    tris.forEach(([a, b, c], t) => {
      if (ray.distanceSqToPoint(box[t].center) > box[t].radius ** 2) return;
      const [p, q, r] = [at(a), at(b), at(c)];
      if (!ray.intersectTriangle(p, q, r, false, hit)) return;
      const w = THREE.Triangle.getBarycoord(hit, p, q, r, bary);
      if (!w) return;
      if (HAIR.includes(kind(a)) && bareness(surf.getW(a)) * w.x + bareness(surf.getW(b)) * w.y + bareness(surf.getW(c)) * w.z > 0.5) return;
      met.push({ d: hit.distanceTo(from), kind: kind(a) });
    });
    return met.sort((x, y) => x.d - y.d).map((m) => m.kind);
  };
  const all = Array.from({ length: pos.count }, (_, i) => i).filter((i) => HAIR.includes(kind(i)));
  return { at, kind, face, surf, seen, hair: all, combed: all.filter((i) => face.getX(i) > COMBED - 1), h, bones };
}
const haired = (Object.keys(LOOKS) as Who[]).filter((w) => !LOOKS[w].helmet && LOOKS[w].hairStyle !== 'none');
const cropped = (w: Who): boolean => ['crop', 'shaved'].includes(LOOKS[w].hairStyle ?? '');

describe('hair', () => {
  it.each(haired)('%s: no scalp shows on top or, unless it is clipped, at the back; the eyes are clear', (who) => {
    const { seen } = head(who), mid = v(0, 0.143, 0.0135), n = 260;
    let rays = 0;
    const bald: string[] = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = v(Math.cos(a) * r, y, Math.sin(a) * r);
      const top = d.y > 0.55 && d.z > -0.4, back = !cropped(who) && d.z > 0.62 && d.y > -0.05;
      if (!top && !back) continue;
      rays++;
      if (seen(mid.clone().addScaledVector(d, 0.4), mid)[0] === SURF.skin) bald.push(d.toArray().map((x) => x.toFixed(2)).join(' '));
    }
    expect(rays).toBeGreaterThan(40);
    expect(bald).toEqual([]);
    for (const m of [-1, 1]) expect(seen(v(m * EYE[0], EYE[1], -0.4), v(m * EYE[0], EYE[1], 0))[0], 'eye').toBe(SURF.skin);
  });
  it.each(haired)('%s: every hair faces somewhere, thins out toward its end, and grows on the head rather than the face', (who) => {
    const { at, face, surf, hair, combed, h } = head(who), n = h.mesh.geometry.attributes.normal;
    for (const i of hair) expect(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1)).toBeLessThan(0.02);
    for (const i of combed) {
      const p = at(i), beard = face.getZ(i) > 0;
      expect(surf.getW(i)).toBeLessThanOrEqual(0);
      // Only a beard grows round the mouth, and a fringe ends above the brows.
      if (!beard) expect(p.z < -0.075 && p.y < 0.145 && Math.abs(p.x) < 0.045, p.toArray().join(' ')).toBe(false);
    }
    if (combed.length) {
      expect(Math.min(...combed.map((i) => surf.getW(i)))).toBeLessThan(-0.8);
      expect(combed.filter((i) => surf.getW(i) > -0.2).length).toBeGreaterThan(combed.length * 0.2);
    }
  });
  it('a full beard hides the chin, leaves the lower lip free, joins the hair by the ears, and goes with the jaw', () => {
    const { at, face, seen, hair, combed } = head('brandt');
    let bare = 0;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
      const p = v((i - 4) * 0.008, 0.004 + j * 0.008, 0);
      if (!HAIR.includes(seen(v(p.x, p.y, -0.4), p)[0])) bare++;
    }
    expect(bare).toBeLessThanOrEqual(1);
    expect(seen(v(0, 0.0425, -0.4), v(0, 0.0425, 0))[0]).toBe(SURF.skin);
    expect(hair.filter((i) => at(i).y > 0.095 && at(i).y < 0.125 && Math.abs(at(i).x) > 0.06 && at(i).z < 0).length).toBeGreaterThan(4);
    const whiskers = combed.filter((i) => face.getZ(i) > 0), part = (test: (p: THREE.Vector3) => boolean): number[] => whiskers.filter((i) => test(at(i))).map((i) => face.getZ(i));
    const chin = part((p) => p.y < 0.01 && p.z < -0.06), ear = part((p) => p.z > -0.015);
    expect(chin.length).toBeGreaterThan(50);
    expect(Math.min(...chin)).toBeGreaterThan(0.75);
    expect(ear.length).toBeGreaterThan(20);
    expect(Math.max(...ear)).toBeLessThan(0.7);
    // The hair of the head stays where it is.
    expect(combed.filter((i) => at(i).y > 0.15 && face.getZ(i) !== 0)).toEqual([]);
  });
  it.each(['zhao', 'park'] as const)('%s: the strap of the goggles lies on the hair, not in the head or the ears', (who) => {
    const { h, kind, at, bones } = head(who), names = new Map(bones.map((b, i) => [b.name, i])), rest = h.mesh.skeleton.boneInverses.map((m) => m.clone().invert());
    const skin = faceField((k) => new Sculptor(rest, names, k), LOOKS[who], false).skin, pos = h.mesh.geometry.attributes.position;
    const strap = Array.from({ length: pos.count }, (_, i) => i).filter((i) => kind(i) === SURF.leather && at(i).y > 0.1);
    expect(strap.length).toBeGreaterThan(60);
    // Its edges are sunk a little, so that no gap shows under them.
    for (const i of strap) expect(evaluate(skin, pos.getX(i), pos.getY(i), pos.getZ(i)), at(i).toArray().join(' ')).toBeGreaterThan(-0.003);
  });
});
