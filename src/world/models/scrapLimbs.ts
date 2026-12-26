import { COMBED, GEAR, MARKS } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Stroke } from '../sculpt/decal';
import type { Field, Sculptor, Vec3 } from '../sculpt/sdf';
import { bootShaft } from './armorBoots';
import { LR, around, fit, garment, type Kit, type Rays } from './bodyShape';
import { thighForm } from './armorLimbs';
import { PAD, arch, bolts, crease, cut, plate, type Finds } from './plates';
import { rbox } from './shapes';

const abs = Math.abs;
/** Slanted black bars of a hazard band. */
const HAZARD: readonly Stroke[] = [-0.9, -0.45, 0, 0.45, 0.9].map((x) => ({ path: [[x - 0.11, -0.94], [x + 0.11, 0.94]], wide: 0.2 }));
/** Long stitches round the edge of a sewn patch. */
const STITCHES: readonly Stroke[] = [-1, 1].flatMap((s) => [-0.6, 0, 0.6].flatMap((t) => [{ path: [[t - 0.16, s * 0.84], [t + 0.16, s * 0.84]], wide: 0.09 }, { path: [[s * 0.84, t - 0.16], [s * 0.84, t + 0.16]], wide: 0.09 }] as Stroke[]));

/** A square of other cloth sewn over a hole in the suit. */
function patchOn(k: Kit, field: Field, bone: string, map: Rays, color: number): void {
  if (k.far) return;
  fit(k, field, bone, map, { n: [3, 3], height: PAD + 0.0035, round: 0.08, bevel: 0.002 }, { color, surf: 'cloth' });
  k.b.paint(field, bone, map, STITCHES, PAD + 0.0056, { color: MARKS.thread, surf: 'fabric' });
}
/** How far strips of cloth stand off the limb they are wound round (m). */
const WRAP = PAD + 0.0045;
/** Strips of cloth wound round a limb over the suit, and over whatever else is given, at a slant. */
function wraps(k: Kit, bone: string, lo: number, hi: number, slant: number, also?: Sculptor): Field {
  const g = garment(k, k.make(0).box(bone, [0, (lo + hi) / 2, 0], [0.11, (hi - lo) / 2, 0.11], 0, { k: 0 }), WRAP), f: Field = { ...g, over: { ...g.over!, field: { solids: [...k.body.solids, ...(also?.solids ?? [])] } } };
  k.b.sculpt(f, k.cell * 0.022, { color: GEAR.wrap, surf: 'wrap' }, { frame: bone, face: (q) => [COMBED + q.x, q.y + slant * q.x, 0] });
  return f;
}
/** A strap with a buckle round a limb. */
function strap(k: Kit, field: Field, bone: string, y: number, height: number, fin: Finish, R: number): void {
  if (!k.far) fit(k, field, bone, around(0, Math.PI, y - 0.011, y + 0.011, 0, R), { n: [20, 1], height: height + 0.001, loop: true, bevel: 0.002, stops: { u: [0] } }, fin);
}

/** One arm. What hides the suit is added to `under`. The left shoulder carries a big guard cut from a drum; the right one a small cap, or nothing but cloth. */
export function scrapArm(k: Kit, m: number, p: Finds, hide: Finish, under: Field[]): void {
  const { look, make } = k, w = look.build, d = 0.5 + 0.5 * w, L = LR(m), CAP = 'cap' + L, UA = 'upperArm' + L, LA = 'lowerArm' + L, EL = 'elbow' + L, out = (m * Math.PI) / 2, limb = k.limb('Arm', m), c: Vec3 = [0, -0.004, 0];
  if (m < 0) {
    const cap: Field = { solids: make(0.02).box(CAP, [m * 0.006, 0.001, 0], [0.06 * w, 0.06, 0.074 * d], 0.044).solids };
    plate(k, cap, CAP, arch(c, m, 1.2, (u) => -0.62 + cut(abs(u), 0.42, 0.5), (u) => 1.5 - cut(abs(u), 0.42, 0.34)), [11, 10], 0.021, p.next(), { stops: { u: [-0.42, 0.42] }, sink: 0.02 });
    if (!k.far) {
      const band = arch(c, m, 0.86, -0.28, 0.12);
      fit(k, cap, CAP, band, { n: [9, 3], height: 0.0216, bevel: 0.0005 }, { color: MARKS.hazard, surf: 'paint', rough: 0.7 });
      k.b.paint(cap, CAP, band, HAZARD, 0.0224, { color: GEAR.black, surf: 'paint', rough: 0.7 });
    }
  } else if (look.cloth === undefined) {
    const cap: Field = { solids: make(0.02).box(CAP, [m * 0.003, 0, 0], [0.057 * w, 0.055, 0.067 * d], 0.036).solids };
    plate(k, cap, CAP, arch(c, m, 0.95, (u) => -0.3 + cut(abs(u), 0.4, 0.35), 1.4), [8, 7], 0.016, p.dark, { stops: { u: [-0.4, 0.4] }, sink: 0.016 });
  }
  if (m > 0) patchOn(k, limb, UA, around(out * 0.8, 0.62, -0.215, -0.135, 0, 0.14), look.patches?.[2] ?? look.armor);
  if (m > 0 || look.light) {
    under.push(wraps(k, LA, -0.222, -0.05, m * 0.16));
    return;
  }
  const cup: Field = { solids: [...limb.solids, ...make(0.02).box(EL, [0, 0, 0.004], [0.041 * d, 0.042, 0.042 * d], 0.03).solids] };
  plate(k, cup, EL, around(Math.PI, 1.0, (u) => -0.036 + cut(abs(u), 0.3, 0.014), (u) => 0.036 - cut(abs(u), 0.3, 0.014), 0, 0.15), [7, 4], PAD + 0.006, p.dark, { stops: { u: [0, -0.3, 0.3] }, sink: 0.022, relief: (u) => crease(u, 0.6, 0.005) });
  const fore: Field = { solids: [...limb.solids, ...make(0.05).box(LA, [m * 0.003, -0.09, 0], [0.049 * d, 0.052, 0.052 * d], 0.03).box(LA, [m * 0.002, -0.18, 0], [0.042 * d, 0.052, 0.044 * d], 0.024).solids] }, guard = around(out, 1.2, -0.212, (u) => -0.052 - cut(abs(u), 0.35, 0.035), 0, 0.13);
  plate(k, fore, LA, guard, [10, 6], PAD + 0.0075, p.next(), { stops: { u: [-0.35, 0.35] } });
  if (!k.far) bolts(k, fore, LA, guard, PAD + 0.0075, p.steel, [0.5, 0.62]);
  strap(k, fore, LA, -0.19, PAD + 0.0105, hide, 0.13);
}

