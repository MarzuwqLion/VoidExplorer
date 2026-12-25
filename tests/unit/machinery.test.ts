import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MACHINERY } from '../../src/data/ambience';
import { Machinery, ramAt } from '../../src/world/machinery';
import { Kit } from '../../src/world/models/kit';
import { fanBlades, fanSpots, pressGap, pressRam } from '../../src/world/models/machines';
import { buildModel } from '../../src/world/models/registry';
import { korrLevel } from '../../src/world/planets/korr';
import type { BoxPrim } from '../../src/world/level';

const prims = korrLevel().prims, find = (model: string): BoxPrim => prims.find((p): p is BoxPrim => p.kind === 'box' && p.model === model)!;
const bounds = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);

describe('moving machinery', () => {
  it('the ram moves without jumps, reaches the billet and opens again', () => {
    let last = ramAt(0);
    expect(last).toBe(0);
    for (let k = 0; k <= 1; k += 0.001) {
      const now = ramAt(k);
      expect(Math.abs(now - last)).toBeLessThan(0.06);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(1);
      last = now;
    }
    expect(ramAt(MACHINERY.press.beats[1])).toBe(1);
    expect(ramAt(0.999)).toBe(0);
  });
  it('the die stops on the billet and the ram stays inside the press', () => {
    const p = find('press'), k = new Kit(), { gap, top } = pressGap(p);
    pressRam(k, p);
    const ram = bounds(k.build()), all = bounds(buildModel('press', p));
    expect(gap).toBeGreaterThan(0.25);
    expect(ram.min.y - gap).toBeCloseTo(top, 2);
    expect(ram.max.y).toBeLessThan(all.max.y);
    // The rod's top never drops out of the head.
    expect(ram.max.y - gap).toBeGreaterThan(p.h * 0.76);
    for (const a of ['x', 'z'] as const) expect(ram.max[a]).toBeLessThanOrEqual(all.max[a]);
  });
  it('fans turn on both sides, behind their guards', () => {
    const p = find('generator'), k = new Kit();
    fanBlades(k, p);
    const blades = bounds(k.build()), all = bounds(buildModel('generator', p));
    expect(fanSpots(p)).toHaveLength(2);
    for (const s of fanSpots(p)) {
      expect(Math.abs(s.at[0]) + blades.max.x).toBeLessThan(p.w / 2);
      expect(Math.abs(s.at[2]) + blades.max.z).toBeLessThan(all.max.z);
      expect(s.at[1] + blades.max.y).toBeLessThan(p.h);
      expect(s.at[1] - blades.max.y).toBeGreaterThan(0);
    }
  });
  it('strikes once a cycle, fainter with distance, and rests when nobody is near', () => {
    const blows: number[] = [], m = new Machinery(prims, (_, loud) => void blows.push(loud)), p = find('press'), run = (dx: number, cycles: number): number[] => {
      blows.length = 0;
      const at = new THREE.Vector3(p.x + dx, 0, p.z);
      for (let t = 0; t < MACHINERY.press.period * cycles; t += 1 / 60) m.update(1 / 60, at);
      return [...blows];
    };
    expect(m.group.children).toHaveLength(3);
    const near = run(3, 4), far = run(18, 4);
    expect(near).toHaveLength(4);
    expect(far).toHaveLength(4);
    expect(near[0]).toBeGreaterThan(far[0]);
    expect(run(200, 3)).toHaveLength(0);
    expect(m.group.children.every((c) => !c.visible)).toBe(true);
  });
});
