import * as THREE from 'three';
import { BEAST } from '../../../data/figures';
import { valueNoise } from '../../../core/rng';
import type { Finish } from '../../sculpt/figure';
import type { Field, Vec3 } from '../../sculpt/sdf';
import { horn, type SculptJob } from './beast';
import { LEG_IDS, type StalkerPlan } from './stalkerShape';

const HIDE = new THREE.Color(0x2c7472), BACK = new THREE.Color(0x0f2f33), BELLY = new THREE.Color(0x86a392), STRIPE = new THREE.Color(0xff5a2c), SCAR = new THREE.Color(0x9fb3a4);
const SHELL: Finish = { color: 0x24343a, surf: 'hide', rough: 0.36 }, RIM: Finish = { color: 0x3a4a4c, surf: 'hide', rough: 0.4 };
const BONE: Finish = { color: 0xcabd9c, surf: 'hide', rough: 0.45 }, CLAW: Finish = { color: 0x14181a, surf: 'leather', rough: 0.28 }, FLESH: Finish = { color: 0x9c2f35, surf: 'skin', rough: 0.22, glow: 0.4 };

/** The matriarch: a bull-chested stalker in a dark shell whose seams glow, with a horned skull and a mane of quills.
 * Lengths are in stalker units and multiplied by the plan's size. */
