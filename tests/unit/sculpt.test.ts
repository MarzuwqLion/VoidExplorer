import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Sculptor, boneWeights, evaluate, type Field } from '../../src/world/sculpt/sdf';
import { enclosed, sculptMesh, type SculptMesh } from '../../src/world/sculpt/mesher';

const rig = (): Sculptor => new Sculptor([new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0.5, 0)], new Map([['a', 0], ['b', 1]]), 0.05);

/** Every edge shared by exactly two triangles, in opposite directions. */
function closed(m: SculptMesh): boolean {
  const edges = new Map<string, number>();
  for (let i = 0; i < m.idx.length; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = m.idx[i + e], b = m.idx[i + ((e + 1) % 3)];
      edges.set(a + '>' + b, (edges.get(a + '>' + b) ?? 0) + 1);
    }
  return [...edges].every(([k, n]) => n === 1 && edges.get(k.split('>').reverse().join('>')) === 1);
}
function volume(m: SculptMesh): number {
  let v = 0;
  const p = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(m.pos, m.idx[i] * 3);
  for (let i = 0; i < m.idx.length; i += 3) v += p(i).dot(p(i + 1).cross(p(i + 2))) / 6;
  return v;
}

describe('sculpting', () => {
  it('meshes a ball: closed, facing outward, the right size, with vertices on the surface', () => {
    const f: Field = { solids: rig().ell('a', [0.1, 0.2, 0.3], [0.2, 0.2, 0.2]).solids };
    const m = sculptMesh(f, 0.02);
    expect(closed(m)).toBe(true);
    expect(volume(m)).toBeGreaterThan(0.95 * (4 / 3) * Math.PI * 0.008);
    expect(volume(m)).toBeLessThan(1.02 * (4 / 3) * Math.PI * 0.008);
    const c = new THREE.Vector3(0.1, 0.2, 0.3), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < m.pos.length; i += 3) {
      v.fromArray(m.pos, i).sub(c);
      expect(Math.abs(v.length() - 0.2)).toBeLessThan(0.0015);
      expect(n.fromArray(m.nor, i).dot(v.normalize())).toBeGreaterThan(0.99);
    }
  });
  it('melts limbs into one closed surface, and skipping empty blocks loses nothing', () => {
    const s = rig().cone('a', [0, 0, 0], [0, 0.5, 0], 0.09, 0.07).cone('b', [0, 0, 0], [0.3, 0.3, 0], 0.07, 0.04).box('b', [0.35, 0.35, 0], [0.09, 0.05, 0.06], 0.02);
    const m = sculptMesh({ solids: s.solids }, 0.015);
    expect(closed(m)).toBe(true);
    // One connected piece.
    const parent = Array.from({ length: m.pos.length / 3 }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < m.idx.length; i += 3) {
      parent[find(m.idx[i])] = find(m.idx[i + 1]);
      parent[find(m.idx[i + 1])] = find(m.idx[i + 2]);
    }
    expect(new Set(parent.map((_, i) => find(i))).size).toBe(1);
  });
  it('carves, and hugs another shape as a shell', () => {
    const body: Field = { solids: rig().ell('a', [0, 0, 0], [0.2, 0.3, 0.2]).solids };
    const plate: Field = { solids: rig().box('a', [0, 0, -0.2], [0.1, 0.1, 0.1], 0.01).solids, over: { field: body, offset: 0.02, edge: 0.004 } };
    expect(evaluate(plate, 0, 0, -0.21)).toBeLessThan(0);
    expect(evaluate(plate, 0, 0, -0.235)).toBeGreaterThan(0);
    expect(evaluate(plate, 0, 0.2, -0.2)).toBeGreaterThan(0);
    const holed: Field = { solids: rig().ell('a', [0, 0, 0], [0.2, 0.2, 0.2]).ell('a', [0, 0, -0.2], [0.05, 0.05, 0.05], { cut: true, k: 0.01 }).solids };
    expect(evaluate(holed, 0, 0, -0.18)).toBeGreaterThan(0);
    expect(closed(sculptMesh(plate, 0.01))).toBe(true);
  });
  it('splits bone weights near a joint and keeps them pure away from it', () => {
    const f: Field = { solids: rig().cone('a', [0, 0, 0], [0, 0.5, 0], 0.08, 0.07).cone('b', [0, 0, 0], [0, 0.5, 0], 0.07, 0.05).solids };
    const at = (y: number): Map<number, number> => {
      const [i, w] = boneWeights(f, 0.07, y, 0, 0.02);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
      return new Map(i.map((b, k) => [b, w[k]] as [number, number]).filter((e) => e[1] > 0));
    };
    expect(at(0.1).get(0)).toBeCloseTo(1, 2);
    expect(at(0.9).get(1)).toBeCloseTo(1, 2);
    const mid = at(0.5);
    expect(Math.min(mid.get(0)!, mid.get(1)!)).toBeGreaterThan(0.3);
  });
});

describe('crease shading', () => {
  it('leaves open curves clean, darkens where two solids meet, and reaches the mesh', () => {
    const s = new Sculptor([new THREE.Matrix4()], new Map([['b', 0]]), 0.006);
    s.ell('b', [-0.06, 0, 0], [0.08, 0.08, 0.08]).ell('b', [0.06, 0, 0], [0.08, 0.08, 0.08]);
    const f = { solids: s.solids };
    expect(enclosed(f, 0.14, 0, 0, [1, 0, 0])).toBeLessThan(0.02);
    expect(enclosed(f, 0, 0.055, 0, [0, 1, 0])).toBeGreaterThan(0.12);
    const m = sculptMesh(f, 0.01);
    expect(m.shut.length).toBe(m.pos.length / 3);
    expect(Math.max(...m.shut)).toBeGreaterThan(0.12);
    expect(Math.min(...m.shut)).toBe(0);
  });
});
