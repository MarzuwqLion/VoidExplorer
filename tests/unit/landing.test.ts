import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { active } from '../../src/core/quality';
import { LAMP_MAP } from '../../src/data/lamps';
import { KORR } from '../../src/data/layouts';
import { QUALITY } from '../../src/data/quality';
import { KORR_TRAILS, PRESSED, PRINT, TRAIL } from '../../src/data/tracks';
import type { PlanetLevel } from '../../src/missions/types';
import { createPlanet } from '../../src/missions/registry';
import type { CylPrim } from '../../src/world/level';
import { siteLamps } from '../../src/world/lamps';
import { buildModel } from '../../src/world/models/registry';
import { MESA, RAMP } from '../../src/world/planets/korrProps';
import { drawnGround } from '../../src/world/terrain';
import { buildTrail } from '../../src/world/tracks';

/** Distance from a point to the line a to b. */
const toLine = (x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
};
const toPath = (x: number, z: number, line: { x: number; z: number }[]): number => Math.min(...line.slice(1).map((b, i) => toLine(x, z, line[i], b)));

describe("Korr's landing ground", () => {
  let level: PlanetLevel, ground: (x: number, z: number) => number;
  const marks = (model: string): CylPrim[] => level.prims.filter((p): p is CylPrim => p.kind === 'cyl' && p.model === model);
  beforeAll(() => {
    level = createPlanet('korr').level;
    ground = drawnGround(level.terrain);
  });
  afterEach(() => void (active.q = QUALITY.medium));

  it('is marked out: landing lights round the pad, a windsock, the survey instrument and wands down into the canyon', () => {
    const Z = KORR.lzDress, lights = marks('padlight'), wands = marks('wand');
    expect(lights.length).toBeGreaterThanOrEqual(5);
    for (const l of lights) {
      expect(Math.hypot(l.x - MESA.x, l.z - MESA.z)).toBeCloseTo(Z.ring.r, 5);
      expect(level.terrain.height(l.x, l.z)).toBeCloseTo(KORR.places.lz.h, 1);
    }
    expect(marks('windsock').filter((w) => Math.hypot(w.x - MESA.x, w.z - MESA.z) < MESA.r)).toHaveLength(1);
    expect(marks('tripod')).toHaveLength(1);
    // Wands stand down the whole ramp, then along the canyon floor.
    const start = { x: RAMP.a.x + RAMP.u.x * Z.wands.from, z: RAMP.a.z + RAMP.u.z * Z.wands.from }, end = { x: RAMP.a.x + RAMP.u.x * RAMP.len, z: RAMP.a.z + RAMP.u.z * RAMP.len }, onRamp = wands.filter((w) => toLine(w.x, w.z, start, end) < Z.wands.aside + 0.1), below = wands.filter((w) => !onRamp.includes(w));
    expect(onRamp.length).toBeGreaterThanOrEqual(6);
    expect(below.length).toBeGreaterThanOrEqual(4);
    expect(below.length).toBeLessThanOrEqual(Z.wands.canyon);
    for (const w of below) {
      expect(level.terrain.height(w.x, w.z), `wand at ${w.x.toFixed(1)},${w.z.toFixed(1)} on the canyon floor`).toBeLessThan(0.6);
      expect(toPath(w.x, w.z, KORR.canyonPath), 'beside the way through').toBeLessThan(Math.max(...Z.wands.canyonAside) + 0.1);
      for (const o of wands) if (o !== w) expect(Math.hypot(o.x - w.x, o.z - w.z)).toBeGreaterThan(Z.wands.apart);
    }
  });

  it('none of it stands in the way: nothing to bump into, and clear of the walk from the shuttle to the ramp', () => {
    const Z = KORR.lzDress, all = [...marks('padlight'), ...marks('wand'), ...marks('tripod'), ...marks('windsock').filter((w) => Math.hypot(w.x - MESA.x, w.z - MESA.z) < MESA.r)];
    const end = { x: RAMP.a.x + RAMP.u.x * RAMP.len, z: RAMP.a.z + RAMP.u.z * RAMP.len };
    for (const m of all) {
      expect(m.solid === false && m.noNav === true, m.model).toBe(true);
      expect(Math.min(toLine(m.x, m.z, KORR.spawn, RAMP.a), toLine(m.x, m.z, RAMP.a, end)), `${m.model} at ${m.x.toFixed(1)},${m.z.toFixed(1)}`).toBeGreaterThan(1.6);
    }
    // No wand or light stands inside anything solid.
    for (const m of all) for (const q of level.prims) {
      if ((q.kind !== 'box' && q.kind !== 'rock') || q.solid === false || q.draw === false || (q.y ?? 0) > 1 || (q.kind === 'box' && q.model === 'wall') || Math.max(q.w, q.d) > 9) continue;
      const c = Math.cos(q.rotY ?? 0), s = Math.sin(q.rotY ?? 0), dx = m.x - q.x, dz = m.z - q.z;
      expect(Math.abs(dx * c - dz * s) > q.w / 2 + 0.3 || Math.abs(dx * s + dz * c) > q.d / 2 + 0.3, `${m.model} at ${m.x.toFixed(1)},${m.z.toFixed(1)} inside ${q.kind} ${('model' in q && q.model) || ''}`).toBe(true);
    }
    expect(Z.wands.h).toBeGreaterThan(2);
  });

  it('every wand carries a lantern that lights the ground about it', () => {
    const wands = marks('wand'), lamps = siteLamps(level.prims, level.lamps!, ground).filter((l) => l.power === LAMP_MAP.wand.power && l.reach === LAMP_MAP.wand.reach);
    expect(lamps).toHaveLength(wands.length);
    for (const w of wands) {
      const l = lamps.find((q) => q.x === w.x && q.z === w.z)!;
      expect(l, `lamp for the wand at ${w.x.toFixed(1)},${w.z.toFixed(1)}`).toBeTruthy();
      expect(l.y - ground(w.x, w.z)).toBeCloseTo(w.h * LAMP_MAP.wand.at, 5);
    }
    // The lantern on the model hangs where its light comes from.
    const g = buildModel('wand', { w: 0.1, h: 2.3, d: 0.1, color: 0 }), p = g.attributes.position, s = g.attributes.aSurf;
    let lo = Infinity, hi = -Infinity, top = -Infinity;
    for (let i = 0; i < p.count; i++) {
      top = Math.max(top, p.getY(i));
      if (s.getW(i) > 1) [lo, hi] = [Math.min(lo, p.getY(i)), Math.max(hi, p.getY(i))];
    }
    expect(top).toBeGreaterThan(2.25);
    expect(top).toBeLessThan(2.4);
    expect((lo + hi) / 2).toBeCloseTo(2.3 * LAMP_MAP.wand.at, 1);
  });

  it('the markers are small things: cheap at every quality level', () => {
    const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.attributes.position.count) / 3;
    for (const q of ['low', 'medium', 'high'] as const) {
      active.q = QUALITY[q];
      for (const [name, h, most] of [['wand', 2.3, 1300], ['padlight', 0.55, 900], ['tripod', 1.5, 2600]] as const) {
        const g = buildModel(name, { w: 0.1, h, d: 0.1, color: 0 });
        g.computeBoundingBox();
        expect(tris(g), `${name} at ${q}`).toBeLessThan(most);
        expect(g.boundingBox!.min.y, name).toBeGreaterThan(-0.2);
        expect(g.boundingBox!.max.y, name).toBeLessThan(h + 0.2);
        expect(Math.max(g.boundingBox!.max.x, -g.boundingBox!.min.x, g.boundingBox!.max.z, -g.boundingBox!.min.z), name + ' reach').toBeLessThan(0.75);
      }
    }
  });

  it('a trail is trodden from the shuttle down into the canyon, like real walking', () => {
    const snow = level.snowAt!, m = buildTrail(KORR_TRAILS, ground, snow), mark = m.geometry.attributes.aMark as THREE.InstancedBufferAttribute;
    const at = new THREE.Vector3(), mat = new THREE.Matrix4(), spots: THREE.Vector3[] = [];
    expect(m.count).toBeGreaterThan(300);
    expect(m.count).toBeLessThan(900);
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mat);
      at.setFromMatrixPosition(mat);
      spots.push(at.clone());
      // Every print lies on snow, flat on the ground, near one of the lines, and none is stronger than a fresh one.
      expect(snow(at.x, at.z)).toBeGreaterThanOrEqual(PRINT.snow);
      expect(at.y - ground(at.x, at.z)).toBeGreaterThan(0);
      expect(at.y - ground(at.x, at.z)).toBeLessThan(0.03);
      expect(Math.min(...KORR_TRAILS.map((l) => toPath(at.x, at.z, l)))).toBeLessThan(TRAIL.spread + TRAIL.wander + TRAIL.gauge / 2 + 0.25);
      expect(mark.getX(i)).toBeGreaterThan(0);
      expect(mark.getX(i)).toBeLessThanOrEqual(PRESSED.onSnow + 1e-6);
      expect(mark.getY(i)).toBeCloseTo(snow(at.x, at.z), 5);
    }
    // Prints reach from the pad to the canyon floor.
    expect(spots.some((p) => level.terrain.height(p.x, p.z) > KORR.places.lz.h - 0.2)).toBe(true);
    expect(spots.some((p) => level.terrain.height(p.x, p.z) < 6)).toBe(true);
    // Not a zip: no two prints of the first hundred sit in step beside each other at a fixed spacing.
    const gaps = spots.slice(1, 100).map((p, i) => Math.hypot(p.x - spots[i].x, p.z - spots[i].z)), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length, dev = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
    expect(dev).toBeGreaterThan(0.02);
    // The same trail every time, and fewer walks of it at low quality.
    const again = buildTrail(KORR_TRAILS, ground, snow);
    expect(Array.from(again.instanceMatrix.array.slice(0, m.count * 16))).toEqual(Array.from(m.instanceMatrix.array.slice(0, m.count * 16)));
    active.q = QUALITY.low;
    expect(buildTrail(KORR_TRAILS, ground, snow).count).toBeLessThan(m.count * 0.62);
  });

  it('the trail keeps clear of everything solid', () => {
    for (const line of KORR_TRAILS) for (const q of level.prims) {
      if ((q.kind !== 'box' && q.kind !== 'rock') || q.solid === false || q.draw === false || (q.y ?? 0) > 1 || q.h < 0.4 || Math.max(q.w, q.d) > 9) continue;
      // A line may end at the thing its walker went to, and the shuttle's own steps are drawn by the shuttle.
      for (const p of line.slice(0, -1)) expect(Math.hypot(p.x - q.x, p.z - q.z), `trail point ${p.x},${p.z} at ${q.kind} ${('model' in q && q.model) || ''}`).toBeGreaterThan(Math.max(q.w, q.d) / 2);
    }
  });
});
