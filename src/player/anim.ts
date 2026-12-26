import { MathUtils } from 'three';
import type { Pose } from '../world/models/humanoid';
import type { Footing } from '../world/models/gait';
import { CARRY, GAIT } from '../data/gait';
import { ROADIE } from '../data/tuning';

const { lerp } = MathUtils;

export interface CommanderAnim {
  t: number;
  /** What the legs are doing. */
  step: Footing;
  armed: boolean;
  crouch: number;
  aim: number;
  /** Camera pitch in degrees, for aim lean. */
  aimPitch: number;
  sprint: number;
  roll: number;
  reload: number;
  swap: number;
  melee: number;
  hit: number;
  knock: number;
  dead: number;
  harvest: number;
  recoil: number;
  heavy: boolean;
  /** Turn rate (rad/s, positive turning left), for leaning into roadie-run turns. */
  turn?: number;
}

/** Resting spread of the arms (rad). */
const HANG = 0.16;
const sin = Math.sin, PI = Math.PI;

/** The body going along with the legs: hips turn with the forward leg and over the foot they stand on, the trunk turns back to where the figure faces, and the shoulders go a little against the hips. */
export function carry(f: Footing): Pose {
  const C = CARRY, against = f.swing * lerp(C.shoulders[0], C.shoulders[1], f.run);
  return {
    x: f.x,
    lift: f.y,
    z: f.z,
    feet: { at: f.feet, k: 1 },
    pelvis: [-f.lean * C.lean[0], f.yaw, f.roll],
    torso: [-f.lean * C.lean[1], -f.yaw * 0.5, -f.roll * 0.8 - f.side * 0.5],
    chest: [-f.lean * C.lean[2], -f.yaw * 0.5 + against, -f.side * 0.5],
    neck: [f.lean * C.level, -against, f.side * C.level],
  };
}
/** How far a crouching trunk bends forward (rad). */
export const huddle = (crouch: number, f: Footing, aim: number): number => crouch * (GAIT.huddle[0] + GAIT.huddle[1] * f.pace) * (1 - aim);
/** Bring the chest to bear: whatever the legs do to it is taken back, and it tips with the sight (rad), k of the way. */
export function sight(p: Pose, f: Footing, k: number, pitch: number): void {
  const [torso, chest, neck] = [p.torso!, p.chest!, p.neck!], [a, b, c] = CARRY.sight;
  torso[0] += pitch * a * k;
  chest[0] += (pitch * b + f.lean) * k;
  neck[0] += (pitch * c - f.lean * CARRY.level) * k;
  const turn = torso[1] + chest[1] + f.yaw, tip = torso[2] + chest[2] + f.roll;
  chest[1] -= turn * k * 0.85;
  neck[1] += turn * k * 0.85;
  chest[2] -= tip * k;
}
/** Arms hanging free: they swing against the legs, bent and tighter the faster one runs. */
export function swingArms(p: Pose, f: Footing, breathe = 0): void {
  const C = CARRY, sw = f.swing * lerp(C.arms[0], C.arms[1], f.run), back = f.run * C.back, bent = 0.22 + 0.12 * f.pace + C.bent * f.run, hug = HANG - 0.04 * f.run;
  p.upperArmL = [-sw - back + breathe, 0, -hug];
  p.upperArmR = [sw - back + breathe, 0, hug];
  p.lowerArmL = [bent - f.swing * C.elbow * f.pace, 0, 0];
  p.lowerArmR = [bent + f.swing * C.elbow * f.pace, 0, 0];
}

