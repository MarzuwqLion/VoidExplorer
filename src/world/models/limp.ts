import * as THREE from 'three';
import { FALL, POINTS, type PointId } from '../../data/fall';
import { ARM, LEG } from '../../data/figures';
import { square, twoBone } from './bones';
import type { Humanoid } from './humanoid';
import { Axes, IDS, Ragdoll, type Solid } from './ragdoll';
import { Snapshot } from './pose';
import type { JointName } from './rig';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const v3 = (): THREE.Vector3 => new THREE.Vector3();
const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
const qRoot = new THREE.Quaternion(), qHips = new THREE.Quaternion(), qChest = new THREE.Quaternion(), q = new THREE.Quaternion(), qa = new THREE.Quaternion();
const from = v3(), dir = v3(), pole = v3(), a = v3(), b = v3(), c = v3(), up = v3(), chestAt = v3();
const NONE = new THREE.Quaternion(), Y = v3().set(0, 1, 0);
/** Rest directions: from the neck to the middle of the head, and from the ankle to the toes. */
const HEAD = v3().set(0, 0.07 + POINTS.head.at[1], POINTS.head.at[2]).normalize(), TOE = v3().fromArray(POINTS.toeL.at).normalize();
const PALM = -POINTS.palmL.at[1];
const BULK = new Set<PointId>(['waist', 'hipL', 'hipR', 'sideL', 'sideR', 'head']);

/** A hit that brings someone down: which way and how hard it pushes (m/s), and whether it was the head. */
export interface Blow {
  push: THREE.Vector3Like;
  head?: boolean;
}

/** What a hit does to a body: pushed away from where it came from, the harder the stronger (0 to 1). */
export function blowFrom(from: THREE.Vector3Like, at: THREE.Vector3Like, strength: number, head = false): Blow {
  const x = at.x - from.x, z = at.z - from.z, v = lerp(FALL.push[0], FALL.push[1], Math.min(1, strength)), l = Math.hypot(x, z) || 1;
  return { push: { x: (x / l) * v, y: v * FALL.up, z: (z / l) * v }, head };
}
/** Where and how hard (m/s) a body met the ground. */
export interface Landed {
  at: THREE.Vector3;
  speed: number;
  /** How big it is against a person. */
  size?: number;
}

const turn = (out: THREE.Quaternion, x: Axes): THREE.Quaternion => out.setFromRotationMatrix(m.makeBasis(x.x, x.y, x.z));

/** Lets go of a figure: from the pose it is in, it falls as its weight and the last hit take it, and comes to rest on the ground. */
export class Limp {
  readonly doll: Ragdoll;
  private readonly start: Snapshot;
  private gun: Dropped | null = null;
  private readonly loll: number;

