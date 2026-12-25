import * as THREE from 'three';
import { ARRIVAL, DEPARTURE } from '../data/tuning';
import type { MissionPlanet } from '../data/names';
import type { CameraRig } from '../player/camera';
import type { WalkWorld } from '../world/walkWorld';
import type { Fx } from '../world/fx';
import { rigShuttle } from '../world/models/shuttle';
import { spaceTime } from '../world/star';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
};

/**
 * Staged shots around a mission. On landing the camera starts high over the pad and comes down to the commander's
 * shoulder, faster as soon as the player does anything. On leaving it stands back and watches the shuttle climb away.
 * Both are laid over the picture only: aiming, movement and the bots never see them.
 */
export class Staging {
  private t = -1;
  private from = { yaw: 0, pitch: 0, x: 0, z: 0 };
  private craft: THREE.Group | null = null;
  private pad = new THREE.Vector3();
  private away = 0;
  private cam: CameraRig;
  private m = new THREE.Matrix4();
  constructor(
    private world: WalkWorld,
    private ground: (x: number, z: number) => number,
  ) {
    this.cam = world.cam;
  }

  /** Begin the landing shot. */
  land(planet: MissionPlanet): void {
    const { from, look } = ARRIVAL[planet], p = this.world.player.pos, yaw = (this.cam.yaw * Math.PI) / 180;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const at = p.clone().addScaledVector(right, from[0]).addScaledVector(ahead, -from[2]);
    at.y = Math.max(p.y, this.ground(at.x, at.z)) + from[1];
    const to = p.clone().addScaledVector(right, look[0]).addScaledVector(ahead, look[2]).addScaledVector(UP, look[1]);
    this.place(at, to, this.cam.fov);
    this.cam.staged.k = 1;
    this.t = 0;
    this.from = { yaw: this.cam.yaw, pitch: this.cam.pitch, x: p.x, z: p.z };
  }
  private place(at: THREE.Vector3, to: THREE.Vector3, fov: number): void {
    const s = this.cam.staged;
    s.pos.copy(at);
    s.quat.setFromRotationMatrix(this.m.lookAt(at, to, UP));
    s.fov = fov;
  }
  /** Whether the picture still belongs to the staged shot, so the combat read-outs stay away. */
  get showing(): boolean {
    return this.cam.staged.k > 0.35;
  }

  /** Per drawn frame: bring the landing shot down to the commander. */
  render(dt: number): void {
    if (this.t < 0 || this.craft) return;
    const p = this.world.player.pos, f = this.from, c = this.cam;
    const acted = Math.abs(c.yaw - f.yaw) + Math.abs(c.pitch - f.pitch) > 2 || Math.hypot(p.x - f.x, p.z - f.z) > 0.3 || c.kickPitch > 0;
    this.t += (dt / ARRIVAL.time) * (acted ? ARRIVAL.hurry : 1);
    c.staged.k = 1 - smooth((this.t - ARRIVAL.hold) / (1 - ARRIVAL.hold));
    if (this.t >= 1) {
      c.staged.k = 0;
      this.t = -1;
    }
  }

  /** Begin the lift-off. The commander is aboard. */
  leave(shuttle: THREE.Group): void {
    const D = DEPARTURE, p = this.world.player.pos;
    this.craft = shuttle;
    this.pad.copy(shuttle.position);
    this.away = 0;
    const out = p.clone().sub(this.pad).setY(0).normalize(), right = new THREE.Vector3(-out.z, 0, out.x), top = this.pad.clone().addScaledVector(UP, 4.5);
    let at = p.clone();
    for (const s of [1, -1]) {
      at = this.pad.clone().addScaledVector(out, D.dist).addScaledVector(right, D.side * s);
      at.y = this.ground(at.x, at.z) + D.up;
      if (this.world.physics.clear(at, top)) break;
    }
    this.place(at, this.pad.clone().addScaledVector(UP, 2), 46);
    this.cam.staged.k = 1;
  }
  /** Fly the shuttle. True once it is time to leave the scene. */
  fly(dt: number, fx: Fx, dust: number): boolean {
    const D = DEPARTURE, s = this.craft;
    if (!s) return true;
    this.away += dt;
    const t = Math.max(0, this.away - D.spool), up = 0.5 * D.climb * t * t, yaw = s.rotation.y;
    // Engines light while the ramp comes up; the craft leaves the ground once it is shut.
    spaceTime.value += dt;
    rigShuttle(s, smooth(this.away / D.spool), 0.5 + 1.6 * smooth(this.away / (D.spool * 1.4)));
    s.position.set(this.pad.x - Math.sin(yaw) * up * 0.35, this.pad.y + up + (t > 0 ? 0 : Math.sin(this.away * 60) * 0.012), this.pad.z - Math.cos(yaw) * up * 0.35);
    s.rotation.x = -D.tilt * Math.min(1, t / 1.6);
    // Downwash until it is well clear of the ground.
    if (up < 9) {
      const a = this.away * 37, r = 2.4;
fx.downwash(new THREE.Vector3(this.pad.x + Math.cos(a) * r, this.pad.y + 0.3, this.pad.z + Math.sin(a) * r), dust);
    }
    this.place(this.cam.staged.pos.clone(), s.position.clone().addScaledVector(UP, 2), 46);
    return this.away >= D.time;
  }
}
