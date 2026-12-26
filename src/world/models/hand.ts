import * as THREE from 'three';
import { CREASE, GRASPS, HAND, type Grasp } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import { enclosed } from '../sculpt/refine';
import { Sculptor, evaluate, gradient, type Field, type Vec3 } from '../sculpt/sdf';
import { LR, SIDES, fit, type Kit } from './bodyShape';

/*
 * Hands are built as a right hand in its own frame: x up from the back of the hand, y toward the wrist, z toward the little
 * finger. A left hand is its mirror image. Every finger is a tube of its own that grows out of the palm, so fingers stay
 * apart however closely they lie together, which a mesh laid over a grid cannot do.
 */
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
type Knot = [THREE.Vector3, number];

/** Index to little: the knuckle, the lengths of the three bones and the radius (m). */
const FINGERS: { at: Vec3; bones: Vec3; r: number }[] = [
  { at: [0.001, -0.078, -0.0288], bones: [0.043, 0.0245, 0.0225], r: 0.0088 },
  { at: [0.0028, -0.0815, -0.0094], bones: [0.0475, 0.028, 0.0238], r: 0.009 },
  { at: [0.0012, -0.0785, 0.0098], bones: [0.0435, 0.0265, 0.0235], r: 0.0086 },
  { at: [-0.0022, -0.0712, 0.0278], bones: [0.0345, 0.0198, 0.0212], r: 0.0077 },
];
const THUMB = { at: [-0.007, -0.013, -0.0165] as Vec3, bones: [0.043, 0.0325, 0.0275] as Vec3, r: 0.0106 };
/** How thick a digit is at each knot, against its radius: knuckle, bone, joint, bone, joint, pad, tip. */
const GIRTH = [1.14, 0.98, 1.05, 0.94, 0.95, 0.93, 0.72], THUMB_GIRTH = [1.35, 1.16, 1.06, 0.97, 1.04, 1.0, 0.74];
/** The last joint bends this much of the middle one. */
const LAST = 0.62;
/** Points round a digit. */
const N = 8;

/** Knots down the middle of a digit from the direction of each of its bones. */
function line(at: THREE.Vector3, bones: Vec3, dirs: THREE.Vector3[], r: number, girth: number[], z: number): Knot[] {
  const p = at.clone().multiplyScalar(z), out: Knot[] = [[p.clone(), r * girth[0] * z]];
  dirs.forEach((d, j) => {
    const l = (bones[j] - (j === 2 ? r * girth[6] : 0)) * z;
    for (const h of [0.5, 1]) out.push([p.clone().addScaledVector(d, l * h), r * girth[j * 2 + h * 2] * z]);
    p.addScaledVector(d, l);
  });
  return out;
}
function digits(g: Grasp, z: number): Knot[][] {
  const X = V(1, 0, 0);
  const fingers = FINGERS.map((f, i) => {
    let a = 0;
    const dirs = [g.knuckle[i], g.middle[i], g.middle[i] * LAST].map((b) => V(-Math.sin((a += b)), -Math.cos(a), 0).applyAxisAngle(X, -g.lean[i]));
    return line(V(...f.at), f.bones, dirs, f.r, GIRTH, z);
  });
  return [...fingers, line(V(...THUMB.at), THUMB.bones, g.thumb.map(([out, along, inward]) => V(-inward, -along, -out).normalize()), THUMB.r, THUMB_GIRTH, z)];
}