  /** vel: how fast the figure was moving (m/s); seed: 0 to 1, for where exactly the blow lands; gun: what it had in its right hand. */
  constructor(private h: Humanoid, vel: THREE.Vector3Like, blow: Blow | null, private solid: Solid | undefined, seed: number, gun: THREE.Object3D | null) {
    const k = h.body.scale.x, spots = IDS.map((id) => v3().fromArray(POINTS[id].at));
    h.root.updateMatrixWorld(true);
    const straight = IDS.map((id, i) => {
      const p = spots[i].clone();
      for (let j: THREE.Object3D | null = h.joints[POINTS[id].joint as JointName]; j && j !== h.body; j = j.parent) p.add(j.position);
      return p.multiplyScalar(k);
    });
    const at = IDS.map((id, i) => spots[i].clone().applyMatrix4(h.joints[POINTS[id].joint as JointName].matrixWorld));
    const of = (id: PointId): THREE.Vector3 => at[IDS.indexOf(id)], hit = blow?.head ? of('head').clone() : of('sideL').clone().lerp(of('sideR'), 0.5).lerp(of('waist'), 0.3);
    if (blow) hit.add(a.subVectors(of('sideR'), of('sideL')).normalize().multiplyScalar((seed * 2 - 1) * FALL.aside * k));
    const speeds = at.map((p) => {
      const share = blow ? FALL.whole + (1 - FALL.whole) * Math.exp(-p.distanceToSquared(hit) / FALL.spread ** 2) : 0, w = blow?.push ?? Y;
      return v3().set(vel.x + w.x * share, vel.y + w.y * share, vel.z + w.z * share);
    });
    this.doll = new Ragdoll(straight, at, speeds, k, solid, (seed * 7) % 1 < 0.5 ? 1 : -1);
    this.start = new Snapshot(h);
    this.loll = (seed < 0.5 ? -1 : 1) * FALL.loll[0] * (0.6 + 0.8 * Math.abs(seed - 0.5));
    if (gun) this.drop(gun);
  }
  /** Lets go of a weapon. */
  drop(gun: THREE.Object3D): void {
    this.gun = new Dropped(gun, this.h, this.solid, this.doll.t);
  }
  /** Keeps the hips within reach of a place on the ground (m), drawing the body back this fast (1/s). */
  near(p: THREE.Vector3, reach: number, pull: number, dt: number): void {
    const { at } = this.doll, hips = IDS.indexOf('waist'), x = p.x - at[hips].x, z = p.z - at[hips].z, l = Math.hypot(x, z);
    if (l <= reach) return;
    const k = ((l - reach) / l) * Math.min(1, dt * pull);
    for (const q of at) q.set(q.x + x * k, q.y, q.z + z * k);
  }

  /** The trunk met the ground in the last update. */
  get landed(): Landed | null {
    return this.doll.thud > 0 ? { at: this.doll.mid.clone(), speed: this.doll.thud } : null;
  }

