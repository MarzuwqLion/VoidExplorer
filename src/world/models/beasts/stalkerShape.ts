import * as THREE from 'three';
import { BEAST } from '../../../data/figures';
import { valueNoise } from '../../../core/rng';
import type { Finish } from '../../sculpt/figure';
import type { Vec3 } from '../../sculpt/sdf';
import { horn, legBones, legReach, type BoneDef, type SculptJob } from './beast';

/** Proportions of a stalker or the matriarch, authored at stalker size and multiplied by s. */
export interface StalkerPlan {
  s: number;
  alpha: boolean;
  len: readonly [number, number];
  splay: number;
  bend: number;
  /** Body height (m). */
  h: number;
  hipX: number;
}
export function stalkerPlan(alpha: boolean): StalkerPlan {
  const s = alpha ? BEAST.alphaScale : 1, len = (alpha ? [0.235 * s, 0.5 * s] : [0.27, 0.55]) as [number, number], splay = alpha ? 1.78 : 1.92, bend = alpha ? 1.86 : 2.02;
  return { s, alpha, len, splay, bend, h: legReach(len, splay, bend) + 0.012 * s, hipX: (alpha ? 0.125 : 0.085) * s };
}
export const LEG_IDS = ['0L', '0R', '1L', '1R', '2L', '2R'] as const;

export function stalkerBones(p: StalkerPlan): BoneDef[] {
  const s = p.s, legs = LEG_IDS.flatMap((id) => {
    const i = +id[0], side = id[1] === 'L' ? -1 : 1;
    return i < 2 ? legBones(id, 'body', side * p.hipX, 0, (-0.29 + i * 0.27) * s, p.len) : legBones(id, 'rear', side * p.hipX * 0.9, -0.03 * s, 0.13 * s, p.len);
  });
  return [
    ['body', null, 0, p.h, 0], ['rear', 'body', 0, 0.03 * s, 0.13 * s], ['tail1', 'rear', 0, 0.02 * s, 0.3 * s], ['tail2', 'tail1', 0, 0, 0.2 * s], ['tail3', 'tail2', 0, 0, 0.2 * s],
    ['neck', 'body', 0, (p.alpha ? 0.13 : 0.09) * s, -0.4 * s], ['head', 'neck', 0, (p.alpha ? 0.05 : 0.01) * s, (p.alpha ? -0.19 : -0.14) * s], ['upper', 'head', 0, 0.018 * s, -0.05 * s], ['jawL', 'head', -0.026 * s, -0.022 * s, -0.03 * s], ['jawR', 'head', 0.026 * s, -0.022 * s, -0.03 * s],
    ...legs,
  ];
}

const HIDE = new THREE.Color(0x3a918c), BACK = new THREE.Color(0x1b5557), BELLY = new THREE.Color(0x9db8a2), STRIPE = new THREE.Color(0xff6a3c);
const BONE: Finish = { color: 0xd9ceb2, surf: 'hide', rough: 0.45 }, CLAW: Finish = { color: 0x15181a, surf: 'leather', rough: 0.3 }, FLESH: Finish = { color: 0x9c2f35, surf: 'skin', rough: 0.25, glow: 0.35 };

