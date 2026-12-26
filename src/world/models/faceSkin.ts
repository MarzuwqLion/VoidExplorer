import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { FaceWeights, FigureBuilder, Finish, Hair } from '../sculpt/figure';
import { evaluate, type Field } from '../sculpt/sdf';
import { EYEBALL, GUMS } from './figureMaterial';
import { EAR_BOXES, EYE_R, FACE_BOX, GAP, LID_R, LIPS, SIDES, eyeAt, faceField, faceWeights, features, fineFace, MOUTH, lipZ, seam, settle, ss, type FaceField, type Make } from './faceField';
import type { FaceShape, HumanoidLook } from './humanoid';
import { mix, shade } from './shapes';

const GUM = new THREE.Color(0x2c0e0d), INK = new THREE.Color(0x0b0706);
const hash = (n: number): number => {
  const v = Math.sin(n * 91.345 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};
/** The eyebrow from the nose outward (t 0 to 1): how far out, its middle line and its half height (m). */
const browX = (t: number): number => 0.0135 + t * 0.0385;
const browY = (t: number, tilt: number, f: Required<FaceShape>): number => 0.136 + f.soft * 0.0025 + (1 - f.arch) * 0.0025 + tilt * 0.012 * (1 - t) + Math.sin(t * 2.3) * 0.0062 * f.arch - t * t * 0.0035 * f.arch;
const browH = (t: number, thick: number): number => (0.0044 - 0.0034 * t * t) * thick * (1 - (0.35 * Math.max(0, 0.15 - t)) / 0.15);

/** How far a brow or a mouth drawn in one stroke, for a distant face, stands off its coarse mesh at the start and at the end (m). */
const STROKE = [0.0032, 0.0042] as const;

/** Where hair and whiskers grow. With cropped hair the skin shows through low on the sides and the nape. */
export interface Growth { line: Field | null; whiskers: Field | null; cropped: boolean }
/** How short cropped hair is at a point: 0 on top to 1 at the nape. */
export const clipped = (p: THREE.Vector3): number => ss(0.168, 0.085, p.y) * ss(-0.05, -0.02, p.z);

/** Below this the neck is under clothes (m). */
const CLOTHED = -0.098;
/** Hair, and a beard, are this deep before they hide the skin completely; nearer their edge it shows between the strands (m). */
const DENSE = 0.013, BEARDED = 0.008;
/** The head's skin in three meshes that overlap at their edges: the skull, and finer ones for the face and the ears. trunk is the body below the neck, always clothed. Returns its form. */
export function faceSkin(b: FigureBuilder, make: Make, look: HumanoidLook, cell: number, grow: Growth, trunk: Field): FaceField {
  const far = cell > 2, field = faceField(make, look, far), f = features(look), half = LIPS * f.mouth, tilt = look.brow ?? 0.1, thick = f.brow * 0.8, eye = eyeAt(f);
  const col = (hex: number): THREE.Color => new THREE.Color(hex), red = col(look.skin).r;
  const warm = col(look.skin).multiply(new THREE.Color(1.06, 0.66, 0.6)), dark = col(shade(look.skin, 0.72)), stubble = col(mix(look.skin, look.hair, 0.42)), roots = col(mix(look.skin, look.hair, 0.8));
  const lip = col(mix(shade(look.skin, 0.8), 0x8e3f38, 0.14 + 0.24 * red ** 0.5 + f.soft * 0.08)), rim = col(mix(shade(look.skin, 0.8), 0x9c4a42, 0.35)), brow = col(shade(look.hair, 0.9));
  const paint = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3, fin: Finish): void => {
    const ax = Math.abs(p.x), dx = ax - eye[0], dy = p.y - eye[1], front = p.z < -0.055, read = (g: Field): number => evaluate(g, at.x, at.y, at.z);
    // Blood in the cheeks, nose and ears; shade in the sockets and under the jaw.
    c.lerp(warm, 0.38 * Math.max(ss(0.03, 0.012, Math.hypot(ax - 0.042, p.y - 0.085)), ss(0.02, 0.006, Math.hypot(ax, p.y - 0.09)) * 0.8, ss(0.068, 0.078, ax) * 0.9));
    c.lerp(dark, 0.16 * ss(0.021, 0.011, Math.hypot(dx, (dy - 0.002) * 1.3)) * ss(-0.04, -0.06, p.z));
    c.lerp(dark, 0.5 * ss(0.012, -0.02, p.y));
    if (look.beard === 'stubble') c.lerp(stubble, ss(0.082, 0.06, p.y) * ss(0.02, -0.02, p.z) * ss(-0.02, 0.0, p.y) * 0.9);
    // Roots showing between the strands of hair, whiskers and brows.
    if (grow.line) c.lerp(roots, (grow.cropped ? 0.92 - 0.42 * clipped(p) : 0.92) * ss(0.01, -0.002, read(grow.line)));
    if (grow.whiskers) c.lerp(roots, 0.92 * ss(0.007, -0.004, read(grow.whiskers)));
    if (!front || far) return;
    const t = (ax - browX(0)) / (browX(1) - browX(0));
    if (t > -0.1 && t < 1.05) c.lerp(brow, 0.68 * ss(1.5, 0.5, Math.abs(p.y - browY(t, tilt, f) - 0.001) / browH(Math.max(0, t), thick)) * ss(-0.04, 0.2, t));
    if (Math.hypot(dx, dy) < 0.022) {
      // Edges of the lids: dark with lashes above, moist and pink below.
      const edge = ss(0.0014, 0.0002, read(field.gaps)), upper = ss(-0.0008, 0.0008, dy - dx * f.tilt);
      c.lerp(rim, edge * 0.55).lerp(INK, edge * upper * 0.8);
      fin.rough = 0.5 - 0.08 * edge * (1 - upper);
    }
    if (p.y > 0.028 && p.y < 0.0625 && ax < 0.034) {
      const on = ss(0.0017, 0.0002, read(field.lips));
      c.lerp(lip, on * 0.94);
      fin.rough = 0.5 - 0.1 * on;
      // Dark where the lips turn in, and all the way inside.
      const deep = p.z - lipZ(p.x, half) + 0.0035, near = read(field.hollow), dim = Math.max(0.75 * ss(0.0011, 0.0001, near), ss(0.0022, 0.0004, near) * ss(0.0016, 0.0046, deep));
      c.lerp(GUM, dim);
      fin.rough += (0.95 - fin.rough) * dim;
    }
    if (p.y > 0.068 && p.y < 0.092 && ax < 0.017) {
      const hole = ss(0.0011, 0.0001, read(field.nostrils));
      c.lerp(INK, 0.92 * hole);
      fin.rough = Math.max(fin.rough ?? 0.5, hole);
    }
  };
  const fin: Finish = { color: look.skin, surf: 'skin' }, own = { frame: 'head', soft: 0.03, face: faceWeights(look), settle: settle(look), paint };
  const low = field.skin.solids[0].cy - 0.143, bearded = (x: number, y: number, z: number): boolean => !!grow.whiskers && evaluate(grow.whiskers, x, y, z) < -BEARDED, hidden = (x: number, y: number, z: number): boolean => bearded(x, y, z) || (y - low < CLOTHED && evaluate(trunk, x, y, z) < 0) || (!!grow.line && (!grow.cropped || y - low > 0.17) && evaluate(grow.line, x, y, z) < -DENSE);
  // Coarser than this lids and lips no longer come out.
  const fine = Math.min(cell, 1.3) * 0.0039;
  if (far) b.sculpt(field.skin, cell * 0.0078, fin, { ...own, hidden });
  else {
    b.sculpt(field.bare, cell * 0.0078, fin, { ...own, hidden, holes: [FACE_BOX, ...EAR_BOXES], fine: seam });
    b.sculpt(field.skin, fine, fin, { ...own, box: FACE_BOX, fine: fineFace(look), rims: [field.gaps, field.hollow, field.nostrils].map((cut) => ({ cut, skin: field.whole })), hidden: bearded });
    // The rim of an ear is too thin for a coarser mesh.
    for (const box of EAR_BOXES) b.sculpt(field.skin, Math.min(cell, 1.05) * 0.0035, fin, { ...own, box, rigid: 'head' });
  }
  return field;
}

