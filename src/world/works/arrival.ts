import * as THREE from 'three';
import { SHIP_LOOK } from '../../data/planets';
import { ARRIVE } from '../../data/works';
import type { Fx } from '../fx';
import { rigShuttle } from '../models/shuttle';
import { spaceTime } from '../star';
import { smooth, type Hear } from './gates';
import { poolMaterial } from './shaft';

/**
 * The shuttle flying in to a pad: down a steep glide from behind, a hover while anyone stands where it wants to sit,
 * then onto the ground and the ramp comes down.
 */
export class Arrival {
  private t = 0;
  private down = 0;
  private ramp = 0;
  private blockedFor = 0;
  private washed = 0;
  private ahead: THREE.Vector3;
  /** The engines' light on the ground under it. */
  readonly pool = new THREE.Mesh(new THREE.CircleGeometry(ARRIVE.pool.wide, 40).rotateX(-Math.PI / 2), poolMaterial(SHIP_LOOK.burn));
  /** It stands on its pad with the ramp down. */
  done = false;
  /** It has touched the ground. */
  landed = false;

  constructor(
    private craft: THREE.Group,
    readonly pad: THREE.Vector3,
    readonly yaw: number,
  ) {
    this.ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    craft.rotation.set(0, yaw, 0);
    this.pool.position.copy(pad).y += ARRIVE.pool.lift;
    this.pool.renderOrder = 2;
    this.place(0);
    rigShuttle(craft, 1, ARRIVE.power[0]);
  }
  /** How high it is above the pad (m). */
  get height(): number {
    return this.craft.position.y - this.pad.y;
  }
  /** Whether a point lies in the strip it sets down on. */
  under(p: THREE.Vector3Like): boolean {
    const x = p.x - this.pad.x, z = p.z - this.pad.z, along = x * this.ahead.x + z * this.ahead.z, across = x * this.ahead.z - z * this.ahead.x;
    return Math.abs(across) < ARRIVE.clear[0] && Math.abs(along) < ARRIVE.clear[1];
  }
  private place(k: number): void {
    // Most of the way is covered early, and height is kept longest, so it clears what stands round the pad.
    const far = (1 - k) ** 3, high = ARRIVE.hover + (ARRIVE.high - ARRIVE.hover) * (1 - k) ** 2;
    this.craft.position.copy(this.pad).addScaledVector(this.ahead, -ARRIVE.back * far).y += high * (1 - smooth(this.down)) + Math.sin(this.t * 2.1) * 0.07 * (1 - this.down);
    this.craft.rotation.x = ARRIVE.flare * Math.sin(Math.PI * Math.min(1, k)) ** 0.8 * (1 - this.down);
  }

  /** blocked: someone stands where it wants to sit. True on the step it touches the ground. nag: it has waited long for the pad to clear. */
  update(dt: number, blocked: boolean, fx: Fx, dust: number, hear: Hear, nag: () => void): boolean {
    if (this.done) return false;
    this.t += dt;
    spaceTime.value += dt;
    const k = Math.min(1, this.t / ARRIVE.time);
    let touched = false;
    if (k >= 1 && !this.landed) {
      if (blocked) {
        this.blockedFor += dt;
        if (this.blockedFor > ARRIVE.nag) {
          nag();
          this.blockedFor = -1e9;
        }
      } else {
        if (this.down === 0) hear('shuttle_thrust', this.pad);
        this.down = Math.min(1, this.down + dt / ARRIVE.settle);
      }
      if (this.down >= 1) {
        this.landed = touched = true;
        fx.thump(this.pad, ARRIVE.thump, dust, 4);
      }
    }
    if (this.landed) {
      this.ramp = Math.min(1, this.ramp + dt / ARRIVE.ramp);
      this.done = this.ramp >= 1;
    }
    const power = this.landed ? ARRIVE.power[1] * (1 - smooth(this.ramp * 1.6)) : ARRIVE.power[0] + (ARRIVE.power[1] - ARRIVE.power[0]) * k;
    this.place(k);
    rigShuttle(this.craft, 1 - smooth(this.ramp), power);
    // What the engines do to the ground: light, and dust driven out, both harder the lower it comes.
    const W = ARRIVE.wash, near = Math.max(0, 1 - this.height / W.from);
    this.pool.material.uniforms.uShine.value = ARRIVE.pool.shine * near ** 2 * power * (0.9 + 0.1 * Math.sin(this.t * 31));
    this.pool.visible = near > 0 && power > 0.01;
    if (!this.landed) this.washed += dt * W.rate * near;
    for (; this.washed >= 1; this.washed--) {
      const a = Math.random() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), r = W.ring * (0.5 + Math.random()), v = W.speed * (0.4 + near) * (0.7 + Math.random() * 0.6);
      fx.smoke.emit({ x: this.pad.x + x * r, y: this.pad.y + 0.2, z: this.pad.z + z * r }, { x: x * v, y: 0.3 + Math.random() * 0.9, z: z * v }, W.life, W.size[0], W.size[1], W.alpha * (0.35 + 0.65 * near), dust);
    }
    return touched;
  }
  dispose(): void {
    this.pool.removeFromParent();
    this.pool.geometry.dispose();
    this.pool.material.dispose();
  }
}
