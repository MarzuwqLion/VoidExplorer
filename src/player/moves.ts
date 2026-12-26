import { MathUtils } from 'three';
import { ROLL, STRIKE } from '../data/moves';
import type { JointName, Pose } from '../world/models/humanoid';

const { lerp, smoothstep } = MathUtils;
type V3 = readonly [number, number, number];
type Part = Partial<Record<JointName, V3>>;

/** Turn joints toward others, k of the way. */
function toward(p: Pose, to: Part, k: number): void {
  if (k <= 0) return;
  for (const n in to) {
    const j = n as JointName, a = p[j] ?? [0, 0, 0], b = to[j]!;
    p[j] = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  }
}
const between = (t: number, [a, b, c, d]: readonly [number, number, number, number]): number => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));

/** How far a roll (0 to 1) has left the legs behind: 0 still or again running, 1 all of the body on the ground. */
export const rolling = (r: number): number => (r > 0 && r < 1 ? smoothstep(r, 0, ROLL.off) * (1 - smoothstep(r, ROLL.on, 1)) : 0);
/** Height of the leap at the start of a roll (m). */
export const leap = (r: number): number => ROLL.hop * between(r, ROLL.dive);

/** Head first toward the ground, over one shoulder with everything drawn in, and back onto the feet. The height comes from whatever touches the ground. */
export function rollOver(p: Pose, r: number): void {
  const R = ROLL, tuck = between(r, R.tuck), t = Math.min(1, r / R.done);
  p.pitch = -Math.PI * 2 * lerp(smoothstep(t, 0, 1), t, R.even);
  p.pivot = R.pivot;
  p.roll = R.shoulder * Math.sin(Math.PI * t);
  toward(p, R.reach, between(r, R.dive));
  toward(p, R.curl, tuck);
  toward(p, R.land, smoothstep(r, R.squat[0], R.squat[1]));
  if (p.feet) p.feet = { at: p.feet.at, k: 1 - rolling(r) };
}

/** Where a strike is at m (0 to 1): drawn back, and landed. */
export function strikeAt(m: number): { back: number; hit: number } {
  const S = STRIKE, go = smoothstep(m, S.back, S.hit);
  return { back: smoothstep(m, 0, S.back) * (1 - go), hit: go * (1 - smoothstep(m, S.stay, 1)) };
}
/** The trunk winds up, throws its weight behind the weapon and comes back. */
export function strike(p: Pose, m: number): void {
  const S = STRIKE, { back, hit } = strikeAt(m);
  for (const [to, k] of [[S.wound, back], [S.landed, hit]] as const)
    for (const n of ['torso', 'chest', 'neck'] as const) {
      const a = p[n] ?? [0, 0, 0], b = to[n];
      p[n] = [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
    }
  p.z = (p.z ?? 0) - S.lunge[0] * (hit - back * 0.4);
  p.lift = (p.lift ?? 0) - S.lunge[1] * Math.max(hit, back * 0.5);
}
