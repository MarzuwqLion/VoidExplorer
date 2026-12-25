import * as THREE from 'three';
import { buildHumanoid, applyPose, type Humanoid, type HumanoidLook } from './models/humanoid';
import { animateFace } from './models/figureMaterial';
import { idlePose } from '../player/anim';
import { FACE } from '../data/tuning';
import { active } from '../core/quality';

const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));

/** A friendly character: idle animation, blinks, turns body and head to face whoever is talking to it. */
export class Npc {
  readonly rig: Humanoid;
  readonly root: THREE.Group;
  yaw: number;
  talking = 0;
  private t = 0;
  private face: THREE.Vector3 | null = null;
  constructor(
    readonly id: string,
    look: HumanoidLook,
    readonly pos: THREE.Vector3,
    readonly baseYaw: number,
    readonly seated = false,
    private seed = 1,
  ) {
    this.rig = buildHumanoid(look);
    // Sculpt the light mesh now rather than in the middle of play.
    this.rig.setFar(true);
    this.rig.setFar(false);
    this.root = this.rig.root;
    this.root.position.copy(pos);
    this.yaw = baseYaw;
    this.root.rotation.y = baseYaw;
  }
  /** Head position in world space. */
  head(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + (this.seated ? 1.25 : 1.68), this.pos.z);
  }
  /** Look at a point (the commander's head), or null to return to idle. */
  faceToward(p: THREE.Vector3 | null): void {
    this.face = p ? p.clone() : null;
  }
  /** eye: where the camera is. People too far off to make out are neither posed nor drawn. */
  update(dt: number, eye?: THREE.Vector3): void {
    this.t += dt;
    this.root.visible = !eye || eye.distanceToSquared(this.pos) < active.q.people ** 2;
    if (!this.root.visible) return;
    if (eye) this.rig.setFar(eye.distanceToSquared(this.pos) > active.q.figureNear ** 2);
    const want = this.face ? Math.atan2(-(this.face.x - this.pos.x), -(this.face.z - this.pos.z)) : this.baseYaw;
    let d = want - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * 4);
    this.root.rotation.y = this.yaw;
    this.talking += ((this.face ? 1 : 0) - this.talking) * Math.min(1, dt * 3);
    applyPose(this.rig, idlePose(this.t, this.seed, this.talking, this.seated));
    if (this.face && this.talking > 0.01) {
      // The head leads the body round and tilts toward the commander's eye line.
      const hd = this.head();
      const pitch = Math.atan2(this.face.y - hd.y, Math.hypot(this.face.x - hd.x, this.face.z - hd.z));
      this.rig.head.rotation.y += clamp(d, FACE.headYaw) * this.talking;
      this.rig.head.rotation.x += clamp(pitch, FACE.headPitch) * this.talking;
    }
    animateFace(this.rig.face, this.t, this.seed, this.talking);
  }
}
