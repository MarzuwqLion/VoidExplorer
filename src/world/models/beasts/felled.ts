import { MathUtils } from 'three';
import { FELLED, LIMBS } from '../../../data/fall';
import type { Leg } from './beast';

const { clamp } = MathUtils;
type Turns = [number, number, number];
/** The same angle, by whole turns nearest to another: legs swing under the body, never over its back. */
const near = (to: number, a: number): number => to + Math.PI * 2 * Math.round((a - to) / (Math.PI * 2));

/** The legs of a beast that goes down: they give way, fly up, kick a little and come to lie on the ground, each in its own way. */
export class FelledLegs {
  /** Swing, hip and knee of each leg (rad), and how fast they turn. */
  private at: Turns[] = [];
  private vel: Turns[] = [];

  /** len: thigh and shin (m); hip: how far out and up the legs start from the middle of the body (m). */
  constructor(private legs: Leg[], private who: keyof typeof FELLED, private len: readonly [number, number], private hip: readonly [number, number], private seed: number) {}

  /** t: seconds since the last hit; high: how high the body's middle is over the ground (m); roll: how far it has gone over (rad). */
  update(dt: number, t: number, high: number, roll: number): void {
    const { legs, at, vel, seed } = this, F = FELLED[this.who], M = LIMBS, [a, b] = this.len, [out, up] = this.hip, m = legs.length, sin = Math.sin(roll), cos = Math.cos(roll);
    if (!at.length) for (const l of legs) {
      at.push([l.swing.rotation.x, l.hip.rotation.z, l.knee.rotation.z]);
      vel.push([0, 0, 0]);
    }
    const kick = M.kick[0] * Math.exp(-t * M.kick[2]), whole = a + b;
    /** Hip and knee angles, from the straight line to the foot, for a foot at this distance. */
    const fold = (d: number): [number, number] => [Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))];
    legs.forEach((l, i) => {
      const own = (i + Math.floor(seed * m)) % m, swing = F.fan[i] + (((seed * (i + 3) * 3.7) % 1) - 0.5) * F.stray, over = high + sin * l.side * out + cos * up - F.sole;
      // Which way the foot meets the ground. Legs reach out to their own side; once the body lies on them they slip out over the belly, all but straight.
      const under = l.side * roll < -M.slip, reach = (under ? Math.max(M.flat, F.reach[own]) : F.reach[own]) * whole, bow = under ? -1 : 1;
      const B = cos * Math.cos(swing), size = Math.hypot(sin, B) || 1, c = Math.asin(clamp(-over / (reach * size), -1, 1));
      const way = Math.atan2(B, sin) + ((l.side > 0) !== under ? c : Math.PI - c), [open, knee] = fold(Math.min(reach, whole * 0.995));
      const goal = [swing + Math.sin(t * M.kick[1] + i * 2.3) * kick, near(way, l.side * M.hang) + l.side * open * bow, -l.side * (knee * bow + Math.max(0, Math.sin(t * M.kick[1] * 0.8 + i * 1.7)) * kick)];
      const [k, slow] = M.spring, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      for (let s = 0; s < n; s++) for (let j = 0; j < 3; j++) {
        vel[i][j] += ((goal[j] - at[i][j]) * k * (0.7 + 0.12 * own) - vel[i][j] * slow) * h;
        at[i][j] += vel[i][j] * h;
      }
      // A leg that would go into the ground folds.
      const [s, hip, bent] = at[i], x = a * Math.sin(hip) + b * Math.sin(hip + bent), y = -a * Math.cos(hip) - b * Math.cos(hip + bent), d = Math.hypot(x, y), fall = -(sin * x + cos * Math.cos(s) * y) / d;
      let [h0, k0] = [hip, bent];
      if (fall * d > over) {
        const less = Math.max(over / fall, Math.abs(b - a) + M.tight * whole), [o, k1] = fold(Math.min(less, d)), way1 = bent * l.side <= 0 ? l.side : -l.side;
        h0 = Math.atan2(x, -y) + o * way1;
        k0 = -k1 * way1;
      }
      l.swing.rotation.x = s;
      l.hip.rotation.z = h0;
      l.knee.rotation.z = k0;
    });
  }
}
