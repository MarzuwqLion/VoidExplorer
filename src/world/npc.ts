import * as THREE from 'three';
import { buildHumanoid, applyPose, type Humanoid, type HumanoidLook } from './models/humanoid';
import { animateFace } from './models/figureMaterial';
import { takeStance } from './models/stance';
import { STANCES } from '../data/figures';
import { idlePose } from '../player/anim';
import { FACE, TURN } from '../data/tuning';
import { FIGURE } from '../data/figures';
import { Gait, type GroundAt } from './models/gait';
import { Speech } from './speech';
import { active } from '../core/quality';

const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));

/** A friendly character: idle animation, blinks, turns body and head to face whoever is talking to it. */
export class Npc {
  readonly rig: Humanoid;
  readonly root: THREE.Group;
  yaw: number;
  /** How far they have turned to whoever faces them, and how much their hands move as they speak, 0 to 1. */
  talking = 0;
  gesture = 0;
  readonly speech = new Speech();
  /** What they stand on. */
  ground: GroundAt | undefined;
  private gait: Gait;
  private t = 0;
  /** Turning, rad/s. */
  private spin = 0;
  private face: THREE.Vector3 | null = null;
  constructor(
    readonly id: string,
    private look: HumanoidLook,
    readonly pos: THREE.Vector3,
    readonly baseYaw: number,
    readonly seated = false,
    private seed = 1,
  ) {
    this.rig = buildHumanoid(look);
    this.gait = new Gait((look.height ?? FIGURE.height) / FIGURE.height, look.build, seed);
    // Sculpt the light mesh now rather than in the middle of play.
    this.rig.setFar(true);
    this.rig.setFar(false);
    this.root = this.rig.root;
    this.root.position.copy(pos);
    this.yaw = baseYaw;
    this.root.rotation.y = baseYaw;
  }
  get skin(): number {
    return this.look.skin;
  }
  /** Head position in world space. */
  head(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + (this.seated ? 1.25 : 1.68), this.pos.z);
  }
  /** Look at a point (the commander's head), or null to return to idle. */
  faceToward(p: THREE.Vector3 | null): void {
    this.face = p ? p.clone() : null;
    if (!p) this.speech.say('');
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
    this.spin += (clamp(d * TURN.pull, TURN.most) - this.spin) * Math.min(1, dt * TURN.start);
    this.yaw += this.spin * dt;
    this.root.rotation.y = this.yaw;
    this.talking += ((this.face ? 1 : 0) - this.talking) * Math.min(1, dt * 3);
    this.gesture += ((this.speech.speaking ? 1 : 0) - this.gesture) * Math.min(1, dt * 3);
    applyPose(this.rig, idlePose(this.t, this.seed, this.gesture, this.seated, this.seated ? undefined : this.gait.update(dt, this.root.position, this.yaw, {}, this.ground)));
    const stance = this.seated ? undefined : this.look.stance;
    if (stance) {
      takeStance(this.rig, stance, this.look.build, this.t + this.seed, this.gesture);
      this.rig.head.rotation.x -= (STANCES[stance].look ?? 0) * (1 - this.talking);
    }
    if (this.face && this.talking > 0.01) {
      // The head leads the body round and tilts toward the commander's eye line.
      const hd = this.head();
      const pitch = Math.atan2(this.face.y - hd.y, Math.hypot(this.face.x - hd.x, this.face.z - hd.z));
      this.rig.head.rotation.y += clamp(d, FACE.headYaw) * this.talking;
      this.rig.head.rotation.x += clamp(pitch, FACE.headPitch) * this.talking;
    }
    animateFace(this.rig.face, this.t, this.seed, this.speech.update(dt), this.look.mood ?? 0);
  }
}
