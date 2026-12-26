import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import type { Field, Sculptor, Vec3 } from '../sculpt/sdf';
import { fit, type Kit } from './bodyShape';
import { faceField, ss } from './faceField';
import { mix, shade } from './shapes';

/** Half the gap at the throat (rad), how much further apart the tips stand, and the cloth's thickness (m). */
const OPEN = 0.21, SPREAD = 0.16, THICK = 0.0042;
/** How tall the collar stands at the back and at the sides, how far its foot runs on below the seam and is sunk into the cloth, and how far its rim leans in at the back and at the sides (m). */
const BAND = { back: 0.035, side: 0.027, foot: 0.004, sunk: 0.0015, lean: [0.003, 0.011] } as const;
/** How the jacket bends round its joints (m); all that is sewn to it does the same, or it would tear loose when the arms come down. */
export const BEND = 0.02;
/** Middle of the neck, front to back (m). */
export const MID = 0.0135;
/** How far up the neck the shirt reaches at the front and at the back, how much higher at the sides, where neck and shoulder meet, how far it stands off the skin, and its thickness (m). */
const SHIRT = { front: 0.287, back: 0.316, side: 0.03, off: 0.0024, thick: 0.0036 };
/** The hole for the neck is cut by a bowl set into the shoulders, so that it runs low at the throat, high at the sides and square to the cloth: its middle, and half its size (m) for a person of build 1. */
const BOWL = { at: [0, 0.41, -0.041] as Vec3, wide: 0.1063, high: 0.147, deep: 0.1556 };
/** Lines sewn round the neck, by how far out from the edge of the jacket they run (m). */
const LINES = { shirt: 0.0035, band: 0.0078, cord: [0.0062, 0.0158] } as const;

/** Width of a neck and what goes round it, for a build. */
export const girth = (build: number): number => 0.6 + 0.4 * build;
/** Cuts the neck out of a jacket, or of what is worn over it, `grow` further out (m). */
export const neckHole = (s: Sculptor, build: number, grow = 0): Sculptor => s.ell('chest', BOWL.at, [BOWL.wide * girth(build) + grow, BOWL.high + grow, BOWL.deep * girth(build) + grow], { cut: true, k: 0 });
/** Where the collar ends and the top of a shoulder begins, out from the middle (m). */
export const shoulderStart = (build: number): number => 0.0816 * girth(build) + 0.0185;

/** A line round the neck on cloth lying `level` off the body, `grow` out from the edge that neckHole cuts (m): points and the way the cloth faces, in the chest's frame. It starts at the throat and runs round over the figure's right. */
export function seam(k: Kit, grow: number, level: number, n: number): { p: THREE.Vector3; up: THREE.Vector3 }[] {
  const g = girth(k.look.build), rx = BOWL.wide * g + grow, ry = BOWL.high + grow, rz = BOWL.deep * g + grow;
  const off = (x: number, y: number, z: number): number => k.b.gap(k.body, 'chest', [x, y, z]) - level;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), p = new THREE.Vector3(), e = 0.001;
    /** A point of the bowl, t out from the middle of the neck. */
    const at = (t: number): THREE.Vector3 => {
      const x = s * t, z = MID - c * t;
      return p.set(x, BOWL.at[1] - ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((z - BOWL.at[2]) / rz) ** 2)), z);
    };
    const out = (t: number): boolean => (at(t), off(p.x, p.y, p.z) > 0);
    let lo = 0.03, hi = lo;
    while (hi < 0.16 && !out(hi)) {
      lo = hi;
      hi += 0.006;
    }
    for (let j = 0; j < 9; j++) {
      const m = (lo + hi) / 2;
      if (out(m)) hi = m;
      else lo = m;
    }
    at(hi);
    const o = off(p.x, p.y, p.z), up = new THREE.Vector3(off(p.x + e, p.y, p.z) - o, off(p.x, p.y + e, p.z) - o, off(p.x, p.y, p.z + e) - o).normalize();
    return { p, up };
  });
}

/** A smooth reading of values given at even steps round a ring, at turn u. */
export function round<T>(ring: T[], u: number, f: (q: T) => number): number {
  const n = ring.length, x = (((u % 1) + 1) % 1) * n, i = Math.floor(x) % n, p = f(ring[i]);
  return p + (f(ring[(i + 1) % n]) - p) * (x - Math.floor(x));
}

