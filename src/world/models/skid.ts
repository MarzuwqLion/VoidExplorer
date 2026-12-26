import * as THREE from 'three';
import { FALL, SKID } from '../../data/fall';
import type { EnemyVisualState } from './enemyModels';
import type { Landed } from './limp';

const Y = new THREE.Vector3(0, 1, 0);

/** What is left of a run when a beast or a machine dies: it skids on over the ground, pushed by the last hit, until friction or a wall stops it. */
export class Skid {
  /** It hit the ground in the last update. */
  landed: Landed | null = null;
  /** How far the body has come from where it was hit, in the space of its root (m). */
  readonly off = new THREE.Vector3();
  /** Which side it goes down on: 1 left, -1 right. */
  side: 1 | -1 = 1;
  private vel = new THREE.Vector3();
  private last = new THREE.Vector3(Infinity, 0, 0);
  private way = new THREE.Vector3();
  private t = -1;

  /** hits: when it meets the ground after the last hit (s), how hard (m/s) and how big it is there against a person. r: how far its middle is from its side (m). */
  constructor(private root: THREE.Object3D, private hits: readonly (readonly [number, number, number])[], private r: number) {}

  /** Alive: remembers how fast it goes. */
  watch(dt: number): void {
    const at = this.root.position;
    if (dt > 1e-5) this.vel.subVectors(at, this.last).divideScalar(dt).setY(0).clampLength(0, FALL.fastest);
    this.last.copy(at);
  }
  /** Dead. */
  go(dt: number, s: EnemyVisualState): void {
    const { vel, way, root, off } = this, at = root.position, turn = root.rotation.y;
    if (this.t < 0) {
      if (s.blow) {
        vel.x += s.blow.push.x * SKID.push;
        vel.z += s.blow.push.z * SKID.push;
        off.set(s.blow.push.x, 0, s.blow.push.z).applyAxisAngle(Y, -turn);
        this.side = off.x > 0 ? -1 : 1;
      }
      this.t = 0;
    }
    const was = this.t;
    this.t += dt;
    const v = Math.hypot(vel.x, vel.z), floor = (): number => (s.solid ? s.solid.ground(at.x + way.x, at.y + way.y, at.z + way.z) : at.y) ?? at.y;
    if (v > 0) {
      const k = Math.max(0, v - SKID.friction * dt) / v, from = way.clone().add(at).setY(at.y + way.y + this.r);
      vel.x *= k;
      vel.z *= k;
      const to = from.clone();
      to.x += vel.x * dt + (vel.x / v) * SKID.wall;
      to.z += vel.z * dt + (vel.z / v) * SKID.wall;
      if (s.solid?.wall?.(from, to)) vel.set(0, vel.y, 0);
      way.x += vel.x * dt;
      way.z += vel.z * dt;
    }
    // Down with the ground, or through the air where it ends.
    if (v > 0 || vel.y < 0) {
      const drop = at.y + way.y - floor();
      vel.y = drop > FALL.ledge ? vel.y - SKID.gravity * dt : 0;
      way.y = vel.y < 0 ? Math.max(way.y + vel.y * dt, way.y - drop) : way.y - drop;
    }
    off.copy(way).applyAxisAngle(Y, -turn);
    const hit = this.hits.find(([when]) => was < when && this.t >= when);
    this.landed = hit ? { at: way.clone().add(at), speed: hit[1], size: hit[2] } : null;
  }
}
