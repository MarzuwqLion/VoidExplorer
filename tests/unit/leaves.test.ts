import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LEAF_FALL as F, TREE, WIND } from '../../src/data/flora';
import { QUALITY } from '../../src/data/quality';
import { SURF } from '../../src/data/surfaces';
import { active } from '../../src/core/quality';
import { canopyPoints, LeafFall, LeafState, looseLeaf, type Shedding } from '../../src/world/flora/leafFall';
import { WIND_GLSL } from '../../src/world/flora/leafMaterial';
import { treeGeometry } from '../../src/world/flora/plants';
import type { GroundMap } from '../../src/world/flora/groundMap';
import { buildLevelView } from '../../src/world/levelView';
import type { Prim } from '../../src/world/level';
import type { PhysicsWorld } from '../../src/world/physics';
import { gustAt, swayTime, WIND_DIR } from '../../src/world/sway';

/** Flat soil at height 0 with a slab 1 m high over x from 3 to 5, and grass everywhere at the given strength. */
const world = (grow = 0) => {
  const rays = { n: 0 };
  const physics = {
    ray: (o: { x: number; y: number; z: number }, _d: unknown, max: number) => {
      rays.n++;
      const top = o.x > 3 && o.x < 5 ? 1 : 0, toi = o.y - top;
      return toi < 0 || toi > max ? null : { toi, point: { x: o.x, y: top, z: o.z }, normal: { x: 0, y: 1, z: 0 }, tag: { kind: top ? 'static' : 'terrain' } };
    },
  } as unknown as PhysicsWorld;
  const map = { grow: { image: { data: new Uint8Array(400 * 400).fill(Math.round(grow * 255)), width: 400 } }, min: -100, size: 200, n: 201 } as unknown as GroundMap;
  return { physics, map, rays };
};
const tree = (x: number, z: number): Shedding => ({ m: new THREE.Matrix4().makeTranslation(x, 0, z), points: new Float32Array([0, 7, 0, 1.5, 6, 1, -1.2, 8, -0.6]), color: new THREE.Color(0xd86a50), x, z });
const feet = new THREE.Vector3();
/** Run the wind clock on, calling update the way the scene does once a frame. */
const run = (l: LeafFall, seconds: number, at = feet, step = 1 / 30) => {
  for (let t = 0; t < seconds; t += step) {
    swayTime.value += step;
    l.update(at);
  }
};
const count = (l: LeafFall, state: number) => l.leaves.filter((x) => x.state === state).length;

