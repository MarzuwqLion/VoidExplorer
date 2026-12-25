import * as THREE from 'three';
import type { FigureBuilder, Finish } from '../sculpt/figure';
import type { PatchShape } from '../sculpt/patch';
import type { Field, Sculptor, Vec3 } from '../sculpt/sdf';
import type { HumanoidLook } from './humanoid';
import { rbox, shade } from './shapes';

export const SIDES = [-1, 1] as const;
export const LR = (m: number): 'L' | 'R' => (m < 0 ? 'L' : 'R');
export type Make = (k?: number) => Sculptor;
export interface Kit {
  b: FigureBuilder;
  make: Make;
  look: HumanoidLook;
  /** The bare body everything is worn over, and its trunk alone (no limbs) for fitting straps and plates. */
  body: Field;
  trunk: Field;
  limb: (name: 'Arm' | 'Leg', side: number) => Field;
  /** Mesh cell multiplier. */
  cell: number;
  /** Distant model: skip small pieces. */
  far: boolean;
}

/** Bare body from the collar down: muscle masses melted together over the joints. */
export function bodyField(make: Make, look: HumanoidLook, only?: 'trunk' | 'ArmL' | 'ArmR' | 'LegL' | 'LegR'): Field {
  const w = look.build, d = 0.5 + 0.5 * w;
  const f = { hips: 1, waist: 1, bust: 0, belly: 0, ...look.figure };
  const s = make(0.045), trunk = !only || only === 'trunk';
  if (trunk) {
    s.ell('chest', [0, 0.115, 0.004], [0.142 * w, 0.175, 0.106 * d]);
    s.ell('chest', [0, 0.2, 0.008], [0.148 * w, 0.075, 0.088 * d]);
    for (const m of SIDES) {
      s.ell('chest', [m * 0.07 * w, 0.15, -0.055 * d], [0.078 * w, 0.066 + f.bust * 0.004, 0.056 * d + f.bust * 0.024]);
      s.cone('chest', [m * 0.098 * w, 0.165, 0.03], [m * 0.07 * w, -0.05, 0.02], 0.064 * d, 0.056 * d);
      s.cone('chest', [m * 0.015, 0.31, 0.024], [m * 0.135 * w, 0.236, 0.01], 0.042, 0.04 * d, { k: 0.05 });
    }
    s.ell('torso', [0, 0.11, 0], [0.126 * w * f.waist, 0.19, 0.09 * d]);
    if (f.belly) s.ell('torso', [0, 0.07, -0.03], [0.128 * w, 0.12, 0.082 * d + f.belly * 0.04]);
    s.ell('pelvis', [0, 0.01, 0.004], [0.146 * w * f.hips, 0.13, 0.102 * d]);
    for (const m of SIDES) s.ell('pelvis', [m * 0.064 * w, -0.055, 0.046], [0.08 * w * f.hips, 0.088, 0.075 * d]);
  }
  for (const m of SIDES) {
    const L = LR(m);
    if (!only || only === `Leg${L}`) {
      s.cone('upperLeg' + L, [0, 0.02, 0], [0, -0.42, 0], 0.084 * d, 0.052 * d, { k: 0.05 });
      s.ell('upperLeg' + L, [m * 0.008, -0.17, -0.022], [0.07 * d, 0.17, 0.07 * d], { k: 0.04 });
      s.ell('lowerLeg' + L, [0, 0.0, -0.014], [0.046 * d, 0.055, 0.047 * d], { k: 0.035 });
      s.cone('lowerLeg' + L, [0, 0, 0], [0, -0.4, 0.006], 0.049 * d, 0.034 * d, { k: 0.035 });
      s.ell('lowerLeg' + L, [0, -0.135, 0.022], [0.05 * d, 0.115, 0.05 * d], { k: 0.035 });
    }
    if (!only || only === `Arm${L}`) {
      s.ell('upperArm' + L, [m * 0.004, -0.016, 0.002], [0.056 * d, 0.078, 0.062 * d], { k: 0.045 });
      s.cone('upperArm' + L, [0, -0.03, 0], [0, -0.28, 0], 0.048 * d, 0.037 * d, { k: 0.04 });
      s.ell('upperArm' + L, [0, -0.135, -0.014], [0.042 * d, 0.085, 0.045 * d], { k: 0.03 });
      s.cone('lowerArm' + L, [0, 0, 0], [0, -0.26, 0], 0.039 * d, 0.026 * d, { k: 0.03 });
      s.ell('lowerArm' + L, [m * 0.004, -0.075, 0], [0.042 * d, 0.085, 0.045 * d], { k: 0.03 });
    }
  }
  return { solids: s.solids };
}

