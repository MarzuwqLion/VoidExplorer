import * as THREE from 'three';
import { FEEL, MELEE, SURVIVAL } from '../../src/data/tuning';
import type { PlayerController, PlayerState } from '../../src/player/controller';
import type { WeaponPose } from '../../src/player/view';
import { CommanderView } from '../../src/player/view';
import type { Solid } from '../../src/world/models/ragdoll';

/** The commander's view driven through one of the big moves, as the controller would. */
export class Stunt {
  readonly view = new CommanderView(true, true);
  readonly p = { prev: new THREE.Vector3(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, facing: 0, prevFacing: 0, state: 'move' as PlayerState, stateT: 0, aiming: false, sprinting: false, crouched: false, popUp: 0, grounded: true, blow: null as PlayerController['blow'] };
  /** What the weapon and the hands are doing. */
  readonly w: WeaponPose = { current: 'rifle', reload: 0, swap: 0, recoil: 0, scan: null, hit: 0, aimPitch: 0, heal: -1 };
  private way = new THREE.Vector3();

  constructor(readonly ground: (x: number, z: number) => number, readonly hz = 60, private speed = 0) {
    this.view.ground = ground;
    this.view.solid = { ground: (x, _y, z) => ground(x, z) } satisfies Solid;
    this.p.vel.z = -speed;
  }
  go(time: number, each?: (t: number) => void): this {
    const { p } = this, dt = 1 / this.hz, ends: Partial<Record<PlayerState, [number, PlayerState]>> = { roll: [FEEL.rollTime, 'move'], melee: [MELEE.time, 'move'], knockdown: [SURVIVAL.knockdownTime, 'getup'], getup: [SURVIVAL.getupTime, 'move'] };
    for (let i = 0; i < Math.round(time * this.hz); i++) {
      p.prev.copy(p.pos);
      p.prevFacing = p.facing;
      p.stateT += dt;
      const end = ends[p.state];
      if (end && p.stateT >= end[0]) this.become(end[1]);
      if (p.state === 'roll') p.vel.copy(this.way).multiplyScalar(FEEL.rollDistance / FEEL.rollTime);
      else if (p.state === 'move') p.vel.set(0, 0, -this.speed);
      else if (p.state === 'dead') p.vel.set(0, 0, 0);
      else p.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
      p.pos.addScaledVector(p.vel, dt);
      p.pos.y = this.ground(p.pos.x, p.pos.z);
      this.view.update(dt, 1, p as unknown as PlayerController, this.w, 3);
      each?.((i + 1) * dt);
    }
    return this;
  }
  become(state: PlayerState, way?: THREE.Vector3): this {
    this.p.state = state;
    this.p.stateT = 0;
    if (state === 'roll' && way) {
      this.way.copy(way);
      this.p.facing = Math.atan2(-way.x, -way.z);
    }
    return this;
  }
}