export function sculptAlpha(j: SculptJob, p: StalkerPlan): void {
  const S = p.s, v = (a: Vec3): Vec3 => [a[0] * S, a[1] * S, a[2] * S], m = j.make(0.05 * S), [LA, LB] = [p.len[0] / S, p.len[1] / S];
  const ell = (b: string, at: Vec3, r: Vec3, k = 0.05): void => void m.ell(b, v(at), v(r), { k: k * S });
  const cone = (b: string, a: Vec3, c: Vec3, r1: number, r2: number, k = 0.03): void => void m.cone(b, v(a), v(c), r1 * S, r2 * S, { k: k * S });
  const SIDES = [-1, 1] as const;
  // Barrel chest under a hump, tucked waist, heavy haunches.
  ell('body', [0, 0.02, -0.2], [0.155, 0.16, 0.2]);
  ell('body', [0, 0.13, -0.24], [0.115, 0.095, 0.16]);
  cone('body', [0, -0.09, -0.32], [0, -0.1, -0.1], 0.06, 0.05);
  cone('body', [0, 0.045, -0.05], [0, 0.05, 0.15], 0.11, 0.08);
  ell('rear', [0, 0.012, 0.09], [0.115, 0.105, 0.14]);
  for (const x of SIDES) {
    ell('body', [x * 0.105, 0.095, -0.29], [0.055, 0.09, 0.085], 0.03);
    ell('body', [x * 0.095, 0.015, -0.01], [0.05, 0.07, 0.07], 0.03);
    ell('rear', [x * 0.085, 0.0, 0.13], [0.055, 0.085, 0.09], 0.03);
    // Ribs standing out behind the shoulder.
    for (let i = 0; i < 3; i++) cone('body', [x * 0.09, 0.1, -0.12 + i * 0.045], [x * (0.128 - i * 0.012), -0.06, -0.15 + i * 0.05], 0.02, 0.012, 0.014);
  }
  cone('rear', [0, 0.02, 0.16], [0, 0.02, 0.32], 0.085, 0.056);
  cone('tail1', [0, 0, 0], [0, 0, 0.2], 0.056, 0.04);
  cone('tail2', [0, 0, 0], [0, 0, 0.2], 0.04, 0.026);
  cone('tail3', [0, 0, 0], [0, 0, 0.2], 0.026, 0.012);
  // Corded neck and a deep skull with jaw muscles, brow shelf and lips.
  cone('body', [0, 0.1, -0.3], [0, 0.135, -0.42], 0.095, 0.08);
  cone('neck', [0, 0, 0], [0, 0.05, -0.17], 0.082, 0.064);
  for (const x of SIDES) cone('neck', [x * 0.05, -0.035, 0.03], [x * 0.042, 0.02, -0.16], 0.034, 0.026, 0.015);
  ell('head', [0, 0.03, 0.0], [0.08, 0.058, 0.095], 0.03);
  cone('upper', [0, 0.008, 0.03], [0, -0.01, -0.21], 0.062, 0.034, 0.025);
  ell('upper', [0, -0.004, -0.225], [0.034, 0.028, 0.045], 0.02);
  cone('upper', [0, 0.05, 0.02], [0, 0.02, -0.2], 0.02, 0.011, 0.014);
  for (const x of SIDES) {
    ell('head', [x * 0.062, -0.006, 0.0], [0.034, 0.046, 0.062], 0.018);
    cone('head', [x * 0.04, 0.062, -0.07], [x * 0.092, 0.09, 0.09], 0.026, 0.02, 0.016);
    cone('upper', [x * 0.04, -0.012, 0.0], [x * 0.024, -0.014, -0.22], 0.021, 0.013, 0.01);
  }
  // Legs: slabs of muscle to a high knee, a bunched calf, a thin ankle and a broad foot.
  for (const id of LEG_IDS) {
    const t = id[0] === '0' ? 1.15 : 1;
    ell('hip' + id, [0, -0.04, 0], [0.062 * t, 0.095, 0.078 * t]);
    cone('hip' + id, [0, 0, 0], [0, -LA, 0], 0.062 * t, 0.042 * t);
    ell('knee' + id, [0, 0, 0], [0.05 * t, 0.046 * t, 0.05 * t], 0.016);
    ell('knee' + id, [0, -LB * 0.2, 0.012], [0.038 * t, 0.09, 0.046 * t], 0.02);
    cone('knee' + id, [0, 0, 0], [0, -LB * 0.5, 0], 0.036 * t, 0.026 * t, 0.012);
    cone('knee' + id, [0, -LB * 0.5, 0], [0, -LB + 0.05, 0], 0.026 * t, 0.019 * t, 0.01);
    ell('knee' + id, [0, -LB + 0.036, -0.014], [0.034 * t, 0.026, 0.046 * t], 0.018);
  }
  const c = new THREE.Color(), smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
  j.b.sculpt({ solids: m.solids }, 0.0128 * S * j.cell, { color: 0xffffff, surf: 'hide', rough: 0.5 }, {
    soft: 0.024 * S,
    frame: 'body',
    paint: (q, n, out) => {
      const x = Math.abs(q.x) / S, y = q.y / S, z = q.z / S, trunk = 1 - smooth(x, 0.17, 0.21), grain = valueNoise(q.x * 3.2 + 7, z * 9 + y * 5, 5), fine = valueNoise(z * 60 + 3, x * 60 + y * 40, 8);
      out.copy(HIDE).lerp(BACK, clamp(n.y * 0.7 + 0.25 + (grain - 0.5) * 0.8, 0, 1)).lerp(BELLY, clamp(-n.y * 1.2 - 0.3, 0, 0.7) * trunk);
      if (!trunk) out.lerp(BACK, smooth(x, 0.24, 0.4) * 0.75);
      // Old claw marks across the flanks.
      const mark = Math.sin((z * 0.8 + y) * 150) * smooth(Math.sin((z - y * 0.5) * 22 + 1), 0.55, 0.8) * trunk;
      out.lerp(SCAR, smooth(mark, 0.82, 0.96) * 0.5);
      // Ember bars break through between the plates and burn out down the sides; rings mark the shins.
      const bar = Math.sin(z * 58 + x * 16 + (grain - 0.5) * 3), side = clamp((0.13 - y) * 5, 0, 1);
      const k = smooth(bar, 0.35 + side * 0.5 + fine * 0.3, 0.8 + side * 0.35) * trunk * (z > -0.55 ? 1 : 0.55) + smooth(Math.sin(y * 48 + 1), 0.8, 0.98) * (1 - trunk) * smooth(y, 0.02, -0.12) * smooth(y, -0.36, -0.24);
      out.lerp(c.copy(STRIPE), Math.min(1, k));
      return k * k > 0.02 ? Math.min(1, k * k) * 1.9 : 0;
    },
  });
  shell(j, S, { solids: m.solids }, [LA, LB]);
  mouth(j, S);
  const part = (g: THREE.BufferGeometry, bone: string, at: Vec3, f: Finish, rot: Vec3 = [0, 0, 0]): void => void j.b.part(g.scale(S, S, S), bone, v(at), f, rot);
  // Feet: three hooked claws and a dewclaw, and a spur on each knee.
  for (const id of LEG_IDS) {
    const x = id[1] === 'L' ? -1 : 1, t = id[0] === '0' ? 1.25 : 1;
    part(horn(0.12 * t, 0.02 * t, -0.3, { sides: 8 }), 'knee' + id, [x * 0.02, 0.03, 0.01], BONE, [0.35, 0, -x * 0.55]);
    for (const a of j.far ? [0] : [-0.6, 0, 0.6]) part(horn(0.085 * t, 0.0165 * t, 0.5, { seg: 5 }), 'knee' + id, [Math.sin(-a) * 0.024, -LB + 0.036, -0.02 - Math.cos(a) * 0.024], CLAW, [-1.9, a, 0]);
    part(horn(0.05, 0.012 * t, 0.2, { seg: 3 }), 'knee' + id, [0, -LB + 0.05, 0.02], CLAW, [2.3, 0, 0]);
  }
  // Crown: two great swept horns, a fan of ridges between them and a horn on the snout.
  for (const x of SIDES) {
    part(horn(0.36, 0.034, -0.55, { sides: 10, seg: 10 }), 'head', [x * 0.062, 0.07, 0.03], BONE, [0.75, 0, -x * 0.5]);
    part(horn(0.2, 0.024, -0.5, { sides: 8, seg: 7 }), 'head', [x * 0.088, 0.035, 0.05], BONE, [1.0, 0, -x * 1.05]);
    part(horn(0.09, 0.016, -0.4, { sides: 6 }), 'head', [x * 0.088, -0.03, 0.03], BONE, [1.5, 0, -x * 1.5]);
  }
  for (let i = -1; i <= 1; i++) part(horn(0.17 - Math.abs(i) * 0.03, 0.02, -0.5, { sides: 8, seg: 7 }), 'head', [i * 0.028, 0.085, 0.0], BONE, [0.7, 0, -i * 0.2]);
  part(horn(0.075, 0.018, -0.35, { sides: 8 }), 'upper', [0, 0.022, -0.17], BONE, [0.15, 0, 0]);
  // Mane of quills from the nape over the hump, then spines down to a barbed tail.
  if (!j.far)
    for (let i = 0; i < 4; i++) for (const a of i % 2 ? [-0.75, -0.25, 0.25, 0.75] : [-0.5, 0, 0.5]) part(horn(0.17 - Math.abs(a) * 0.06 + i * 0.012, 0.0095, -0.35, { sides: 5, seg: 5 }), i < 2 ? 'neck' : 'body', [Math.sin(a) * 0.075, (i < 2 ? 0.055 : 0.185) * Math.cos(a * 0.8) + (i === 1 ? 0.012 : 0), i < 2 ? -0.13 + i * 0.075 : -0.4 + (i - 2) * 0.05], CLAW, [0.95, 0, -a * 0.75]);
  for (let i = 0; i < 3; i++) part(horn(0.075 - i * 0.012, 0.015, -0.4, { sides: 6 }), 'tail' + (i + 1), [0, 0.045 - i * 0.013, 0.05], CLAW, [0.85, 0, 0]);
  for (const x of SIDES) part(horn(0.13, 0.013, -0.3, { sides: 6 }), 'tail3', [x * 0.008, 0, 0.17], BONE, [1.45, 0, -x * 0.65]);
  // The soft patches behind her front legs.
  for (const x of SIDES) {
    const f = j.make(0.02 * S).ell('body', v([x * 0.15, -0.022, -0.185]), v([0.04, 0.066, 0.07])).ell('body', v([x * 0.148, 0.03, -0.13]), v([0.03, 0.038, 0.042])).ell('body', v([x * 0.145, -0.06, -0.125]), v([0.026, 0.03, 0.036]));
    j.b.sculpt({ solids: f.solids }, 0.0105 * S * j.cell, { color: 0xff4a62, surf: 'skin', rough: 0.2, glow: BEAST.weakGlow + 1 }, { rigid: 'body' });
  }
}

