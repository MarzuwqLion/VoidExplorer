import * as THREE from 'three';
import { SPENT } from '../data/hands';
import type { GroundAt } from '../world/models/gait';
import type { Magazine } from '../world/models/weapons';

interface Item {
  mesh: THREE.Mesh;
  /** Its middle in the weapon's space, where that is now, and how it moves and turns. */
  mid: THREE.Vector3;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  v: THREE.Vector3;
  axis: THREE.Vector3;
  life: number;
  size: number;
  down: boolean;
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), scale = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4();

/** The middle of the part of a geometry that is drawn. */
function middle(g: THREE.BufferGeometry): THREE.Vector3 {
  const box = new THREE.Box3(), p = new THREE.Vector3(), { start, count } = g.drawRange;
  for (let i = start; i < start + count; i++) box.expandByPoint(p.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, g.index!.getX(i)));
  return box.getCenter(new THREE.Vector3());
}

/** Magazines the commander has used up. Each slips out of the weapon, drops, bounces once and lies flat for a while. For show only. */
export class SpentMagazines {
  readonly group = new THREE.Group();
  /** Where one met the ground in the last update. */
  landed: THREE.Vector3 | null = null;
  private readonly items: Item[] = [];

  /** Let one out of a weapon that moves at `carried` (m/s). */
  drop(gun: THREE.Object3D, body: THREE.Mesh, carried: THREE.Vector3): void {
    const { alone } = gun.userData.magazine as Magazine, old = this.items.length >= SPENT.most ? this.items.shift()! : null, mesh = old?.mesh ?? new THREE.Mesh();
    mesh.geometry = alone;
    mesh.material = body.material;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    gun.updateWorldMatrix(true, false);
    const mid = middle(alone), turn = new THREE.Quaternion();
    gun.matrixWorld.decompose(new THREE.Vector3(), turn, scale);
    const at = mid.clone().applyMatrix4(gun.matrixWorld), out = Y.clone().negate().applyQuaternion(turn);
    this.items.push({ mesh, mid, at, turn, v: out.multiplyScalar(SPENT.speed).add(carried), axis: X.clone().applyQuaternion(turn), life: SPENT.life, size: scale.x, down: false });
  }

  update(dt: number, ground: GroundAt | undefined): void {
    this.landed = null;
    for (const i of [...this.items]) {
      i.life -= dt;
      if (i.life <= 0) {
        this.group.remove(i.mesh);
        this.items.splice(this.items.indexOf(i), 1);
        continue;
      }
      if (!i.down) this.fly(i, dt, ground);
      else {
        // It tips over onto the side it leans to.
        side.copy(X).applyQuaternion(i.turn);
        q.setFromUnitVectors(side, scale.copy(Y).multiplyScalar(side.y < 0 ? -1 : 1));
        i.turn.slerp(q.multiply(i.turn), 1 - Math.exp(-SPENT.flat * dt));
      }
      const s = i.size * Math.min(1, i.life / SPENT.fade);
      i.mesh.matrix.compose(i.at, i.turn, scale.setScalar(s)).multiply(m.makeTranslation(-i.mid.x, -i.mid.y, -i.mid.z));
      i.mesh.matrixWorldNeedsUpdate = true;
    }
  }
  private fly(i: Item, dt: number, ground: GroundAt | undefined): void {
    i.v.y += SPENT.gravity * dt;
    i.at.addScaledVector(i.v, dt);
    i.turn.premultiply(q.setFromAxisAngle(i.axis, SPENT.spin * dt)).normalize();
    const low = (ground?.(i.at.x, i.at.z, i.at.y) ?? 0) + SPENT.thick * i.size;
    if (i.at.y > low || i.v.y > 0) return;
    i.at.y = low;
    this.landed ??= i.at.clone();
    if (-i.v.y * SPENT.bounce < SPENT.stay) i.down = true;
    i.v.set(i.v.x * SPENT.slide, -i.v.y * SPENT.bounce, i.v.z * SPENT.slide);
  }
}
