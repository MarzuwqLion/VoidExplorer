import * as THREE from 'three';
import { POINTS } from '../../data/fall';
import { ARM, HOLD } from '../../data/figures';
import { square, twoBone } from './bones';
import type { GroundAt } from './gait';
import type { Humanoid } from './humanoid';
import type { GunId } from './weapons';

const { upper: UP, fore: FORE } = ARM;
const X = new THREE.Vector3(1, 0, 0), base = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), palm = new THREE.Vector3(), up = new THREE.Vector3(), scale = new THREE.Vector3();
const gunM = new THREE.Matrix4(), qArm = new THREE.Quaternion(), qGun = new THREE.Quaternion(), qHand = new THREE.Quaternion(), qShoulder = new THREE.Quaternion();
/** Hand frames on a weapon: trigger hand upright on the grip, support hand palm up under the fore-end. */
const GRIP_R = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2 + 0.25);
const GRIP_L = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.83, 0, 0.56).normalize(), new THREE.Vector3(0.56, 0, 0.83).normalize()));

/** Where a hand has to be: the middle of its palm, how it is turned, and which way its elbow points. In chest space, unless it says otherwise. */
export interface HandGoal {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  elbow: THREE.Vector3;
}

/** Bend one arm so the palm lands on a point. Everything is solved in chest space, whatever the chest is doing. e: elbow direction; floor: what the elbow has to stay out of. */
export function reach(h: Humanoid, m: 1 | -1, at: THREE.Vector3, hand: THREE.Quaternion, e: readonly [number, number, number] = m > 0 ? HOLD.elbowR : HOLD.elbowL, floor?: GroundAt): void {
  const L = m > 0 ? 'R' : 'L';
  const sh = h.joints[`shoulder${L}`], ua = h.joints[`upperArm${L}`], la = h.joints[`lowerArm${L}`], hd = h.joints[`hand${L}`];
  palm.set(-m * HOLD.palm[0], -HOLD.palm[1], 0).applyQuaternion(hand);
  target.copy(at).sub(palm);
  qShoulder.copy(sh.quaternion);
  base.copy(ua.position).applyQuaternion(qShoulder).add(sh.position);
  dir.subVectors(target, base);
  const d = Math.min(Math.max(dir.length(), 0.12), (UP + FORE) * 0.995);
  dir.normalize();
  square(pole.set(e[0], e[1], e[2]), dir);
  if (floor) raise(h, d, floor);
  twoBone(qArm, la.quaternion, dir, pole, d, UP, FORE, 1);
  ua.quaternion.copy(qShoulder).invert().multiply(qArm);
  hd.quaternion.copy(qArm).multiply(la.quaternion).invert().multiply(hand);
}

/** Where a hand is now, in chest space: the middle of its palm, how it is turned, and which way the elbow points. */
export function handAt(h: Humanoid, m: 1 | -1): HandGoal {
  const L = m > 0 ? 'R' : 'L', turn = new THREE.Quaternion(), at = new THREE.Vector3(), spots: THREE.Vector3[] = [];
  for (const j of [h.joints[`shoulder${L}`], h.joints[`upperArm${L}`], h.joints[`lowerArm${L}`], h.joints[`hand${L}`]]) {
    spots.push(at.add(target.copy(j.position).applyQuaternion(turn)).clone());
    turn.multiply(j.quaternion);
  }
  const [, shoulder, mid, wrist] = spots;
  return { at: at.add(palm.set(-m * HOLD.palm[0], -HOLD.palm[1], 0).applyQuaternion(turn)), turn, elbow: mid.addScaledVector(shoulder, -0.5).addScaledVector(wrist, -0.5).normalize() };
}
/** Swings the elbow (pole) up around the line from shoulder to hand (base, dir, d long) until it is out of the ground. */
function raise(h: Humanoid, d: number, floor: GroundAt): void {
  const chest = h.joints.chest.matrixWorld, k = h.body.scale.x, along = (UP * UP + d * d - FORE * FORE) / (2 * d), out = Math.sqrt(Math.max(0, UP * UP - along * along));
  palm.copy(base).addScaledVector(dir, along).applyMatrix4(chest);
  const deep = (floor(palm.x, palm.z, palm.y) ?? -Infinity) + POINTS.elbowL.r * k - palm.y, e = chest.elements;
  // World up as the chest sees it, across the arm.
  up.set(e[1], e[5], e[9]).divideScalar(k).addScaledVector(dir, -(e[1] * dir.x + e[5] * dir.y + e[9] * dir.z) / k);
  const most = up.length(), high = most * out * k;
  if (high < 1e-3) return;
  up.divideScalar(most);
  const now = pole.dot(up), need = Math.min(1, deep / high);
  if (now >= need) return;
  up.addScaledVector(pole, -now);
  // Lying right on it, it can go either way.
  if (up.lengthSq() < 1e-6) up.crossVectors(dir, pole);
  up.normalize();
  // Between the way it points and up lies this angle; it only goes as far as it must.
  const turn = Math.acos(Math.max(-1, now)) - Math.acos(Math.max(-1, need));
  pole.multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
}