/** Eyeball with pupil, streaked iris and a white that darkens under the lid; lashes; and a point of light on the eye. */
export function eyes(b: FigureBuilder, look: HumanoidLook, cell: number): void {
  const f = features(look), eye = eyeAt(f);
  if (cell > 2) {
    for (const m of SIDES) b.part(new THREE.SphereGeometry(1, 6, 4).scale(0.0125, 0.0052, 0.005), 'head', [m * eye[0], eye[1], -0.0855], { color: shade(look.skin, 0.18), surf: 'skin', rough: 0.4 });
    return;
  }
  const iris = new THREE.Color(look.eye ?? 0x3a2414), pale = 0.72 + 0.28 * Math.min(1, new THREE.Color(look.skin).r / 0.5), seg = cell < 1.3 ? 26 : 16;
  const rings: [number, (i: number) => THREE.Color][] = [
    [0, () => INK], [0.17, () => INK], [0.17, (i) => iris.clone().multiplyScalar(1.7 + 1.5 * hash(i))], [0.33, (i) => iris.clone().multiplyScalar(1.4 + 0.9 * hash(i + 40))], [0.44, (i) => iris.clone().multiplyScalar(0.6 + 0.3 * hash(i))], [0.475, () => iris.clone().multiplyScalar(0.22)],
    [0.5, () => new THREE.Color(0x9d958c)], [0.75, () => new THREE.Color(0x9a9087)], [1.05, () => new THREE.Color(0x8c756c)], [1.5, () => new THREE.Color(0x8a5148)],
  ];
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  rings.forEach(([a, tint], r) => {
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * Math.PI * 2, y = Math.sin(a) * Math.sin(t);
      // The cornea bulges a little so it catches a highlight.
      const R = EYE_R * (1 + 0.05 * Math.max(0, 1 - a / 0.52));
      pos.push(Math.sin(a) * Math.cos(t) * R, y * R, -Math.cos(a) * R);
      const c = tint(i).clone().multiplyScalar((1 - 0.5 * ss(0.02, 0.42, y) - 0.14 * ss(-0.15, -0.42, y)) * (r > 5 ? pale : 1));
      col.push(c.r, c.g, c.b);
    }
    // Two rings at one angle only set two colours apart, and the first is a point.
    if (r && a > rings[r - 1][0]) for (let i = 0; i < seg; i++) {
      const p = (r - 1) * seg, q = r * seg, j = (i + 1) % seg;
      idx.push(p + i, q + j, q + i);
      if (r > 1) idx.push(p + i, p + j, q + j);
    }
  });
  // Lashes go with the point of the lid they grow from.
  const weigh = faceWeights(look), root = (p: THREE.Vector3): FaceWeights => weigh(q.set(Math.abs(p.x) - eye[0], p.y - eye[1], p.z - eye[2]).setLength(LID_R).add(centre)), q = new THREE.Vector3(), centre = new THREE.Vector3(...eye), lash: Finish = { color: 0x0c0908, surf: 'hair', rough: 0.7 };
  /** A point on the edge of the upper lid, s from the inner corner (-1) to the outer (1), pushed out and up. */
  const edge = (m: number, s: number, out: number, up: number): [number, number, number] => {
    const u = s * GAP[0] * 0.952 - GAP[2], v = GAP[1] * f.eyes * Math.sqrt(1 - s * s) + up, z = Math.sqrt(Math.max(0, LID_R ** 2 - u * u - v * v)) + out;
    return [m * (u - v * f.tilt), v + u * f.tilt, -z];
  };
  for (const m of SIDES) {
    const at = [m * eye[0], eye[1], eye[2]] as const, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v) => v / EYE_R), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    b.part(g, 'head', at, { color: 0xffffff, surf: 'skin', rough: 0.09 }, [-0.02, -m * 0.03, 0], [EYEBALL, 0, 0]);
    // The pink corner by the nose.
    b.part(new THREE.SphereGeometry(1, 8, 6).scale(0.003, 0.0026, 0.0034), 'head', [m * (eye[0] - 0.0118), eye[1] - 0.0008 - 0.0118 * f.tilt, eye[2] - 0.0058], { color: mix(shade(look.skin, 0.8), 0x9c4a42, 0.5), surf: 'skin', rough: 0.35 });
    // Always from the same side, as if from one lamp.
    b.part(new THREE.CircleGeometry(0.0011, 14).rotateY(Math.PI), 'head', [at[0] - 0.0027, at[1] + 0.0025, at[2] - EYE_R * 1.047], { color: 0xffffff, surf: 'skin', glow: 0.55 });
    const n = 14, lp: number[] = [], li: number[] = [];
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * 1.9 - 0.93, w = (0.0007 + 0.0008 * ss(-0.6, 0.9, s)) * (1 + 0.5 * f.soft);
      lp.push(...edge(m, Math.max(-0.96, s), 0.0003, -0.0002), ...edge(m, Math.max(-0.96, s), 0.0005, w));
      if (i < n) li.push(...(m > 0 ? [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] : [i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3]));
    }
    // Single lashes fan out over it.
    const long = 0.0032 + 0.0022 * f.soft;
    if (cell < 1.3) for (let i = 0; i < 13; i++) {
      const s = -0.62 + (i / 12) * 1.52, k = lp.length / 3, l = long * (0.7 + 0.5 * ss(-0.6, 0.6, s));
      lp.push(...edge(m, s - 0.028, 0.0004, 0), ...edge(m, s + 0.028, 0.0004, 0), ...edge(m, Math.min(0.98, s * 1.07 + 0.03), l, l * 0.42));
      li.push(k, k + (m > 0 ? 2 : 1), k + (m > 0 ? 1 : 2), k, k + (m > 0 ? 1 : 2), k + (m > 0 ? 2 : 1));
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    // Lit like the lid they lie on.
    lg.setAttribute('normal', new THREE.Float32BufferAttribute(lp.map((v) => v / LID_R), 3));
    lg.setIndex(li);
    b.part(lg, 'head', at, lash, [0, 0, 0], root);
  }
}

