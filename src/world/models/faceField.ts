import * as THREE from 'three';
import type { FaceWeights } from '../sculpt/figure';
import type { Box } from '../sculpt/mesher';
import { evaluate, type Field, type Sculptor, type Vec3 } from '../sculpt/sdf';
import type { FaceShape, HumanoidLook } from './humanoid';

/** Eye centre relative to the head joint; the upper lid turns about it. */
export const EYE: Vec3 = [0.0322, 0.1155, -0.0672];
/** Jaw hinge relative to the head joint. */
export const JAW_HINGE: Vec3 = [0, 0.085, 0.005];
/** Middle of the lips relative to the head joint. */
export const MOUTH: Vec3 = [0, 0.0493, -0.0955];
/** Radius of the eyeball and of the lids round it; half the width and height of the gap between the lids and how far it sits toward the nose; half the width of the lips (m). */
export const EYE_R = 0.0138, LID_R = 0.0153, GAP = [0.0143, 0.005, 0.0002] as const, LIPS = 0.0255;
export const SIDES = [-1, 1] as const;
export type Make = (k?: number) => Sculptor;

export const ss = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A face's proportions with everything left out set to average. */
export const features = (look: HumanoidLook): Required<FaceShape> => ({ jaw: 1, chin: 1, nose: 1, cheek: 1, brow: 1, soft: 0, lips: 1, mouth: 1, eyes: 1, tilt: 0.07, fold: 1, age: 0, ...look.face });

/**
 * The mouth is sculpted ajar, so that the lips come out as two separate surfaces, and closed again afterwards (see settle).
 * How far it stands open (rad), what that makes at the lips (m), over what distance skin above and below follows (m), and how far each lip gives when they meet (m).
 */
const AJAR = 0.1, SPREAD = 0.01005, FOLLOW = 0.018, PRESS = 0.0007;
/** The lips part over this share of their width. Beyond it lie only the dimples at the corners. */
const PARTED = 0.965;
/** Turns a point about the jaw hinge; positive closes the mouth. */
function hinge(y: number, z: number, a: number): [number, number] {
  const s = Math.sin(a), k = Math.cos(a), qy = y - JAW_HINGE[1], qz = z - JAW_HINGE[2];
  return [JAW_HINGE[1] + qy * k - qz * s, JAW_HINGE[2] + qy * s + qz * k];
}
/** Where a point of the shut face is while the mouth stands ajar. w: how much it goes with the jaw. */
const drop = (p: Vec3, w = 1): Vec3 => [p[0], ...hinge(p[1], p[2], -AJAR * w)];
/** Height of a half circle over a base of 2 * half, at x. */
const arch = (x: number, half: number): number => Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
/** How far the lips part along their length: fully in the middle, not at all at the corners. */
const parting = (x: number, half: number): number => arch(x, half * PARTED);
/** Front of the lips by distance from the middle; they bend back until the corners sink into the cheeks (m). */
const BEND = 0.0142;
export const lipZ = (x: number, half: number): number => MOUTH[2] + BEND * Math.min(1.3, (x / half) ** 2);

export interface FaceField {
  /** The bare head and neck as one blended form, mouth ajar. */
  skin: Field;
  /** Parts of it, for painting: lips, the hollow of the mouth, nostrils and the gaps between the lids. */
  lips: Field;
  hollow: Field;
  nostrils: Field;
  gaps: Field;
  /** The skin without ears, for a mesh too coarse to draw them. */
  bare: Field;
}

/** Ear: a tilted shell with a rolled rim, an inner fold, a bowl, a lobe and the flap in front. */
function ear(s: Sculptor, m: number): void {
  const U = new THREE.Vector3(m * 0.12, Math.cos(0.2), Math.sin(0.2)).normalize(), V = new THREE.Vector3(m * Math.sin(0.42), -Math.sin(0.2) * Math.cos(0.42), Math.cos(0.2) * Math.cos(0.42));
  const W = U.clone().cross(V).normalize();
  V.crossVectors(W, U).normalize();
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(W, U, V)), rot: Vec3 = [e.x, e.y, e.z];
  /** u up the ear, v toward its back edge, w outward (m). */
  const at = (u: number, v: number, w: number): Vec3 => new THREE.Vector3(m * 0.0775, 0.107, 0.01).addScaledVector(U, u).addScaledVector(V, v).addScaledVector(W, w * m).toArray() as unknown as Vec3;
  s.ell('head', at(0.002, 0.001, 0), [0.0042, 0.0285, 0.0148], { k: 0.005, rot });
  s.ell('head', at(-0.0235, -0.0045, 0.001), [0.0046, 0.0075, 0.0068], { k: 0.004, rot });
  const rim: [number, number, number][] = [[0.004, -0.0085, 0.0042], [0.016, -0.0125, 0.0048], [0.0265, -0.0065, 0.0046], [0.0305, 0.0035, 0.0044], [0.026, 0.0125, 0.0042], [0.012, 0.0165, 0.004], [-0.004, 0.0145, 0.0036], [-0.0165, 0.0075, 0.003]];
  s.tube('head', rim.map((p) => [at(...p), 0.0026]), { k: 0.0025 });
  const fold: [number, number, number][] = [[0.017, 0.0035, 0.0036], [0.005, 0.0082, 0.0046], [-0.0095, 0.005, 0.0042], [-0.0145, -0.004, 0.004]];
  s.tube('head', fold.map((p) => [at(...p), 0.0025]), { k: 0.0035 });
  s.ell('head', at(-0.0035, -0.0025, 0.0062), [0.0068, 0.0092, 0.0072], { k: 0.002, cut: true, rot });
  s.ell('head', at(-0.0045, -0.0125, 0.0028), [0.0034, 0.005, 0.0036], { k: 0.003, rot });
}

