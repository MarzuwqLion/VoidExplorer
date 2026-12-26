import * as THREE from 'three';
import { HOLD } from '../../data/figures';
import type { Humanoid } from './humanoid';
import type { GunId } from './weapons';

const UP = 0.28, FORE = 0.26;
const X = new THREE.Vector3(1, 0, 0), X_NEG = new THREE.Vector3(-1, 0, 0);
const base = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), cross = new THREE.Vector3(), palm = new THREE.Vector3(), scale = new THREE.Vector3();
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), gunM = new THREE.Matrix4();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qGun = new THREE.Quaternion(), qHand = new THREE.Quaternion(), qShoulder = new THREE.Quaternion(), qBend = new THREE.Quaternion();
/** Hand frames on a weapon: trigger hand upright on the grip, support hand palm up under the fore-end. */
const GRIP_R = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2 + 0.25);
const GRIP_L = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.83, 0, 0.56).normalize(), new THREE.Vector3(0.56, 0, 0.83).normalize()));

/** Bend one arm so the palm lands on a point. Everything is solved in chest space, whatever the chest is doing. e: elbow direction. */
export function reach(h: Humanoid, m: 1 | -1, at: THREE.Vector3, hand: THREE.Quaternion, e: readonly [number, number, number] = m > 0 ? HOLD.elbowR : HOLD.elbowL): void {
  const L = m > 0 ? 'R' : 'L';
  const sh = h.joints[`shoulder${L}`], ua = h.joints[`upperArm${L}`], la = h.joints[`lowerArm${L}`], hd = h.joints[`hand${L}`];
  palm.set(-m * HOLD.palm[0], -HOLD.palm[1], 0).applyQuaternion(hand);
  target.copy(at).sub(palm);
  qShoulder.copy(sh.quaternion);
  base.copy(ua.position).applyQuaternion(qShoulder).add(sh.position);
  dir.subVectors(target, base);
  const d = Math.min(Math.max(dir.length(), 0.12), (UP + FORE) * 0.995);
  dir.normalize();
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (UP * UP + FORE * FORE - d * d) / (2 * UP * FORE))));
  pole.set(e[0], e[1], e[2]).addScaledVector(dir, -(e[0] * dir.x + e[1] * dir.y + e[2] * dir.z)).normalize();
  // Rest frame of the bent arm: v runs shoulder to wrist, p points at the elbow. Rotate that frame onto dir and pole.
  const vy = -UP - FORE * Math.cos(bend), vz = -FORE * Math.sin(bend), l = Math.hypot(vy, vz);
  mA.makeBasis(X_NEG, v.set(0, vy / l, vz / l), p.set(0, vz / l, -vy / l));
  mB.makeBasis(cross.crossVectors(dir, pole), dir, pole);
  qA.setFromRotationMatrix(mA);
  qB.setFromRotationMatrix(mB).multiply(qA.invert());
  ua.quaternion.copy(qShoulder).invert().multiply(qB);
  qBend.setFromAxisAngle(X, bend);
  la.quaternion.copy(qBend);
  hd.quaternion.copy(qB).multiply(qBend).invert().multiply(hand);
}

/** Put both hands on the weapon in the gun mount. free lets the left hand go (reload, scanner). */
export function holdWeapon(h: Humanoid, gun: THREE.Object3D, free = 0): void {
  const grip = gun.getObjectByName('grip'), fore = gun.getObjectByName('fore');
  if (!grip) return;
  h.gunMount.updateMatrix();
  gun.updateMatrix();
  gunM.multiplyMatrices(h.gunMount.matrix, gun.matrix);
  gunM.decompose(base, qGun, scale);
  reach(h, 1, grip.position.clone().applyMatrix4(gunM), qHand.copy(qGun).multiply(GRIP_R));
  if (fore && free < 1) {
    const keep = [h.joints.upperArmL, h.joints.lowerArmL, h.joints.handL].map((j) => j.quaternion.clone());
    reach(h, -1, fore.position.clone().applyMatrix4(gunM), qHand.copy(qGun).multiply(GRIP_L));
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
  /** Weapon tipped over for a reload. */
  tilt?: number;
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
    const turn = twist * this.raised * (1 - (s.lowered ?? 0)) * (1 - (s.brandish ?? 0));
    this.h.joints.chest.rotation.y -= turn;
    this.h.joints.neck.rotation.y += turn;
    to(HOLD.lowered, s.lowered ?? 0);
    to(HOLD.brandish, s.brandish ?? 0);
    m.position.z += recoil * HOLD.kickBack;
    m.rotation.x += recoil * HOLD.kickUp + (s.tilt ?? 0) * 0.35;
    m.rotation.z -= (s.tilt ?? 0) * 0.5;
    holdWeapon(this.h, gun, s.free ?? 0);
  }
}