/** Palm, wrist and the mounds of muscle, for the hand on side m. The one below the thumb goes where the thumb goes, but never far out of the palm; without a thumb it is left out. */
function palm(s: Sculptor, m: number, z: number, thumb?: Knot[]): Sculptor {
  const H = 'hand' + LR(m), at = (x: number, y: number, c: number): Vec3 => [m * x * z, y * z, c * z], r = (x: number, y: number, c: number): Vec3 => [x * z, y * z, c * z];
  s.ell('lowerArm' + LR(m), [0, -0.232, 0], r(0.0235, 0.075, 0.0272));
  s.box(H, at(0, -0.047, 0.0005), r(0.0122, 0.036, 0.0375), 0.0115 * z, { k: 0.02 });
  s.ell(H, at(0.0035, -0.05, 0), r(0.0132, 0.044, 0.0355), { k: 0.012 });
  s.ell(H, at(-0.001, -0.014, 0.002), r(0.0172, 0.026, 0.0288), { k: 0.016 });
  s.ell(H, at(-0.0085, -0.034, 0.0225), r(0.0125, 0.034, 0.0145), { k: 0.01 });
  if (!thumb) return s;
  const [a, b] = [thumb[0][0], along(thumb, 1.2).p], low = (x: number): number => m * Math.max(-0.0165 * z, x);
  return s.cone(H, [low(a.x), a.y, a.z], [low(b.x), b.y, b.z], 0.0132 * z, 0.0118 * z, { k: 0.014 });
}
const tubed = (s: Sculptor, H: string, m: number, d: Knot[], k: number): Sculptor => s.tube(H, d.map(([p, r]): [Vec3, number] => [[m * p.x, p.y, p.z], r]), { k }, 4);
/** Between these heights the skin passes from the hand to the arm, so the wrist bends and the palm does not (m). */
const WRIST = [-0.013, 0.024] as const;
/** How softly a finger and the thumb grow out of the palm (m). */
const ROOT = 0.0075, THUMB_ROOT = 0.013;

/** Point, thickness and direction a way along a digit, by the curve its tube follows. */
function along(d: Knot[], u: number): { p: THREE.Vector3; r: number; t: THREE.Vector3 } {
  const at = (w: number): number[] => {
    const s = Math.min(d.length - 2, Math.max(0, Math.floor(w))), t = w - s, k = (i: number): number[] => { const [p, r] = d[Math.min(d.length - 1, Math.max(0, i))]; return [p.x, p.y, p.z, r]; };
    const [a, b, c, e] = [k(s - 1), k(s), k(s + 1), k(s + 2)];
    return b.map((_, j) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j] + t * (3 * (b[j] - c[j]) + e[j] - a[j]))));
  };
  // Past the last knot it runs straight on.
  const end = d.length - 1, w = Math.min(u, end), q = at(w), a = at(w - 0.02), b = at(Math.min(end, w + 0.02)), t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  return { p: V(q[0], q[1], q[2]).addScaledVector(t, (u - w) * q[3]), r: q[3], t };
}
/** Directions round a digit: from the back of it over the side of the little finger. hinge: what its joints turn about. */
function round(t: THREE.Vector3, hinge: THREE.Vector3): (a: number) => THREE.Vector3 {
  const side = hinge.clone().addScaledVector(t, -hinge.dot(t)).normalize(), up = side.clone().cross(t);
  return (a) => up.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
}