  update(dt: number): void {
    const { h, doll } = this, j = h.joints, k = h.body.scale.x, t = doll.t;
    doll.thud = 0;
    if (doll.asleep) return;
    doll.update(dt);
    const p = (id: PointId): THREE.Vector3 => doll.at[IDS.indexOf(id)];
    h.root.updateMatrixWorld();
    inv.copy(h.root.matrixWorld).invert();
    qRoot.setFromRotationMatrix(inv);
    qHips.copy(qRoot).multiply(turn(q, doll.hips));
    qChest.copy(qRoot).multiply(turn(q, doll.chest));
    // The body group carries the hips. Everything below is in its space, at size 1.
    h.body.quaternion.copy(qHips);
    a.addVectors(p('hipL'), p('hipR')).multiplyScalar(0.5).applyMatrix4(inv);
    h.body.position.copy(a).add(up.set(0, (LEG.drop - LEG.top) * k, 0).applyQuaternion(qHips));
    qHips.invert();
    const local = (out: THREE.Vector3, id: PointId): THREE.Vector3 => out.copy(p(id)).applyMatrix4(inv).sub(h.body.position).applyQuaternion(qHips).divideScalar(k);
    j.pelvis.quaternion.identity();
    qChest.premultiply(qHips);
    j.torso.quaternion.slerpQuaternions(NONE, qChest, FALL.waist);
    j.chest.quaternion.copy(j.torso.quaternion).invert().multiply(qChest);
    chestAt.copy(j.chest.position).applyQuaternion(j.torso.quaternion).add(j.torso.position).add(j.pelvis.position);
    qChest.invert();
    const inChest = (out: THREE.Vector3, id: PointId): THREE.Vector3 => local(out, id).sub(chestAt).applyQuaternion(qChest);
    // The head hangs from the neck and turns to one side once down.
    qa.setFromUnitVectors(HEAD, inChest(a, 'head').sub(j.neck.position).normalize());
    j.neck.quaternion.slerpQuaternions(NONE, qa, 0.5);
    j.head.quaternion.copy(j.neck.quaternion).invert().multiply(qa).multiply(q.setFromAxisAngle(Y, this.loll * smoothstep(t, FALL.loll[1], FALL.loll[2])));
    for (const L of ['L', 'R'] as const) {
      const ua = j[`upperArm${L}`], ul = j[`upperLeg${L}`], ll = j[`lowerLeg${L}`], foot = j[`foot${L}`];
      j[`shoulder${L}`].quaternion.identity();
      from.addVectors(j[`shoulder${L}`].position, ua.position);
      let d = this.toward(inChest(a, `palm${L}`), inChest(b, `elbow${L}`), 1);
      twoBone(ua.quaternion, j[`lowerArm${L}`].quaternion, dir, pole, clamp(d, 0.12, (ARM.upper + ARM.fore + PALM) * 0.998), ARM.upper, ARM.fore + PALM, 1);
      j[`hand${L}`].quaternion.identity();
      from.addVectors(j.pelvis.position, ul.position);
      d = this.toward(local(a, `ankle${L}`), local(b, `knee${L}`), -1);
      twoBone(ul.quaternion, ll.quaternion, dir, pole, clamp(d, 0.2, (LEG.thigh + LEG.shin) * 0.999), LEG.thigh, LEG.shin, -1);
      // Feet point at their toes, soles away from the shin.
      dir.subVectors(local(c, `toe${L}`), a).normalize();
      square(up.subVectors(b, a), dir);
      mB.makeBasis(b.crossVectors(dir, up), dir, up);
      mA.makeBasis(pole.set(1, 0, 0), TOE, b.set(0, -TOE.z, TOE.y));
      qa.copy(ul.quaternion).multiply(ll.quaternion).invert();
      foot.quaternion.copy(qa).multiply(q.setFromRotationMatrix(mB)).multiply(qa.setFromRotationMatrix(mA).invert());
      j[`toe${L}`].quaternion.identity();
    }
    this.rest();
    this.start.blend(h, smoothstep(t, 0, FALL.blend));
    this.gun?.update(dt, t);
  }
  /** Bones do not give the way the points do, so a shoulder or an elbow can end up in the ground. The whole body then lies that much higher. */
  private rest(): void {
    const { h, doll } = this, k = h.body.scale.x;
    h.body.updateMatrixWorld(true);
    let low = 0;
    IDS.forEach((id, i) => {
      const { joint, at, r } = POINTS[id];
      a.fromArray(at).applyMatrix4(h.joints[joint].matrixWorld);
      low = Math.min(low, (a.y - r * k - doll.floor[i]) * (BULK.has(id) ? 1 : 0.5));
    });
    h.body.position.y += Math.min(-low, FALL.lift);
  }
  /** dir and pole for a limb that starts at `from`, ends at `end` and bends at `mid`. Nearly straight ones bend as they would at rest. Returns the distance. */
  private toward(end: THREE.Vector3, mid: THREE.Vector3, rest: 1 | -1): number {
    const d = dir.subVectors(end, from).length();
    dir.normalize();
    pole.subVectors(mid, from).addScaledVector(dir, -pole.dot(dir));
    pole.z += rest * 0.015;
    square(pole, dir);
    return d;
  }
}

/** A weapon slipping from the hand: it goes along with the hand for a moment, then drops, and ends up lying on its side. */
class Dropped {
  private hold = new THREE.Matrix4();
  /** Both ends, in the weapon's own space and in the world, their speeds, and which way its top points. */
  private ends: [THREE.Vector3, THREE.Vector3];
  private at = [v3(), v3()];
  private vel = [v3(), v3()];
  private top = v3();
  private thick: number;

