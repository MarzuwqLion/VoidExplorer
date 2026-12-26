import { CREASE } from '../../data/figures';
import { evaluate, gradient, nearby, type Field } from './sdf';

/** A mesh in the making. */
export interface Raw { pos: number[]; nor: number[]; idx: number[]; shut: number[] }
/** An opening, and the surface as it was before it was cut. */
export interface Rim { cut: Field; skin: Field }
/** A new corner on the edge from a to b, or -1 to leave that edge whole. */
type Split = (a: number, b: number) => number;

/** How far in front of the surface creases are felt for (m). */
export const FEEL = CREASE.reach[CREASE.reach.length - 1];
/** How much of the surface itself stands close in front of a point, 0 to 1. n is the outward direction. */
export function enclosed(f: Field, x: number, y: number, z: number, n: ArrayLike<number>): number {
  let sum = 0;
  CREASE.reach.forEach((h, i) => (sum += CREASE.weight[i] * Math.max(0, 1 - CREASE.ignore - evaluate(f, x + n[0] * h, y + n[1] * h, z + n[2] * h) / h)));
  return Math.min(1, sum);
}

/** Splits every triangle whose edges get new corners. Both sides of an edge get the same one, so no cracks open. */
function divide(m: Raw, split: Split): void {
  const { pos, idx } = m, seen = new Map<number, number>(), out: number[] = [];
  const mid: Split = (a, b) => {
    const key = Math.min(a, b) * 0x4000000 + Math.max(a, b);
    let v = seen.get(key);
    if (v === undefined) seen.set(key, (v = split(a, b)));
    return v;
  };
  const far = (a: number, b: number): number => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let t = 0; t < idx.length; t += 3) {
    const c = [idx[t], idx[t + 1], idx[t + 2]], e = [mid(c[0], c[1]), mid(c[1], c[2]), mid(c[2], c[0])], cuts = e.filter((v) => v >= 0).length;
    if (!cuts) out.push(...c);
    else if (cuts === 3) out.push(c[0], e[0], e[2], e[0], c[1], e[1], e[2], e[1], c[2], e[0], e[1], e[2]);
    else {
      // Turn the triangle until the odd edge out comes first: the only one cut, or the only one whole.
      const r = e.findIndex((v) => (cuts === 1 ? v >= 0 : v < 0)), [p, q, s] = [c[r], c[(r + 1) % 3], c[(r + 2) % 3]];
      if (cuts === 1) out.push(p, e[r], s, e[r], q, s);
      else {
        const u = e[(r + 1) % 3], w = e[(r + 2) % 3];
        out.push(u, s, w);
        if (far(p, u) < far(q, w)) out.push(p, q, u, p, u, w);
        else out.push(p, q, w, q, u, w);
      }
    }
  }
  m.idx = out;
}

/**
 * Halves edges where more detail is wanted and puts the new points on the true surface, then draws the edges of openings
 * into it. Each edge decides for itself, so the triangles on both sides of it always agree. size: how large a region
 * shares one list of solids (m).
 */
export function refine(m: Raw, f: Field, cell: number, size: number, fine: (x: number, y: number, z: number) => number, rims: readonly Rim[] = []): void {
  const { pos, nor, shut } = m, n = new Float64Array(3), near = new Map<string, Field>();
  /** The solids that matter round a point, worked out once per region. */
  const local = (x: number, y: number, z: number): Field => {
    const [i, j, k] = [x, y, z].map((v) => Math.floor(v / size)), key = i + ',' + j + ',' + k;
    let g = near.get(key);
    if (!g) near.set(key, (g = nearby(f, (i + 0.5) * size, (j + 0.5) * size, (k + 0.5) * size, size * 0.87 + FEEL, FEEL)));
    return g;
  };
  const add = (x: number, y: number, z: number): number => {
    pos.push(x, y, z);
    nor.push(0, 0, 0);
    shut.push(0);
    return shut.length - 1;
  };
  let most = 0;
  for (let i = 0; i < pos.length; i += 3) most = Math.max(most, fine(pos[i], pos[i + 1], pos[i + 2]));
  for (let pass = 1; pass <= most; pass++) {
    const h = cell / 2 ** pass;
    divide(m, (a, b) => {
      let [x, y, z] = [0, 1, 2].map((k) => (pos[a * 3 + k] + pos[b * 3 + k]) / 2);
      if (fine(x, y, z) < pass) return -1;
      const g = local(x, y, z);
      for (let s = 0; s < 2; s++) {
        const d = Math.max(-h, Math.min(h, gradient(g, x, y, z, h * 0.25, n)));
        x -= n[0] * d;
        y -= n[1] * d;
        z -= n[2] * d;
      }
      return add(x, y, z);
    });
  }
  for (const rim of rims) drawRim(m, rim, (i) => cell / 2 ** Math.max(0, fine(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])), add);
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], level = fine(x, y, z);
    if (level < 1 && nor[i * 3] + nor[i * 3 + 1] + nor[i * 3 + 2] !== 0) continue;
    const g = local(x, y, z);
    gradient(g, x, y, z, (cell * 0.45) / 2 ** Math.max(0, level), n);
    for (let k = 0; k < 3; k++) nor[i * 3 + k] = n[k];
    shut[i] = enclosed(g, x, y, z, n);
  }
}

/** A corner this near a rim (in triangle edges) moves onto it, so that no slivers are cut off beside it. */
const SNAP = 0.3;
/**
 * Runs a line of edges exactly along the rim of an opening. Without it triangles reach across, and the rim looks torn.
 * long: how long edges are at a corner (m).
 */
function drawRim(m: Raw, { cut, skin }: Rim, long: (i: number) => number, add: (x: number, y: number, z: number) => number): void {
  const { pos } = m, n = new Float64Array(3), count = pos.length / 3;
  /** Onto the rim: to the one surface, then to the other, until the point lies on both. */
  const onto = (x: number, y: number, z: number, step: number): [number, number, number] => {
    for (let s = 0; s < 10; s++) {
      const d = Math.max(-step, Math.min(step, gradient(s % 2 ? skin : cut, x, y, z, step * 0.05, n)));
      x -= n[0] * d;
      y -= n[1] * d;
      z -= n[2] * d;
    }
    return [x, y, z];
  };
  // Above 0 on the skin outside, below 0 on the walls of the opening.
  const side = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], l = long(i), g = evaluate(cut, x, y, z);
    side[i] = g > l * 3 ? g : g + evaluate(skin, x, y, z);
    if (Math.abs(side[i]) > l * SNAP) continue;
    const to = onto(x, y, z, l * 0.5);
    if (Math.hypot(to[0] - x, to[1] - y, to[2] - z) > l * 0.6) continue;
    [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]] = to;
    side[i] = 0;
  }
  divide(m, (a, b) => {
    const p = side[a], q = side[b];
    if (p * q >= 0) return -1;
    const t = p / (p - q), l = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
    return add(...onto(pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t, pos[a * 3 + 1] + (pos[b * 3 + 1] - pos[a * 3 + 1]) * t, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t, l * 0.5));
  });
}