interface Shell { pos: THREE.Vector3[]; idx: number[] }
/** One hand as a single closed skin, open only at the arm. Built as a right hand. */
function skin(z: number, d: Knot[][], fields: Field[], hinges: THREE.Vector3[], fine: boolean): Shell {
  const pos: THREE.Vector3[] = [], idx: number[] = [], n = new Float64Array(3);
  /** Adds a point, moved onto the nearest of some surfaces. */
  const add = (p: THREE.Vector3, on: number[] = []): number => {
    for (let s = 0; on.length && s < 5; s++) {
      let best = Infinity, x = 0, y = 0, c = 0;
      for (const i of on) {
        const v = gradient(fields[i], p.x, p.y, p.z, 0.0006, n);
        if (v < best) [best, x, y, c] = [v, n[0], n[1], n[2]];
      }
      const l = Math.max(-0.005, Math.min(0.005, best));
      p.set(p.x - x * l, p.y - y * l, p.z - c * l);
    }
    return pos.push(p) - 1;
  };
  /** Follows a ray from outside to the palm. */
  const meet = (p: THREE.Vector3, way: THREE.Vector3): THREE.Vector3 => {
    for (let s = 0, far = 0; s < 24 && far < 0.06; s++) { const g = evaluate(fields[5], p.x, p.y, p.z); if (g < 0.0002) break; p.addScaledVector(way, g); far += g; }
    return p;
  };
  const band = (a: number[], b: number[], skip?: (i: number) => boolean): void => {
    for (let i = 0; i < a.length; i++) if (!skip?.(i)) { const j = (i + 1) % a.length; idx.push(a[i], a[j], b[j], a[i], b[j], b[i]); }
  };
  const spin = Array.from({ length: N }, (_, i) => ((i - 1) * Math.PI) / 4);
  const ring = (f: number, u: number, grow = 1): THREE.Vector3[] => {
    const { p, r, t } = along(d[f], u);
    // At the knuckle a finger is half way through its bend.
    if (!u && f < 4) t.y -= 1;
    const at = round(t.normalize(), hinges[f]);
    return spin.map((a) => p.clone().addScaledVector(at(a), r * grow));
  };
  /** One loop round all four fingers at once: over the backs, down the little finger's side, back under them and up the index finger's. */
  const loop = (u: number, on: (i: number) => number[]): { rim: number[]; web: number[] } => {
    const R = [0, 1, 2, 3].map((f) => ring(f, u)), mid = (a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 => a.clone().add(b).multiplyScalar(0.5);
    const row = (one: number, two: number, three: number): THREE.Vector3[] => Array.from({ length: 9 }, (_, i) => (i % 2 ? R[(i - 1) / 2][two] : i === 0 ? R[0][one] : i === 8 ? R[3][three] : mid(R[i / 2 - 1][three], R[i / 2][one])).clone());
    const top = row(0, 1, 2).map((p, i) => add(p, on(i))), low = row(6, 5, 4).map((p, i) => add(p, on(i)));
    return { rim: [...top, add(R[3][3], on(8)), ...low.reverse(), add(R[0][7], on(0))], web: u ? [0, 1, 2].map((i) => add(mid(R[i][3], R[i + 1][7]), on(i * 2 + 2))) : [] };
  };
  /** The digits whose surface counts at one of the nine places across the hand. */
  const near = (i: number): number[] => (i % 2 ? [(i - 1) / 2] : [i / 2 - 1, i / 2].filter((f) => f >= 0 && f < 4));
  // The palm, from the arm to the knuckles. Rows bend with the line of the knuckles.
  const rows = fine ? [-0.5, -0.24, -0.02, 0.14, 0.29, 0.43, 0.57, 0.71, 0.86] : [-0.5, -0.16, 0.1, 0.27, 0.43, 0.59, 0.8];
  // Where each of the lines along the thumb comes out of the palm, and where all of them have.
  const outside = (p: THREE.Vector3): boolean => evaluate(fields[5], p.x, p.y, p.z) > 0.001, until = (u: number, ok: (u: number) => boolean): number => { while (u < 2.6 && !ok(u)) u += 0.05; return u; };
  const sharp = spin.map((_, i) => until(0, (u) => outside(ring(4, u)[i]))), leaves = sharp.map((u, i) => 0.25 * (sharp[(i + N - 1) % N] + 2 * u + sharp[(i + 1) % N])), free = Math.max(...sharp) + 0.15;
  /** How far a point is from the part of the thumb that lies in the palm. */
  const core = Array.from({ length: 12 }, (_, i) => along(d[4], (free * i) / 11)), clear = (p: THREE.Vector3): number => Math.min(...core.map((c) => c.p.distanceTo(p) - c.r)), covered = new Set<number>();
  const rims = rows.map((q) => {
    const w = 0.0262 + 0.0118 * Math.min(1, Math.max(0, q) * 1.6), knuckle = (c: number): number => -0.0795 + 0.009 * Math.max(0, c) ** 2 + 0.002 * c * c;
    const at = (c: number, x: number): number => {
      const p = meet(V(x * z, (q > 0 ? knuckle(c) * q : -0.0795 * q) * z, (Math.abs(c) < 1 ? c * w : c * 0.055) * z), Math.abs(c) < 1 ? V(-Math.sign(x), 0, 0) : V(0, 0, -c));
      const gap = clear(p), v = add(p, gap < 0.018 * z ? [4] : []);
      if (gap < 0.002 * z) covered.add(v);
      return v;
    };
    const over = Array.from({ length: 9 }, (_, i) => (i / 4 - 1) * 0.88);
    return [...over.map((c) => at(c, 0.04)), at(1, -0.0065), ...over.map((c) => at(c, -0.055)).reverse(), at(-1, -0.003)];
  });
  const knuckles = loop(0, (i) => [...near(i), ...(i < 2 ? [4] : [])]), roots = loop(0.86, near);
  const loops = [...rims, knuckles.rim, roots.rim];
  // Faces of the palm that the thumb would cover are left out, which leaves a hole with a clean edge for it.
  const under = rims.map((l, j) => l.map((v) => j > 0 && j + 1 < rims.length && covered.has(v))), edge = new Map<number, number>();
  const open = (j: number, i: number): boolean => j + 1 < rims.length && [j, j + 1].some((r) => under[r][i] || under[r][(i + 1) % 20]);
  for (let j = 0; j + 1 < loops.length; j++) band(loops[j], loops[j + 1], (i) => open(j, i));
  for (let j = 0; j + 1 < rims.length; j++) for (let i = 0; i < 20; i++) if (open(j, i)) {
    const k = (i + 1) % 20, [a, b, c, e] = [rims[j][i], rims[j][k], rims[j + 1][k], rims[j + 1][i]];
    if (!j || !open(j - 1, i)) edge.set(a, b);
    if (!open(j, k)) edge.set(b, c);
    if (!open(j + 1, i)) edge.set(c, e);
    if (!open(j, (i + 19) % 20)) edge.set(e, a);
  }
  const gap = [[...edge.keys()][0]];
  for (let v = edge.get(gap[0])!; v !== gap[0] && gap.length < 60; v = edge.get(v)!) gap.push(v);
  /** Joins two loops that run the same way round but need not have as many points, by the shortest crossings. */
  const stitch = (a: number[], b: number[]): void => {
    const [m, n] = [a.length, b.length], cross = a.map((p) => b.map((q) => pos[p].distanceToSquared(pos[q])));
    let least = Infinity, best: number[][] = [];
    for (let o = 0; o < n; o++) {
      const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(Infinity)), from = cost.map(() => new Uint8Array(n + 1));
      cost[0][0] = 0;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) if (i || j) {
        const c = cross[i % m][(j + o) % n], [x, y] = [i ? cost[i - 1][j] : Infinity, j ? cost[i][j - 1] : Infinity];
        cost[i][j] = Math.min(x, y) + c;
        from[i][j] = x < y ? 1 : 0;
      }
      if (cost[m][n] >= least) continue;
      least = cost[m][n];
      best = [];
      for (let i = m, j = n; i || j;) {
        const [p, q] = [a[i % m], b[(j + o) % n]];
        if (from[i][j]) best.push([a[--i], p, q]);
        else best.push([p, q, b[(--j + o) % n]]);
      }
    }
    for (const t of best) idx.push(...t);
  };
  // Each digit: rings along it, closer where it bends, and a rounded end.
  const digit = (f: number, first: number[], stops: number[]): void => {
    let last = first;
    for (const u of stops) {
      const next = ring(f, u).map((p) => add(p, u < 2 ? [f] : [f + 6]));
      band(last, next);
      last = next;
    }
    const { p, r, t } = along(d[f], 6);
    let end = last;
    for (const a of fine ? [0.42, 0.9] : [0.72]) {
      end = ring(f, 6, Math.cos(a)).map((q) => add(q.addScaledVector(t, r * Math.sin(a))));
      band(last, end);
      last = end;
    }
    const tip = add(p.clone().addScaledVector(t, r));
    end.forEach((a, i) => idx.push(a, end[(i + 1) % N], tip));
  };
  const stops = fine ? [1.25, 1.62, 2, 2.4, 3, 3.6, 4, 4.45, 5.1, 5.6, 6] : [1.4, 2, 2.6, 3.4, 4, 4.8, 6];
  for (let f = 0; f < 4; f++) {
    const [r, i] = [roots.rim, f * 2], low = (k: number): number => r[18 - k];
    digit(f, [r[i], r[i + 1], r[i + 2], f < 3 ? roots.web[f] : r[9], low(i + 2), low(i + 1), low(i), f ? roots.web[f - 1] : r[19]], stops);
  }
  // The thumb: loops that start along the line where it comes out of the palm and turn square to it.
  const grown = (k: number): number[] => spin.map((_, i) => add(ring(4, leaves[i] + (free - leaves[i]) * k)[i], [4])), n1 = fine ? 3 : 2;
  let start = grown(0);
  stitch(gap, start);
  for (let k = 1; k <= n1; k++) {
    const next = grown(k / n1);
    band(start, next);
    start = next;
  }
  digit(4, start, stops.filter((u) => u > free + 0.25));
  // Points under the thumb are not used.
  const used = new Map<number, number>(), kept: THREE.Vector3[] = [], faces = idx.map((v) => { if (!used.has(v)) used.set(v, kept.push(pos[v]) - 1); return used.get(v)!; });
  return { pos: kept, idx: faces };
}

