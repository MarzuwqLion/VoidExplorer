import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildEnemyVisual, type EnemyVisual, type EnemyVisualState } from '../../src/world/models/enemyModels';
import { ammoCrate } from '../../src/world/models/ammoCrate';
import { lobAt } from '../../src/ai/projectiles';
import type { EnemyType } from '../../src/data/names';
import { ENEMIES } from '../../src/data/enemies';

const rest: EnemyVisualState = { state: 'idle', stateT: 0, speed: 0, dist: 0, flinch: 0, glow: 0, crouch: 0, aimPitch: 0, weakOpen: 0, deadT: 0 };
/** Most triangles each may use close up, all parts together. */
const BUDGET: Partial<Record<EnemyType, number>> = { stalker: 24000, spitter: 42000, alpha: 56000, foreman: 66000 };

function skins(v: EnemyVisual): THREE.SkinnedMesh[] {
  const out: THREE.SkinnedMesh[] = [];
  v.root.updateMatrixWorld(true);
  v.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && o.visible && out.push(o as THREE.SkinnedMesh));
  return out;
}
function settle(v: EnemyVisual, s: Partial<EnemyVisualState>, frames = 40): void {
  for (let i = 0; i < frames; i++) v.update(1 / 30, { ...rest, ...s });
}
/** Every nth vertex as it stands in the world. */
function posed(v: EnemyVisual, step = 7): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const m of skins(v)) {
    m.skeleton.update();
    for (let i = 0; i < m.geometry.attributes.position.count; i += step) out.push(m.localToWorld(m.getVertexPosition(i, new THREE.Vector3())));
  }
  return out;
}
const triangles = (v: EnemyVisual): number => skins(v).reduce((n, m) => n + m.geometry.drawRange.count / 3, 0);

describe('creatures and the Foreman', () => {
  for (const type of Object.keys(BUDGET) as EnemyType[]) {
    it(type + ': solid, within budget, standing on the ground at its stated height', () => {
      const v = buildEnemyVisual(type);
      settle(v, {});
      const pts = posed(v);
      expect(pts.every((p) => Number.isFinite(p.x + p.y + p.z))).toBe(true);
      const low = Math.min(...pts.map((p) => p.y)), high = Math.max(...pts.map((p) => p.y));
      expect(low).toBeGreaterThan(-0.09);
      expect(low).toBeLessThan(0.07);
      expect(high).toBeGreaterThan(ENEMIES[type].height * 0.8);
      expect(high).toBeLessThan(ENEMIES[type].height * 1.45);
      expect(triangles(v)).toBeLessThan(BUDGET[type]!);
    });
    it(type + ': the distant mesh is lighter and still walks', () => {
      const v = buildEnemyVisual(type);
      const near = triangles(v);
      v.setFar(true);
      expect(triangles(v)).toBeLessThan(near * 0.7);
      settle(v, { state: 'move', speed: 3, dist: 0.2 });
      const a = posed(v, 23);
      settle(v, { state: 'move', speed: 3, dist: 0.9 });
      const b = posed(v, 23);
      expect(Math.max(...a.map((p, i) => p.distanceTo(b[i])))).toBeGreaterThan(0.12);
    });
    it(type + ': falls when it dies', () => {
      const v = buildEnemyVisual(type);
      settle(v, {});
      // All of it comes down. A leg may still stick up, depending on which side it rolls to.
      const high = (): number => {
        const p = posed(v);
        return p.reduce((s, q) => s + q.y, 0) / p.length;
      };
      const up = high();
      settle(v, { state: 'dead', stateT: 3, deadT: 3 });
      expect(high()).toBeLessThan(up * 0.55);
    });
  }
  /** Something of the model must lie inside each weak-spot sphere, or shots at what you see would miss. */
  const WEAK: [EnemyType, string, [number, number, number], number][] = [
    ['stalker', 'head', [0, 0.55, -0.65], 0.2], ['spitter', 'sac', [0, 0.6, -0.75], 0.3], ['alpha', 'head', [0, 1.7, -2.0], 0.55],
    ['alpha', 'flank', [0.85, 1.2, -0.55], 0.45], ['foreman', 'left heat sink', [-0.95, 2.55, 0.1], 0.38], ['foreman', 'right heat sink', [0.95, 2.55, 0.1], 0.38],
  ];
  for (const [type, part, at, r] of WEAK)
    it(type + ': the ' + part + ' is drawn where it can be hit', () => {
      const v = buildEnemyVisual(type);
      settle(v, {});
      const c = new THREE.Vector3(...at);
      expect(posed(v, 1).filter((p) => p.distanceTo(c) < r).length).toBeGreaterThan(40);
    });
});

describe('hazards', () => {
  it('the ammunition box sits on the ground', () => {
    const g = ammoCrate();
    g.computeBoundingBox();
    expect(Math.abs(g.boundingBox!.min.y)).toBeLessThan(0.01);
    expect(g.boundingBox!.max.y).toBeLessThan(0.4);
  });
  it('a lob starts at the mouth, ends at the target and arcs between', () => {
    const l = { from: new THREE.Vector3(0, 1, 0), to: new THREE.Vector3(10, 0, 0), t: 0, dur: 1, pos: new THREE.Vector3() };
    expect(lobAt(l, 0, new THREE.Vector3()).distanceTo(l.from)).toBeLessThan(1e-6);
    expect(lobAt(l, 1, new THREE.Vector3()).distanceTo(l.to)).toBeLessThan(1e-6);
    expect(lobAt(l, 0.5, new THREE.Vector3()).y).toBeGreaterThan(3);
  });
});
