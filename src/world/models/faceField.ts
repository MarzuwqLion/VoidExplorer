import * as THREE from 'three';
import type { FaceWeights } from '../sculpt/figure';
import type { Box } from '../sculpt/mesher';
import { evaluate, gradient, type Field, type Sculptor, type Solid, type Vec3 } from '../sculpt/sdf';
import { ear } from './ear';
import type { FaceShape, HumanoidLook } from './humanoid';
import { nose, noseShape, nostrils as holes, wingAt } from './nose';
import { neck, skull } from './skull';

/** Eye centre relative to the head joint; the upper lid turns about it. */
export const EYE: Vec3 = [0.0322, 0.1155, -0.0662];
/** Jaw hinge relative to the head joint. */
export const JAW_HINGE: Vec3 = [0, 0.085, 0.005];
/** Middle of the lips relative to the head joint. */
export const MOUTH: Vec3 = [0, 0.0493, -0.0955];
/** Radius of the eyeball and of the lids round it; half the width and height of the gap between the lids and how far it sits toward the nose; half the width of the lips (m). */
export const EYE_R = 0.0148, LID_R = 0.0164, GAP = [0.0152, 0.0056, 0.0002] as const, LIPS = 0.0255;
export const SIDES = [-1, 1] as const;
export type Make = (k?: number) => Sculptor;

export const ss = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A face's proportions with everything left out set to average. */
export const features = (look: HumanoidLook): Required<FaceShape> => ({ jaw: 1, chin: 1, long: 0, jut: 0, cheek: 1, hollow: 0, ridge: 1, nose: {}, ears: 1, brow: 1, arch: 1, temples: 1, soft: 0, lips: 1, mouth: 1, eyes: 1, apart: 0, tilt: 0.07, fold: 1, age: 0, ...look.face });
/** Centre of somebody's right eye relative to the head joint. */
export const eyeAt = (f: Required<FaceShape>): Vec3 => [EYE[0] + f.apart, EYE[1], EYE[2]];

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
  /** The skin without ears, for a mesh too coarse to draw them, and without its openings. */
  bare: Field;
  whole: Field;
}

