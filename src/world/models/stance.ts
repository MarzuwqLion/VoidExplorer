import * as THREE from 'three';
import { STANCES, TALK_HAND, type HandRest, type StanceId } from '../../data/figures';
import { reach } from './hold';
import type { Humanoid } from './humanoid';

const at = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4(), hand = new THREE.Quaternion();
const from = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

/** Where a stance puts a palm, in chest space. The other arm has to be in its place already if the hand lies on it. */
export function restAt(h: Humanoid, m: 1 | -1, r: HandRest, wide: number, out: THREE.Vector3): THREE.Vector3 {
  if (r.hug === undefined) return out.set(r.at[0] * wide, r.at[1], r.at[2]);
  const O = m > 0 ? 'L' : 'R', shoulder = h.joints[`shoulder${O}`], upper = h.joints[`upperArm${O}`];
  out.copy(h.joints[`lowerArm${O}`].position).multiplyScalar(r.hug).applyQuaternion(upper.quaternion).add(upper.position).applyQuaternion(shoulder.quaternion).add(shoulder.position);
  return out.set(out.x + r.at[0], out.y + r.at[1], out.z + r.at[2]);
}

/** Moves one arm toward a resting place, k of the way from wherever it is. */
function rest(h: Humanoid, m: 1 | -1, r: HandRest, wide: number, k: number, dx = 0, dy = 0, dz = 0): void {
  if (k <= 0) return;
  const L = m > 0 ? 'R' : 'L', arm = [h.joints[`upperArm${L}`], h.joints[`lowerArm${L}`], h.joints[`hand${L}`]];
  arm.forEach((j, i) => from[i].copy(j.quaternion));
  // A hand's fingers run down its own y, and its palm faces inward along x.
  y.set(...r.fingers).normalize().negate();
  x.set(...r.palm).multiplyScalar(-m);
  x.addScaledVector(y, -x.dot(y)).normalize();
  hand.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)));
  restAt(h, m, r, wide, at);
  reach(h, m, at.set(at.x + dx, at.y + dy, at.z + dz), hand, r.elbow);
  if (k < 1) arm.forEach((j, i) => j.quaternion.slerpQuaternions(from[i], j.quaternion.clone(), k));
}

/** Puts the hands where a stance has them. talk: 0 to 1, how far the right hand has come free to speak with. Call after the body pose. */
export function takeStance(h: Humanoid, id: StanceId, wide: number, t: number, talk: number): void {
  const s = STANCES[id], T = TALK_HAND, c = s.clear ?? [0, 0, 0];
  if (s.L) rest(h, -1, s.L, wide, 1);
  if (s.R) rest(h, 1, s.R, wide, 1);
  rest(h, 1, T.rest, wide, talk, c[0] + Math.sin(t * T.rate[0]) * T.sway[0], c[1] + Math.sin(t * T.rate[1]) * T.sway[1], c[2] + Math.sin(t * T.rate[2]) * T.sway[2]);
}