/** A garment: the part of the body inside `region`, pushed out by `offset`. */
export function wear(k: Kit, region: Sculptor, offset: number, cell: number, fin: Finish, o: { edge?: number; soft?: number } = {}): void {
  k.b.sculpt({ solids: region.solids, over: { field: k.body, offset, edge: o.edge ?? 0.008 } }, k.cell * cell, fin, { soft: o.soft });
}

type Rays = (u: number, v: number) => { o: Vec3; d: Vec3 };
type Range = number | ((u: number) => number);
const val = (r: Range, u: number): number => (typeof r === 'number' ? r : r(u));
/** Rays aimed at a bone's axis: a = centre angle (0 front, + toward the figure's right, i.e. +x), half = spread, y from y0 to y1. */
export function around(a: number, half: number, y0: Range, y1: Range, cz = 0, R = 0.24): Rays {
  return (u, v) => {
    const t = a + u * half, lo = val(y0, u), hi = val(y1, u);
    return { o: [Math.sin(t) * R, lo + (hi - lo) * (v + 1) * 0.5, cz - Math.cos(t) * R], d: [-Math.sin(t), 0, Math.cos(t)] };
  };
}
/** Rays straight at the front (dir 1) or back (dir -1) of a bone, optionally rolled. */
export function facing(x: number, y: number, hw: number, hh: number, dir = 1, roll = 0): Rays {
  const c = Math.cos(roll), s = Math.sin(roll);
  return (u, v) => ({ o: [x + u * hw * c - v * hh * s, y + u * hw * s + v * hh * c, -dir * 0.32], d: [0, 0, dir] });
}
/** Rays straight down onto the shoulders. */
export function above(x: number, z: number, hw: number, hd: number, yaw = 0): Rays {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (u, v) => ({ o: [x + u * hw * c + v * hd * s, 0.42, z - u * hw * s + v * hd * c], d: [0, -1, 0] });
}
/** Rays at a joint from all sides: a = compass angle, e = elevation, both with half spreads. */
export function dome(c: Vec3, a: number, da: number, e: number, de: number, R = 0.2): Rays {
  return (u, v) => {
    const t = a + u * da, p = e + v * de, d: Vec3 = [Math.sin(t) * Math.cos(p), Math.sin(p), -Math.cos(t) * Math.cos(p)];
    return { o: [c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R], d: [-d[0], -d[1], -d[2]] };
  };
}

/** Segment count for a fitted piece at this detail level. */
const seg = (k: Kit, n: number): number => Math.max(2, Math.round(n / Math.sqrt(k.cell) / (k.far ? 1.35 : 1)));
export function fit(k: Kit, field: Field, bone: string, map: Rays, shape: Omit<PatchShape, 'nu' | 'nv'> & { n: [number, number] }, fin: Finish, o: { soft?: number } = {}): void {
  k.b.fit(field, bone, map, { ...shape, nu: shape.loop ? Math.max(8, seg(k, shape.n[0])) : seg(k, shape.n[0]), nv: Math.max(1, Math.round(shape.n[1] / Math.sqrt(k.cell))) }, fin, o);
}

/** Legs from hip to ankle. */
export function legRegion(s: Sculptor): Sculptor {
  s.box('pelvis', [0, -0.02, 0], [0.3, 0.13, 0.22], 0.02, { k: 0 });
  for (const m of SIDES) {
    s.cone('upperLeg' + LR(m), [0, 0, 0], [0, -0.42, 0], 0.17, 0.15, { k: 0 });
    s.cone('lowerLeg' + LR(m), [0, 0, 0], [0, -0.31, 0], 0.13, 0.12, { k: 0 });
  }
  return s;
}
/** Trunk and sleeves, with the hem at `hem` below the hips and sleeves ending `sleeve` down the forearm. */
function jacketRegion(s: Sculptor, hem: number, sleeve: number): Sculptor {
  s.box('pelvis', [0, 0.1 - hem / 2, 0], [0.24, 0.1 + hem / 2, 0.24], 0.01, { k: 0 });
  s.box('torso', [0, 0.13, 0], [0.24, 0.16, 0.24], 0.01, { k: 0 });
  // Ends level with the middle of the collar, which hides the edge.
  s.box('chest', [0, 0.082, 0], [0.28, 0.2, 0.24], 0.004, { k: 0 });
  for (const m of SIDES) {
    s.cone('upperArm' + LR(m), [0, 0.04, 0], [0, -0.28, 0], 0.13, 0.1, { k: 0 });
    s.box('lowerArm' + LR(m), [0, 0.04 - (sleeve + 0.04) / 2, 0], [0.1, (sleeve + 0.04) / 2, 0.1], 0.008, { k: 0 });
  }
  return s;
}

