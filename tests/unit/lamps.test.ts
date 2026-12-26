import { describe, expect, it } from 'vitest';
import { LAMP_MAP as L } from '../../src/data/lamps';
import { terrainArrays, drawnGround } from '../../src/world/terrain';
import type { LampField } from '../../src/world/lampLight';
import { bakeLamps, siteLamps, type Site, type SiteLamp } from '../../src/world/lamps';
import type { Prim } from '../../src/world/level';
import { hallBays } from '../../src/world/models/hall';
import { wallFaces } from '../../src/world/paintwork';
import { korrLevel } from '../../src/world/planets/korr';

const site = (prims: Prim[]): Site => ({ ground: () => 0, prims, min: -40, max: 40 });
const flood: SiteLamp = { x: 0, y: 9, z: 0, power: 100, reach: 20, beam: [0.36, 0.84] };
/** The stand-in lamp a shader would read at a place: its strength and where it hangs. */
function read(f: LampField, x: number, z: number): { power: number; x: number; y: number; z: number } {
  const u = (x - f.x0) / f.cell - 0.5, v = (z - f.z0) / f.cell - 0.5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, sum = [0, 0, 0, 0];
  for (const [a, b, k] of [[0, 0, (1 - s) * (1 - t)], [1, 0, s * (1 - t)], [0, 1, (1 - s) * t], [1, 1, s * t]]) for (let c = 0; c < 4; c++) sum[c] += f.data[((j + b) * f.w + i + a) * 4 + c] * k;
  return { power: sum[0], x: x + sum[1] / sum[0], y: sum[3] / sum[0], z: z + sum[2] / sum[0] };
}

describe('lamp map', () => {
  it('keeps where a lone lamp hangs, at full strength in its beam and fading outside it', () => {
    const f = bakeLamps([flood], site([]));
    for (const [x, z] of [[0.3, 0.2], [2.1, -1.4], [-3.3, 2.6]]) {
      const l = read(f, x, z);
      expect(Math.hypot(l.x, l.y - 9, l.z), x + ',' + z).toBeLessThan(0.05);
      expect(l.power).toBeCloseTo(100, -0.7);
    }
    expect(read(f, 11, 0).power).toBeLessThan(60);
    expect(read(f, 19.8, 0).power || 0).toBeLessThan(1);
  });

  it('is held back by walls and by roofs that are only there to be seen, and shines over what is low enough', () => {
    const wall: Prim = { kind: 'box', x: 4, z: 0, w: 0.6, h: 4, d: 12, color: 0 }, roof: Prim = { kind: 'box', x: -5, z: 0, w: 4, h: 0.3, d: 6, y: 5, color: 0, solid: false }, f = bakeLamps([flood], site([wall, roof]));
    expect(read(f, 2.5, 0).power).toBeGreaterThan(80);
    // Right behind the wall, and just clear of its shadow: 4 m of wall under a 9 m lamp, seen from 1.1 m up.
    expect(read(f, 5.4, 0).power).toBe(0);
    expect(read(f, 9.2, 0).power).toBeGreaterThan(20);
    // The shadow of the roof lies further out than the roof itself.
    expect(read(f, -8, 0).power).toBe(0);
    expect(read(f, -3, 0).power).toBeGreaterThan(80);
  });

  it('lights only the side of a wall its lamp hangs on, to the foot of the wall', () => {
    const wall: Prim = { kind: 'box', x: 0, z: 0, w: 14, h: 4, d: 0.6, color: 0 }, f = bakeLamps([{ x: 0.2, y: 2.6, z: 0.4, power: 5, reach: 7, beam: L.wall.beam, wall: { x: 0, z: 1, off: 0.1 } }], site([wall]));
    // Shaders read a little way out from a face, clear of the inside of the wall.
    expect(read(f, 0, 0.3 + L.off).power).toBeGreaterThan(2);
    for (const z of [-0.3 - L.off, -0.31, -1, -2.5]) expect(read(f, 0, z).power, 'behind at ' + z).toBe(0);
  });

  it('takes every lamp the mine on Korr shows, and each one reaches the ground in front of it', () => {
    const l = korrLevel(), ground = drawnGround(l.terrain, terrainArrays(l.terrain)), lamps = siteLamps(l.prims, l.lamps!, ground);
    const floods = l.prims.filter((p) => p.kind === 'cyl' && p.model === 'flood').length, walls = wallFaces(l.prims).flatMap((w) => w.fit).filter((x) => x === 'lamp').length;
    const doors = l.prims.flatMap((p) => (p.kind === 'box' && p.model === 'housing' ? hallBays(p) : [])).filter((b) => b.lamp).length;
    expect(floods).toBeGreaterThan(8);
    expect(walls).toBeGreaterThan(20);
    expect(doors).toBe(6);
    // Trail wands carry lanterns too: see landing.test.ts.
    const wands = l.prims.filter((p) => p.kind === 'cyl' && p.model === 'wand').length;
    expect(lamps).toHaveLength(floods + walls + doors + wands + l.lamps!.length);
    const f = bakeLamps(lamps, { ground, prims: l.prims, min: l.terrain.min, max: l.terrain.max });
    for (const p of lamps) {
      let best = 0;
      for (let a = 0; a < 6.28; a += 0.4) for (const r of [0.8, 1.6, 2.6]) best = Math.max(best, read(f, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r).power);
      expect(best, `lamp at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeGreaterThan(p.power * 0.3);
    }
    expect(f.data.every((v) => Number.isFinite(v))).toBe(true);
  });
});
