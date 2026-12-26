import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { active } from '../../src/core/quality';
import { OUTER_LAND } from '../../src/data/ambience';
import { QUALITY } from '../../src/data/quality';
import { buildTerrainMesh, terrainArrays } from '../../src/world/terrain';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';

const cases = (['low', 'medium'] as const).flatMap((q) => [[q, 'amara', amaraLevel()] as const, [q, 'korr', korrLevel()] as const]);
describe.each(cases)('land beyond the map at %s quality: %s', (q, _, level) => {
  active.q = QUALITY[q];
  const d = level.terrain, arrays = terrainArrays(d), parts = buildTerrainMesh(d, arrays).children.filter((c) => c.name === 'outer') as THREE.Mesh[];
  const p = parts[0].geometry.attributes.position, n = arrays.n, far = d.skirt!;
  const at = (i: number): string => p.getX(i) + ',' + p.getZ(i);
  const edges = new Map<string, number>();
  for (const m of parts) {
    const idx = m.geometry.index!;
    for (let t = 0; t < idx.count; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = idx.getX(t + k), b = idx.getX(t + ((k + 1) % 3)), key = a < b ? a + '|' + b : b + '|' + a;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
  }
  const open = [...edges].filter(([, v]) => v !== 0).map(([k]) => k.split('|').map(Number));

  it('has no holes: it ends only at the horizon and at the map', () => {
    const horizon = (i: number): boolean => Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) === d.max + far;
    const map = (i: number): boolean => Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) === d.max;
    // Where the fine rows meet the coarse grid some points lie along a longer edge: they must be exactly on its line.
    const last = OUTER_LAND.rows[OUTER_LAND.rows.length - 1], heights = new Map(Array.from({ length: p.count }, (_, i) => [at(i), p.getY(i)] as const));
    const joined = (i: number): boolean => {
      const x = p.getX(i), z = p.getZ(i), alongX = Math.abs(z) === d.max + last;
      if (!alongX && Math.abs(x) !== d.max + last) return false;
      const v = alongX ? x : z, a = Math.floor((v - d.min) / OUTER_LAND.step) * OUTER_LAND.step + d.min, t = (v - a) / OUTER_LAND.step, h = (w: number): number => heights.get(alongX ? w + ',' + z : x + ',' + w)!;
      return Math.abs((t === 0 ? h(a) : h(a) * (1 - t) + h(a + OUTER_LAND.step) * t) - p.getY(i)) < 1e-3;
    };
    for (const [a, b] of open) expect((horizon(a) && horizon(b)) || (map(a) && map(b)) || (joined(a) && joined(b)), at(a) + ' to ' + at(b)).toBe(true);
    // One open edge for every step of the ground along the map's four sides: every point is shared.
    expect(open.filter(([a]) => map(a))).toHaveLength((n - 1) * 4);
  });
  it('meets the map at the same height, colour and light', () => {
    const inside = (buildTerrainMesh(d, arrays).children[0] as THREE.Mesh).geometry;
    let met = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (Math.max(Math.abs(x), Math.abs(z)) !== d.max) continue;
      const k = Math.round((z - d.min) / d.step) * n + Math.round((x - d.min) / d.step);
      met++;
      for (const name of ['position', 'normal', 'color', 'aMix']) {
        const a = parts[0].geometry.attributes[name], b = inside.attributes[name];
        for (const f of ['getX', 'getY', 'getZ'] as const) expect(a[f](i)).toBeCloseTo(b[f](k), 5);
      }
    }
    expect(met).toBe((n - 1) * 4);
  });
  it('carries the ground on instead of ramping up from its edge', () => {
    // Just past the edge the land is what the map would have there.
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), out = Math.max(Math.abs(x), Math.abs(z)) - d.max;
      if (out > 0 && out <= OUTER_LAND.rows[3] && Math.hypot(Math.max(0, Math.abs(x) - d.max), Math.max(0, Math.abs(z) - d.max)) <= OUTER_LAND.rows[3]) expect(p.getY(i)).toBeCloseTo(d.height(x, z), 1);
    }
  });
  it('is light, and split so that sides out of view cost nothing', () => {
    const tris = parts.map((m) => m.geometry.index!.count / 3);
    expect(parts).toHaveLength(4);
    expect(tris.reduce((a, b) => a + b)).toBeLessThan(q === 'low' ? 30000 : 42000);
    expect(Math.max(...tris)).toBeLessThan(q === 'low' ? 7600 : 10600);
  });
});