/** A thin plate that follows the back of a digit from u0 to u1, half as wide as `half` (rad), standing `up` off the skin: a nail, or armour. */
function plate(d: Knot[], hinge: THREE.Vector3, u0: number, u1: number, half: number, up: number, nu: number, nv: number, straight = false): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], a = along(d, u0), b = along(d, u1);
  const at = (u: number, way: number, h: number): THREE.Vector3 => {
    // Nails have round ends, and are rounder at the root than at the tip.
    const v = straight ? 0.5 + (way - 0.5) * (1 - (way > 0.5 ? 0.42 : 0.3) * u * u) : way, k = straight ? { p: a.p.clone().lerp(b.p, v), r: a.r + (b.r - a.r) * v * 0.3, t: b.t } : along(d, u0 + (u1 - u0) * v);
    const w = half * (straight ? 1 - 0.22 * (2 * v - 0.9) ** 2 : 1);
    return k.p.clone().addScaledVector(round(k.t, hinge)(u * w), k.r + h);
  };
  const quad = (p: THREE.Vector3[]): void => { const i = pos.length / 3; p.forEach((q) => pos.push(q.x, q.y, q.z)); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const grid = Array.from({ length: (nu + 1) * (nv + 1) }, (_, i) => at((2 * (i % (nu + 1))) / nu - 1, Math.floor(i / (nu + 1)) / nv, up));
  grid.forEach((q) => pos.push(q.x, q.y, q.z));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  // The rim, down into the skin.
  const rim = [...Array.from({ length: nu }, (_, i) => [-1 + (2 * i) / nu, 0]), ...Array.from({ length: nv }, (_, i) => [1, i / nv]), ...Array.from({ length: nu }, (_, i) => [1 - (2 * i) / nu, 1]), ...Array.from({ length: nv }, (_, i) => [-1, 1 - i / nv])];
  rim.forEach(([u, v], i) => { const [s, t] = rim[(i + 1) % rim.length]; quad([at(u, v, up), at(u, v, -0.0006), at(s, t, -0.0006), at(s, t, up)]); });
  return geometry(pos, idx);
}
function geometry(pos: ArrayLike<number>, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)).setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** The same for the other hand. */
function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const i = g.index!;
  for (let t = 0; t < i.count; t += 3) { const a = i.getX(t); i.setX(t, i.getX(t + 1)); i.setX(t + 1, a); }
  return g.scale(-1, 1, 1);
}