/** Stand collar: a band open at the throat with piping round its edge, a seam where it is sewn on, and the neck of a shirt under it. coat is the jacket, sewn how far its panels stand off the body (m). */
export function collar(k: Kit, fin: Finish, trim: Finish, coat: Field, sewn: number): void {
  const { b } = k, n = girth(k.look.build);
  if (k.far) {
    // Seen from afar a filled cone will do.
    const s = k.make(0.02).cone('chest', [0, 0.25, 0.006], [0, 0.345, 0.012], 0.092 * n, 0.077 * n, { k: 0 }).box('chest', [0, 0.434, 0], [0.2, 0.1, 0.2], 0.002, { cut: true, k: 0.007, rot: [0.24, 0, 0] });
    b.sculpt({ solids: s.solids }, k.cell * 0.018, { ...fin, color: shade(fin.color, 0.75) }, { soft: 0.03, under: coat });
    return;
  }
  const bend = { field: k.body, soft: BEND }, fine = 1 / Math.sqrt(k.cell), nu = Math.round(40 * fine);
  const foot = seam(k, LINES.band, sewn, nu);
  /** A point of the band: u once round from one side of the throat to the other, v from the foot to the rim. */
  const at = (u: number, v: number): Vec3 => {
    const side = u * 2 - 1, open = OPEN + SPREAD * v * v, a = Math.PI + side * (Math.PI - open), t = a / (Math.PI * 2), s = Math.sin(a), tip = Math.abs(side);
    const x = round(foot, t, (q) => q.p.x - q.up.x * BAND.sunk), y = round(foot, t, (q) => q.p.y - q.up.y * BAND.sunk), z = round(foot, t, (q) => q.p.z - q.up.z * BAND.sunk) - MID, r = Math.hypot(x, z);
    // The tips lean out a little and their corners are cut round.
    const lean = (BAND.lean[0] + (BAND.lean[1] - BAND.lean[0]) * s * s - 0.003 * ss(0.75, 1, tip)) * v, tall = (BAND.back + (BAND.side - BAND.back) * s * s) * (1 - 0.2 * ss(0.86, 1, tip)) + BAND.foot;
    return [x * (1 - lean / r), y + tall * v - BAND.foot, MID + z * (1 - lean / r)];
  };
  b.cloth('chest', at, nu, 4, THICK, fin, bend);
  // Piping up one edge, round the rim and down the other.
  const line: Vec3[] = [];
  for (const v of [0.12, 0.4, 0.7, 0.92]) line.push(at(0, v));
  for (let i = 0; i <= nu; i++) line.push(at(Math.min(0.996, Math.max(0.004, i / nu)), 1));
  for (const v of [0.92, 0.7, 0.4, 0.12]) line.push(at(1, v));
  b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), Math.round(48 * fine), 0.0031, 5), 'chest', [0, 0, 0], trim, [0, 0, 0], undefined, bend);
  // The seam: a flat cord all round the foot. It covers the edge of the jacket, also in the gap at the throat.
  const [inner, outer] = LINES.cord.map((g) => seam(k, g, sewn, nu)), dir = new THREE.Vector3();
  fit(k, k.body, 'chest', (u, v) => {
    const t = (u + 1) / 2, w = (v + 1) / 2, mixed = (f: (q: (typeof inner)[number]) => number): number => round(inner, t, f) * (1 - w) + round(outer, t, f) * w;
    dir.set(mixed((q) => q.up.x), mixed((q) => q.up.y), mixed((q) => q.up.z)).normalize();
    return { o: [mixed((q) => q.p.x) + dir.x * 0.012, mixed((q) => q.p.y) + dir.y * 0.012, mixed((q) => q.p.z) + dir.z * 0.012], d: [-dir.x, -dir.y, -dir.z] };
  }, { n: [40, 1], height: sewn + 0.0022, bevel: 0.0018, loop: true }, { ...fin, color: shade(fin.color, 0.72) }, { soft: BEND });
  shirt(k, sewn);
}

/** Neck of a knitted shirt: it hugs the neck, with a rolled edge, and runs out under the collar, where it lies on the jacket's cut edge. */
export function shirt(k: Kit, sewn: number): void {
  const { b, look } = k, bend = { field: k.body, soft: BEND }, nu = Math.round(28 / Math.sqrt(k.cell)), skin = faceField(k.make, look, false).skin, fin: Finish = { color: mix(0x23252a, shade(look.panel ?? look.suit, 0.5), 0.35), surf: 'fabric' };
  const ring = seam(k, LINES.shirt, sewn - 0.0006, nu).map(({ p: e }, i) => {
    const a = (i / nu) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), top = SHIRT.front + (SHIRT.back - SHIRT.front) * ss(1, -1, c) + SHIRT.side * s * s;
    const p = b.probe(skin, 'chest', [s * 0.2, top, MID - c * 0.2], [-s, 0, c], SHIRT.off);
    return { a, top, near: Math.hypot(p.x, p.z - MID), end: Math.hypot(e.x, e.z - MID), low: e.y };
  });
  b.cloth('chest', (u, v) => {
    const a = u * Math.PI * 2, r0 = round(ring, u, (q) => q.near), end = round(ring, u, (q) => q.end), top = round(ring, u, (q) => q.top), low = round(ring, u, (q) => q.low);
    // Steep beside the neck, flat on the shoulders. The sheet also asks a little way past its edges.
    const s = Math.min(1, Math.max(0, v)), r = r0 + (end - r0) * (s ** 1.25 + v - s);
    return [Math.sin(a) * r, low + (top - low) * ((1 - s) ** 1.7 + s - v), MID - Math.cos(a) * r];
  }, nu, 4, SHIRT.thick, fin, { loop: true, ...bend });
  // The rolled edge.
  const edge = ring.map((q) => new THREE.Vector3(Math.sin(q.a) * (q.near + 0.0012), q.top, MID - Math.cos(q.a) * (q.near + 0.0012)));
  b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true, 'centripetal'), Math.round(nu * 1.4), 0.0034 * Math.min(1, girth(look.build)), 5, true), 'chest', [0, 0, 0], { ...fin, color: shade(fin.color, 1.12) }, [0, 0, 0], undefined, bend);
}