/** Bare head and neck. Far figures leave out what cannot be seen on them. */
export function faceField(make: Make, look: HumanoidLook, far: boolean): FaceField {
  const f = features(look), half = LIPS * f.mouth, s = make(0.03), n = noseShape(f.nose), eye = eyeAt(f);
  skull(s, f, look.build, drop, far);
  neck(s, f.soft, look.build, far);
  // The hollow the eye sits in, and the dip beside the bridge of the nose.
  if (!far) for (const m of SIDES) {
    s.ell('head', [m * (eye[0] + 0.0003), 0.1178, -0.0995], [0.0205, 0.0115, 0.0195], { k: 0.011, cut: true });
    s.ell('head', [m * 0.0195, 0.1135, -0.0925], [0.0062, 0.0095, 0.0165], { k: 0.007, cut: true, rot: [0, 0, m * -0.25] });
  }
  nose(s, n, far);
  const lips = make(0.0035), hollow = make(0.002), nostrils = make(0.001), gaps = make(0.001), open = new Set<Solid>(), done = (bare = s.solids): FaceField => ({ skin: { solids: s.solids }, bare: { solids: bare }, whole: { solids: s.solids.filter((v) => !open.has(v)) }, lips: { solids: lips.solids }, hollow: { solids: hollow.solids }, nostrils: { solids: nostrils.solids }, gaps: { solids: gaps.solids } });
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
    // Follows the skin closely, so it is as deep between two points as at them and on slopes, and runs out at its ends.
    const knots: [Vec3, number][] = [], n = (pts.length - 1) * 4, up = new Float64Array(3), base = s.solids[0], oy = base.cy - 0.143, oz = base.cz - 0.0135;
    for (let i = 0; i <= n; i++) {
      const j = Math.min(pts.length - 2, Math.floor(i / 4)), t = i / 4 - j, x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t;
      const z = front(x, y), out = r - deep * Math.min(1, 0.2 + 1.6 * Math.min(i, n - i) / n);
      gradient({ solids: s.solids }, x, y + oy, z + oz, 0.001, up);
      knots.push([[x + up[0] * out, y + up[1] * out, z + up[2] * out], r]);
    }
    s.tube('head', knots, { k, cut: true }, 1);
  };
  // Lines from the wings of the nose to the corners of the mouth and under the eyes come with age.
  if (f.age) for (const m of SIDES) {
    groove([[m * (wingAt(n) + 0.0085), 0.0835], [m * 0.0262, 0.0705], [m * 0.0325, 0.056]], 0.0045, 0.0016 * f.age, 0.004);
    groove([[m * 0.0215, 0.1035], [m * 0.031, 0.0995], [m * 0.042, 0.102]], 0.0045, 0.0012 * f.age, 0.004);
  }
  groove([[0, 0.0745], [0, 0.061]], 0.004, 0.0009, 0.004);
  // Lips, thicker in the middle, with the two peaks and the dip of a bow above.
  const full = f.lips, lip = (t: number, dy: number, r: number, jaw: number): [Vec3, number] => [drop([t * half, MOUTH[1] + dy, lipZ(t * half, half) + r - 0.002 + (1 - full) * 0.004], jaw), r];
  const up = (t: number): number => 0.5 * (1 - parting(t, 1)), pair = (half: [Vec3, number][]): void => {
    const all = [...half.slice(1).reverse().map(([p, r]) => [[-p[0], p[1], p[2]], r] as [Vec3, number]), ...half];
    s.tube('head', all, { k: 0.0035 });
    lips.tube('head', all);
  };
  pair([lip(0, 0.0027 * full, 0.0032 * full, up(0)), lip(0.26, 0.0037 * full, 0.0036 * full, up(0.26)), lip(0.64, 0.0025 * full, 0.0029 * full, up(0.64)), lip(1, 0.0008, 0.0014, 0.5)]);
  pair([lip(0, -0.0043 * full, 0.0049 * full, 1), lip(0.36, -0.0042 * full, 0.0047 * full, 1 - up(0.36)), lip(0.7, -0.0025 * full, 0.0034 * full, 1 - up(0.7)), lip(1, 0.0002, 0.0014, 0.5)]);
  // The gap between the lips, and room for the teeth behind them.
  const midY = MOUTH[1] - SPREAD / 2;
  for (const o of [s, hollow]) {
    const cut = { cut: o === s, k: 0.0006 };
    o.ell('head', [0, midY, -0.0925], [half * 0.98, SPREAD / 2 - 0.0003, 0.03], cut);
    o.ell('head', [0, midY, -0.0725], [0.0195, 0.0112, 0.0108], cut);
  }
  s.solids.slice(-2).forEach((v) => open.add(v));
  for (const [at, r, rot] of holes(n)) {
    open.add(s.ell('head', at, r, { k: 0.0004, cut: true, rot }).solids.at(-1)!);
    nostrils.ell('head', at, r, { rot });
  }
  for (const m of SIDES) {
    // Lids: a ball of skin over the eye, creased where it meets the socket, with an almond cut into it.
    s.ell('head', [m * eye[0], eye[1], eye[2]], [LID_R, LID_R, LID_R], { k: 0.0075 - 0.0045 * f.fold });
    const gap = [[m * (eye[0] - GAP[2]), eye[1] + 0.0002, eye[2] - 0.0165], [GAP[0], GAP[1] * f.eyes, 0.0192]] as const, turn: Vec3 = [0, 0, m * f.tilt];
    open.add(s.ell('head', gap[0], gap[1], { k: 0.0005, cut: true, rot: turn }).solids.at(-1)!);
    gaps.ell('head', gap[0], gap[1], { rot: turn });
  }
  const bare = [...s.solids];
  for (const m of SIDES) ear(s, m, f.ears);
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
function lidWeight(p: THREE.Vector3, tilt: number, eye: Vec3): number {
  const dx = Math.abs(p.x) - eye[0], dy = p.y - eye[1], u = dx + dy * tilt, v = dy - dx * tilt, z = eye[2] - p.z;
  if (v <= 0 || z < -0.002) return 0;
  return arch(u + GAP[2], GAP[0]) * (1 - ss(0.5, 1.15, Math.atan2(v, z))) * ss(0.0225, 0.0175, Math.hypot(u, v, z));
}
/** What eyelids, brows and jaw do with each point of the skin. */
export function faceWeights(look: HumanoidLook): (p: THREE.Vector3) => FaceWeights {
  const f = features(look), half = LIPS * f.mouth, eye = eyeAt(f);
  return (p) => [lidWeight(p, f.tilt, eye), ss(0.128, 0.142, p.y) * ss(-0.05, -0.085, p.z) * 0.8, jawWeight(p, half)];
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
/** Where the skull needs smaller triangles: along the sides of the face, where it runs through the hollows of temple and cheek and would stand out of them. */
export const seam = (x: number, y: number, z: number): number => (Math.abs(Math.abs(x) - FACE_BOX[3]) < 0.0085 && y > 0.07 && y < 0.14 && z < -0.018 ? 1 : 0);
/** Where even those need smaller triangles: lids, lips and nostrils, and the corners of the mouth most of all. */
export function fineFace(look: HumanoidLook): (x: number, y: number, z: number) => number {
  const f = features(look), n = noseShape(f.nose), eye = eyeAt(f), low = 0.0885 - n.long, openings = holes(n), corner = LIPS * f.mouth - 0.0012;
  return (x, y, z) => {
    const ax = Math.abs(x);
    if (Math.hypot(ax - corner, y - 0.0443) < 0.0055 && z < -0.074) return 2;
    if (openings.some(([at, r]) => Math.hypot((ax - Math.abs(at[0])) / (r[0] + 0.0014), (y - at[1]) / (r[1] + 0.0014), (z - at[2]) / (r[2] + 0.0014)) < 1)) return 2;
    if (Math.hypot((ax - eye[0]) / 0.0195, (y - eye[1]) / 0.0113) < 1 && z < eye[2] - 0.002) return 1;
    return (ax < 0.03 && y > 0.03 && y < 0.0605 && z < -0.078) || (ax < 0.021 && y > low - 0.0165 && y < low + 0.0035 && z < -0.082) ? 1 : 0;
  };
}
