import { prune, sculptMesh, type SculptMesh } from './mesher';
import { evaluate, gradient, type Field } from './sdf';

/** Corners of the mesh this close to the line move onto it, so that no slivers are left beside it (in cells). */
const NEAR = 0.3;
/** Two surfaces this close to parallel have no clear line between them. */
const PARALLEL = 0.05;
/** How dark it is under a turned edge, 0 to 1, and how far the turned part leans in, as a share of its depth. */
const DARK = 0.5, LEAN = 0.1;
/** How deep something must lie under a surface to be out of sight (m), and how far in from a turned edge: this much, and this share of the edge's depth. */
const BURIED = 0.0015, INSIDE = 0.004, SHARE = 0.35;

/** Tells whether a point is hidden inside a solid form, or under cloth and well in from its edge. */
export function hides(f: Field): (x: number, y: number, z: number) => boolean {
  const o = f.over;
  if (!o?.hem) return (x, y, z) => evaluate(f, x, y, z) < -BURIED;
  const pattern: Field = { solids: f.solids }, edge = INSIDE + SHARE * o.hem;
  return (x, y, z) => evaluate(pattern, x, y, z) < -edge && evaluate(o.field, x, y, z) < o.offset - BURIED;
}

/**
 * Cloth lying a little off a body, cut to a pattern (a field whose `over` has a hem). The smooth surface is meshed first,
 * on past the line; then it is cut exactly there and turned under. So a coarse mesh has clean edges too, and nothing is
 * made inside the body.
 */
export function tailor(f: Field, cell: number): SculptMesh {
  const o = f.over!, cloth: Field = { solids: o.field.solids, grow: o.offset }, pattern: Field = { solids: f.solids };
  const raw = sculptMesh(cloth, cell, { within: pattern }), pos = Array.from(raw.pos), nor = Array.from(raw.nor), shut = Array.from(raw.shut), idx: number[] = [];
  const e = cell * 0.15, up = new Float64Array(3), out = new Float64Array(3), q = new Float64Array(3);
  /** Moves q along the cloth onto the line. False if that is not clearly defined here. */
  const settle = (): boolean => {
    for (let i = 0; i < 4; i++) {
      const d = gradient(cloth, q[0], q[1], q[2], e, up), g = gradient(pattern, q[0], q[1], q[2], e, out);
      const c = up[0] * out[0] + up[1] * out[1] + up[2] * out[2], det = 1 - c * c;
      if (det < PARALLEL) return false;
      const s = (c * g - d) / det, t = (c * d - g) / det;
      for (let k = 0; k < 3; k++) q[k] += s * up[k] + t * out[k];
    }
    return true;
  };
  // How far outside the pattern each corner lies. Those close to the line go onto it.
  const side = Array.from(shut, (_, v) => {
    q.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
    const r = evaluate(pattern, q[0], q[1], q[2]);
    if (Math.abs(r) > cell * NEAR || !settle() || Math.hypot(q[0] - pos[v * 3], q[1] - pos[v * 3 + 1], q[2] - pos[v * 3 + 2]) > cell * NEAR * 2) return r;
    for (let k = 0; k < 3; k++) {
      pos[v * 3 + k] = q[k];
      nor[v * 3 + k] = up[k];
    }
    return 0;
  });
  const cuts = new Map<number, number>(), many = shut.length;
  /** The corner made where the line crosses the side from i (inside) to j (outside). */
  const cross = (i: number, j: number): number => {
    const key = Math.min(i, j) * many + Math.max(i, j), known = cuts.get(key);
    if (known !== undefined) return known;
    const at = (t: number): void => void [0, 1, 2].forEach((k) => (q[k] = pos[i * 3 + k] + (pos[j * 3 + k] - pos[i * 3 + k]) * t));
    let lo = 0, hi = 1;
    for (let s = 0; s < 8; s++) {
      const m = (lo + hi) / 2;
      at(m);
      if (evaluate(pattern, q[0], q[1], q[2]) < 0) lo = m;
      else hi = m;
    }
    at(hi);
    const [x, y, z] = q;
    if (!settle() || Math.hypot(q[0] - x, q[1] - y, q[2] - z) > cell * 0.6) {
      q.set([x, y, z]);
      const d = gradient(cloth, x, y, z, e, up);
      for (let k = 0; k < 3; k++) q[k] -= up[k] * d;
    }
    const v = shut.length;
    pos.push(q[0], q[1], q[2]);
    nor.push(up[0], up[1], up[2]);
    shut.push(shut[i] + (shut[j] - shut[i]) * hi);
    cuts.set(key, v);
    return v;
  };
  const apart = (a: number, b: number): number => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let t = 0; t < raw.idx.length; t += 3) {
    const c = [raw.idx[t], raw.idx[t + 1], raw.idx[t + 2]], s = c.map((v) => side[v]);
    if (s.every((v) => v >= 0)) continue;
    const p: number[] = [];
    for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3;
      if (s[k] <= 0) p.push(c[k]);
      if (s[k] < 0 && s[l] > 0) p.push(cross(c[k], c[l]));
      else if (s[k] > 0 && s[l] < 0) p.push(cross(c[l], c[k]));
    }
    if (p.length === 4 && apart(p[1], p[3]) < apart(p[0], p[2])) p.push(p.shift()!);
    for (let k = 2; k < p.length; k++) idx.push(p[0], p[k - 1], p[k]);
  }
  hem(o.hem!);
  return prune({ pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx), shut: Float32Array.from(shut) });

  /** Turns the cut edge under, `deep` toward the body: a strip along every side that only one triangle has. */
  function hem(deep: number): void {
    const all = shut.length, sides = new Set<number>(), turned = new Map<number, number>();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) sides.add(idx[t + k] * all + idx[t + ((k + 1) % 3)]);
    const turn = (v: number): number => {
      const known = turned.get(v);
      if (known !== undefined) return known;
      const w = shut.length, p = pos.slice(v * 3, v * 3 + 3), n = nor.slice(v * 3, v * 3 + 3);
      gradient(pattern, p[0], p[1], p[2], e, out);
      const l = Math.hypot(n[0] + out[0], n[1] + out[1], n[2] + out[2]) || 1;
      pos.push(...p, ...p.map((x, k) => x - (n[k] + out[k] * LEAN) * deep));
      nor.push(...n.map((x, k) => (x + out[k]) / l), ...out);
      shut.push(shut[v], DARK);
      turned.set(v, w);
      return w;
    };
    for (const s of sides) {
      const a = Math.floor(s / all), b = s % all;
      if (sides.has(b * all + a)) continue;
      const u = turn(a), w = turn(b);
      idx.push(w, u, u + 1, w, u + 1, w + 1);
    }
  }
}
