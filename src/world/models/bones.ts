import * as THREE from 'three';

const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), x = new THREE.Vector3(), v = new THREE.Vector3(), p = new THREE.Vector3();
const q = new THREE.Quaternion();

/**
 * Turn a limb of two bones, a and b long, so that it ends d away along dir with its middle joint toward pole. Both directions are unit vectors
 * at right angles, in the space of the upper bone's parent. fold: 1 for elbows, where the lower bone folds forward, -1 for knees.
 */
export function twoBone(up: THREE.Quaternion, low: THREE.Quaternion, dir: THREE.Vector3, pole: THREE.Vector3, d: number, a: number, b: number, fold: 1 | -1): void {
  const bend = Math.acos(THREE.MathUtils.clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
  // The bent limb at rest: v runs from its start to its end, p points at the middle joint. Turn that frame onto dir and pole.
  const vy = -a - b * Math.cos(bend), vz = -fold * b * Math.sin(bend), l = Math.hypot(vy, vz);
  mA.makeBasis(x.set(-fold, 0, 0), v.set(0, vy / l, vz / l), p.set(0, (fold * vz) / l, (-fold * vy) / l));
  mB.makeBasis(v.crossVectors(dir, pole), dir, pole);
  up.setFromRotationMatrix(mB).multiply(q.setFromRotationMatrix(mA).invert());
  low.setFromAxisAngle(X, fold * bend);
}
/** Make pole a unit vector at right angles to dir, itself of length 1. */
export function square(pole: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
  return pole.addScaledVector(dir, -pole.dot(dir)).normalize();
}
