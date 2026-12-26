import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TREE } from '../../src/data/flora';
import { QUALITY } from '../../src/data/quality';
import { SURF } from '../../src/data/surfaces';
import { active } from '../../src/core/quality';
import { treeGeometry } from '../../src/world/flora/plants';

const CELL = 0.1, SPAN = 9, N = Math.round((SPAN * 2) / CELL), NEAR = 0.6;
const cell = (v: number): number => Math.floor((v + SPAN) / CELL);

/**
 * Looking straight up into a tree: the share of its canopy through which the sky shows. The canopy's outline is taken as
 * everything within arm's reach (NEAR) of one of its leaves; a spot in it is closed if a leaf lies over it.
 */
function skyShare(g: THREE.BufferGeometry): number {
  const p = g.attributes.position as THREE.BufferAttribute, surf = g.attributes.aSurf as THREE.BufferAttribute, idx = g.index!;
  const leaf = (i: number): boolean => Math.round(surf.getX(i)) === SURF.leaf && p.getY(i) > TREE.height * 0.45;
  const within = new Uint8Array(N * N), closed = new Uint8Array(N * N), reach = Math.ceil(NEAR / CELL);
  for (let i = 0; i < p.count; i++) {
    if (!leaf(i)) continue;
    const cx = cell(p.getX(i)), cz = cell(p.getZ(i));
    for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) if (dx * dx + dz * dz <= reach * reach) within[(cz + dz) * N + cx + dx] = 1;
  }
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    if (!leaf(a) || !leaf(b) || !leaf(c)) continue;
    const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    for (let z = cell(Math.min(az, bz, cz)); z <= cell(Math.max(az, bz, cz)); z++)
      for (let x = cell(Math.min(ax, bx, cx)); x <= cell(Math.max(ax, bx, cx)); x++) {
        const px = (x + 0.5) * CELL - SPAN, pz = (z + 0.5) * CELL - SPAN, u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d, v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
        if (u >= 0 && v >= 0 && u + v <= 1) closed[z * N + x] = 1;
      }
  }
  let all = 0, open = 0;
  for (let i = 0; i < N * N; i++) if (within[i]) {
    all++;
    if (!closed[i]) open++;
  }
  return open / all;
}

const tris = (g: THREE.BufferGeometry): number => g.index!.count / 3;
const tree = (level: number, seed = 11): THREE.BufferGeometry => treeGeometry({ seed, bark: 0x786458, canopy: 0xff8a70 }, level);

describe('tree canopies', () => {
  afterEach(() => void (active.q = QUALITY.medium));

  it('let little sky through from below, near and far, on every quality level', () => {
    for (const q of ['low', 'medium', 'high'] as const) {
      active.q = QUALITY[q];
      // Measured 0.34 to 0.37, most of it the rim of the outline, which nothing can close; 0.53 to 0.58 with the small leaves alone.
      for (const seed of [3, 11, 24]) for (const level of [0, 1, 2]) expect(skyShare(tree(level, seed)), `${q} seed ${seed} mesh ${level}`).toBeLessThan(0.42);
    }
  });

  it('are closed by a few large leaves, not by many more small ones', () => {
    const I = TREE.inner;
    for (const [count, length, leaves, small] of [[I.count, I.length, TREE.leaves, TREE.leafLength], [I.lowCount, I.lowLength, TREE.lowLeaves, TREE.lowLeafLength]] as const)
      for (const l of [0, 1, 2]) {
        // Fewer than half as many as the small leaves, each much longer.
        expect(count[l]).toBeLessThan(leaves[l] * 0.45);
        expect(length[l]).toBeGreaterThan(small[l] * 1.7);
        if (l > 0) {
          expect(count[l]).toBeLessThan(count[l - 1]);
          expect(length[l]).toBeGreaterThan(length[l - 1]);
        }
      }
    for (let l = 0; l < 3; l++) expect(I.lowCount[l]).toBeLessThan(I.count[l]);
    expect(I.low).toBeLessThan(0);
    expect(I.high).toBeLessThan(1);
    expect(I.reach).toBeLessThan(1);
  });

  it('stay inside their budget of triangles', () => {
    const medium = [0, 1, 2].map((l) => tris(tree(l)));
    active.q = QUALITY.low;
    const low = [0, 1, 2].map((l) => tris(tree(l)));
    expect(medium[0]).toBeLessThan(6500);
    expect(medium[1]).toBeLessThan(1900);
    expect(medium[2]).toBeLessThan(620);
    expect(low[0]).toBeLessThan(4200);
    expect(low[1]).toBeLessThan(1120);
    expect(low[2]).toBeLessThan(420);
  });

  it('keep every leaf within the tree: none stands out past the pads or drops to the ground', () => {
    for (const level of [0, 1, 2]) {
      const g = tree(level), p = g.attributes.position as THREE.BufferAttribute, surf = g.attributes.aSurf as THREE.BufferAttribute;
      let out = 0, low = Infinity, high = -Infinity;
      for (let i = 0; i < p.count; i++) {
        if (Math.round(surf.getX(i)) !== SURF.leaf) continue;
        out = Math.max(out, Math.hypot(p.getX(i), p.getZ(i)));
        low = Math.min(low, p.getY(i));
        high = Math.max(high, p.getY(i));
      }
      expect(out).toBeLessThan(8.5);
      // The lowest leaves are those on the hanging strands of the finest mesh.
      expect(low).toBeGreaterThan(TREE.height * (level === 0 ? 0.3 : 0.5));
      expect(high).toBeLessThan(TREE.height * 1.25);
    }
  });
});
