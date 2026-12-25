import { afterEach, describe, expect, it } from 'vitest';
import { active } from '../../src/core/quality';
import { QUALITY } from '../../src/data/quality';
import type { BoxPrim } from '../../src/world/level';
import { hallBays } from '../../src/world/models/hall';
import { buildModel } from '../../src/world/models/registry';
import { korrLevel } from '../../src/world/planets/korr';
import { snowRoofs } from '../../src/world/snow';
import { padGeometry, snowPads } from '../../src/world/snowcaps';

const level = korrLevel(), boxes = level.prims.filter((p): p is BoxPrim => p.kind === 'box'), halls = boxes.filter((b) => b.model === 'housing'), hall = halls[0];
/** Whether a solid box stands on a place. */
const stoodOn = (x: number, y: number, z: number): boolean =>
  boxes.some((b) => {
    const c = Math.cos(b.rotY ?? 0), s = Math.sin(b.rotY ?? 0), dx = x - b.x, dz = z - b.z, y0 = b.y ?? level.terrain.height(b.x, b.z);
    return b.solid !== false && Math.abs(dx * c - dz * s) < b.w / 2 && Math.abs(dx * s + dz * c) < b.d / 2 && y0 > y - 0.1 && y0 < y + 12;
  });

describe('machine hall', () => {
  afterEach(() => void (active.q = QUALITY.medium));

  it('stays inside the box people bump into up to head height, at a cost phones can bear', () => {
    for (const [q, most] of [['low', 13000], ['medium', 28000]] as const) {
      active.q = QUALITY[q];
      const g = buildModel('housing', hall), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 2.1) {
        expect(Math.abs(p.getX(i))).toBeLessThan(hall.w / 2 + 0.05);
        expect(Math.abs(p.getZ(i))).toBeLessThan(hall.d / 2 + 0.05);
      }
      expect(g.index!.count / 3, q).toBeLessThan(most);
    }
  });

  it('numbers its shutters from the left, and hangs a lamp under the roof over each and over every door', () => {
    const bays = hallBays(hall), nos = bays.filter((b) => b.no !== null);
    expect(nos.map((b) => b.no)).toEqual([1, 2, 3, 4]);
    for (const b of bays) {
      expect(!!b.lamp).toBe(b.kind === 'shutter' || b.kind === 'door');
      if (!b.lamp || !b.canopy) continue;
      expect(b.lamp[1]).toBeLessThan(b.canopy.at[1]);
      expect(b.lamp[1]).toBeGreaterThan(2.2);
      const out = (b.lamp[0] - b.o[0]) * b.out.x + (b.lamp[2] - b.o[2]) * b.out.z;
      expect(out).toBeCloseTo(b.hung, 6);
      expect(out).toBeLessThan(b.canopy.d);
    }
    // They face the yard, which lies south of the hall.
    expect(bays.every((b) => b.out.z > 0.99)).toBe(true);
  });
});

describe('settled snow', () => {
  afterEach(() => void (active.q = QUALITY.medium));
  const pads = snowPads(level.prims, level.terrain.height, stoodOn), roofs = snowRoofs(level.prims);
  const on = (b: BoxPrim): boolean => pads.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 0.01 && Math.abs(p.y - ((b.y ?? level.terrain.height(b.x, b.z)) + b.h)) < 0.01);

  it('lies on every container, barrier, crate, gate post and roof in the open, and on nothing under cover', () => {
    const covered = (b: BoxPrim): boolean => {
      const top = (b.y ?? level.terrain.height(b.x, b.z)) + b.h;
      return stoodOn(b.x, top, b.z) || roofs.some((r) => r.y > top - 0.06 && Math.abs(b.x - r.x) < r.hw && Math.abs(b.z - r.z) < r.hd);
    };
    const seen = { open: 0, covered: 0 };
    for (const b of boxes.filter((k) => !k.id && ['container', 'barrier', 'crate', 'frame', 'roof'].includes(k.model ?? ''))) {
      expect(on(b), `${b.model} at ${b.x}, ${b.z}`).toBe(!covered(b));
      seen[covered(b) ? 'covered' : 'open']++;
    }
    expect(seen.open).toBeGreaterThan(25);
    expect(seen.covered).toBeGreaterThan(6);
    // Long walls run in under the hall roof: there the snow stops.
    for (const p of pads) {
      const g = padGeometry(p, roofs), at = g.attributes.position, c = g.attributes.color;
      for (let i = 0; i < at.count; i++) if (roofs.some((r) => r.y > p.y + 0.1 && Math.abs(at.getX(i) - r.x) < r.hw - 0.01 && Math.abs(at.getZ(i) - r.z) < r.hd - 0.01)) expect(c.getW(i)).toBe(0);
    }
  });

  it('keeps to its top but for a small overhang, rounds off at the rim, and costs phones little', () => {
    for (const [q, most] of [['low', 9000], ['medium', 24000]] as const) {
      active.q = QUALITY[q];
      let tris = 0;
      for (const p of pads) {
        const g = padGeometry(p), at = g.attributes.position, c = Math.cos(p.rotY), s = Math.sin(p.rotY);
        tris += g.index!.count / 3;
        for (let i = 0; i < at.count; i++) {
          const dx = at.getX(i) - p.x, dz = at.getZ(i) - p.z, u = Math.abs(dx * c - dz * s), v = dx * s + dz * c, y = at.getY(i) - p.y + (p.fall ?? 0) * (v / p.d);
          expect(u).toBeLessThan(p.w / 2 + 0.05);
          expect(Math.abs(v)).toBeLessThan(p.d / 2 + 0.05);
          expect(y).toBeLessThan(p.thick * 2.1);
          if (u > p.w / 2 || Math.abs(v) > p.d / 2) expect(y).toBeLessThan(0);
        }
      }
      expect(tris, q).toBeLessThan(most);
    }
  });
});
