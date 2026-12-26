import type { Stroke } from '../sculpt/decal';
import type { Field, Vec3 } from '../sculpt/sdf';
import { LR, around, fit, type Kit } from './bodyShape';
import { SUIT, arch, crease, cut, plate, type CorpsPaints } from './plates';

const abs = Math.abs;

/** What glows on the screen on the left arm, and the bars on the right one, in the unit square of their panels. */
const SCREEN: readonly Stroke[] = [
  { path: [[-0.75, 0.72], [0.2, 0.72]], wide: 0.13 }, { path: [[-0.75, 0.42], [0.7, 0.42]], wide: 0.07 }, { path: [[-0.75, 0.2], [0.45, 0.2]], wide: 0.07 },
  { path: [[-0.75, -0.62], [-0.38, -0.3], [-0.08, -0.5], [0.3, -0.12], [0.72, -0.36]], wide: 0.09 }, { path: [[0.5, 0.72], [0.72, 0.72]], wide: 0.13 },
];
const BARS: readonly Stroke[] = [0.68, 0, -0.68].map((y) => ({ path: [[-0.8, y], [0.8, y]], wide: 0.2 }));

/** The form the plates of a thigh are fitted to: boxier than the leg. */
export const thighForm = (k: Kit, m: number): Field => {
  const d = 0.5 + 0.5 * k.look.build;
  return { solids: [...k.limb('Leg', m).solids, ...k.make(0.04).box('upperLeg' + LR(m), [m * 0.006, -0.2, -0.012], [0.076 * d, 0.11, 0.077 * d], 0.046).solids] };
};

/** Hard plates of one arm and one leg. Guards over the joints ride on bones of their own (see rig.ts), which stay over the outside of the bend. */
export function limbPlates(k: Kit, m: number, p: CorpsPaints): void {
  shoulder(k, m, p);
  forearm(k, m, p);
  leg(k, m, p);
}

/** A cap over the shoulder, and a band on the arm that slides out from under it. */
function shoulder(k: Kit, m: number, p: CorpsPaints): void {
  const { look, make } = k, w = look.build, d = 0.5 + 0.5 * w, CAP = 'cap' + LR(m), UA = 'upperArm' + LR(m), out = (m * Math.PI) / 2;
  const upper: Field = { solids: [...k.limb('Arm', m).solids, ...make(0.03).box(UA, [m * 0.003, -0.1, -0.002], [0.055 * d, 0.07, 0.063 * d], 0.042).solids] };
  plate(k, upper, UA, around(out, 1.25, (u) => -0.16 + cut(abs(u), 0.45, 0.035), -0.05, 0, 0.12), [9, 4], 0.0065, p.dark, { stops: { u: [-0.45, 0.45] } });
  const cap: Field = { solids: make(0.02).box(CAP, [m * 0.003, -0.002, 0], [0.057 * w, 0.054, 0.067 * d], 0.036).solids }, c: Vec3 = [0, -0.004, 0];
  plate(k, cap, CAP, arch(c, m, 1.12, (u) => -0.62 + cut(abs(u), 0.4, 0.5), (u) => 1.55 - cut(abs(u), 0.4, 0.4)), [10, 7], 0.012, p.plate, { stops: { u: [-0.4, 0.4] }, sink: 0.012 });
  if (m > 0) for (const [lo, hi] of [[0.3, 0.355], [0.41, 0.43]] as const) fit(k, cap, CAP, arch(c, m, 0.7, lo, hi), { n: [9, 1], height: 0.0132, bevel: 0.0007 }, p.lit);
}

