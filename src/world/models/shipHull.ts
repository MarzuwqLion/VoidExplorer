import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';

/** One cross-section of a hull: z, half width, height above and depth below its centre line, centre offset. */
export interface Rib {
  z: number;
  w: number;
  top: number;
  bot: number;
  x?: number;
  y?: number;
}
type Quad = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** Eight corners from the top right round to the bottom right: flat deck, sloped shoulders, upright waist, flat keel. */
function corners(r: Rib): THREE.Vector3[] {
  const p = [[0.46, 1], [0.94, 0.3], [1, -0.12], [0.5, -1], [-0.5, -1], [-1, -0.12], [-0.94, 0.3], [-0.46, 1]];
  return p.map(([x, y]) => new THREE.Vector3((r.x ?? 0) + x * r.w, (r.y ?? 0) + (y > 0 ? y * r.top : y * r.bot), r.z));
}
/** Flat four-sided face with its own normal, wound to face away from `inside`. */
function face(k: Kit, f: Finish, [a, b, c, d]: Quad, inside: THREE.Vector3, tint = 1): void {
  const n = b.clone().sub(a).cross(d.clone().sub(a));
  if (n.lengthSq() < 1e-9) n.copy(c).sub(b).cross(a.clone().sub(b));
  n.normalize();
  const mid = a.clone().add(b).add(c).add(d).multiplyScalar(0.25), out = n.dot(mid.sub(inside)) > 0;
  if (!out) n.negate();
  const col = new THREE.Color(f.color).multiplyScalar(tint), i = [a, b, c, d].map((v) => k.vertex(v, n, col, f));
  if (out) {
    k.tri(i[0], i[1], i[2]);
    k.tri(i[0], i[2], i[3]);
  } else {
    k.tri(i[0], i[2], i[1]);
    k.tri(i[0], i[3], i[2]);
  }
}
const mix = (q: Quad, u: number, v: number): THREE.Vector3 => q[0].clone().lerp(q[1], u).lerp(q[3].clone().lerp(q[2], u), v);

/** A raised plate covering part of a face, with sloped edges. */
function plate(k: Kit, f: Finish, q: Quad, u0: number, u1: number, v0: number, v1: number, lift: number, n: THREE.Vector3, tint: number): void {
  const at = (u: number, v: number): THREE.Vector3 => mix(q, u, v), base: Quad = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
  const c = base.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(0.25), size = Math.min(base[0].distanceTo(base[1]), base[0].distanceTo(base[3]));
  if (size < lift * 1.2) return;
  const top = base.map((p) => p.clone().lerp(c, Math.min(0.3, lift / size)).addScaledVector(n, lift)) as Quad, inside = c.clone().addScaledVector(n, -lift * 4);
  face(k, f, top, inside, tint);
  for (let i = 0; i < 4; i++) face(k, f, [base[i], base[(i + 1) % 4], top[(i + 1) % 4], top[i]], inside, tint * 0.86);
}

export interface Plating {
  under: Finish;
  skin: Finish;
  accent: Finish;
  /** Gap between plates and how far they stand proud (m). */
  gap: number;
  lift: number;
  /** Longest plate (m). */
  length: number;
  /** Rib intervals painted in the accent colour. */
  bands?: number[];
  /** Face numbers (0 = right shoulder, going round; 7 = deck) left bare for fittings. */
  bare?: number[];
  seed: number;
}

/** Dark inner hull through the ribs, covered in separate armour plates so the seams between them show. */
export function platedHull(k: Kit, ribs: Rib[], o: Plating): void {
  const rng = new Rng(o.seed), rings = ribs.map(corners);
  const centre = (r: Rib): THREE.Vector3 => new THREE.Vector3(r.x ?? 0, r.y ?? 0, r.z);
  for (const [i, end] of [[0, 1], [ribs.length - 1, ribs.length - 2]] as const) {
    const c = rings[i], inside = centre(ribs[end]);
    face(k, o.under, [c[0], c[1], c[6], c[7]], inside);
    face(k, o.under, [c[1], c[2], c[5], c[6]], inside);
    face(k, o.under, [c[2], c[3], c[4], c[5]], inside);
  }
  for (let i = 0; i + 1 < ribs.length; i++) {
    const inside = centre(ribs[i]).add(centre(ribs[i + 1])).multiplyScalar(0.5);
    for (let s = 0; s < 8; s++) {
      const q: Quad = [rings[i][s], rings[i][(s + 1) % 8], rings[i + 1][(s + 1) % 8], rings[i + 1][s]];
      face(k, o.under, q, inside);
      if (o.bare?.includes(s)) continue;
      const n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize();
      if (n.dot(q[0].clone().sub(inside)) < 0) n.negate();
      const across = (q[0].distanceTo(q[1]) + q[3].distanceTo(q[2])) / 2, along = (q[0].distanceTo(q[3]) + q[1].distanceTo(q[2])) / 2;
      const rows = Math.max(1, Math.round(along / o.length)), cols = across > o.length * 1.5 ? 2 : 1, gu = o.gap / across, gv = o.gap / along;
      for (let r = 0; r < rows; r++) {
        // Both sides of the ship match: mirrored faces share a roll of the dice.
        const cut = rng.next() < 0.35 ? 0.3 + rng.next() * 0.4 : 0;
        for (let c = 0; c < cols; c++) {
          const band = o.bands?.includes(i) && r === 0, v0 = r / rows + gv / 2, v1 = (r + 1) / rows - gv / 2, u0 = c / cols + gu / 2, u1 = (c + 1) / cols - gu / 2;
          const f = band ? o.accent : o.skin, tint = 0.88 + rng.next() * 0.18, lift = o.lift * (0.7 + rng.next() * 0.6);
          if (cut && !band) {
            const m = v0 + (v1 - v0) * cut;
            plate(k, f, q, u0, u1, v0, m - gv / 2, lift, n, tint);
            plate(k, f, q, u0, u1, m + gv / 2, v1, lift * 0.7, n, tint * 0.93);
          } else plate(k, f, q, u0, u1, v0, v1, lift, n, tint);
        }
      }
    }
  }
}

/** Point on a hull face at (u across, v along) of an interval, with its outward normal. */
export function onHull(ribs: Rib[], i: number, s: number, u: number, v: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  const a = corners(ribs[i]), b = corners(ribs[i + 1]), q: Quad = [a[s], a[(s + 1) % 8], b[(s + 1) % 8], b[s]];
  const n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize(), mid = new THREE.Vector3(ribs[i].x ?? 0, ribs[i].y ?? 0, (ribs[i].z + ribs[i + 1].z) / 2);
  if (n.dot(q[0].clone().sub(mid)) < 0) n.negate();
  return { p: mix(q, u, v), n };
}