const JACKET = 0.017;
/** Half-length of the roll that settles the collar onto the shoulders. */
const m1 = (n: number): number => 0.062 * n;
/** Crew and civilian clothes: trousers, a panelled jacket, collar, piping, boots and hands. */
export function dressUniform(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build;
  const has = (g: string) => !!look.gear?.includes(g as never);
  const trousers: Finish = { color: shade(look.suit, 0.62), surf: 'cloth' }, jacket: Finish = { color: look.suit, surf: 'cloth' };
  const panel: Finish = { color: shade(look.suit, 0.6), surf: 'cloth' }, trim: Finish = { color: look.trim, surf: 'cloth', rough: 0.6 };
  wear(k, legRegion(make(0)), 0.011, 0.026, trousers);
  const sleeve = has('sleeves') ? 0.03 : 0.232;
  wear(k, jacketRegion(make(0), 0.045, sleeve), JACKET, 0.0225, jacket);
  const h = JACKET + 0.004;
  // Hem, belt line and cuffs hide every cut edge under a clean band.
  fit(k, trunk, 'pelvis', around(0, Math.PI, -0.052, -0.022), { n: [30, 1], height: h, loop: true }, panel, { soft: 0.03 });
  for (const m of SIDES) {
    const arm = k.limb('Arm', m), L = LR(m);
    if (has('sleeves')) fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.05, -0.012, 0, 0.12), { n: [14, 2], height: h + 0.007, loop: true }, jacket);
    else {
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.238, -0.196, 0, 0.12), { n: [14, 1], height: h, loop: true }, panel);
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.194, -0.187, 0, 0.12), { n: [14, 1], height: h + 0.0005, loop: true, bevel: 0.0015 }, trim);
    }
  }
  collar(k, panel);
  if (!k.far) {
    // Shoulder yoke, chest panels, centre closure, trim lines, pocket, name tape and arm patch.
    for (const m of SIDES) {
      fit(k, trunk, 'chest', above(m * 0.092 * w, 0.004, 0.05 * w, 0.062), { n: [6, 7], height: h, round: 0.2 }, panel, { soft: 0.02 });
      fit(k, trunk, 'chest', above(m * 0.105 * w, 0.004, 0.045 * w, 0.015), { n: [6, 2], height: h + 0.005, bevel: 0.002 }, { color: look.trim, surf: 'cloth' }, { soft: 0.02 });
      fit(k, trunk, 'torso', around(m * 1.45, 0.42, (u) => -0.02 + u * m * 0.03, 0.27), { n: [5, 8], height: h, round: 0.12 }, panel, { soft: 0.03 });
      fit(k, k.limb('Leg', m), 'upperLeg' + LR(m), around((m * Math.PI) / 2, 0.075, -0.4, -0.05, 0, 0.12), { n: [1, 9], height: 0.0135, bevel: 0.002 }, trim, { soft: 0.02 });
      fit(k, k.limb('Arm', m), 'upperArm' + LR(m), around((m * Math.PI) / 2, 0.5, -0.115, -0.065, 0, 0.12), { n: [4, 3], height: h, round: 0.25, bevel: 0.0025 }, { color: m < 0 ? look.trim : 0x8a949e, surf: 'fabric' });
    }
    if (!has('vest')) {
      fit(k, trunk, 'chest', facing(0.028 * w, 0.115, 0.02, 0.163), { n: [2, 12], height: h, bevel: 0.002 }, panel, { soft: 0.03 });
      fit(k, trunk, 'chest', facing(0.0045 * w, 0.115, 0.0028, 0.165), { n: [1, 12], height: h + 0.0012, bevel: 0.0012 }, trim, { soft: 0.03 });
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.165, 0.032, 0.028), { n: [4, 4], height: h, round: 0.15, bevel: 0.0025 }, panel);
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.187, 0.032, 0.009), { n: [4, 1], height: h + 0.003, round: 0.1, bevel: 0.002 }, jacket);
      fit(k, trunk, 'chest', facing(0.092 * w, 0.182, 0.027, 0.0065), { n: [4, 1], height: h, bevel: 0.0015 }, { color: 0xc9c4b6, surf: 'fabric' });
      fit(k, trunk, 'chest', facing(0.092 * w, 0.158, 0.0095, 0.0095, 1, Math.PI / 4), { n: [2, 2], height: h, bevel: 0.0015 }, { color: 0xe0b850, surf: 'metal', rough: 0.3 });
    }
  }
  belt(k, 0x241f1a, JACKET + 0.0085);
  boots(k, { color: 0x1a1b1f, surf: 'leather' }, false);
  if (has('sleeves')) for (const m of SIDES) b.sculpt({ solids: make(0).box('lowerArm' + LR(m), [0, has('gloves') ? -0.108 : -0.13, 0], [0.09, has('gloves') ? 0.118 : 0.14, 0.09], 0.01, { k: 0 }).solids, over: { field: k.limb('Arm', m), offset: 0.0015, edge: 0.004 } }, k.cell * 0.017, { color: look.skin, surf: 'skin' });
  hands(k, has('gloves') ? { color: 0x2c2620, surf: 'leather' } : { color: look.skin, surf: 'skin' }, false);
}