/**
 * Put both hands on the weapon in the gun mount. free lets the left hand go; tuck keeps the elbows from going behind the back.
 * busy: the left hand has work to do. It gets the weapon's place in chest space and where the hand would hold it, and says where the hand is instead.
 */
export function holdWeapon(h: Humanoid, gun: THREE.Object3D, free = 0, tuck = 0, floor?: GroundAt, busy?: (gun: THREE.Matrix4, hold: HandGoal) => HandGoal): void {
  const grip = gun.getObjectByName('grip'), fore = gun.getObjectByName('fore');
  if (!grip) return;
  h.gunMount.updateMatrix();
  gun.updateMatrix();
  gunM.multiplyMatrices(h.gunMount.matrix, gun.matrix);
  gunM.decompose(base, qGun, scale);
  const elbow = ([x, y, z]: readonly [number, number, number]): readonly [number, number, number] => [x, y, z + (HOLD.elbowTuck - z) * tuck];
  reach(h, 1, grip.position.clone().applyMatrix4(gunM), qHand.copy(qGun).multiply(GRIP_R), elbow(HOLD.elbowR), floor);
  if (!fore || free >= 1) return;
  const at = fore.position.clone().applyMatrix4(gunM), hand = qHand.copy(qGun).multiply(GRIP_L), e = elbow(HOLD.elbowL);
  if (busy) {
    const g = busy(gunM, { at, turn: hand.clone(), elbow: new THREE.Vector3(...e) });
    reach(h, -1, g.at, g.turn, [g.elbow.x, g.elbow.y, g.elbow.z], floor);
    return;
  }
  if (floor && free > 0) {
    // The hand goes straight from one place to the other, so it stays out of the ground on the way.
    const now = handAt(h, -1), to = (i: 0 | 1 | 2): number => e[i] + (now.elbow.getComponent(i) - e[i]) * free;
    reach(h, -1, at.lerp(now.at, free), hand.slerp(now.turn, free), [to(0), to(1), to(2)], floor);
  } else {
    const keep = [h.joints.upperArmL, h.joints.lowerArmL, h.joints.handL].map((j) => j.quaternion.clone());
    reach(h, -1, at, hand, e, floor);
    if (free > 0) [h.joints.upperArmL, h.joints.lowerArmL, h.joints.handL].forEach((j, i) => j.quaternion.slerp(keep[i], free));
  }
}

type Stance = { at: readonly [number, number, number]; rot: readonly [number, number, number] };
export interface HoldState {
  /** 0..1 each. */
  aim: number;
  sprint?: number;
  /** How far the weapon itself is tipped up at the shoulder (rad), on top of what the chest does. */
  pitch?: number;
  /** Held up again by this much where the trunk bends over it (rad). */
  level?: number;
  /** Weapon dropped low (swapping, stunned). */
  lowered?: number;
  brandish?: number;
  recoil?: number;
  /** Left hand off the weapon. */
  free?: number;
  /** Weapon held up for a new magazine, and lifted by the push that seats it (m). */
  reload?: number;
  kick?: number;
  /** On its way to or from its place on the body: 1 is there. at: that place, way: where it passes on the way, both in chest space. */
  stowed?: { k: number; at: THREE.Matrix4; way: Stance };
  /** What the left hand does instead of holding the weapon (see holdWeapon). */
  busy?: (gun: THREE.Matrix4, hold: HandGoal) => HandGoal;
  /** Hugged for a roll; drawn back for a blow with the butt, and landing it. */
  tuck?: number;
  /** Lying on the front: the weapon beside the head, in the right hand only. */
  prone?: number;
  /** Down on the ground: what the elbows have to stay out of. */
  floor?: GroundAt;
  wound?: number;
  struck?: number;
}

