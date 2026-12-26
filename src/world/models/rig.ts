import * as THREE from 'three';
import { ARM, GUARDS, LEG } from '../../data/figures';

export type JointName =
  | 'pelvis' | 'torso' | 'chest' | 'neck' | 'head'
  | 'shoulderL' | 'upperArmL' | 'lowerArmL' | 'handL'
  | 'shoulderR' | 'upperArmR' | 'lowerArmR' | 'handR'
  | 'upperLegL' | 'lowerLegL' | 'footL' | 'toeL'
  | 'upperLegR' | 'lowerLegR' | 'footR' | 'toeR';

/** Rest skeleton: name, parent, offset from the parent. bw scales shoulder and hip width. */
function rest(bw: number): [JointName, JointName | null, number, number, number][] {
  const out: [JointName, JointName | null, number, number, number][] = [
    ['pelvis', null, 0, LEG.top, 0], ['torso', 'pelvis', 0, 0.08, 0], ['chest', 'torso', 0, 0.24, 0], ['neck', 'chest', 0, 0.3, 0], ['head', 'neck', 0, 0.07, 0],
  ];
  for (const [s, L] of [[-1, 'L'], [1, 'R']] as const)
    out.push(
      [`shoulder${L}`, 'chest', s * 0.158 * bw, 0.245, 0], [`upperArm${L}`, `shoulder${L}`, s * 0.02, -0.02, 0], [`lowerArm${L}`, `upperArm${L}`, 0, -ARM.upper, 0], [`hand${L}`, `lowerArm${L}`, 0, -ARM.fore, 0],
      [`upperLeg${L}`, 'pelvis', s * LEG.hip * bw, -LEG.drop, 0], [`lowerLeg${L}`, `upperLeg${L}`, 0, -LEG.thigh, 0], [`foot${L}`, `lowerLeg${L}`, 0, -LEG.shin, 0], [`toe${L}`, `foot${L}`, 0, -LEG.toe[0], LEG.toe[1]],
    );
  return out;
}

const twist = new THREE.Quaternion(), swing = new THREE.Quaternion();
/** A bone for a hard guard over a joint. It sits where the joint sits and turns part of the way with it, so the guard stays over the outside of the bend. Turning along the limb's own length is left out. */
export class Guard extends THREE.Bone {
  constructor(
    private readonly joint: THREE.Bone,
    private readonly share: number,
  ) {
    super();
    this.position.copy(joint.position);
  }
  override updateMatrix(): void {
    const q = this.joint.quaternion;
    twist.set(0, q.y, 0, q.w);
    swing.copy(q);
    if (twist.lengthSq() > 1e-8) swing.multiply(twist.normalize().invert());
    this.quaternion.identity().slerp(swing, this.share);
    super.updateMatrix();
  }
}

export interface Rig {
  joints: Record<JointName, THREE.Bone>;
  /** Every bone a mesh can hang on: the joints, then the guards over shoulders, elbows and knees (capL, elbowL, kneeL and so on). */
  bones: THREE.Bone[];
  names: Map<string, number>;
}

/** The skeleton of a person, standing straight in `body`. */
export function buildRig(body: THREE.Object3D, build: number): Rig {
  const joints = {} as Record<JointName, THREE.Bone>, names = new Map<string, number>(), bones: THREE.Bone[] = [];
  const add = (name: string, bone: THREE.Bone, parent: THREE.Object3D): void => {
    bone.name = name;
    parent.add(bone);
    names.set(name, bones.length);
    bones.push(bone);
  };
  for (const [name, parent, x, y, z] of rest(build)) {
    const j = new THREE.Bone();
    j.position.set(x, y, z);
    joints[name] = j;
    add(name, j, parent ? joints[parent] : body);
  }
  for (const L of ['L', 'R'] as const)
    for (const [name, over] of [['cap', 'upperArm'], ['elbow', 'lowerArm'], ['knee', 'lowerLeg']] as const) add(name + L, new Guard(joints[`${over}${L}`], GUARDS[name]), joints[`${over}${L}`].parent!);
  return { joints, bones, names };
}