/** Standing collar with a soft base over the shoulders, lower at the throat than at the nape. */
function collar(k: Kit, fin: Finish): void {
  const n = 0.6 + 0.4 * k.look.build, s = k.make(0.02);
  s.cone('chest', [0, 0.232, 0.016], [0, 0.318, 0.012], 0.1 * n, 0.082 * n, { k: 0 });
  s.cone('chest', [m1(n), 0.268, 0.016], [-m1(n), 0.268, 0.016], 0.034, 0.034, { k: 0.04 });
  // Rim sloping down to the front, and a hollow for the neck.
  s.box('chest', [0, 0.4125, 0], [0.2, 0.1, 0.2], 0.002, { cut: true, k: 0.007, rot: [0.24, 0, 0] });
  if (!k.far) s.cone('chest', [0, 0.27, 0.012], [0, 0.42, 0.009], 0.0625 * n, 0.0665 * n, { cut: true, k: 0.006 });
  k.b.sculpt({ solids: s.solids }, k.far ? k.cell * 0.018 : 0.0085 * Math.sqrt(k.cell), fin, { soft: 0.03 });
}

/** Belt with a buckle. */
export function belt(k: Kit, color: number, height: number): void {
  fit(k, k.trunk, 'pelvis', around(0, Math.PI, 0.03, 0.074), { n: [30, 1], height, loop: true, bevel: 0.003 }, { color, surf: 'leather' }, { soft: 0.03 });
  if (!k.far) fit(k, k.trunk, 'pelvis', facing(0, 0.052, 0.026, 0.02), { n: [3, 2], height: height + 0.006, round: 0.15, bevel: 0.003 }, { color: 0x9aa0a6, surf: 'metal', rough: 0.35 });
}

/** Boots: shaft over the shin, shaped foot, welt and a heeled sole flat on the floor. */
export function boots(k: Kit, fin: Finish, plated: boolean): void {
  const { b, make } = k, d = 0.5 + 0.5 * k.look.build;
  for (const m of SIDES) {
    const F = 'foot' + LR(m), LL = 'lowerLeg' + LR(m), s = make(0.025);
    // Foot joint is the ankle, 0.04 m above the floor.
    s.cone(LL, [0, -0.25, 0.012], [0, -0.4, 0.008], 0.062 * d, 0.052 * d);
    s.ell(F, [0, 0.0, 0.026], [0.043 * d, 0.045, 0.05], { k: 0.03 });
    s.cone(F, [0, 0.018, -0.01], [m * 0.006, -0.006, -0.115], 0.042 * d, 0.031 * d, { k: 0.03 });
    s.ell(F, [m * 0.006, -0.012, -0.1], [0.05 * d, 0.03, 0.066], { k: 0.025 });
    const boot: Field = { solids: [...s.solids] };
    s.box(F, [0, -0.1, 0], [0.2, 0.078, 0.3], 0.001, { cut: true, k: 0.004 });
    b.sculpt({ solids: s.solids }, k.cell * 0.017, fin, { soft: 0.02 });
    const sole = make(0.012).ell(F, [m * 0.005, -0.028, -0.095], [0.054 * d, 0.02, 0.074]).ell(F, [0, -0.028, 0.03], [0.046 * d, 0.02, 0.05]).box(F, [0, -0.028, -0.03], [0.036 * d, 0.014, 0.07], 0.008);
    sole.box(F, [0, -0.09, 0], [0.2, 0.05, 0.3], 0.001, { cut: true, k: 0.002 });
    b.sculpt({ solids: sole.solids }, k.cell * 0.016, { color: 0x0e0e10, surf: 'leather', rough: 0.85 }, { rigid: F });
    fit(k, boot, LL, around(0, Math.PI, -0.225, -0.19, 0.012, 0.13), { n: [16, 1], height: 0.004, loop: true }, { ...fin, color: shade(fin.color, 0.7) });
    if (k.far) continue;
    const strap: Finish = { color: plated ? shade(k.look.armor, 0.55) : shade(fin.color, 0.6), surf: plated ? 'paint' : 'leather' };
    for (const y of [-0.27, -0.325]) fit(k, boot, LL, around(0, Math.PI, y - 0.009, y + 0.009, 0.01, 0.13), { n: [16, 1], height: 0.0045, loop: true, bevel: 0.002 }, strap);
    b.part(rbox(0.016, 0.024, 0.012, 0.003), LL, [m * 0.062 * d, -0.27, 0.0], { color: 0x8a9098, surf: 'metal' }, [0, m * 0.2, 0]);
  }
}