/** Bare head and neck. Far figures leave out what cannot be seen on them. */
export function faceField(make: Make, look: HumanoidLook, far: boolean): FaceField {
  const f = features(look), jw = f.jaw * (0.94 + (look.build - 1) * 0.35), half = LIPS * f.mouth, s = make(0.03);
  s.ell('head', [0, 0.143, 0.0135], [0.0765, 0.088, 0.0935]);
  s.ell('head', [0, 0.112, -0.03], [0.061, 0.082, 0.06]);
  s.ell('head', [0, 0.072, -0.03], [0.049 * jw, 0.05, 0.055], { k: 0.025 });
  for (const m of SIDES) {
    // Jaw line from the ear to the chin, cheekbone, and the fill under it.
    s.cone('head', drop([m * 0.05 * jw, 0.064, -0.004], 0.4), drop([m * 0.0175 * jw, 0.017, -0.068]), 0.018, 0.0145, { k: 0.028 });
    s.ell('head', [m * 0.043, 0.0925, -0.06], [0.02, 0.0125 * f.cheek, 0.017], { k: 0.022 });
    s.ell('head', drop([m * 0.038 * jw, 0.058, -0.052], 0.5), [0.021, 0.026, 0.021], { k: 0.03 });
  }
  s.ell('head', drop([0, 0.0155, -0.0755]), [0.0185 * jw, 0.0145 * f.chin, 0.014], { k: 0.02 });
  // Brow ridge: softer faces are flatter here.
  s.cone('head', [-0.036, 0.1375, -0.0795 + f.soft * 0.004], [0.036, 0.1375, -0.0795 + f.soft * 0.004], 0.0095, 0.0095, { k: 0.02 });
  s.ell('head', [0, 0.0575, -0.0805], [0.026, 0.0135, 0.0135], { k: 0.016 });
  s.ell('head', drop([0, 0.0415, -0.0795]), [0.0245, 0.012, 0.0132], { k: 0.016 });
  s.cone('neck', [0, -0.05, 0.02], [0, 0.105, 0.01], (0.056 - f.soft * 0.009) * (0.6 + 0.4 * look.build), (0.05 - f.soft * 0.008) * (0.7 + 0.3 * look.build), { k: 0.017 });
  // The nape runs from the back of the skull into the shoulders.
  s.cone('head', [0, 0.082, 0.05], [0, -0.03, 0.038], 0.034, 0.036 - f.soft * 0.004, { k: 0.03 });
  s.cone('chest', [-0.07, 0.262, 0.01], [0.07, 0.262, 0.01], 0.045, 0.045, { k: 0.04 });
  if (!far) for (const m of SIDES) {
    // The muscle from behind the ear to the collarbones, and the hollow the eye sits in.
    s.cone('neck', [m * 0.041, 0.095, 0.01], [m * 0.014, -0.02, -0.036], 0.0095, 0.007, { k: 0.018 });
    s.ell('head', [m * 0.0325, 0.1178, -0.1005], [0.0205, 0.0115, 0.0195], { k: 0.011, cut: true });
  }
  const nose = f.nose, wing = 0.0118 * nose;
  // Beside the bridge of the nose the face dips in to the corner of the eye.
  if (!far) for (const m of SIDES) s.ell('head', [m * 0.0195, 0.1135, -0.0945], [0.0062, 0.0095, 0.0165], { k: 0.007, cut: true, rot: [0, 0, m * -0.25] });
  s.cone('head', [0, 0.13, -0.0872], [0, 0.0895, -0.109 - 0.004 * (nose - 1)], 0.0068, 0.0084 * nose, { k: 0.012 });
  s.ell('head', [0, 0.0886, -0.1102], [0.0086 * nose, 0.0076, 0.0084], { k: 0.01 });
  for (const m of SIDES) s.ell('head', [m * wing, 0.0843, -0.0975], [0.0056, 0.0062, 0.0112], { k: 0.01, rot: [0, m * -0.38, 0] });
  // The bridge of skin between the nostrils.
  s.cone('head', [0, 0.0852, -0.1085], [0, 0.0785, -0.096], 0.0034, 0.004, { k: 0.007 });
  const lips = make(0.0035), hollow = make(0.002), nostrils = make(0.001), gaps = make(0.001), done = (bare = s.solids): FaceField => ({ skin: { solids: s.solids }, bare: { solids: bare }, lips: { solids: lips.solids }, hollow: { solids: hollow.solids }, nostrils: { solids: nostrils.solids }, gaps: { solids: gaps.solids } });
  if (far) return done();
  /** How far forward the skin lies at a point, so grooves can be cut to a known depth. */
  const front = (x: number, y: number): number => {
    const base = s.solids[0], oy = base.cy - 0.143, oz = base.cz - 0.0135;
    let z = -0.15;
    for (let i = 0, d = 1; i < 60 && d > 0.00005; i++) {
      d = evaluate({ solids: s.solids }, x, y + oy, z + oz);
      z += d * 0.8;
    }
    return z;
  };
  const groove = (pts: [number, number][], r: number, deep: number, k: number): void => {
    // Follows the skin closely, so it is as deep between two points as at them, and runs out at its ends.
    const knots: [Vec3, number][] = [], n = (pts.length - 1) * 4;
    for (let i = 0; i <= n; i++) {
      const j = Math.min(pts.length - 2, Math.floor(i / 4)), t = i / 4 - j, x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t;
      knots.push([[x, y, front(x, y) - r + deep * Math.min(1, 0.2 + 1.6 * Math.min(i, n - i) / n)], r]);
    }
    s.tube('head', knots, { k, cut: true }, 1);
  };
  // Lines from the wings of the nose to the corners of the mouth and under the eyes come with age.
  if (f.age) for (const m of SIDES) {
    groove([[m * (wing + 0.0085), 0.0835], [m * 0.0262, 0.0705], [m * 0.0325, 0.056]], 0.0045, 0.0016 * f.age, 0.004);
    groove([[m * 0.0215, 0.1035], [m * 0.031, 0.0995], [m * 0.042, 0.102]], 0.0045, 0.0012 * f.age, 0.004);
  }
  groove([[0, 0.0745], [0, 0.061]], 0.004, 0.0009, 0.004);
  // Lips, thicker in the middle, with the two peaks and the dip of a bow above.
  const full = f.lips, lip = (t: number, dy: number, r: number, jaw: number): [Vec3, number] => [drop([t * half, MOUTH[1] + dy, lipZ(t * half, half) + r - 0.0035], jaw), r];
  const up = (t: number): number => 0.5 * (1 - parting(t, 1)), pair = (half: [Vec3, number][]): void => {
    const all = [...half.slice(1).reverse().map(([p, r]) => [[-p[0], p[1], p[2]], r] as [Vec3, number]), ...half];
    s.tube('head', all, { k: 0.0035 });
    lips.tube('head', all);
  };
  pair([lip(0, 0.0031 * full, 0.0036 * full, up(0)), lip(0.26, 0.0041 * full, 0.004 * full, up(0.26)), lip(0.64, 0.0027 * full, 0.0032 * full, up(0.64)), lip(1, 0.0003, 0.0014, 0.5)]);
  pair([lip(0, -0.0043 * full, 0.0049 * full, 1), lip(0.36, -0.0042 * full, 0.0047 * full, 1 - up(0.36)), lip(0.7, -0.0026 * full, 0.0034 * full, 1 - up(0.7)), lip(1, -0.0003, 0.0014, 0.5)]);
  // The gap between the lips, and room for the teeth behind them.
  const midY = MOUTH[1] - SPREAD / 2;
  for (const o of [s, hollow]) {
    const cut = { cut: o === s, k: 0.0015 };
    o.ell('head', [0, midY, -0.0925], [half * 0.98, SPREAD / 2 - 0.0003, 0.03], cut);
    o.ell('head', [0, midY, -0.0735], [0.0195, 0.0128, 0.0118], cut);
  }
  for (const m of SIDES) {
    const hole = [[m * 0.0061 * nose, 0.0792, -0.1035], [0.0032 * nose, 0.0048, 0.0056]] as const, rot: Vec3 = [0.25, 0, m * -0.3];
    s.ell('head', hole[0], hole[1], { k: 0.0015, cut: true, rot });
    nostrils.ell('head', hole[0], hole[1], { rot });
    // Lids: a ball of skin over the eye, creased where it meets the socket, with an almond cut into it.
    s.ell('head', [m * EYE[0], EYE[1], EYE[2]], [LID_R, LID_R, LID_R], { k: 0.0075 - 0.0045 * f.fold });
    const gap = [[m * (EYE[0] - GAP[2]), EYE[1] + 0.0002, EYE[2] - 0.0165], [GAP[0], GAP[1] * f.eyes, 0.024]] as const, turn: Vec3 = [0, 0, m * f.tilt];
    s.ell('head', gap[0], gap[1], { k: 0.0008, cut: true, rot: turn });
    gaps.ell('head', gap[0], gap[1], { rot: turn });
  }
  const bare = [...s.solids];
  for (const m of SIDES) ear(s, m);
  return done(bare);
}

