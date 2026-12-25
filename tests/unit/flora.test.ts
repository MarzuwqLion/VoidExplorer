import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COVER, LOD, ROCK, TREE } from '../../src/data/flora';
import { active } from '../../src/core/quality';
import { QUALITY } from '../../src/data/quality';
import { rockGeometry } from '../../src/world/flora/rocks';
import { fernGeometry, flowerGeometry, lanternGeometry, meadowTuft, shrubGeometry, treeGeometry } from '../../src/world/flora/plants';
import { buildGroundMap, growAt } from '../../src/world/flora/groundMap';
import { LodField } from '../../src/world/flora/lodField';
import { buildModel, MODEL_NAMES } from '../../src/world/models/registry';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';
import { bridgePrims } from '../../src/world/bridgeLayout';
import { buildLevelView } from '../../src/world/levelView';
import type { Prim } from '../../src/world/level';
import { buildTerrainMesh } from '../../src/world/terrain';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.attributes.position.count) / 3;
const box = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
const clean = (g: THREE.BufferGeometry): boolean => Object.values(g.attributes).every((a) => (a.array as Float32Array).every((v) => Number.isFinite(v)));

describe('plants and rocks', () => {
  it('trees fill their height and every simpler mesh is much lighter', () => {
    for (const canopy of [0xff8a70, null]) {
      const g = [0, 1, 2].map((l) => treeGeometry({ seed: 11, bark: 0x786458, canopy }, l));
      for (const t of g) {
        expect(clean(t)).toBe(true);
        expect(box(t).max.y).toBeGreaterThan(TREE.height * 0.75);
        expect(box(t).max.y).toBeLessThan(TREE.height * 1.25);
      }
      expect(tris(g[0])).toBeLessThan(6500);
      if (canopy) expect(tris(g[1])).toBeLessThan(tris(g[0]) * 0.4);
      expect(tris(g[2])).toBeLessThan(tris(g[1]) * 0.5);
    }
  });
  it('boulders stay inside the box they collide as, with their widest part near the soil', () => {
    for (let seed = 1; seed < 9; seed++)
      for (const d of ROCK.detail) {
        const g = rockGeometry(seed, d, { color: ROCK.moss }), b = box(g);
        expect(clean(g)).toBe(true);
        expect(b.max.y).toBeCloseTo(1, 1);
        expect(b.min.y).toBeLessThan(-0.3);
        expect(b.max.x - b.min.x).toBeCloseTo(1, 5);
        expect(b.max.z - b.min.z).toBeCloseTo(1, 5);
      }
  });
  it('small plants are light enough to draw by the thousand', () => {
    expect(tris(meadowTuft(false))).toBeLessThanOrEqual(30);
    expect(tris(meadowTuft(true))).toBeLessThanOrEqual(15);
    expect(tris(flowerGeometry(1, COVER.amara.flowers.colors))).toBeLessThan(120);
    for (const g of [fernGeometry(2, 0x2f9a78), shrubGeometry(1, 0x2c8f74), lanternGeometry(1, 0x5cf2d0)]) {
      expect(clean(g)).toBe(true);
      expect(tris(g)).toBeLessThan(1600);
      expect(box(g).max.y).toBeLessThan(1.5);
    }
  });
  it('grass budget: phones draw a small fraction of what gaming machines do', () => {
    expect(QUALITY.low.grass * tris(meadowTuft(true))).toBeLessThan(90000);
    expect(QUALITY.medium.grass * tris(meadowTuft(false))).toBeLessThan(600000);
    expect(QUALITY.high.grass * tris(meadowTuft(false))).toBeLessThan(1200000);
  });
});