/** Hands: sculpted palm and thumb pad with four jointed fingers, curled to rest or to hold a grip. */
export function hands(k: Kit, fin: Finish, plated: boolean): void {
  const { b, make } = k, z = 0.9 + 0.1 * k.look.build, curl = k.look.grip ? 1.05 : 0.42;
  for (const m of SIDES) {
    const H = 'hand' + LR(m), s = make(0.012);
    s.cone('lowerArm' + LR(m), [0, -0.225, 0], [0, -0.262, 0], 0.0285 * z, 0.026 * z, { flat: 0.95 });
    s.box(H, [0, -0.04, 0], [0.0155 * z, 0.042 * z, 0.0395 * z], 0.014, { k: 0.02 });
    s.ell(H, [-m * 0.008, -0.03, -0.028], [0.014, 0.027, 0.016], { k: 0.012 });
    const finger = (at: Vec3, len: number, r: number, bend: number, yaw: number): void => {
      let p = new THREE.Vector3(...at), a = bend * 0.55;
      for (let i = 0; i < 3; i++) {
        const l = len * [0.44, 0.31, 0.25][i];
        const dir = new THREE.Vector3(-m * Math.sin(a), -Math.cos(a), 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), yaw);
        const q = p.clone().addScaledVector(dir, l);
        s.cone(H, p.toArray(), q.toArray(), r * (1 - i * 0.09), r * (0.92 - i * 0.09), { k: 0.0035 });
        p = q;
        a += bend * (i ? 0.7 : 0.9);
      }
    };
    [-0.0285, -0.0095, 0.0095, 0.0275].forEach((fz, i) => finger([0, -0.077 * z, fz * z], [0.076, 0.084, 0.079, 0.064][i] * z, 0.0095 * z, curl * (k.look.grip && i === 0 ? 0.75 : 1), fz * 1.6));
    // Thumb crosses toward the palm.
    s.cone(H, [-m * 0.006, -0.022, -0.036], [-m * 0.016, -0.055, -0.056], 0.0125 * z, 0.0108 * z, { k: 0.008 });
    s.cone(H, [-m * 0.016, -0.055, -0.056], [-m * (0.02 + curl * 0.012), -0.084, -0.058 + curl * 0.012], 0.0108 * z, 0.0088 * z, { k: 0.003 });
    const field: Field = { solids: s.solids };
    b.sculpt(field, k.cell * (k.far ? 0.009 : 0.0088), fin, { rigid: H });
    if (plated && !k.far) {
      const plate: Finish = { color: k.look.armor, surf: 'paint' };
      fit(k, field, H, (u, v) => ({ o: [m * 0.1, -0.038 + v * 0.03, u * 0.032], d: [-m, 0, 0] }), { n: [4, 4], height: 0.005, round: 0.2, bevel: 0.0025 }, plate);
      fit(k, field, H, (u, v) => ({ o: [m * 0.1, -0.081 + v * 0.007, u * 0.035], d: [-m, 0, 0] }), { n: [6, 1], height: 0.005, bevel: 0.002 }, plate);
    }
  }
}