function forearm(k: Kit, m: number, p: CorpsPaints): void {
  const { look, make } = k, d = 0.5 + 0.5 * look.build, L = LR(m), LA = 'lowerArm' + L, EL = 'elbow' + L, out = (m * Math.PI) / 2, limb = k.limb('Arm', m);
  const cup: Field = { solids: [...limb.solids, ...make(0.02).box(EL, [0, 0, 0.004], [0.041 * d, 0.042, 0.042 * d], 0.03).solids] };
  plate(k, cup, EL, around(Math.PI, 1.0, (u) => -0.033 + cut(abs(u), 0.3, 0.014), (u) => 0.033 - cut(abs(u), 0.3, 0.014), 0, 0.15), [7, 4], SUIT + 0.005, p.dark, { stops: { u: [0, -0.3, 0.3] }, sink: 0.022, relief: (u) => crease(u, 0.6, 0.005) });
  // The bracer closes round the arm: a broad shell outside, a narrower one inside, and a steel cuff.
  const fore: Field = { solids: [...limb.solids, ...make(0.05).box(LA, [m * 0.003, -0.09, 0], [0.049 * d, 0.052, 0.052 * d], 0.03).box(LA, [m * 0.002, -0.18, 0], [0.04 * d, 0.052, 0.042 * d], 0.024).solids] };
  plate(k, fore, LA, around(out + Math.PI, 1.3, -0.214, -0.085, 0, 0.12), [8, 4], 0.0075, p.dark);
  plate(k, fore, LA, around(out, 1.5, -0.214, (u) => -0.05 - cut(abs(u), 0.35, 0.04), 0, 0.12), [11, 5], 0.0125, p.plate, { stops: { u: [-0.35, 0.35] } });
  if (k.far) return;
  fit(k, fore, LA, around(0, Math.PI, -0.231, -0.215, 0, 0.12), { n: [16, 1], height: 0.0105, loop: true, bevel: 0.0025 }, p.steel);
  // A small screen on the left arm, signal bars on the right.
  plate(k, fore, LA, around(out, 0.52, -0.178, -0.088, 0, 0.12), [4, 4], 0.0175, p.dark, { bevel: 0.003 });
  const at = around(out, 0.37, -0.168, -0.098, 0, 0.12);
  if (m < 0) fit(k, fore, LA, at, { n: [3, 3], height: 0.0182, bevel: 0.0006 }, { color: 0x0b1115, surf: 'skin', rough: 0.12, metal: 0.5 });
  k.b.paint(fore, LA, at, m < 0 ? SCREEN : BARS, m < 0 ? 0.0192 : 0.0184, p.lit);
}

function leg(k: Kit, m: number, p: CorpsPaints): void {
  const { look, make } = k, d = 0.5 + 0.5 * look.build, L = LR(m), UL = 'upperLeg' + L, LL = 'lowerLeg' + L, KN = 'knee' + L, limb = k.limb('Leg', m);
  const thigh = thighForm(k, m);
  // The top edge climbs toward the hip.
  plate(k, thigh, UL, around(m * 0.55, 1.1, (u) => -0.335 + cut(abs(u), 0.35, 0.045), (u) => -0.14 + 0.045 * u * m - cut(abs(u), 0.7, 0.02), 0, 0.13), [9, 6], SUIT + 0.012, p.plate, { stops: { u: [-0.35, 0.35] } });
  plate(k, thigh, UL, around(Math.PI - m * 0.15, 0.8, (u) => -0.32 + cut(abs(u), 0.35, 0.035), (u) => -0.14 - cut(abs(u), 0.35, 0.03), 0, 0.14), [7, 5], SUIT + 0.007, p.dark, { stops: { u: [0, -0.35, 0.35] }, relief: (u) => crease(u, 0.3, 0.004) });
  if (!k.far) plate(k, thigh, UL, around(m * 1.36, 0.18, -0.29, -0.15, 0, 0.13), [2, 5], SUIT + 0.0175, p.dark, { bevel: 0.003 });
  const cup: Field = { solids: [...limb.solids, ...make(0.02).box(KN, [0, 0.002, -0.012], [0.05 * d, 0.058, 0.053 * d], 0.032).solids] };
  plate(k, cup, KN, around(0, 1.08, (u) => -0.058 + cut(abs(u), 0.3, 0.026), (u) => 0.062 - cut(abs(u), 0.3, 0.028), 0, 0.15), [8, 5], SUIT + 0.01, p.plate, { stops: { u: [0, -0.3, 0.3] }, sink: 0.018, relief: (u, v) => crease(u, 0.55, 0.007) + (abs(v) < 0.5 ? 0.003 : 0) });
  // The greave has an edge down the front. It stands over the top of the boot.
  const shin: Field = { solids: [...limb.solids, ...make(0.02).cone(LL, [0, -0.25, 0.01], [0, -0.4, 0.008], 0.056 * d, 0.05 * d).box(LL, [0, -0.175, -0.002], [0.043 * d, 0.13, 0.043 * d], 0.012, { rot: [0, Math.PI / 4, 0] }).solids] };
  plate(k, shin, LL, around(0, 1.25, (u) => -0.305 + cut(abs(u), 0.4, 0.035), (u) => -0.066 - cut(abs(u), 0.4, 0.03), 0, 0.13), [10, 5], SUIT + 0.004, p.plate, { stops: { u: [0, -0.4, 0.4] } });
  plate(k, shin, LL, around(Math.PI, 1.1, (u) => -0.27 + cut(abs(u), 0.4, 0.03), (u) => -0.066 - cut(abs(u), 0.4, 0.02), 0.01, 0.14), [8, 5], SUIT + 0.002, p.dark, { stops: { u: [0, -0.4, 0.4] }, relief: (u) => crease(u, 0.3, 0.004) });
}