/** Teeth and tongue. */
export function mouth(b: FigureBuilder, field: FaceField, look: HumanoidLook, cell: number): void {
  // Too far off to look into, a line where the lips meet is enough.
  if (cell > 2) return void b.hairs(field.skin, 'head', SIDES.map((m): Hair => ({ root: [-m * 0.004, MOUTH[1]], tip: [m * LIPS * features(look).mouth, MOUTH[1] + 0.002 * (look.mood ?? 0)], wide: 0.0055, tone: 1 })), STROKE, { color: mix(shade(look.skin, 0.42), 0x5a2420, 0.3), surf: 'skin', rough: 0.7 });
  const tooth: Finish = { color: 0xddd5c6, surf: 'skin', rough: 0.22 };
  b.part(teeth(0.0565, 0.0458), 'head', [0, 0, 0], tooth, [0, 0, 0], [GUMS, 0, 0]);
  b.part(teeth(0.0395, 0.047), 'head', [0, 0, 0.0022], tooth, [0, 0, 0], [GUMS, 0, 1]);
  b.part(new THREE.SphereGeometry(1, 12, 6).scale(0.0125, 0.0048, 0.014), 'head', [0, 0.0425, -0.0715], { color: 0x7a3230, surf: 'skin', rough: 0.5 }, [0.16, 0, 0], [GUMS, 0, 0.9]);
}