describe('buildings and props', () => {
  const levels = [amaraLevel(), korrLevel(), { prims: bridgePrims() }], used = new Map<string, { w: number; h: number; d: number; color: number }>();
  for (const l of levels) for (const p of l.prims) {
    if ((p.kind !== 'box' && p.kind !== 'cyl') || !p.model) continue;
    const s = p.kind === 'box' ? p : { w: p.r * 2, h: p.h, d: p.r * 2, color: p.color }, size = (b: { w: number; d: number }): number => b.w * b.d;
    if (!used.has(p.model) || size(s) > size(used.get(p.model)!)) used.set(p.model, { w: s.w, h: s.h, d: s.d, color: s.color });
  }
  it('every model is used somewhere and every level asks only for models that exist', () => {
    expect([...used.keys()].filter((m) => m !== 'lantern').sort()).toEqual(MODEL_NAMES.filter((m) => m !== 'seat').sort());
  });
  it('every model fills its collision box and does not stick far out of it', () => {
    /** Thin posts and trims, and things that are not solid. */
    const loose = ['beacon', 'flood', 'mast', 'post', 'rib', 'tarp', 'snowcap'];
    for (const [name, s] of used) {
      if (name === 'lantern') continue;
      const g = buildModel(name, s), b = box(g);
      expect(clean(g), name).toBe(true);
      expect(tris(g), name).toBeLessThan(name === 'housing' ? 34000 : 12000);
      if (loose.includes(name)) continue;
      expect(b.max.x - b.min.x, name + ' width').toBeGreaterThan(s.w * 0.9);
      expect(b.max.z - b.min.z, name + ' depth').toBeGreaterThan(s.d * 0.7);
      // Hoses and steps may lie on the ground, but nothing at body height pokes into walking space.
      const p = g.attributes.position;
      let out = 0;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.35 && p.getY(i) < 2) out = Math.max(out, Math.abs(p.getX(i)) - s.w / 2, Math.abs(p.getZ(i)) - s.d / 2);
      expect(out, name + ' sticks out').toBeLessThan(0.25);
    }
  });
  it('props cost phones far fewer triangles', () => {
    const cost = (q: 'low' | 'high'): number => {
      active.q = QUALITY[q];
      return [...used].filter(([n]) => n !== 'lantern').reduce((t, [n, s]) => t + tris(buildModel(n, s)), 0);
    };
    const low = cost('low'), high = cost('high');
    active.q = QUALITY.medium;
    expect(low).toBeLessThan(high * 0.45);
  });
  it('draws every solid model where it collides, even when two share a size', () => {
    const prims: Prim[] = [{ kind: 'box', x: 5, z: 0, y: 0, w: 4, h: 3, d: 0.6, color: 0x808080, model: 'wall' }, { kind: 'box', x: 20, z: 8, y: 0, w: 4, h: 3, d: 0.6, color: 0x808080, model: 'wall' }];
    const all = new THREE.Box3().setFromObject(buildLevelView(prims).group);
    expect(all.min.x).toBeCloseTo(3, 0);
    expect(all.max.x).toBeCloseTo(22, 0);
    expect(all.max.z).toBeCloseTo(8.3, 0);
  });
  it('rejects a model name that does not exist', () => {
    expect(() => buildModel('nope', { w: 1, h: 1, d: 1, color: 0 })).toThrow(/Unknown model/);
  });
});

describe('ground cover', () => {
  it('grows on the meadow, not on paths, cliffs or under props', () => {
    const level = amaraLevel(), prims = level.prims;
    for (const p of prims) if (p.kind !== 'ramp') p.y ??= level.terrain.height(p.x, p.z);
    const mesh = buildTerrainMesh({ ...level.terrain, skirt: undefined }).children[0] as THREE.Mesh, map = buildGroundMap(level.terrain, mesh.geometry, prims, COVER.slope);
    let grown = 0;
    for (let x = -80; x < 40; x += 4) for (let z = 40; z < 84; z += 4) if (growAt(map, x, z) > 0.5) grown++;
    expect(grown).toBeGreaterThan(150);
    for (const p of prims) {
      if (p.kind !== 'box' || p.model !== 'habitat') continue;
      expect(growAt(map, p.x, p.z)).toBe(0);
    }
    expect(growAt(map, 500, 500)).toBe(0);
  });
});

describe('detail levels', () => {
  const field = (): { f: LodField; cam: THREE.PerspectiveCamera } => {
    const g = [new THREE.BoxGeometry(), new THREE.BoxGeometry(), new THREE.BoxGeometry()];
    const items = [5, 30, 90, 500].map((d) => ({ m: new THREE.Matrix4().makeTranslation(0, 0, -d), r: 1, y: 0 }));
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000);
    cam.updateMatrixWorld();
    return { f: new LodField(g, new THREE.MeshBasicMaterial(), items, [10, 60], 200), cam };
  };
  const counts = (f: LodField): number[] => f.group.children.map((m) => (m as THREE.InstancedMesh).count);
  it('uses the mesh for each distance and draws nothing past the view limit', () => {
    const { f, cam } = field();
    f.update(cam);
    expect(counts(f)).toEqual([1, 1, 1]);
  });
  it('drops what is behind the camera unless it can throw a shadow into view', () => {
    const { f, cam } = field();
    cam.rotation.y = Math.PI;
    cam.updateMatrixWorld();
    f.update(cam);
    const near = [5, 30, 90].filter((d) => d <= active.q.shadowRange + 1).length;
    expect(counts(f).reduce((a, b) => a + b)).toBe(near);
  });
  it('has distances that grow with the mesh index on every quality level', () => {
    for (const l of Object.values(LOD)) for (const d of [l.tree, l.rock]) expect([...d].sort((a, b) => a - b)).toEqual([...d]);
  });
});
