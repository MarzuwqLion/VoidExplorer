import * as THREE from 'three';
import { evaluate, gradient, type Field } from './sdf';

/** A finished piece in bind space. */
export interface Piece {
  pos: number[];
  nor: number[];
  idx: number[];
}
/** Maps a point of the unit square (-1..1 both ways) to a ray that is shot at the surface underneath. */
export type RayMap = (u: number, v: number) => { o: THREE.Vector3; d: THREE.Vector3 };

export interface PatchShape {
  nu: number;
  nv: number;
  /** Height of the face above the field (m). */
  height: number;
  /** Corner rounding: 0 square, 1 fully round. */
  round?: number;
  /** Joins the left and right edge (belts, cuffs). */
  loop?: boolean;
  /** Width of the sloped rim (m). */
  bevel?: number;
  /** Extra height by position, for ridges and domes (m). */
  relief?: (u: number, v: number) => number;
}

const out = new Float64Array(3);
/** First point along a ray where the field drops to `level`; the closest approach if it never does. */
export function shoot(f: Field, o: THREE.Vector3, d: THREE.Vector3, level: number, max: number): THREE.Vector3 {
  let t = 0, prev = 0, best = Infinity, bestT = 0;
  for (let i = 0; i < 48; i++) {
    const v = evaluate(f, o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) - level;
    if (v < best) {
      best = v;
      bestT = t;
    }
    if (v < 0) {
      let a = prev, b = t;
      for (let k = 0; k < 10; k++) {
        const m = (a + b) / 2;
        if (evaluate(f, o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < level) b = m;
        else a = m;
      }
      return o.clone().addScaledVector(d, b);
    }
    prev = t;
    t += Math.max(v * 0.75, 0.0015);
    if (t > max) break;
  }
  return o.clone().addScaledVector(d, bestT);
}

/** Plate, strap or badge that follows the field underneath: a smooth face, a crisp sloped rim and a skirt that sinks in. */
export function patch(f: Field, map: RayMap, s: PatchShape, max = 0.5): Piece {
  const p: Piece = { pos: [], nor: [], idx: [] };
  const bevel = s.bevel ?? 0.004, r = s.round ?? 0;
  const cols = s.loop ? s.nu : s.nu + 1, rows = s.nv + 1;
  const face: THREE.Vector3[] = [], normal: THREE.Vector3[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let u = (i / s.nu) * 2 - 1, v = (j / s.nv) * 2 - 1;
      if (r) {
        // Pull the corners in: blend the square toward a disc.
        const a = u * Math.sqrt(1 - (v * v) / 2), b = v * Math.sqrt(1 - (u * u) / 2);
        u += (a - u) * r;
        v += (b - v) * r;
      }
      const { o, d } = map(u, v);
      const q = shoot(f, o, d.normalize(), s.height + (s.relief?.(u, v) ?? 0), max);
      gradient(f, q.x, q.y, q.z, 0.004, out);
      face.push(q);
      normal.push(new THREE.Vector3(out[0], out[1], out[2]));
    }
  if (s.relief) {
    // The surface no longer runs parallel to the field, so take normals from the grid.
    const at = (i: number, j: number) => face[Math.max(0, Math.min(rows - 1, j)) * cols + (s.loop ? (i + cols) % cols : Math.max(0, Math.min(cols - 1, i)))];
    const fixed = normal.map((n, k) => {
      const i = k % cols, j = Math.floor(k / cols);
      const c = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1)));
      if (c.lengthSq() < 1e-14) return n;
      c.normalize();
      return c.dot(n) < 0 ? c.negate() : c;
    });
    fixed.forEach((n, k) => (normal[k] = n));
  }
  const add = (q: THREE.Vector3, n: THREE.Vector3): number => {
    p.pos.push(q.x, q.y, q.z);
    p.nor.push(n.x, n.y, n.z);
    return p.pos.length / 3 - 1;
  };
  face.forEach((q, k) => add(q, normal[k]));
  const tri = (a: number, b: number, c: number): void => {
    // Wind every triangle to agree with its normal, whichever way the map runs.
    const va = new THREE.Vector3().fromArray(p.pos, a * 3), e = new THREE.Vector3().fromArray(p.pos, b * 3).sub(va), g = new THREE.Vector3().fromArray(p.pos, c * 3).sub(va);
    const n = new THREE.Vector3().fromArray(p.nor, a * 3).add(new THREE.Vector3().fromArray(p.nor, b * 3)).add(new THREE.Vector3().fromArray(p.nor, c * 3));
    if (e.cross(g).dot(n) < 0) p.idx.push(a, c, b);
    else p.idx.push(a, b, c);
  };
  const cell = (a: number, b: number, c: number, d: number): void => (tri(a, b, c), tri(a, c, d));
  for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) cell(j * cols + i, j * cols + ((i + 1) % cols), (j + 1) * cols + ((i + 1) % cols), (j + 1) * cols + i);
  // Rim: walk the outline, step outward and down.
  const rims: number[][] = [];
  const top = Array.from({ length: cols }, (_, i) => i), bottom = top.map((i) => (rows - 1) * cols + i);
  if (s.loop) rims.push([...top, 0], [...bottom, (rows - 1) * cols]);
  else rims.push([...top, ...Array.from({ length: rows - 1 }, (_, j) => (j + 2) * cols - 1), ...bottom.slice(0, -1).reverse(), ...Array.from({ length: rows - 1 }, (_, j) => (rows - 2 - j) * cols)]);
  for (const rim of rims) {
    const ring = rim.map((k, i) => {
      const a = face[rim[Math.max(0, i - 1)]], b = face[rim[Math.min(rim.length - 1, i + 1)]];
      const t = (i === 0 || i === rim.length - 1 ? face[rim[1]].clone().sub(face[rim[rim.length - 2]]) : b.clone().sub(a)).normalize();
      const side = t.cross(normal[k]).normalize();
      // Point away from the row or column just inside (both at a corner). The middle of the piece would not do: on a thin
      // curved strip it can lie on either side of the edge.
      const row = Math.floor(k / cols), col = k % cols, endRow = row === 0 || row === rows - 1, endCol = !s.loop && (col === 0 || col === cols - 1);
      const inner = face[(endRow ? (row === 0 ? 1 : rows - 2) : row) * cols + (endCol ? (col === 0 ? 1 : cols - 2) : col)];
      if (side.dot(face[k].clone().sub(inner)) < 0) side.negate();
      return { q: face[k], n: normal[k], side };
    });
    const down = Math.max(s.height, 0) + 0.004;
    const rows2 = ring.map((e) => {
      const slope = e.n.clone().add(e.side).normalize(), wall = e.side.clone().addScaledVector(e.n, 0.25).normalize();
      const lip = e.q.clone().addScaledVector(e.side, bevel).addScaledVector(e.n, -bevel);
      return [add(e.q, slope), add(lip, slope), add(lip, wall), add(lip.clone().addScaledVector(e.n, -down), wall)];
    });
    for (let i = 0; i + 1 < rows2.length; i++) {
      const a = rows2[i], b = rows2[i + 1];
      cell(a[0], b[0], b[1], a[1]);
      cell(a[2], b[2], b[3], a[3]);
    }
  }
  return p;
}

