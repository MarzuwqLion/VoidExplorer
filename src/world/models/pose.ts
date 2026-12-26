import * as THREE from 'three';
import { POINTS } from '../../data/fall';
import type { GroundAt } from './gait';
import type { Humanoid, JointName } from './humanoid';

const q = new THREE.Quaternion(), v = new THREE.Vector3();
const SPOTS = Object.values(POINTS).map((p) => ({ joint: p.joint as JointName, at: new THREE.Vector3().fromArray(p.at), r: p.r }));

/** The pose a figure is in at one moment, to go on from. */
export class Snapshot {
  private joints: [JointName, THREE.Quaternion][];
  private at: THREE.Vector3;
  private turn: THREE.Quaternion;
  constructor(h: Humanoid) {
    this.joints = Object.entries(h.joints).map(([n, j]) => [n as JointName, j.quaternion.clone()]);
    this.at = h.body.position.clone();
    this.turn = h.body.quaternion.clone();
  }
  /** Blend into the pose the figure is in now: 0 all as it was then, 1 all as it is now. */
  blend(h: Humanoid, k: number): void {
    if (k >= 1) return;
    for (const [n, was] of this.joints) h.joints[n].quaternion.slerpQuaternions(was, q.copy(h.joints[n].quaternion), k);
    h.body.quaternion.slerpQuaternions(this.turn, q.copy(h.body.quaternion), k);
    h.body.position.lerpVectors(this.at, v.copy(h.body.position), k);
  }
}

/** How far the lowest part of a body is above the ground below it (m), below 0 if it is in the ground. */
export function clearance(h: Humanoid, ground?: GroundAt): number {
  h.root.updateMatrixWorld(true);
  const k = h.body.scale.x, y = h.root.position.y;
  return SPOTS.reduce((low, s) => {
    v.copy(s.at).applyMatrix4(h.joints[s.joint].matrixWorld);
    return Math.min(low, v.y - s.r * k - (ground?.(v.x, v.z, y) ?? y));
  }, Infinity);
}
