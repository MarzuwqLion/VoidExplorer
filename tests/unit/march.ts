import * as THREE from 'three';
import { LEG } from '../../src/data/figures';
import { SOLE } from '../../src/data/gait';
import { SIM } from '../../src/data/tuning';
import { Gait, type Carriage, type Footing, type GroundAt, type Landing } from '../../src/world/models/gait';

/** Where somebody is going, as they see it (m/s), and how fast they turn (rad/s). */
export interface Way { right?: number; ahead?: number; spin?: number; as?: Carriage }

/** Moves a figure about as the game does, for tests of what its feet make of it. */
export class March {
  readonly gait: Gait;
  readonly at = new THREE.Vector3();
  yaw = 0;
  t = 0;
  /** Every foot that came down so far. */
  readonly landed: Landing[] = [];
  private vel = [0, 0];
  constructor(readonly ground?: GroundAt, readonly scale = 1, wide = 1, readonly hz: number = SIM.hz) {
    this.gait = new Gait(scale, wide);
    this.at.y = ground?.(0, 0, 0) ?? 0;
  }
  step(w: Way = {}): Footing {
    const dt = 1 / this.hz, most = 30 * dt, want = [w.right ?? 0, w.ahead ?? 0];
    for (const a of [0, 1]) this.vel[a] += THREE.MathUtils.clamp(want[a] - this.vel[a], -most, most);
    this.yaw += (w.spin ?? 0) * dt;
    this.t += dt;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), [r, f] = this.vel;
    this.at.x += (c * r - s * f) * dt;
    this.at.z += (-s * r - c * f) * dt;
    this.at.y = this.ground?.(this.at.x, this.at.z, this.at.y) ?? 0;
    const out = this.gait.update(dt, this.at, this.yaw, w.as, this.ground);
    this.landed.push(...this.gait.landed.map((l) => ({ ...l })));
    return out;
  }
  go(seconds: number, w: Way = {}, each?: (f: Footing) => void): this {
    for (let i = 0; i < Math.round(seconds * this.hz); i++) {
      const f = this.step(w);
      each?.(f);
    }
    return this;
  }
  /** Three places under a foot in the world: heel, ball and tip of the toes. */
  sole(i: number): [heel: THREE.Vector3, ball: THREE.Vector3, tip: THREE.Vector3] {
    const f = this.gait.out.feet[i], k = this.scale, turn = new THREE.Euler(-f.pitch, f.yaw + this.yaw, 0, 'YXZ'), n = this.yaw, A = new THREE.Vector3(f.x * Math.cos(n) + f.z * Math.sin(n), f.y, -f.x * Math.sin(n) + f.z * Math.cos(n)).add(this.at);
    const heel = new THREE.Vector3(0, -SOLE.ankle * k, SOLE.heel * k).applyEuler(turn).add(A), joint = new THREE.Vector3(0, -LEG.toe[0] * k, LEG.toe[1] * k).applyEuler(turn).add(A), under = (LEG.toe[0] - SOLE.ankle) * k;
    // From the ball on, the sole goes with the toes.
    turn.x += f.toe;
    return [heel, new THREE.Vector3(0, under, 0).applyEuler(turn).add(joint), new THREE.Vector3(0, under, (SOLE.ball - SOLE.tip) * k).applyEuler(turn).add(joint)];
  }
}