/** Commander pose from controller and weapon state. */
export function commanderPose(a: CommanderAnim): Pose {
  const sp = a.sprint, f = a.step;
  const breathe = sin(a.t * 1.7) * 0.025 * (1 - f.pace * 0.6);
  // Roadie run: low, hunched charge, rocking shoulders and the weapon held low across the chest.
  const p = carry(f) as Pose & Record<'torso' | 'chest' | 'neck', [number, number, number]>;
  p.lift! -= sp * ROADIE.drop;
  if (sp > 0) p.roll = Math.max(-ROADIE.maxLean, Math.min(ROADIE.maxLean, (a.turn ?? 0) * ROADIE.turnLean)) * sp;
  // Joint x rotation: positive tips the upper body back (the rig faces -z), negative hunches it forward.
  const low = huddle(a.crouch, f, a.aim), hunch = sp * ROADIE.hunch + low;
  p.torso[0] += -hunch * 0.6 + breathe * (1 - 0.7 * a.aim);
  p.torso[1] += f.swing * ROADIE.twist * sp;
  p.chest[0] += -hunch * 0.4 + a.recoil * 0.08;
  p.chest[2] += f.swing * ROADIE.rock * sp;
  p.neck[0] += sp * ROADIE.neck + low * 0.75;
  sight(p, f, a.aim, a.aimPitch * (PI / 180));
  p.head = [0, 0, 0];
  if (a.armed) {
    // Two-handed hold, raised to the shoulder when aiming.
    const up = 0.5 + a.aim * 0.75 - sp * 0.3;
    p.upperArmR = [up + a.recoil * 0.12, 0, -0.18];
    p.lowerArmR = [1.25 - a.aim * 0.35, 0, 0];
    p.upperArmL = [up + 0.35, 0, 0.55];
    p.lowerArmL = [0.95 - a.aim * 0.25, 0, 0];
    p.handR = [-0.2, 0, 0];
    p.handL = [-0.2, 0, 0];
    p.shoulderL = [0, -0.25, 0];
    if (a.reload > 0) {
      const k = sin(a.reload * PI);
      p.upperArmL![0] -= k * 0.9;
      p.lowerArmL![0] += k * 0.4;
      p.chest[1] += k * 0.15;
    }
    if (a.swap > 0) {
      const k = sin(a.swap * PI);
      p.upperArmR![0] -= k * 0.8;
      p.upperArmL![0] -= k * 0.9;
    }
    if (a.melee > 0) {
      const m = a.melee;
      const wind = m < 0.3 ? m / 0.3 : 0;
      const strike = m >= 0.3 && m < 0.55 ? (m - 0.3) / 0.25 : m >= 0.55 ? 1 - (m - 0.55) / 0.45 : 0;
      p.chest[1] += wind * 0.6 - strike * 0.7;
      p.upperArmR![0] += strike * 0.6;
      p.upperArmL![0] += strike * 0.4;
      p.torso[1] -= strike * 0.2;
    }
    if (a.harvest > 0) {
      p.upperArmL = [1.45, 0, 0.1];
      p.lowerArmL = [0.15, 0, 0];
      p.head = [-0.25, 0, 0];
    }
  } else swingArms(p, f, breathe);
  if (a.hit > 0) {
    p.chest[0] += a.hit * 0.3;
    p.head![0] += a.hit * 0.25;
  }
  const gone = Math.max(a.knock, a.dead, a.roll > 0 ? 1 : 0);
  if (gone > 0) p.feet = { at: f.feet, k: 1 - gone };
  if (a.roll > 0) {
    const r = a.roll;
    p.pitch = -r * PI * 2;
    p.pivot = 0.5;
    const tuck = sin(r * PI);
    p.lift = -tuck * 0.45;
    p.upperLegL = [1.8 * tuck, 0, 0];
    p.upperLegR = [1.8 * tuck, 0, 0];
    p.lowerLegL = [-2.2 * tuck, 0, 0];
    p.lowerLegR = [-2.2 * tuck, 0, 0];
    p.torso = [0.6 * tuck, 0, 0];
  }
  const fall = Math.max(a.knock, a.dead);
  if (fall > 0) {
    p.pitch = (p.pitch ?? 0) * (1 - fall) + 1.45 * fall;
    p.pivot = 0;
    p.lift = (p.lift ?? 0) * (1 - fall) + 0.12 * fall;
    p.roll = a.dead * 0.25;
    p.upperArmL = [0.3 * fall, 0, -0.9 * fall];
    p.upperArmR = [0.3 * fall, 0, 0.9 * fall];
    p.upperLegL = [0.2 * fall, 0, -0.1];
    p.upperLegR = [0.5 * fall, 0, 0.1];
    p.lowerLegR = [-0.6 * fall, 0, 0];
  }
  return p;
}

/** Idle for crew and friendly NPCs: breathing, weight shifts, a glance aside. */
export function idlePose(t: number, seed: number, talking: number, seated = false, step?: Footing): Pose {
  const s = seed * 1.37;
  const breathe = sin(t * 1.5 + s) * 0.03;
  const glancePhase = (t * 0.13 + s) % 1;
  const glance = glancePhase > 0.8 ? sin(((glancePhase - 0.8) / 0.2) * PI) * 0.7 : 0;
  const gest = talking * sin(t * 2.3 + s) * 0.25;
  const legs = step && !seated ? carry(step) : {}, trunk = legs.torso ?? [0, 0, 0], chest = legs.chest ?? [0, 0, 0];
  const p: Pose = {
    ...legs,
    torso: [trunk[0] + breathe, trunk[1], trunk[2]],
    chest: [chest[0] + breathe * 0.5, chest[1], chest[2]],
    head: [glance * 0.15, glance * (seed % 2 ? 1 : -1) * (1 - talking), 0],
    upperArmL: [0.05 + gest * 0.6, 0, -HANG + talking * 0.05],
    upperArmR: [0.05 - gest * 0.3, 0, HANG - talking * 0.05],
    lowerArmL: [0.25 + talking * 0.5 + gest, 0, 0],
    lowerArmR: [0.25 + talking * 0.3, 0, 0],
  };
  if (seated) {
    p.lift = -0.45;
    p.upperLegL = [1.5, 0, -0.08];
    p.upperLegR = [1.5, 0, 0.08];
    p.lowerLegL = [-1.5, 0, 0];
    p.lowerLegR = [-1.5, 0, 0];
    p.upperArmL = [0.7, 0, -0.1];
    p.upperArmR = [0.7 + gest, 0, 0.1];
    p.lowerArmL = [0.6, 0, 0];
    p.lowerArmR = [0.6, 0, 0];
  }
  return p;
}
