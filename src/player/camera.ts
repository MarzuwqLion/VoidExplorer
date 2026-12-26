import * as THREE from 'three';
import { SCAN_CAMERA } from '../data/scan';
import { FEEL, BODY, SHAKE, TALK_SHOTS } from '../data/tuning';
import type { PhysicsWorld } from '../world/physics';
import type { PlayerController } from './controller';
import type { Shot } from './shots';

const DEG = Math.PI / 180;
interface Framing {
  behind: number;
  right: number;
  height: number;
  fov: number;
}
/** Smooth handheld noise in -1..1 from layered sines; k picks an independent channel. */
function noise(t: number, k: number): number {
  return Math.sin(t + k * 12.9898) * 0.5 + Math.sin(t * 2.13 + k * 78.233) * 0.3 + Math.sin(t * 3.71 + k * 37.719) * 0.2;
}
function lerpF(a: Framing, b: Framing, k: number): void {
  a.behind += (b.behind - a.behind) * k;
  a.right += (b.right - a.right) * k;
  a.height += (b.height - a.height) * k;
  a.fov += (b.fov - a.fov) * k;
}

/** Over-the-right-shoulder camera with collision, framing blends, recoil kick, shake and a dialogue shot. */
export class CameraRig {
  yaw = 0;
  pitch = -8;
  kickPitch = 0;
  kickYaw = 0;
  shoulder = 1;
  /** The commander works with the left hand: watch over that shoulder. */
  working = false;
  private shoulderCur = 1;
  /** How fast it changes sides (1/s): slower for work, and on the way back from it. */
  private sideRate = 10;
  readonly cur: Framing = { behind: FEEL.camBehind, right: FEEL.camRight, height: FEEL.camHeight, fov: FEEL.camFov };
  readonly pos = new THREE.Vector3();
  readonly prevPos = new THREE.Vector3();
  readonly pivot = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly prevQuat = new THREE.Quaternion();
  fov = FEEL.camFov;
  private prevFov = FEEL.camFov;
  /** Distance from camera to the commander's head, for fading. */
  headDist = 3;
  trauma = 0;
  /** Rise and fall of the commander's body, 1 as it comes down on a foot, -1 between steps. */
  beat = 0;
  /** Which leg is ahead: 1 left, -1 right. */
  swing = 0;
  private shakeT = 0;
  /** 0 to 1 blend into the roadie run's bob, sway and handheld shake. */
  private runK = 0;
  /** Current dialogue shot, if any (read by tests). */
  dialogue: Shot | null = null;
  private dBlend = 0;
  private cutNow = false;
  private shotT = 0;
  /** A staged shot laid over the view (landing, lift-off): where from, and how much of it shows. The game itself never sees it. */
  readonly staged = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 45, k: 0 };
  shakeEnabled = true;

  /** Forward vector including recoil kick. */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    const y = (this.yaw + this.kickYaw) * DEG, p = (this.pitch + this.kickPitch) * DEG;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  }
  look(dxDeg: number, dyDeg: number): void {
    this.yaw -= dxDeg;
    this.pitch = Math.max(BODY.pitchMin, Math.min(BODY.pitchMax, this.pitch + dyDeg));
    if (this.yaw > 360 || this.yaw < -360) this.yaw %= 360;
  }
  addKick(deg: number, side = 0): void {
    this.kickPitch += deg * FEEL.recoilScale;
    this.kickYaw += side * FEEL.recoilScale;
  }
  addShake(v: number): void {
    this.trauma = Math.min(1, this.trauma + v * FEEL.shakeScale);
  }
  /** Move into a conversation shot, or cut straight to it. Null returns to the game view. */
  setDialogue(shot: Shot | null, cut = false): void {
    this.dialogue = shot;
    this.shotT = 0;
    if (cut) {
      this.dBlend = 1;
      this.cutNow = true;
    }
  }
  /** 0 to 1, how far into the roadie run the camera is. */
  get runAmount(): number {
    return this.runK;
  }
  get inDialogue(): boolean {
    return this.dBlend > 0.01;
  }

  update(dt: number, p: PlayerController, physics: PhysicsWorld, opts: { aiming: boolean; running: boolean }): void {
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.prevFov = this.fov;
    // Recoil recovery.
    const rec = Math.min(1, FEEL.kickRecovery * dt);
    this.kickPitch -= this.kickPitch * rec;
    this.kickYaw -= this.kickYaw * rec;
    this.trauma = Math.max(0, this.trauma - dt * SHAKE.decay);
    this.runK += ((opts.running ? 1 : 0) - this.runK) * Math.min(1, dt * 6);
    const side = this.working ? -1 : this.shoulder;
    if (this.working) this.sideRate = SCAN_CAMERA.rate;
    else if (Math.abs(side - this.shoulderCur) < 0.02 || opts.aiming) this.sideRate = 10;
    this.shoulderCur += (side - this.shoulderCur) * Math.min(1, dt * this.sideRate);

    const crouchDrop = p.crouched ? (FEEL.camHeight - 1.05) * (1 - p.popUp) : 0;
    let target: Framing;
    let blend = 0.25;
    if (opts.aiming) {
      target = { behind: FEEL.aimBehind, right: FEEL.aimRight, height: FEEL.aimHeight - crouchDrop, fov: FEEL.aimFov };
      blend = FEEL.aimBlend;
    } else if (this.working) {
      const { behind, right, height, fov } = SCAN_CAMERA;
      target = { behind, right, height: height - crouchDrop, fov };
      blend = SCAN_CAMERA.blend;
    } else if (opts.running) {
      target = { behind: FEEL.runBehind, right: FEEL.runRight, height: FEEL.runHeight, fov: FEEL.runFov };
    } else {
      target = { behind: FEEL.camBehind, right: FEEL.camRight, height: FEEL.camHeight - crouchDrop, fov: FEEL.camFov };
    }
    lerpF(this.cur, target, 1 - Math.exp((-dt * 3) / blend));
    // The camera dips each time the body comes down on a foot.
    const bob = -0.5 * this.beat * FEEL.runBob * this.runK;

    const yaw = this.yaw * DEG;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const fwd = this.forward();
    const leanOff = p.lean * BODY.leanDistance;
    this.pivot.set(p.pos.x, p.pos.y + this.cur.height + bob, p.pos.z).addScaledVector(right, leanOff);
    const anchor = new THREE.Vector3(p.pos.x, this.pivot.y, p.pos.z);
    const desired = this.pivot.clone().addScaledVector(fwd, -this.cur.behind).addScaledVector(right, this.cur.right * this.shoulderCur);
    // Sphere-cast from the commander's head out to the desired spot.
    const dir = desired.clone().sub(anchor);
    const len = dir.length();
    dir.normalize();
    const r = 0.22;
    const toi = physics.sphereCast(anchor, dir, r, len);
    const dist = toi === null ? len : Math.max(0.05, toi - 0.02);
    const camPos = anchor.clone().addScaledVector(dir, dist);
    this.headDist = camPos.distanceTo(new THREE.Vector3(p.pos.x, p.pos.y + p.height * 0.85, p.pos.z));

    // Orientation looks along forward.
    const m = new THREE.Matrix4().lookAt(camPos, camPos.clone().add(fwd), new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    let fov = this.cur.fov;

    // Dialogue shot blend.
    const dTarget = this.dialogue ? 1 : 0;
    const dr = dt / FEEL.dialogueBlend;
    this.dBlend += Math.max(-dr, Math.min(dr, dTarget - this.dBlend));
    if (this.dBlend > 0 && this.dialogue) {
      const k = this.dBlend * this.dBlend * (3 - 2 * this.dBlend);
      const { pos, look } = this.dialogue;
      this.shotT += dt;
      camPos.lerp(pos, k).addScaledVector(look.clone().sub(pos).normalize(), Math.min(TALK_SHOTS.driftMax, this.shotT * TALK_SHOTS.drift) * k);
      const dm = new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0));
      q.slerp(new THREE.Quaternion().setFromRotationMatrix(dm), k);
      fov += (this.dialogue.fov - fov) * k;
    }
    // Shake: impact trauma plus the roadie run's handheld floor, and stride sway; held still in conversations.
    const calm = 1 - this.dBlend;
    const tr = Math.max(this.trauma, this.runK * FEEL.runShake);
    this.shakeT += dt * SHAKE.freq * (1 + this.trauma);
    if (this.shakeEnabled && calm > 0 && (tr > 0.001 || this.runK > 0.001)) {
      const s = tr * tr * calm;
      const sway = this.swing * FEEL.runRoll * this.runK * calm;
      const e = new THREE.Euler(noise(this.shakeT, 1) * SHAKE.maxDeg * s * DEG, noise(this.shakeT, 2) * SHAKE.maxDeg * s * DEG, (noise(this.shakeT, 3) * SHAKE.maxRoll * s + sway) * DEG, 'YXZ');
      q.multiply(new THREE.Quaternion().setFromEuler(e));
      camPos.addScaledVector(right, noise(this.shakeT, 4) * SHAKE.maxMove * s).y += noise(this.shakeT, 5) * SHAKE.maxMove * s;
    }
    this.pos.copy(camPos);
    this.quat.copy(q);
    this.fov = fov;
    if (this.cutNow) this.snap();
    this.cutNow = false;
  }

  /** Snap without interpolation (scene start, teleports). */
  snap(): void {
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.prevFov = this.fov;
  }

  apply(cam: THREE.PerspectiveCamera, alpha: number): void {
    cam.position.lerpVectors(this.prevPos, this.pos, alpha);
    cam.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha);
    let f = this.prevFov + (this.fov - this.prevFov) * alpha;
    const g = this.staged;
    if (g.k > 0) {
      cam.position.lerp(g.pos, g.k);
      cam.quaternion.slerp(g.quat, g.k);
      f += (g.fov - f) * g.k;
    }
    if (Math.abs(cam.fov - f) > 0.01) {
      cam.fov = f;
      cam.updateProjectionMatrix();
    }
  }
}
