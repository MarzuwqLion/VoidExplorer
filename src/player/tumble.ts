import * as THREE from 'three';
import { RISE } from '../data/moves';
import { SURVIVAL } from '../data/tuning';
import type { GroundAt } from '../world/models/gait';
import type { Humanoid } from '../world/models/humanoid';
import { Limp, type Landed } from '../world/models/limp';
import { Snapshot, clearance } from '../world/models/pose';
import type { Solid } from '../world/models/ragdoll';
import type { PlayerController } from './controller';

const { clamp, smoothstep } = THREE.MathUtils;
const { knockdownTime, getupTime } = SURVIVAL;
const back = new THREE.Vector3();

/** The commander off their feet: thrown down like anyone else, and up again over one knee. */
export class Tumble {
  /** Where and how hard the body met the ground in the last update, if it did. */
  landed: Landed | null = null;
  private limp: Limp | null = null;
  private from: Snapshot | null = null;
  private dropped = false;
  /** How far they are up again, 0 to 1. */
  private up = 1;

  constructor(private rig: Humanoid) {}

  /** Lets the body fall while it is down. Returns false when it is on its feet or getting there. gun: what it loses when it dies. */
  fall(dt: number, p: PlayerController, solid: Solid | undefined, gun: THREE.Object3D | null): boolean {
    this.landed = null;
    const dead = p.state === 'dead';
    if (!dead && !(p.state === 'knockdown' && p.stateT < RISE.after)) return false;
    this.from = null;
    this.limp ??= new Limp(this.rig, { x: p.vel.x, y: p.vy, z: p.vel.z }, p.blow, solid, Math.random(), null);
    if (dead && gun && !this.dropped) {
      this.limp.drop(gun);
      this.dropped = true;
    }
    this.limp.update(dt);
    if (!dead) this.limp.near(p.pos, RISE.near, RISE.pull, dt);
    this.landed = this.limp.landed;
    return true;
  }
  /** Back on their feet. Returns how low they still are: 1 on one knee, 0 standing. t: seconds in the controller's state. */
  rise(p: PlayerController, t: number): number {
    const up = p.state === 'knockdown' || p.state === 'getup' ? clamp(((p.state === 'getup' ? knockdownTime : 0) + t - RISE.after) / (knockdownTime + getupTime - RISE.after), 0, 1) : 1;
    if (this.limp) this.from = up < 1 ? new Snapshot(this.rig) : null;
    this.limp = null;
    if (up >= 1) this.from = null;
    this.up = up;
    return this.from ? 1 - smoothstep(up, RISE.stand[0], RISE.stand[1]) : 0;
  }
  /** Blend from lying into the pose the legs carry now, on top of the ground all the way. */
  gather(ground: GroundAt | undefined): void {
    if (!this.from) return;
    const k = smoothstep(this.up, RISE.kneel[0], RISE.kneel[1]);
    this.from.blend(this.rig, k);
    const low = clearance(this.rig, ground);
    this.rig.body.position.y -= low < 0 ? low : low * (1 - k);
  }
  /** How tightly they hold on to their weapon while down and on the way up, 0 to 1. */
  get hug(): number {
    return this.limp ? smoothstep(this.limp.doll.t, 0, RISE.hug) : this.from ? 1 - smoothstep(this.up, RISE.kneel[0], RISE.kneel[1]) : 0;
  }
  /** How much of that is lying on the front, where there is no room for it under the chest. */
  get prone(): number {
    const hug = this.hug;
    return hug > 0 ? hug * smoothstep(back.setFromMatrixColumn(this.rig.joints.chest.matrixWorld, 2).y, RISE.prone[0], RISE.prone[1]) : 0;
  }
  /** Whether the weapon has to be picked up again: once, after a revival. */
  rearm(): boolean {
    const was = this.dropped && !this.limp;
    if (was) this.dropped = false;
    return was;
  }
}