const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), euler = new THREE.Euler();
/** Takes the gun mount k of the way from where it is to a place on the body, past a point beside it: a curve through all three, so the weapon goes round the arm and not through the chest. */
function away(m: THREE.Object3D, k: number, at: THREE.Matrix4, way: Stance): void {
  p0.copy(m.position);
  q0.copy(m.quaternion);
  p1.set(...way.at);
  q1.setFromEuler(euler.set(...way.rot));
  at.decompose(p2, q2, scale);
  m.position.set(0, 0, 0).addScaledVector(p0, (1 - k) ** 2).addScaledVector(p1, 2 * k * (1 - k)).addScaledVector(p2, k * k);
  m.quaternion.slerpQuaternions(q0, q1, k).slerp(q1.slerp(q2, k), k);
}

/** Carries one weapon through its stances. Call after the body pose is applied. */
export class GunHold {
  private raised = 0;
  private hot = 0;
  constructor(private h: Humanoid) {}
  update(dt: number, gun: THREE.Object3D, id: GunId, s: HoldState): void {
    const m = this.h.gunMount, recoil = s.recoil ?? 0;
    // Firing snaps the weapon up and keeps it up for a moment.
    this.hot = recoil > 0.05 ? HOLD.raisedFor : Math.max(0, this.hot - dt);
    const want = Math.max(s.aim, this.hot > 0 ? 1 : 0) * (1 - (s.sprint ?? 0));
    this.raised += (want - this.raised) * Math.min(1, dt * HOLD.rate * (want > this.raised ? 1.6 : 0.6));
    m.position.set(...HOLD.ready.at);
    m.rotation.set(...HOLD.ready.rot);
    const to = (st: Stance, k: number): void => {
      if (k <= 0) return;
      m.position.x += (st.at[0] - m.position.x) * k;
      m.position.y += (st.at[1] - m.position.y) * k;
      m.position.z += (st.at[2] - m.position.z) * k;
      m.rotation.x += (st.rot[0] - m.rotation.x) * k;
      m.rotation.y += (st.rot[1] - m.rotation.y) * k;
      m.rotation.z += (st.rot[2] - m.rotation.z) * k;
    };
    m.rotation.x += s.level ?? 0;
    m.position.y += Math.sin(s.level ?? 0) * -m.position.z;
    to(HOLD.sprint, s.sprint ?? 0);
    const stock = HOLD.stock[id], twist = stock ? HOLD.aim.twist : HOLD.aimPistol.twist, b = HOLD.aim.butt, up = s.pitch ?? 0, e = HOLD.aimPistol;
    to(stock ? { at: [b[0] - Math.sin(twist) * stock, b[1] + Math.cos(twist) * Math.sin(up) * stock, b[2] - Math.cos(twist) * Math.cos(up) * stock], rot: [up, twist, 0] } : { at: [e.at[0], e.at[1] - e.at[2] * Math.sin(up), e.at[2] * Math.cos(up)], rot: [up, e.rot[1], e.rot[2]] }, this.raised);
    // The torso turns under the weapon while the head stays on target.
    const turn = twist * this.raised * (1 - (s.lowered ?? 0)) * (1 - (s.brandish ?? 0)) * (1 - (s.reload ?? 0)) * (1 - (s.stowed?.k ?? 0));
    this.h.joints.chest.rotation.y -= turn;
    this.h.joints.neck.rotation.y += turn;
    to(HOLD.lowered, s.lowered ?? 0);
    to(HOLD.reload, s.reload ?? 0);
    m.position.y += s.kick ?? 0;
    if (s.stowed && s.stowed.k > 0) away(m, s.stowed.k, s.stowed.at, s.stowed.way);
    to(HOLD.brandish, s.brandish ?? 0);
    to(HOLD.wound, s.wound ?? 0);
    to(HOLD.struck, s.struck ?? 0);
    to(HOLD.tuck, s.tuck ?? 0);
    to(HOLD.prone, s.prone ?? 0);
    m.position.z += recoil * HOLD.kickBack;
    m.rotation.x += recoil * HOLD.kickUp;
    if (s.floor) this.h.joints.chest.updateWorldMatrix(true, false);
    holdWeapon(this.h, gun, Math.max(s.free ?? 0, s.prone ?? 0), s.tuck, s.floor, s.busy);
  }
}
