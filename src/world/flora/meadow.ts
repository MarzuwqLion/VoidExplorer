import * as THREE from 'three';
import { COVER, LOD, UNDERGROWTH } from '../../data/flora';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { XZ } from '../../data/layouts';
import type { Prim, TreePrim } from '../level';
import { floraMaterial } from './leafMaterial';
import { GroundCover } from './groundCover';
import { growAt, type GroundMap } from './groundMap';
import { LodField, type LodItem } from './lodField';
import { fernGeometry, flowerGeometry, meadowTuft, shrubGeometry } from './plants';

/** Everything that grows on open ground: grass, flowers and ferns around the camera, and bushes under the trees. */
export class Meadow {
  readonly group = new THREE.Group();
  private covers: GroundCover[] = [];
  private bushes: LodField[] = [];

  constructor(map: GroundMap, height: (x: number, z: number) => number, prims: Prim[], avoid: XZ[]) {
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
  }

  update(cam: THREE.PerspectiveCamera, feet: THREE.Vector3): void {
    for (const c of this.covers) c.update(cam, feet);
    for (const b of this.bushes) b.update(cam);
  }
}