/** One row of teeth round the front of the jaw, from the gum to the biting edge (heights in m). */
function teeth(gum: number, edge: number): THREE.BufferGeometry {
  const count = 10, per = 3, n = count * per, pos: number[] = [], idx: number[] = [], up = Math.sign(edge - gum);
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2.1, q = Math.abs(Math.sin((i / per) * Math.PI)) ** 0.45, r = 0.0185 - 0.0011 * (1 - q), x = Math.sin(a), z = -Math.cos(a);
    // Down the front, over the edge, and a little way back.
    for (const [y, k] of [[gum, r], [edge - up * 0.0012, r + 0.0003], [edge - up * 0.0004 * (1 - q), r - 0.0006], [edge - up * 0.0006, r - 0.0028]]) pos.push(x * k * 1.02, y, -0.0705 + z * k);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const p = i * 4 + k, t = p + 4;
    if (up < 0) idx.push(p, p + 1, t, t, p + 1, t + 1);
    else idx.push(p, t, p + 1, t, t + 1, p + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Eyebrows, hair by hair: standing up beside the nose, then leaning over until they lie along the temple. */
export function brows(b: FigureBuilder, field: FaceField, look: HumanoidLook, cell: number): void {
  const f = features(look), tilt = look.brow ?? 0.1, thick = f.brow * 0.8;
  if (cell > 2) return void b.hairs(field.skin, 'head', SIDES.map((m): Hair => ({ root: [m * browX(-0.05), browY(0, tilt, f)], tip: [m * browX(1), browY(1, tilt, f)], wide: 0.012 * thick, tone: 1 })), STROKE, { color: shade(look.hair, 0.9), surf: 'hair', rough: 0.8 });
  const rng = new Rng(17), n = cell < 1.3 ? 21 : 12, one: Hair[] = [];
  for (const v of [-0.75, 0.05, 0.7]) for (let i = 0; i < n; i++) {
    // The rows do not start in line, and the first hairs are short.
    const t = Math.min(0.98, (i + 0.7 * rng.next()) / n + 0.05 * Math.abs(v + 0.3)), a = 1.25 - 1.35 * t ** 0.6 - v * 0.42 + (rng.next() - 0.5) * 0.22, l = (0.0086 - 0.0026 * t) * (0.8 + 0.35 * rng.next()) * (0.65 + 0.35 * ss(0, 0.2, t)), y = browY(t, tilt, f) + v * browH(t, thick);
    one.push({ root: [browX(t), y], tip: [browX(t) + Math.cos(a) * l, y + Math.sin(a) * l * (0.55 + 0.25 * (1 - v))], wide: 0.002 - 0.0006 * t, tone: 0.75 + 0.6 * rng.next() });
  }
  for (const m of SIDES) b.hairs(field.skin, 'head', one.map((h) => (m > 0 ? h : { ...h, root: [-h.root[0], h.root[1]], tip: [-h.tip[0], h.tip[1]] })), [0.0003, 0.0011], { color: shade(look.hair, 0.9), surf: 'hair', rough: 0.8 }, [0, 1, 0]);
}
