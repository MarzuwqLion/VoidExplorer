import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY } from '../../src/data/quality';
import { LOOKS } from '../../src/data/characters';
import { buildHumanoid } from '../../src/world/models/humanoid';
import { coarseIndex } from '../../src/world/sculpt/shadowMesh';

describe('light shadow lists', () => {
  const ball = new THREE.IcosahedronGeometry(0.5, 12), pos = ball.attributes.position.array, idx = Array.from({ length: pos.length / 3 }, (_, i) => i);
  it('are far smaller, hold no empty or repeated triangles, and keep the shape', () => {
    const c = coarseIndex(pos, idx, 0.12), seen = new Set<string>(), v = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(pos as Float32Array, i * 3);
    expect(c.length).toBeGreaterThan(100);
    expect(c.length).toBeLessThan(idx.length / 3);
    let area = 0;
    for (let i = 0; i < c.length; i += 3) {
      const t = [c[i], c[i + 1], c[i + 2]];
      expect(new Set(t).size).toBe(3);
      const id = [...t].sort((a, b) => a - b).join();
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      area += new THREE.Triangle(v(t[0]), v(t[1]), v(t[2])).getArea();
    }
    expect(Math.abs(area / (Math.PI * 1) - 1)).toBeLessThan(0.15);
  });
  it('never join parts that move separately', () => {
    const part = (v: number): number => (pos[v * 3] > 0 ? 1 : 0), c = coarseIndex(pos, idx, 0.4, part), from = new Set<number>();
    for (const v of c) from.add(part(v));
    expect(from.size).toBe(2);
  });
  it('keep more of small things such as hands', () => {
    const top = (v: number): number => (pos[v * 3 + 1] > 0 ? 0.5 : 1), c = coarseIndex(pos, idx, 0.2, undefined, top), upper = c.filter((v) => pos[v * 3 + 1] > 0.1).length, lower = c.filter((v) => pos[v * 3 + 1] < -0.1).length;
    expect(upper).toBeGreaterThan(lower * 2.5);
  });
  it('are used for the shadow only, then put back', () => {
    const m = buildHumanoid(LOOKS.rifleman).mesh, g = m.geometry, [full, light] = g.userData.shadow as [number, number], call = (f: 'onBeforeShadow' | 'onAfterShadow'): void => (m[f] as (...a: unknown[]) => void)(null, m, null, null, g, null, null);
    expect(full + light).toBe(g.index!.count);
    expect(light).toBeLessThan(full * 0.5);
    call('onBeforeShadow');
    expect(g.drawRange).toEqual({ start: full, count: light });
    call('onAfterShadow');
    expect(g.drawRange).toEqual({ start: 0, count: full });
  });
  it('are coarsest, and swap soonest, on low quality', () => {
    expect(QUALITY.low.shadowCell).toBeGreaterThan(QUALITY.high.shadowCell);
    expect(QUALITY.low.figureNear).toBeLessThan(QUALITY.high.figureNear);
  });
});