describe('leaves that fall from the trees', () => {
  afterEach(() => {
    active.q = QUALITY.medium;
    swayTime.value = 0;
  });

  it('a loose leaf is pointed at both ends, folded along its rib and no longer than a unit plus its stalk', () => {
    const g = looseLeaf(), p = g.getAttribute('position'), S = F.shape;
    expect(g.index!.count / 3).toBe(S.rows * 4 + 1);
    const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
    expect(box.min.z).toBeCloseTo(-0.5 - S.stalk, 5);
    expect(box.max.z).toBeCloseTo(0.5, 5);
    // Rows of three points: edge, rib, edge. The ends are narrow and the middle is as wide as the data says.
    const half = (row: number) => p.getX(row * 3 + 2);
    expect(half(0)).toBeLessThan(S.width * 0.15);
    expect(half(S.rows)).toBeLessThan(0.01);
    expect(Math.max(...Array.from({ length: S.rows + 1 }, (_, i) => half(i)))).toBeCloseTo(S.width / 2, 1);
    for (let i = 1; i < S.rows; i++) expect(p.getY(i * 3)).toBeGreaterThan(p.getY(i * 3 + 1));
    const s = g.getAttribute('aSurf');
    for (let i = 0; i < s.count; i++) expect(s.getX(i)).toBe(SURF.leaf);
  });

  it('leaves come loose from where the leaves of the tree are, and a bare tree sheds none', () => {
    const pts = canopyPoints(treeGeometry({ seed: 11, bark: 0x6a4030, canopy: 0xd86a50 }, 2));
    expect(pts.length / 3).toBeGreaterThan(20);
    expect(pts.length / 3).toBeLessThanOrEqual(40);
    for (let i = 0; i < pts.length; i += 3) {
      expect(pts[i + 1]).toBeGreaterThan(TREE.height * 0.45);
      expect(pts[i + 1]).toBeLessThan(TREE.height * 1.25);
      expect(Math.hypot(pts[i], pts[i + 2])).toBeLessThan(TREE.height * 0.75);
    }
    expect(canopyPoints(treeGeometry({ seed: 11, bark: 0x6a4030, canopy: null }, 2)).length).toBe(0);
    const prims = [
      { kind: 'tree', x: 4, z: 2, h: 9, r: 0.5, seed: 11, color: 0x6a4030, canopy: 0xd86a50, style: 'fan' },
      { kind: 'tree', x: -6, z: 3, h: 8, r: 0.5, seed: 11, color: 0x6a4030, canopy: 0xd86a50, style: 'dead' },
    ] as Prim[];
    const shed = buildLevelView(prims).shedding;
    expect(shed.map((t) => [t.x, t.z])).toEqual([[4, 2]]);
    // The points are in the tree's own space; its matrix puts them over the place it stands.
    const top = new THREE.Vector3(shed[0].points[0], shed[0].points[1], shed[0].points[2]).applyMatrix4(shed[0].m);
    expect(Math.hypot(top.x - 4, top.z - 2)).toBeLessThan(9 * 0.75);
    expect(top.y).toBeGreaterThan(9 * 0.4);
  });

  it('they sink, slide on the wind, land on what is under them and lie there for a while', () => {
    const w = world(), l = new LeafFall([tree(0, 0), tree(4, 1)], w.physics, w.map, 80);
    expect(l.shown).toBe(0);
    run(l, 30);
    const falling = l.leaves.filter((x) => x.state === LeafState.Falling), lying = l.leaves.filter((x) => x.state === LeafState.Lying);
    expect(falling.length).toBeGreaterThan(8);
    expect(lying.length).toBeGreaterThan(8);
    expect(l.shown).toBeLessThanOrEqual(2 * F.perTree);
    for (const x of lying) {
      // On the soil, or on the slab that stands on it.
      expect(x.y).toBeCloseTo(x.x > 3 && x.x < 5 ? 1.012 : 0.012, 3);
      expect(Math.abs(x.roll)).toBeLessThan(0.2);
    }
    expect(lying.some((x) => x.y > 1)).toBe(true);
    for (const x of falling) expect(x.y).toBeGreaterThan(-0.2);
    // The wind has carried them: on average they lie downwind of the trees they left.
    const mean = lying.reduce((s, x) => s + (x.x - 2) * WIND_DIR.x + (x.z - 0.5) * WIND_DIR.z, 0) / lying.length;
    expect(mean).toBeGreaterThan(1);
    // A falling leaf looks for the ground a few times a second, not every frame.
    expect(w.rays.n).toBeLessThan(30 * 80 / F.probe);
    // Every leaf that is out is drawn at its size, and the rest are drawn at none.
    const m = new THREE.Matrix4(), s = new THREE.Vector3();
    l.leaves.forEach((x, i) => {
      l.mesh.getMatrixAt(i, m);
      s.setFromMatrixScale(m);
      if (x.state === LeafState.Waiting) expect(s.x).toBe(0);
      else if (x.state === LeafState.Lying) expect(s.x).toBeCloseTo(x.size, 5);
      if (x.state !== LeafState.Waiting) expect(x.size).toBeGreaterThanOrEqual(F.size[0]);
    });
  });

  it('grass holds a leaf up and askew', () => {
    const w = world(1), l = new LeafFall([tree(0, 0)], w.physics, w.map, 28);
    run(l, 30);
    const lying = l.leaves.filter((x) => x.state === LeafState.Lying && !(x.x > 3 && x.x < 5));
    expect(lying.length).toBeGreaterThan(4);
    for (const x of lying) {
      expect(x.y).toBeGreaterThan(0.05);
      expect(x.y).toBeLessThan(0.35);
    }
    expect(Math.max(...lying.map((x) => Math.abs(x.roll)))).toBeGreaterThan(0.25);
  });

  it('nothing falls where no tree is near, and a lone tree sheds only its share', () => {
    const w = world(), far = new LeafFall([tree(60, 0)], w.physics, w.map, 80);
    run(far, 20);
    expect(far.shown).toBe(0);
    expect(w.rays.n).toBe(0);
    const one = new LeafFall([tree(5, 0), tree(60, 0)], w.physics, w.map, 80);
    run(one, 25);
    expect(one.shown).toBeGreaterThan(10);
    expect(one.shown).toBeLessThanOrEqual(F.perTree);
    expect(F.reach).toBeLessThan(60);
  });

  it('a blast throws the leaves near it and shakes more out of the trees', () => {
    const w = world(), l = new LeafFall([tree(0, 0), tree(4, 1)], w.physics, w.map, 120);
    run(l, 30);
    // The blast goes off where most of them lie, a little downwind of the trees.
    const all = l.leaves.filter((x) => x.state === LeafState.Lying), bx = all.reduce((s, x) => s + x.x, 0) / all.length, bz = all.reduce((s, x) => s + x.z, 0) / all.length;
    const lying = all.filter((x) => Math.hypot(x.x - bx, x.z - bz) < F.shakeWithin * 0.5), waiting = count(l, LeafState.Waiting);
    expect(lying.length).toBeGreaterThan(5);
    expect(Math.hypot(bx, bz)).toBeLessThan(F.shakeWithin);
    l.stir(bx, 0, bz);
    for (const x of lying) {
      expect(x.state).toBe(LeafState.Falling);
      expect(x.vy).toBeGreaterThan(0);
      expect(x.vx * (x.x - bx) + x.vz * (x.z - bz)).toBeGreaterThanOrEqual(0);
    }
    expect(waiting - count(l, LeafState.Waiting)).toBe(Math.min(waiting, F.shake));
    run(l, 0.4);
    expect(lying.some((x) => x.y > 0.5)).toBe(true);
    // They come down again.
    run(l, 6);
    expect(lying.filter((x) => x.state !== LeafState.Falling || x.y < 2).length).toBe(lying.length);
    // Far from any tree a blast shakes nothing loose.
    const bare = new LeafFall([tree(0, 0)], w.physics, w.map, 40), before = count(bare, LeafState.Waiting);
    bare.stir(50, 0, 50);
    expect(count(bare, LeafState.Waiting)).toBe(before);
  });

  it('running through lying leaves kicks them up, and walking does not', () => {
    for (const [speed, kicked] of [[5, true], [1, false]] as const) {
      const w = world(), l = new LeafFall([tree(0, 0)], w.physics, w.map, 28);
      run(l, 30);
      const leaf = l.leaves.find((x) => x.state === LeafState.Lying && x.t > 3 && !(x.x > 2.5 && x.x < 5.5))!;
      expect(leaf).toBeDefined();
      const at = new THREE.Vector3(leaf.x - 2, leaf.y, leaf.z);
      l.update(at);
      for (let i = 0; i < Math.round(2 / speed * 30); i++) {
        swayTime.value += 1 / 30;
        at.x += speed / 30;
        l.update(at);
      }
      expect(leaf.state === LeafState.Falling && leaf.fly !== 0).toBe(kicked);
    }
    expect(F.kickSpeed).toBeGreaterThan(1.5);
  });

  it('the wind that carries them is the wind that leans the grass', () => {
    for (let i = 0; i < 200; i++) {
      const g = gustAt(i * 3.7 - 300, i * 5.1 - 400, i * 0.83);
      expect(g).toBeGreaterThanOrEqual(0.1 - 1e-9);
      expect(g).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(Math.hypot(WIND_DIR.x, WIND_DIR.z)).toBeCloseTo(1, 9);
    // The shader leans grass by (lean, lean * 0.55) and uses the same gust size and speed.
    expect(WIND_DIR.z / WIND_DIR.x).toBeCloseTo(0.55, 9);
    expect(WIND_GLSL).toContain(`${(WIND.lean * 0.55).toFixed(4)} * (g - q * 0.5)`);
    expect(WIND_GLSL).toContain(`vec2(${WIND.gust.toFixed(4)}, ${(WIND.gust * 0.7).toFixed(4)})) * 6.2832 - uWindT * ${WIND.speed.toFixed(4)}`);
    expect(WIND_GLSL).toContain('g = 0.55 + 0.45 * g * sin(p.y * ' + (WIND.gust * 2.3).toFixed(4) + ' + uWindT * 0.31)');
  });

  it('every quality level has leaves, fewer on a phone, in one draw call that throws no shadow', () => {
    expect(QUALITY.low.leaves).toBeGreaterThanOrEqual(60);
    expect(QUALITY.low.leaves).toBeLessThan(QUALITY.medium.leaves);
    expect(QUALITY.medium.leaves).toBeLessThan(QUALITY.high.leaves);
    const w = world(), l = new LeafFall([tree(0, 0)], w.physics, w.map, QUALITY.low.leaves);
    expect(l.mesh.count).toBe(QUALITY.low.leaves);
    expect(l.mesh.castShadow).toBe(false);
    expect(l.mesh.receiveShadow).toBe(true);
    // Leaves are the size of the ones on the tree.
    expect(F.size[0]).toBeGreaterThan(TREE.leafLength[0] * 0.6);
    expect(F.size[1]).toBeLessThan(TREE.leafLength[0] * 1.25);
  });
});