/** What the joints of each digit turn about: across the palm for fingers; the thumb's follows from where its nail faces. */
function hinges(g: Grasp): THREE.Vector3[] {
  const [out, along, inward] = g.thumb[1];
  return [...FINGERS.map((_, i) => V(0, 0, 1).applyAxisAngle(V(1, 0, 0), -g.lean[i])), V(-inward, -along, -out).normalize().cross(V(...(g.nail ?? HAND.thumbNail))).normalize()];
}

/** A right hand closed as a grasp says: its skin, the middle line of each digit (thumb last), what their joints turn about, and its form. z: size. */
export function handSkin(grasp: Grasp, z: number, fine: boolean): Shell & { digits: Knot[][]; turn: THREE.Vector3[]; form: Field } {
  const names = new Map([['handR', 0], ['lowerArmR', 1]]), own = (): Sculptor => new Sculptor([new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0.26, 0)], names);
  const d = digits(grasp, z), turn = hinges(grasp), bare = (): Sculptor => palm(own(), 1, z, d[4]), form = bare(), flat = palm(own(), 1, z);
  const lone = d.map((f) => ({ solids: tubed(own(), 'handR', 1, f, 0).solids })), grown = d.map((f, i) => ({ solids: tubed(bare(), 'handR', 1, f, i === 4 ? THUMB_ROOT : ROOT).solids }));
  d.forEach((f, i) => tubed(form, 'handR', 1, f, i === 4 ? 0.008 : 0.002));
  return { ...skin(z, d, [...grown, { solids: flat.solids }, ...lone], turn, fine), digits: d, turn, form: { solids: form.solids } };
}

