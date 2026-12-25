import { describe, it, expect } from 'vitest';
import { createPlanet } from '../../src/missions/registry';
import { screeRocks, touches } from '../../src/world/scree';
import { buildModel } from '../../src/world/models/registry';
import { SCREE } from '../../src/data/ambience';
import type { RockPrim } from '../../src/world/level';

const planets = (['amara', 'korr'] as const).map((id) => ({ id, level: createPlanet(id).level }));

describe('fallen rock at the foot of cliffs', () => {
  it.each(planets)('$id: enough of it, for show only, and the same every time', ({ id, level }) => {
    const a = screeRocks(id, level.terrain, level.prims);
    expect(a.length).toBeGreaterThan(80);
    expect(a.length).toBeLessThan(600);
    expect(a.every((r) => r.solid === false && !r.cover)).toBe(true);
    expect(screeRocks(id, level.terrain, level.prims)).toEqual(a);
    expect(screeRocks(id, level.terrain, level.prims, 0.4).length).toBeLessThan(a.length * 0.75);
  });
  it.each(planets)('$id: every piece rests against rising ground or a bank', ({ id, level }) => {
    const H = level.terrain.height;
    for (const r of screeRocks(id, level.terrain, level.prims)) {
      // Measured from where the piece rests: a thin spur can be higher over its middle than anywhere around it.
      let rise = 0;
      for (let a = 0; a < 16; a++) rise = Math.max(rise, H(r.x + Math.cos((a * Math.PI) / 8) * 2.6, r.z + Math.sin((a * Math.PI) / 8) * 2.6) - r.y!);
      const ledge = level.prims.some((p) => p.kind !== 'rock' && p.kind !== 'tree' && p.model === 'ledge' && touches(p, r.x, r.z, 1.5));
      expect(ledge || rise > 0.5, `${r.x.toFixed(1)},${r.z.toFixed(1)}`).toBe(true);
    }
  });
  it.each(planets)('$id: no pebble is stuck to a steep face', ({ id, level }) => {
    const H = level.terrain.height;
    for (const r of screeRocks(id, level.terrain, level.prims)) {
      if (r.w >= SCREE.pebble || level.prims.some((p) => p.kind !== 'rock' && p.kind !== 'tree' && p.model === 'ledge' && touches(p, r.x, r.z, 1.5))) continue;
      expect(Math.hypot(H(r.x + 0.5, r.z) - H(r.x - 0.5, r.z), H(r.x, r.z + 0.5) - H(r.x, r.z - 0.5)), `${r.x.toFixed(1)},${r.z.toFixed(1)}`).toBeLessThanOrEqual(SCREE.steep);
    }
  });
  it.each(planets)('$id: ramps, spawn and shuttle stay clear', ({ id, level }) => {
    const rocks: RockPrim[] = screeRocks(id, level.terrain, level.prims), ramps = level.prims.filter((p) => p.kind === 'ramp');
    for (const r of rocks) {
      expect(ramps.some((p) => touches(p, r.x, r.z, -0.2)), `${r.x.toFixed(1)},${r.z.toFixed(1)}`).toBe(false);
      for (const s of [level.spawn, level.shuttle]) expect(Math.hypot(r.x - s.x, r.z - s.z)).toBeGreaterThan(3);
    }
  });
});

describe('rock ledges', () => {
  it('keep a flat top the size of their box and spread at the foot', () => {
    const p = buildModel('ledge', { w: 3.6, h: 0.18, d: 3.6, color: 0x6b4234 }).attributes.position;
    let top = 0, foot = 0, high = -9;
    for (let i = 0; i < p.count; i++) {
      high = Math.max(high, p.getY(i));
      if (p.getY(i) > 0.17) top = Math.max(top, Math.abs(p.getX(i)));
      if (p.getY(i) < -2.6) foot = Math.max(foot, Math.abs(p.getX(i)));
    }
    expect(high).toBeCloseTo(0.18, 3);
    expect(top).toBeCloseTo(1.8, 2);
    expect(foot).toBeGreaterThan(2.4);
    expect(foot).toBeLessThan(3.4);
    expect(SCREE.ringOut).toBeLessThan(foot - 1.8);
  });
});
