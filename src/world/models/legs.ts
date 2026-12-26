import * as THREE from 'three';
import { GAIT, SOLE } from '../../data/gait';
import { LEG } from '../../data/figures';
import { square, twoBone } from './bones';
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
const inv = new THREE.Matrix4(), at = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3();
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
    square(pole.set(-Math.sin(f.knee), 0, -Math.cos(f.knee)).applyQuaternion(hips), dir);
    twoBone(up.quaternion, low.quaternion, dir, pole, d, thigh, shin, -1);
    qa.copy(up.quaternion).multiply(low.quaternion).invert();
    foot.quaternion.copy(qa).multiply(hips).multiply(q.setFromAxisAngle(Y, f.yaw)).multiply(q.setFromAxisAngle(X, -f.pitch));
    h.joints[`toe${L}`].rotation.x = f.toe * k;
    if (k < 1) [up, low, foot].forEach((j, n) => j.quaternion.slerpQuaternions(old[n], q.copy(j.quaternion), k));
  });
}
