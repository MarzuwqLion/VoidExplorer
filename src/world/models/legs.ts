import * as THREE from 'three';
import { GAIT, SOLE } from '../../data/gait';
import { LEG } from '../../data/figures';
import type { Humanoid } from './humanoid';

/** Where one foot is, in the figure's own space: the ankle (m), which way it points, how far the toes are down (rad), how far they bend up from the sole, and which way the knee points. */
export interface FootAt {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  toe: number;
  knee: number;
}

/** The ankle of a foot that stands with its ankle over (0, 0): how far ahead and up it is with the heel raised, or the toes if below 0, on ground that rises ahead by `slope` (rad). */
export function ankleOver(heel: number, slope: number): [ahead: number, up: number] {
  // A foot turns about the joint of its toes, which is a little above the sole, or about the edge of its heel.
  const [p, h] = heel >= 0 ? [SOLE.ball, SOLE.ankle - LEG.toe[0]] : [-SOLE.heel, 0], c = Math.cos(heel), s = Math.sin(heel), a = p - p * c + (SOLE.ankle - h) * s, u = h + p * s + (SOLE.ankle - h) * c, cs = Math.cos(slope), sn = Math.sin(slope);
  return [a * cs - u * sn, a * sn + u * cs];
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const inv = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
const at = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3(), cross = new THREE.Vector3();
const hips = new THREE.Quaternion(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), old = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

/** Bend both legs so the ankles are where they should be, k of the way from the pose the legs are in. Call after the rest of the pose. */
export function standOn(h: Humanoid, feet: readonly [FootAt, FootAt], k = 1): void {
  const { thigh, shin } = LEG, pelvis = h.joints.pelvis;
  h.body.updateMatrix();
  pelvis.updateMatrix();
  inv.multiplyMatrices(h.body.matrix, pelvis.matrix).invert();
  hips.copy(h.body.quaternion).multiply(pelvis.quaternion).invert();
  feet.forEach((f, i) => {
    const L = i ? 'R' : 'L', up = h.joints[`upperLeg${L}`], low = h.joints[`lowerLeg${L}`], foot = h.joints[`foot${L}`];
    if (k < 1) [up, low, foot].forEach((j, n) => old[n].copy(j.quaternion));
    dir.subVectors(at.set(f.x, f.y, f.z).applyMatrix4(inv), up.position);
    const d = Math.min(Math.max(dir.length(), 0.2), (thigh + shin) * GAIT.straight);
    dir.normalize();
    const bend = Math.acos(THREE.MathUtils.clamp((d * d - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
    pole.set(-Math.sin(f.knee), 0, -Math.cos(f.knee)).applyQuaternion(hips);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    // The bent leg at rest: v runs from hip to ankle, p points at the knee. Turn that frame onto dir and pole.
    const vy = -thigh - shin * Math.cos(bend), vz = shin * Math.sin(bend), l = Math.hypot(vy, vz);
    mA.makeBasis(X, v.set(0, vy / l, vz / l), p.set(0, -vz / l, vy / l));
    mB.makeBasis(cross.crossVectors(dir, pole), dir, pole);
    up.quaternion.setFromRotationMatrix(mB).multiply(q.setFromRotationMatrix(mA).invert());
    low.quaternion.setFromAxisAngle(X, -bend);
    qa.copy(up.quaternion).multiply(low.quaternion).invert();
    foot.quaternion.copy(qa).multiply(hips).multiply(q.setFromAxisAngle(Y, f.yaw)).multiply(q.setFromAxisAngle(X, -f.pitch));
    h.joints[`toe${L}`].rotation.x = f.toe * k;
    if (k < 1) [up, low, foot].forEach((j, n) => j.quaternion.slerpQuaternions(old[n], q.copy(j.quaternion), k));
  });
}
