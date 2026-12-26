import * as THREE from 'three';
import { COVER, LOD, UNDERGROWTH, VINE } from '../../data/flora';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { XZ } from '../../data/layouts';
import type { VineSpot } from '../cliffs';
import type { Prim, TreePrim } from '../level';
import { floraMaterial } from './leafMaterial';
import { GroundCover } from './groundCover';
import { growAt, type GroundMap } from './groundMap';
import { LeafFall, type Shedding } from './leafFall';
import { LodField, type LodItem } from './lodField';
import type { PhysicsWorld } from '../physics';
import { fernGeometry, flowerGeometry, meadowTuft, shrubGeometry, vineGeometry } from './plants';

/** Everything small that grows: grass, flowers and ferns around the camera, bushes under the trees, and vines on the cliffs. */
export class Meadow {
  readonly group = new THREE.Group();
  private covers: GroundCover[] = [];
  private bushes: LodField[] = [];
  /** Leaves falling from the trees, where there are trees in leaf. */
  leaves: LeafFall | null = null;

  constructor(private map: GroundMap, height: (x: number, z: number) => number, prims: Prim[], avoid: XZ[], hung: VineSpot[]) {
    const q = active.q, C = COVER.amara, low = q.id === 'low';
    const add = (geo: THREE.BufferGeometry, o: { share: number; size: [number, number]; sway: number; clear: number }, seed: number, blades = false): void => {
      const c = new GroundCover(geo, map, { count: Math.round(q.grass * o.share), range: q.grassRange * (blades ? 1 : 1.2), size: o.size, sway: o.sway, clear: o.clear, seed, blades });
      this.covers.push(c);
      this.group.add(c.mesh);
    };
    add(meadowTuft(low), C.grass, 11, true);
    add(flowerGeometry(1, C.flowers.colors, low ? 4 : 6), C.flowers, 12);
    add(fernGeometry(2, C.ferns.color, low ? 5 : 8, low ? 4 : 7), C.ferns, 13);

    // Bushes gather at the feet of trees, clear of paths, props and anything the player has to reach.
    const r = new Rng(909), U = UNDERGROWTH, items = U.colors.map(() => [] as LodItem[]);
    for (const t of prims.filter((p): p is TreePrim => p.kind === 'tree' && p.style !== 'dead')) {
      for (let n = U.perTree * q.density + r.next(); n >= 1; n--) {
        const a = r.range(0, Math.PI * 2), d = r.range(...U.ring), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, h = r.range(...U.height), kind = Math.floor(r.next() ** 1.4 * U.colors.length);
        if (growAt(map, x, z) < 0.45 || avoid.some((p) => Math.hypot(p.x - x, p.z - z) < U.keep)) continue;
        items[kind].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.05, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(h * 1.15, h, h * 1.15)), r: h * 1.3, y: h / 2 });
      }
    }
    const mat = floraMaterial(0.5), L = LOD[q.id];
    items.forEach((list, i) => {
      if (!list.length) return;
      const f = new LodField([shrubGeometry(i, U.colors[i], low ? 130 : 260), shrubGeometry(i, U.colors[i], low ? 60 : 90)], mat, list, [L.plant[0] * 0.5], L.view * 0.6);
      this.bushes.push(f);
      this.group.add(f.group);
    });
    // Vines down the cliffs: one mesh per length, tinted per curtain. Their leaves are smaller than a point of the shadow map, so
    // shadows of them came out as rows of dots across the rock: they throw none.
    const vines = floraMaterial(VINE.sway), base = new THREE.Color(VINE.colors[0]), tints = VINE.colors.map((c) => new THREE.Color(c)).map((c) => c.setRGB(c.r / base.r, c.g / base.g, c.b / base.b));
    VINE.lengths.forEach((len, size) => {
      const list = hung.filter((v) => v.size === size).map((v, i): LodItem => ({ m: v.m, r: len * 0.75 + 0.8, y: -len / 2, tint: tints[i % tints.length] }));
      if (!list.length) return;
      const f = new LodField([vineGeometry(size, VINE.colors[0], low), vineGeometry(size, VINE.colors[0], true)], vines, list, [L.plant[0] * 0.6], L.view * VINE.view, false);
      this.bushes.push(f);
      this.group.add(f.group);
    });
  }

  /** Let these trees drop their leaves. */
  shed(trees: Shedding[], physics: PhysicsWorld): void {
    if (!trees.length) return;
    this.leaves = new LeafFall(trees, physics, this.map, active.q.leaves);
    this.group.add(this.leaves.mesh);
  }

  update(cam: THREE.PerspectiveCamera, feet: THREE.Vector3): void {
    this.leaves?.update(feet);
    for (const c of this.covers) c.update(cam, feet);
    for (const b of this.bushes) b.update(cam);
  }
}