/** How much a point of the ajar head goes with the jaw. Lips part most in the middle; round their corners the skin stretches. */
function jawWeight(p: THREE.Vector3, half: number): number {
  const d = parting(p.x, half), g = (SPREAD / 2) * d, t = p.y - (MOUTH[1] - SPREAD / 2);
  let w = 0.5;
  if (Math.abs(t) <= g) w -= (0.5 * d * t) / g;
  else {
    const side = 0.5 * (1 - d) * (1 - ss(0, FOLLOW, Math.abs(t) - g));
    w = t > 0 ? side : 1 - side;
  }
  return w * ss(0.01, -0.03, p.z) * ss(-0.03, 0, p.y);
}
/** How much a point goes with the upper lid: all of it at the lid's edge, fading up to the fold. */
function lidWeight(p: THREE.Vector3, tilt: number): number {
  const dx = Math.abs(p.x) - EYE[0], dy = p.y - EYE[1], u = dx + dy * tilt, v = dy - dx * tilt, z = EYE[2] - p.z;
  if (v <= 0 || z < -0.002) return 0;
  return arch(u + GAP[2], GAP[0]) * (1 - ss(0.5, 1.15, Math.atan2(v, z))) * ss(0.0225, 0.0175, Math.hypot(u, v, z));
}
/** What eyelids, brows and jaw do with each point of the skin. */
export function faceWeights(look: HumanoidLook): (p: THREE.Vector3) => FaceWeights {
  const f = features(look), half = LIPS * f.mouth;
  return (p) => [lidWeight(p, f.tilt), ss(0.128, 0.142, p.y) * ss(-0.05, -0.085, p.z) * 0.8, jawWeight(p, half)];
}
/** Closes the mouth that was sculpted ajar, pressing the lips a little into each other so no light shows between them. */
export function settle(look: HumanoidLook): (p: THREE.Vector3, n: THREE.Vector3, w: FaceWeights) => void {
  const half = LIPS * features(look).mouth;
  return (p, n, w) => {
    if (!w[2]) return;
    const a = AJAR * w[2], s = Math.sin(a), k = Math.cos(a), d = parting(p.x, half), g = (SPREAD / 2) * d, t = p.y - (MOUTH[1] - SPREAD / 2);
    const press = d && p.z < -0.075 ? PRESS * d * Math.max(-1, Math.min(1, t / g)) * (1 - ss(0, 0.007, Math.abs(t) - g)) : 0;
    [p.y, p.z] = hinge(p.y, p.z, a);
    p.y -= press;
    n.set(n.x, n.y * k - n.z * s, n.y * s + n.z * k);
  };
}

/** Boxes that get a finer mesh: the face, and each ear. */
export const FACE_BOX: Box = [-0.056, -0.012, -0.14, 0.056, 0.152, -0.044];
export const EAR_BOXES: readonly Box[] = SIDES.map((m) => [m < 0 ? -0.112 : 0.0665, 0.066, -0.018, m < 0 ? -0.0665 : 0.112, 0.146, 0.046] as Box);
/** Where even those need smaller triangles: lids, lips and nostrils, and the corners of the mouth most of all. */
export function fineFace(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  if (Math.hypot(ax - 0.0243, y - 0.0443) < 0.0055 && z < -0.074) return 2;
  const eye = Math.hypot((ax - EYE[0]) / 0.0185, (y - EYE[1]) / 0.0105) < 1 && z < EYE[2] - 0.002;
  return eye || (ax < 0.03 && y > 0.03 && y < 0.0605 && z < -0.078) || (ax < 0.021 && y > 0.072 && y < 0.092 && z < -0.087) ? 1 : 0;
}