/** Overlapping plates: saddles over the back and tail, shields on the thighs, greaves on the shins and a mask on the skull. */
function shell(j: SculptJob, S: number, field: Field, [LA, LB]: number[]): void {
  const far = j.far, over = 0.13 * S;
  /** One plate across the back at z, a from the ridge, w half its width (rad). Its rear edge lifts over the next one. */
  const saddle = (bone: string, y: number, z: number, len: number, a: number, w: number, lift: number, r: number, f: Finish): void =>
    void j.b.fit(field, bone, (u, t) => {
      const b = a + u * w, back = (t * 0.5 + 0.5) * (1 - 0.3 * u * u);
      return { o: [Math.sin(b) * (r * S + over), y * S + Math.cos(b) * (r * S + over), (z + back * len) * S], d: [-Math.sin(b), -Math.cos(b), 0] };
    }, { nu: far ? 4 : 10, nv: far ? 2 : 6, height: 0.007 * S, round: 0.25, bevel: 0.004 * S, relief: (u, t) => S * (lift * (t * 0.5 + 0.5) ** 1.5 + (a === 0 ? 0.012 * Math.max(0, 1 - Math.abs(u) * 3) : 0)) }, f, { reach: 0.36 * S });
  for (let i = 0; i < 9; i++) {
    const front = i < 5, z = front ? -0.37 + i * 0.082 : 0.0 + (i - 5) * 0.075, r = front ? 0.2 - Math.abs(i - 1.5) * 0.012 : 0.13 - (i - 5) * 0.014, bone = front ? 'body' : 'rear';
    saddle(bone, 0, z, 0.1, 0, 0.4, 0.024, r, SHELL);
    for (const x of [-1, 1]) saddle(bone, 0, z + 0.012, 0.09, x * 0.72, 0.27, 0.017, r, RIM);
  }
  for (let i = 0; i < 6; i++) saddle('tail' + (1 + (i >> 1)), 0, (i % 2) * 0.1, 0.105, 0, 0.95, 0.012, 0.05 - i * 0.006, SHELL);
  for (const id of LEG_IDS) {
    const x = id[1] === 'L' ? -1 : 1, t = id[0] === '0' ? 1.15 : 1;
    /** Wrap a plate round a limb: centre angle from the outer side toward the front, half-width, from y0 down to y1. */
    const wrap = (bone: string, mid: number, w: number, y0: number, y1: number, r: number, lift: number, f: Finish): void =>
      void j.b.fit(field, bone, (u, s) => {
        const a = mid + u * w, y = y0 + (y1 - y0) * (s * 0.5 + 0.5) * (1 - 0.18 * u * u);
        return { o: [x * Math.cos(a) * (r * S + over), y * S, -Math.sin(a) * (r * S + over)], d: [-x * Math.cos(a), 0, Math.sin(a)] };
      }, { nu: far ? 3 : 8, nv: far ? 2 : 6, height: 0.006 * S, round: 0.3, bevel: 0.004 * S, relief: (u, s) => S * (lift * (s * 0.5 + 0.5) + 0.008 * Math.max(0, 1 - Math.abs(u) * 2.2)) }, f, { reach: 0.24 * S });
    wrap('hip' + id, 0, 0.95, -0.03, -LA * 0.62, 0.07 * t, 0.014, SHELL);
    if (!far) wrap('hip' + id, 0, 0.8, -LA * 0.5, -LA * 0.92, 0.055 * t, 0.01, RIM);
    wrap('knee' + id, 0.45, 0.95, 0.03, -LB * 0.3, 0.05 * t, 0.012, SHELL);
    if (!far) wrap('knee' + id, 0.45, 0.85, -LB * 0.27, -LB * 0.56, 0.036 * t, 0.009, RIM);
  }
  // Skull mask: a ridged bone plate over the crown and down the snout.
  j.b.fit(field, 'upper', (u, t) => ({ o: [u * (0.034 + 0.02 * (t * 0.5 + 0.5)) * S, 0.17 * S, (-0.21 + (t * 0.5 + 0.5) * 0.2) * S], d: [0, -1, 0] }), { nu: far ? 4 : 10, nv: far ? 3 : 9, height: 0.006 * S, round: 0.3, bevel: 0.004 * S, relief: (u, t) => S * (0.006 * (t * 0.5 + 0.5) + 0.006 * Math.max(0, 1 - Math.abs(Math.abs(u) - 0.55) * 4)) }, BONE, { reach: 0.3 * S });
}

