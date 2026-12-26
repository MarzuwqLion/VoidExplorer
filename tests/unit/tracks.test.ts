import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PlanetLevel } from '../../src/missions/types';
import { createPlanet } from '../../src/missions/registry';
import { KORR } from '../../src/data/layouts';
import { PRESSED, PRINT, RUT } from '../../src/data/tracks';
import { drawnGround } from '../../src/world/terrain';
import { Footprints, buildRuts, roadLine } from '../../src/world/tracks';
import { March } from './march';

describe('tracks in the snow', () => {
  let level: PlanetLevel, ground: (x: number, z: number) => number;
  beforeAll(() => {
    level = createPlanet('korr').level;
    ground = drawnGround(level.terrain);
  });
  it('trucks steer round everything solid and every node', () => {
    const half = RUT.gauge / 2 + RUT.width / 2, hits: string[] = [];
    level.roads!.forEach((road, r) => {
      for (const aside of [0, RUT.stray])
        for (const p of roadLine(road, r * 2 + (aside ? 2 : 1), aside)) {
          for (const n of KORR.nodes) if (!n.y && Math.hypot(n.x - p.x, n.z - p.z) < half + 0.5) hits.push(`${n.id} on road ${r}`);
          for (const q of level.prims) {
            if (q.kind !== 'box' || q.solid === false || (q.y ?? 0) > 2 || q.h < 0.5) continue;
            const a = ((q.rotY ?? 0) * Math.PI) / 180, dx = p.x - q.x, dz = p.z - q.z, u = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - q.w / 2, v = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - q.d / 2;
            if (Math.hypot(Math.max(u, 0), Math.max(v, 0)) < half) hits.push(`${q.model ?? 'box'} at ${q.x.toFixed(1)},${q.z.toFixed(1)} on road ${r} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
          }
        }
    });
    expect([...new Set(hits.map((h) => h.split(' at ').slice(0, 2).join(' at ')))]).toEqual([]);
  });
  it('ruts lie on the drawn ground, face up, and are fainter on bare gravel', () => {
    const g = buildRuts(level.roads!, ground, level.snowAt!).geometry, p = g.attributes.position, n = g.attributes.normal, m = g.attributes.aMark;
    for (let i = 0; i < p.count; i += 7) {
      expect(Math.abs(p.getY(i) - ground(p.getX(i), p.getZ(i)) - RUT.lift)).toBeLessThan(0.002);
      expect(n.getY(i)).toBeGreaterThan(0.9);
      expect(m.getX(i)).toBeLessThanOrEqual(PRESSED.onGravel + (PRESSED.onSnow - PRESSED.onGravel) * m.getY(i) + 1e-5);
    }
    expect(g.index!.count / 3).toBeLessThan(12000);
  });
  /** So many steps straight ahead, on the ground or on something above it. */
  const walk = (f: Footprints, steps: number, y = 0): void => {
    const m = new March(() => y);
    for (let n = 0; n < steps; ) {
      m.step({ ahead: 2 });
      for (const l of m.gait.landed) {
        f.press(l);
        n++;
      }
    }
  };
  it('prints alternate left and right, point the way walked, and the oldest are reused', () => {
    const f = new Footprints(() => 0, () => 1, 12), m = new THREE.Matrix4(), at: THREE.Vector3[] = [];
    walk(f, 6);
    for (let i = 0; i < f.mesh.count; i++) {
      f.mesh.getMatrixAt(i, m);
      at.push(new THREE.Vector3().setFromMatrixPosition(m));
      // Toes point ahead, turned out a little.
      const toes = new THREE.Vector3(0, 0, -1).transformDirection(m);
      expect(toes.z).toBeLessThan(-0.97);
      expect(toes.x * at[i].x).toBeGreaterThan(0);
      expect(m.determinant()).toBeCloseTo(1);
    }
    expect(at.length).toBe(6);
    for (let i = 1; i < at.length; i++) expect(at[i].x * at[i - 1].x).toBeLessThan(0);
    walk(f, 40);
    expect(f.mesh.count).toBe(12);
    const mark = f.mesh.geometry.attributes.aMark, all = Array.from({ length: 12 }, (_, i) => mark.getX(i));
    expect(Math.max(...all)).toBeCloseTo(PRESSED.onSnow);
    expect(Math.min(...all)).toBeLessThan(PRESSED.onSnow * 0.4);
  });
  it('only snow underfoot takes a print', () => {
    for (const [snow, y] of [[PRINT.snow - 0.1, 0], [1, 1.2]]) {
      const f = new Footprints(() => 0, () => snow, 12);
      walk(f, 6, y);
      expect(f.mesh.count).toBe(0);
    }
  });
});