/** Lean six-legged hunter, or its heavy matriarch: one skin, bone parts and a pair of glowing flank patches. */
export function sculptStalker(j: SculptJob, p: StalkerPlan): void {
  const S = p.s, A = p.alpha, w = A ? 1.6 : 1, HY = A ? 0.05 : 0.01, HZ = A ? -0.17 : -0.12, v = (a: Vec3): Vec3 => [a[0] * S, a[1] * S, a[2] * S], m = j.make(0.05 * S);
  const ell = (b: string, at: Vec3, r: Vec3, k = 0.05): void => void m.ell(b, v(at), v(r), { k: k * S });
  const cone = (b: string, a: Vec3, c: Vec3, r1: number, r2: number, k = 0.03): void => void m.cone(b, v(a), v(c), r1 * S, r2 * S, { k: k * S });
  // Trunk: deep ribs, tucked waist, haunches.
  ell('body', [0, 0.025, -0.2], [0.106 * w, 0.14, 0.19]);
  for (const x of [-1, 1]) ell('body', [x * 0.055 * w, 0.115, -0.24], [0.04 * w, 0.06, 0.12], 0.03);
  if (A) ell('body', [0, 0.1, -0.22], [0.1 * w, 0.13, 0.17]);
  cone('body', [0, 0.055, -0.05], [0, 0.065, 0.14], 0.076 * w, 0.05 * w);
  ell('rear', [0, 0.012, 0.09], [0.088 * w, 0.092, 0.13]);
  cone('rear', [0, 0.02, 0.16], [0, 0.02, 0.32], 0.066, 0.043);
  cone('tail1', [0, 0, 0], [0, 0, 0.2], 0.043, 0.029);
  cone('tail2', [0, 0, 0], [0, 0, 0.2], 0.029, 0.017);
  cone('tail3', [0, 0, 0], [0, 0, 0.22], 0.017, 0.005);
  // Neck and wedge head with a swept crest.
  cone('body', [0, 0.085, -0.3], [0, A ? 0.13 : 0.095, -0.42], 0.07 * w, A ? 0.07 : 0.046);
  cone('neck', [0, 0, 0], [0, HY, HZ], A ? 0.07 : 0.045, A ? 0.056 : 0.042);
  ell('head', [0, 0.026, -0.01], [0.064, 0.052, 0.09], 0.03);
  for (const x of [-1, 1]) cone('head', [x * 0.036, 0.05, 0.0], [x * 0.082, 0.125, 0.19], 0.028, 0.006, 0.02);
  cone('upper', [0, 0.004, 0.02], [0, -0.012, -0.27], 0.052, 0.016, 0.025);
  for (const x of [-1, 1]) cone('upper', [x * 0.022, 0.012, 0], [x * 0.008, 0.002, -0.2], 0.018, 0.009, 0.012);
  // Legs: muscle at the hip, knees carried high, thin shins.
  for (const id of LEG_IDS) {
    const [a, b] = [p.len[0] / S, p.len[1] / S], t = A ? 1.95 : 1;
    ell('hip' + id, [0, -0.045, 0], [0.042 * t, 0.085, 0.052 * t]);
    cone('hip' + id, [0, 0, 0], [0, -a, 0], 0.034 * t, 0.021 * t);
    ell('knee' + id, [0, 0, 0], [0.026 * t, 0.026 * t, 0.026 * t], 0.012);
    cone('knee' + id, [0, 0, 0], [0, -b * 0.42, 0], 0.024 * t, 0.015 * t, 0.012);
    cone('knee' + id, [0, -b * 0.42, 0], [0, -b + 0.03, 0], 0.015 * t, 0.01 * t, 0.01);
  }
  const c = new THREE.Color(), stripeGlow = A ? 1.5 : 1;
  j.b.sculpt({ solids: m.solids }, 0.0158 * (A ? 0.76 : 1) * S * j.cell, { color: 0xffffff, surf: 'hide', rough: 0.52 }, {
    soft: 0.024 * S,
    frame: 'body',
    paint: (q, n, out) => {
      const x = Math.abs(q.x) / S, y = q.y / S, z = q.z / S, trunk = 1 - THREE.MathUtils.smoothstep(x, 0.115 * w, 0.15 * w), grain = valueNoise(q.x * 9 / S + 7, z * 9 + y * 5, 5);
      out.copy(HIDE).lerp(BACK, THREE.MathUtils.clamp(n.y * 0.75 + (grain - 0.5) * 0.7, 0, 1)).lerp(BELLY, THREE.MathUtils.clamp(-n.y * 1.1 - 0.25, 0, 0.75) * trunk);
      if (!trunk) out.lerp(BACK, THREE.MathUtils.smoothstep(x, 0.2, 0.42) * 0.6);
      // Coral bars: widest over the spine, tapering down the flanks, with thin rings on the legs.
      const bar = Math.sin(z * 41 + x * 13 + (grain - 0.5) * 4.2), down = THREE.MathUtils.clamp((0.15 - y) * 3.6, 0, 1), broken = valueNoise(z * 16 + 3, x * 30, 12) * 0.5;
      const k = THREE.MathUtils.smoothstep(bar, 0.3 + down * 0.45 + broken, 0.72 + down * 0.4 + broken * 0.5) * trunk * (z > -0.6 ? 1 : 0.35) + THREE.MathUtils.smoothstep(Math.sin(x * 46), 0.86, 0.97) * (1 - trunk) * THREE.MathUtils.smoothstep(x, 0.42, 0.3);
      out.lerp(c.copy(STRIPE), Math.min(1, k));
      return k * k > 0.02 ? Math.min(1, k * k) * stripeGlow : 0;
    },
  });
  const part = (g: THREE.BufferGeometry, bone: string, at: Vec3, f: Finish, rot: Vec3 = [0, 0, 0]): void => void j.b.part(g, bone, v(at), f, rot);
  // Mandibles split down the middle; teeth line all three jaws.
  for (const [bone, x] of [['jawL', -1], ['jawR', 1]] as const) {
    const s = j.make(0.012 * S);
    s.cone(bone, v([0, 0, 0.02]), v([-x * 0.014, -0.012, -0.12]), 0.026 * S, 0.019 * S, { k: 0.012 * S }).cone(bone, v([-x * 0.014, -0.012, -0.12]), v([-x * 0.02, -0.002, -0.235]), 0.019 * S, 0.007 * S, { k: 0.012 * S });
    j.b.sculpt({ solids: s.solids }, 0.0125 * S * j.cell, { color: 0x16393a, surf: 'hide', rough: 0.45 }, { rigid: bone });
    if (!j.far) for (let i = 0; i < 6; i++) part(horn(0.03 - i * 0.002, 0.0055, 0.3, { seg: 2, sides: 5 }).scale(S, S, S), bone, [-x * (0.006 + i * 0.002), 0.004, -0.05 - i * 0.033], BONE, [-0.25, 0, x * 0.35]);
  }
  const gum = j.make(0.01 * S).ell('head', v([0, -0.006, -0.05]), v([0.03, 0.018, 0.07]));
  j.b.sculpt({ solids: gum.solids }, 0.013 * S * j.cell, FLESH, { rigid: 'head' });
  if (!j.far)
    for (const x of [-1, 1]) {
      for (let i = 0; i < 6; i++) part(horn(0.034 - i * 0.003, 0.006, 0.25, { seg: 2, sides: 5 }).scale(S, S, S), 'upper', [x * (0.03 - i * 0.004), -0.016, -0.04 - i * 0.036], BONE, [Math.PI + 0.2, 0, 0]);
      // No eyes: a row of warm sensing pits instead.
      for (let i = 0; i < 3; i++) part(new THREE.SphereGeometry(0.0075 * S, 8, 6), 'upper', [x * (0.037 - i * 0.007), 0.006 - i * 0.002, -0.02 - i * 0.045], { color: 0xffa060, surf: 'skin', glow: 3 });
    }
  // Claws and knee spurs.
  for (const id of LEG_IDS) {
    const x = id[1] === 'L' ? -1 : 1, foot = -p.len[1] / S + 0.036, t = A ? 1.35 : 1;
    part(horn(0.075 * t, 0.013 * t, -0.35).scale(S, S, S), 'knee' + id, [0, 0.008, 0], CLAW, [0, 0, x * 0.55]);
    for (const a of j.far ? [0] : [-0.5, 0.5]) part(horn(0.07 * t, 0.0105 * t, 0.45, { seg: 4 }).scale(S, S, S), 'knee' + id, [0, foot, 0], CLAW, [-1.95, a, 0]);
    part(horn(0.04, 0.009 * t, 0.2, { seg: 3 }).scale(S, S, S), 'knee' + id, [0, foot, 0.004], CLAW, [2.3, 0, 0]);
  }
  // Spines down the back.
  const spine = (bone: string, y: number, z: number, h: number, f = CLAW): void => part(horn(h, h * 0.24, -0.5, { flat: 0.35 }).scale(S, S, S), bone, [0, y, z], f, [0.55, 0, 0]);
  const tall = A ? 1.9 : 1, tip = A ? BONE : CLAW;
  for (let i = 0; i < 5; i++) spine('body', (A ? 0.205 : 0.165) - Math.abs(i - 1) * 0.013, -0.34 + i * 0.085, (0.05 - Math.abs(i - 1) * 0.007) * tall, tip);
  for (let i = 0; i < 4; i++) spine('rear', 0.092 - i * 0.012, 0.0 + i * 0.08, 0.034 * tall * (1 - i * 0.12), tip);
  if (!A) return;
  // Matriarch: crown of bone, plated shoulders and the soft patches behind her front legs.
  for (let i = -3; i <= 3; i++) part(horn(0.23 - Math.abs(i) * 0.03, 0.021, -0.55, { sides: 8, seg: 7 }).scale(S, S, S), 'head', [i * 0.019, 0.052 - Math.abs(i) * 0.008, Math.abs(i) * 0.01 - 0.01], BONE, [0.5 - Math.abs(i) * 0.04, 0, -i * 0.3]);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const s = j.make(0.01 * S).ell('body', v([x * (0.112 - i * 0.01), 0.165 - i * 0.026, -0.33 + i * 0.09]), v([0.07, 0.022, 0.075]), { rot: [0.18, 0, -x * (0.75 + i * 0.1)] });
      j.b.sculpt({ solids: s.solids }, 0.0105 * S * j.cell, { ...BONE, color: 0xbfb394 }, { rigid: 'body' });
    }
    const f = j.make(0.02 * S).ell('body', v([x * 0.15, -0.02, -0.175]), v([0.032, 0.066, 0.075])).ell('body', v([x * 0.15, 0.03, -0.12]), v([0.024, 0.036, 0.042]));
    j.b.sculpt({ solids: f.solids }, 0.0105 * S * j.cell, { color: 0xff4a62, surf: 'skin', rough: 0.2, glow: BEAST.weakGlow + 1 }, { rigid: 'body' });
  }
}