/** Split jaw, gums, rows of teeth with long fangs in front, and warm sensing pits where eyes would be. */
function mouth(j: SculptJob, S: number): void {
  const v = (a: Vec3): Vec3 => [a[0] * S, a[1] * S, a[2] * S], tooth = (l: number, r: number): THREE.BufferGeometry => horn(l, r, 0.3, { seg: 3, sides: 5 }).scale(S, S, S);
  for (const [bone, x] of [['jawL', -1], ['jawR', 1]] as const) {
    const s = j.make(0.012 * S);
    s.cone(bone, v([x * 0.012, 0, 0.02]), v([-x * 0.002, -0.02, -0.12]), 0.037 * S, 0.028 * S, { k: 0.012 * S }).cone(bone, v([-x * 0.002, -0.02, -0.12]), v([-x * 0.008, -0.006, -0.235]), 0.028 * S, 0.014 * S, { k: 0.012 * S });
    j.b.sculpt({ solids: s.solids }, 0.0115 * S * j.cell, { color: 0x123033, surf: 'hide', rough: 0.42 }, { rigid: bone });
    part(j, horn(0.06, 0.013, -0.3, { sides: 6 }).scale(S, S, S), bone, v([x * 0.01, -0.035, -0.17]), BONE, [Math.PI - 0.5, 0, 0]);
    if (!j.far) for (let i = 0; i < 7; i++) part(j, tooth(i === 5 ? 0.062 : 0.036 - i * 0.002, i === 5 ? 0.0095 : 0.0068), bone, v([x * (0.012 - i * 0.002), 0.012, -0.045 - i * 0.029]), BONE, [-0.2, 0, x * 0.3]);
  }
  j.b.sculpt({ solids: j.make(0.01 * S).ell('head', v([0, -0.012, -0.05]), v([0.042, 0.022, 0.085])).solids }, 0.0125 * S * j.cell, FLESH, { rigid: 'head' });
  if (j.far) return;
  for (const x of [-1, 1]) {
    for (let i = 0; i < 7; i++) part(j, tooth(i === 5 ? 0.07 : 0.04 - i * 0.002, i === 5 ? 0.0105 : 0.0072), 'upper', v([x * (0.041 - i * 0.0035), -0.02, -0.03 - i * 0.032]), BONE, [Math.PI + 0.15, 0, 0]);
    for (let i = 0; i < 4; i++) part(j, new THREE.SphereGeometry((0.0105 - i * 0.0012) * S, 8, 6), 'upper', v([x * (0.056 - i * 0.0075), 0.014 - i * 0.004, -0.012 - i * 0.04]), { color: 0xffa060, surf: 'skin', glow: 4 });
  }
}
const part = (j: SculptJob, g: THREE.BufferGeometry, bone: string, at: Vec3, f: Finish, rot: Vec3 = [0, 0, 0]): void => void j.b.part(g, bone, at, f, rot);