/** One leg: a plate strapped to the left thigh, a sewn patch and a pocket on the right one, odd knee guards, and one shin guard. */
export function scrapLeg(k: Kit, m: number, p: Finds, hide: Finish, under: Field[]): void {
  const { look, make } = k, w = look.build, d = 0.5 + 0.5 * w, L = LR(m), UL = 'upperLeg' + L, LL = 'lowerLeg' + L, KN = 'knee' + L, limb = k.limb('Leg', m), thigh = thighForm(k, m);
  if (m < 0) {
    if (!look.light) {
      plate(k, thigh, UL, around(m * 0.66, 0.92, (u) => -0.33 + cut(abs(u), 0.35, 0.045), (u) => -0.15 + 0.03 * u * m - cut(abs(u), 0.6, 0.024), 0, 0.14), [9, 7], PAD + 0.011, p.next(), { stops: { u: [-0.35, 0.35] } });
      strap(k, thigh, UL, -0.215, PAD + 0.0145, hide, 0.15);
    } else patchOn(k, limb, UL, around(m * 0.3, 0.5, -0.28, -0.18, 0, 0.14), look.patches?.[0] ?? look.armor);
  } else {
    patchOn(k, limb, UL, around(0.25, 0.46, -0.31, -0.215, 0, 0.14), look.patches?.[1] ?? look.armor);
    if (!k.far) {
      k.b.part(rbox(0.036, 0.12, 0.096, 0.012), UL, [0.106 * w, -0.2, 0.004], { color: GEAR.canvas, surf: 'cloth' });
      k.b.part(rbox(0.039, 0.034, 0.101, 0.009), UL, [0.107 * w, -0.152, 0.004], hide);
    }
  }
  const cup: Field = { solids: [...limb.solids, ...make(0.02).box(KN, [0, 0.002, -0.012], [0.05 * d, 0.058, 0.053 * d], 0.032).solids] };
  plate(k, cup, KN, around(0, 1.08, (u) => -0.06 + cut(abs(u), 0.3, 0.026), (u) => 0.062 - cut(abs(u), 0.3, 0.028), 0, 0.15), [8, 6], PAD + 0.008, m < 0 ? p.dark : p.next(), { stops: { u: [0, -0.3, 0.3] }, sink: 0.02, relief: (u, v) => crease(u, 0.55, 0.007) + (abs(v) < 0.5 ? 0.003 : 0) });
  if (m < 0 || look.light) {
    under.push(wraps(k, LL, -0.315, -0.08, m * 0.14, bootShaft(k, m, 0.0035 - WRAP)));
    return;
  }
  const shin: Field = { solids: [...limb.solids, ...make(0.02).cone(LL, [0, -0.25, 0.01], [0, -0.4, 0.008], 0.056 * d, 0.05 * d).box(LL, [0, -0.175, -0.002], [0.043 * d, 0.13, 0.043 * d], 0.012, { rot: [0, Math.PI / 4, 0] }).solids] };
  plate(k, shin, LL, around(0, 1.2, (u) => -0.3 + cut(abs(u), 0.4, 0.035), (u) => -0.07 - cut(abs(u), 0.4, 0.03), 0, 0.14), [10, 7], PAD + 0.004, p.next(), { stops: { u: [0, -0.4, 0.4] } });
  strap(k, shin, LL, -0.225, PAD + 0.0065, hide, 0.15);
}
