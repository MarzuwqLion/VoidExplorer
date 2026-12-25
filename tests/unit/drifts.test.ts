import { afterEach, describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { active } from '../../src/core/quality';
import { QUALITY } from '../../src/data/quality';
import { driftGeometry, footline, type DriftGround } from '../../src/world/drifts';
import type { BoxPrim } from '../../src/world/level';

const box: BoxPrim = { kind: 'box', x: 10, z: -4, w: 6, h: 2.6, d: 2.5, rotY: 0.4, color: 0 };
const flat: DriftGround = { height: () => 0, open: () => true };
const points = (g: THREE.BufferGeometry): { x: number; y: number; z: number; a: number }[] => {
  const p = g.attributes.position, c = g.attributes.color;
  return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), a: c.getW(i) }));
};
const rows = (): number => (active.q.id === 'low' ? 5 : 7);

describe('snow drifts', () => {
  afterEach(() => void (active.q = QUALITY.medium));
  it('runs once round the object and closes on itself', () => {
    const f = footline(6, 2.5, 0.5, 4);
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.76);
      expect(a.ox * b.ox + a.oz * b.oz).toBeGreaterThan(0.9);
      expect(Math.hypot(a.ox, a.oz)).toBeCloseTo(1, 5);
    }
  });
  it('thins out to nothing at its foot, and beside anything that keeps the snow off', () => {
    const shut: DriftGround = { height: () => 0, open: (x) => x < 10 }, g = driftGeometry(box, shut)!, p = points(g), n = rows();
    p.forEach((q, i) => i % n === n - 1 && expect(q.a).toBeCloseTo(0, 5));
    expect(Math.max(...p.map((q) => q.a))).toBeGreaterThan(0.9);
    // Well inside the closed part nothing is left, and the way there is gradual.
    for (const q of p) if (q.x > 12.2) expect(q.a).toBe(0);
    for (let i = n; i < p.length; i += n) expect(Math.abs(p[i].a - p[i - n].a)).toBeLessThan(0.75);
    expect(driftGeometry(box, { height: () => 0, open: () => false })).toBeNull();
  });
  it('lies on the ground, whatever its slope', () => {
    const height = (x: number, z: number): number => x * 0.2 - z * 0.1, n = rows();
    points(driftGeometry(box, { height, open: () => true })!).forEach((q, i) => {
      expect(q.y).toBeGreaterThan(height(q.x, q.z) - 1e-4);
      if (i % n === n - 1) expect(q.y).toBeCloseTo(height(q.x, q.z), 4);
    });
  });
  it('is deeper in the shelter than on the side the wind comes from', () => {
    const p = points(driftGeometry({ ...box, rotY: 0 }, flat)!), high = (f: (x: number) => boolean): number => Math.max(...p.filter((q) => f(q.x)).map((q) => q.y));
    expect(high((x) => x > 13)).toBeGreaterThan(high((x) => x < 7) * 1.2);
  });
  it('faces up wherever it shows and costs phones less than half', () => {
    const cost = (q: 'low' | 'medium'): number => {
      active.q = QUALITY[q];
      const g = driftGeometry(box, flat)!, n = g.attributes.normal;
      // The first row of points is inside the wall.
      for (let i = 0; i < n.count; i++) if (i % rows()) expect(n.getY(i)).toBeGreaterThan(0.1);
      return g.index!.count / 3;
    };
    expect(cost('low')).toBeLessThan(cost('medium') * 0.5);
  });
});