  /** since: when in the fall it was let go (s). */
  constructor(private gun: THREE.Object3D, private h: Humanoid, private solid: Solid | undefined, private since: number) {
    gun.updateWorldMatrix(true, true);
    this.hold.copy(h.joints.handR.matrixWorld).invert().multiply(gun.matrixWorld);
    const box = new THREE.Box3(), part = new THREE.Box3();
    inv.copy(gun.matrixWorld).invert();
    gun.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(part.copy(g.boundingBox!).applyMatrix4(mA.multiplyMatrices(inv, o.matrixWorld)));
    });
    const x = (box.min.x + box.max.x) / 2;
    this.ends = [v3().set(x, 0, box.min.z), v3().set(x, 0, box.max.z)];
    this.thick = Math.min(FALL.gun, (box.max.x - box.min.x) / 2);
    h.root.add(gun);
  }

  /** t: seconds since the fall began. */
  update(dt: number, t: number): void {
    const { gun, h, at, vel } = this, hand = h.joints.handR;
    if (dt <= 0) return;
    if (t - this.since < FALL.drop) {
      hand.updateWorldMatrix(true, false);
      m.multiplyMatrices(hand.matrixWorld, this.hold);
      at.forEach((p, i) => {
        a.copy(this.ends[i]).applyMatrix4(m);
        // Speeds as they are when it slips.
        if (p.lengthSq() > 0) vel[i].subVectors(a, p).divideScalar(dt).clampLength(0, 6);
        p.copy(a);
      });
      this.top.setFromMatrixColumn(m, 1).normalize();
    } else this.drop(dt);
    // From both ends and the top to a place and a turn.
    dir.subVectors(at[0], at[1]).normalize();
    square(this.top, dir);
    m.makeBasis(b.crossVectors(dir, this.top), this.top, c.copy(dir).negate());
    q.setFromRotationMatrix(m);
    h.root.updateMatrixWorld();
    inv.copy(h.root.matrixWorld).invert();
    const size = h.body.scale.x;
    a.addVectors(this.ends[0], this.ends[1]).multiplyScalar(0.5 * size).applyQuaternion(q);
    gun.position.addVectors(at[0], at[1]).multiplyScalar(0.5).sub(a).applyMatrix4(inv);
    gun.quaternion.setFromRotationMatrix(inv).multiply(q);
    gun.scale.setScalar(size);
  }
  private drop(dt: number): void {
    const { at, vel, ends, solid } = this, n = Math.ceil(dt / FALL.step), s = dt / n, len = ends[0].distanceTo(ends[1]) * this.h.body.scale.x, mid = v3().addVectors(at[0], at[1]).multiplyScalar(0.5);
    const floor = at.map((p) => (solid ? solid.ground(p.x, p.y, p.z) : 0) ?? -Infinity);
    let down = false;
    for (let i = 0; i < n; i++) {
      const old = at.map((p) => p.clone());
      at.forEach((p, e) => p.addScaledVector(vel[e].setY(vel[e].y + FALL.gravity * s), s));
      for (let r = 0; r < 3; r++) {
        a.subVectors(at[0], at[1]);
        a.multiplyScalar((len - a.length()) / 2 / a.length());
        at[0].add(a);
        at[1].sub(a);
        at.forEach((p, e) => {
          const deep = floor[e] + this.thick - p.y;
          if (deep <= 0 || deep > FALL.ledge) return;
          down = true;
          p.y += deep;
          p.x = lerp(p.x, old[e].x, 0.2);
          p.z = lerp(p.z, old[e].z, 0.2);
        });
      }
      at.forEach((p, e) => {
        vel[e].subVectors(p, old[e]).divideScalar(s);
        if (vel[e].y > 0.4) vel[e].y = 0.4;
      });
    }
    a.addVectors(at[0], at[1]).multiplyScalar(0.5);
    if (solid?.wall?.(mid, a)) at.forEach((p, e) => (p.add(b.subVectors(mid, a)), vel[e].setX(0).setZ(0)));
    if (!down) return;
    // On the ground it tips over onto the side it leans to.
    b.crossVectors(dir.subVectors(at[0], at[1]).normalize(), Y);
    if (b.lengthSq() < 0.05) return;
    b.normalize();
    if (b.dot(this.top) < 0) b.negate();
    this.top.lerp(b, 1 - Math.exp(-FALL.flat * dt)).normalize();
  }
}