/** A thick sheet of cloth from a parametric surface: front, back and closed edges. */
export function sheet(fn: (u: number, v: number) => THREE.Vector3, nu: number, nv: number, thick: number, loop = false): Piece {
  const p: Piece = { pos: [], nor: [], idx: [] };
  const cols = loop ? nu : nu + 1, rows = nv + 1, e = 1e-3;
  const grid: { q: THREE.Vector3; n: THREE.Vector3 }[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = i / nu, v = j / nv, q = fn(u, v);
      const n = fn(u + e, v).sub(fn(u - e, v)).cross(fn(u, v + e).sub(fn(u, v - e))).normalize();
      grid.push({ q, n });
    }
  const add = (q: THREE.Vector3, n: THREE.Vector3): number => {
    p.pos.push(q.x, q.y, q.z);
    p.nor.push(n.x, n.y, n.z);
    return p.pos.length / 3 - 1;
  };
  const front = grid.map((g) => add(g.q.clone().addScaledVector(g.n, thick / 2), g.n));
  const back = grid.map((g) => add(g.q.clone().addScaledVector(g.n, -thick / 2), g.n.clone().negate()));
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = (j + 1) * cols + ((i + 1) % cols), d = (j + 1) * cols + i;
      p.idx.push(front[a], front[b], front[c], front[a], front[c], front[d], back[a], back[c], back[b], back[a], back[d], back[c]);
    }
  const edge = (ks: number[], flip: boolean): void => {
    for (let i = 0; i + 1 < ks.length; i++) {
      const a = grid[ks[i]], b = grid[ks[i + 1]];
      const n = b.q.clone().sub(a.q).cross(a.n).normalize().multiplyScalar(flip ? -1 : 1);
      const v = [a, b].flatMap((g) => [add(g.q.clone().addScaledVector(g.n, thick / 2), n), add(g.q.clone().addScaledVector(g.n, -thick / 2), n)]);
      if (flip) p.idx.push(v[0], v[2], v[1], v[1], v[2], v[3]);
      else p.idx.push(v[0], v[1], v[2], v[1], v[3], v[2]);
    }
  };
  const row = (j: number) => Array.from({ length: cols + (loop ? 1 : 0) }, (_, i) => j * cols + (i % cols));
  edge(row(0), false);
  edge(row(rows - 1), true);
  if (!loop) {
    edge(Array.from({ length: rows }, (_, j) => j * cols), true);
    edge(Array.from({ length: rows }, (_, j) => j * cols + cols - 1), false);
  }
  return p;
}