/** Both hands, each closed the way its work asks. bare hands have nails; plated ones carry armour over the glove. */
export function hands(k: Kit, fin: Finish, plated: boolean): void {
  const { b, make, look } = k, z = (0.92 + 0.08 * look.build) * (1 - HAND.slim * (look.face?.soft ?? 0)), bare = fin.surf === 'skin';
  for (const m of SIDES) {
    const L = LR(m), H = 'hand' + L, grasp = GRASPS[look.grip ? (m > 0 ? 'trigger' : 'cradle') : HAND.of[look.stance ?? 'none'][m > 0 ? 'R' : 'L']], { pos, idx, digits: d, turn, form } = handSkin(grasp, z, k.cell < HAND.fineCell);
    // The whole hand where it hangs on the figure, for the far mesh and for armour.
    const all = palm(make(0.02), m, z, d[4]);
    d.forEach((f, i) => tubed(all, H, m, f, i === 4 ? 0.008 : 0.003));
    const field: Field = { solids: all.solids };
    if (k.far) {
      b.sculpt(field, k.cell * 0.009, fin, { rigid: H });
      continue;
    }
    const g = geometry(pos.flatMap((p) => [p.x, p.y, p.z]), idx);
    g.setAttribute('color', tint(g, form, fin, bare, z));
    b.part(m > 0 ? g : mirrored(g), H, [0, 0, 0], { ...fin, color: 0xffffff }, [0, 0, 0], undefined, { bone: 'lowerArm' + L, share: (p) => THREE.MathUtils.smoothstep(p.y / z, ...WRIST) });
    const add = (p: THREE.BufferGeometry, f: Finish): void => void b.part(m > 0 ? p : mirrored(p), H, [0, 0, 0], f);
    if (bare) {
      const nail = new THREE.Color(fin.color).lerp(new THREE.Color(HAND.nail), HAND.nailMix[0] + (HAND.nailMix[1] - HAND.nailMix[0]) * (1 - Math.min(1, luma(new THREE.Color(fin.color)) * 2)));
      d.forEach((f, i) => add(plate(f, turn[i], i === 4 ? 4.7 : 4.8, 6.4, 0.84, 0.0005, k.cell < HAND.fineCell ? 4 : 2, 2, true), { color: nail.getHex(), surf: 'paint', rough: 0.3 }));
    }
    if (plated) {
      const steel: Finish = { color: look.armor, surf: 'paint' };
      fit(k, field, H, (u, v) => ({ o: [m * 0.1, -0.038 + v * 0.028, u * 0.031], d: [-m, 0, 0] }), { n: [4, 4], height: 0.0045, round: 0.2, bevel: 0.0025 }, steel);
      d.slice(0, 4).forEach((f, i) => { add(plate(f, turn[i], 0.6, 1.6, 0.82, 0.0028, 3, 2), steel); add(plate(f, turn[i], 2.5, 3.5, 0.85, 0.0024, 2, 2), steel); });
    }
  }
}

const luma = (c: THREE.Color): number => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
/** Soft shade between the fingers; on bare skin also paler palms and redder knuckles, on gloves a darker palm. */
function tint(g: THREE.BufferGeometry, f: Field, fin: Finish, bare: boolean, z: number): THREE.BufferAttribute {
  const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3), c = new THREE.Color(), base = new THREE.Color(fin.color), pale = new THREE.Color(HAND.palm);
  const light = luma(base), deep = bare ? CREASE.skin : CREASE.other, mix = bare ? HAND.palmMix[1] + (HAND.palmMix[0] - HAND.palmMix[1]) * Math.min(1, light * 2) : 0;
  for (let i = 0; i < p.count; i++) {
    const under = Math.min(1, Math.max(0, 0.35 - n.getX(i) * 1.2)) * THREE.MathUtils.smoothstep(-p.getY(i) / z, -0.012, 0.045);
    c.copy(base);
    if (bare) c.lerp(pale, under * mix);
    else c.multiplyScalar(1 - under * HAND.gloveWear);
    const shut = enclosed(f, p.getX(i), p.getY(i), p.getZ(i), [n.getX(i), n.getY(i), n.getZ(i)]);
    [c.r, c.g, c.b].forEach((v, j) => (out[i * 3 + j] = v * (1 + (deep[j] - 1) * shut)));
  }
  return new THREE.BufferAttribute(out, 3);
}
