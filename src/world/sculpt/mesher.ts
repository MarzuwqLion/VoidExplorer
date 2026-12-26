import { CREASE } from '../../data/figures';
import { evaluate, gradient, nearby, type Field } from './sdf';

/** Triangles of a sculpted surface in bind space. */
export interface SculptMesh {
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
  /** How enclosed each vertex is, 0 (open) to 1 (deep in a crease). */
  shut: Float32Array;
}

const BLOCK = 6;
/** How far in front of the surface creases are felt for (m). */
const FEEL = CREASE.reach[CREASE.reach.length - 1];

/** Corners of a box in bind space: least x, y, z, then most. */
export type Box = readonly [number, number, number, number, number, number];
export interface MeshOptions {
  /** Mesh only what lies in this box. The surface is left open where it leaves the box. */
  box?: Box;
  /** Mesh only what lies in or close round this. A little more is made, and the surface ends anywhere beyond. */
  within?: Field;
  /** Leave out what lies well inside these boxes, because a finer mesh covers it. */
  holes?: readonly Box[];
  /** How often to halve the triangles round a point, for detail smaller than the grid. */
  fine?: (x: number, y: number, z: number) => number;
}
/** How far (in cells) and how deep (m) the edge of a coarse mesh tucks in under the finer one that fills its hole. */
const TUCK = { cells: 0.6, depth: 0.0005 };

/** A mesh without the triangles that lie wholly where nothing can be seen, nor the corners that no triangle uses. */
export function prune(m: SculptMesh, hidden?: (x: number, y: number, z: number) => boolean): SculptMesh {
  const n = m.pos.length / 3, deep = new Uint8Array(n), to = new Int32Array(n).fill(-1), pos: number[] = [], nor: number[] = [], shut: number[] = [], idx: number[] = [];
  if (hidden) for (let i = 0; i < n; i++) deep[i] = hidden(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) ? 1 : 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    if (deep[m.idx[t]] && deep[m.idx[t + 1]] && deep[m.idx[t + 2]]) continue;
    for (let e = 0; e < 3; e++) {
      const i = m.idx[t + e];
      if (to[i] < 0) {
        to[i] = shut.length;
        pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
        nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
        shut.push(m.shut[i]);
      }
      idx.push(to[i]);
    }
  }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx), shut: Float32Array.from(shut) };
}

/** Bounds of a field's solids. */
function bounds(f: Field): [number, number, number, number, number, number] {
  const b: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const s of f.solids) {
    if (s.cut) continue;
    const r = s.reach + (f.grow ?? 0);
    b[0] = Math.min(b[0], s.cx - r);
    b[1] = Math.min(b[1], s.cy - r);
    b[2] = Math.min(b[2], s.cz - r);
    b[3] = Math.max(b[3], s.cx + r);
    b[4] = Math.max(b[4], s.cy + r);
    b[5] = Math.max(b[5], s.cz + r);
  }
  return b;
}

/** How much of the surface itself stands close in front of a point, 0 to 1. n is the outward direction. */
export function enclosed(f: Field, x: number, y: number, z: number, n: ArrayLike<number>): number {
  let sum = 0;
  CREASE.reach.forEach((h, i) => (sum += CREASE.weight[i] * Math.max(0, 1 - CREASE.ignore - evaluate(f, x + n[0] * h, y + n[1] * h, z + n[2] * h) / h)));
  return Math.min(1, sum);
}

/**
 * Surface nets: one vertex per grid cell the surface crosses, then a quad for every crossed grid edge. Vertices are
 * pushed onto the true surface afterwards, which keeps curves smooth on a coarse grid. Blocks far from the surface are
 * skipped, so cost follows surface area, not volume.
 */
export function sculptMesh(f: Field, cell: number, o: MeshOptions = {}): SculptMesh {
  const all = bounds(f), near = o.within && bounds(o.within), pad = o.box ? 0 : cell * 1.5;
  const b = o.box ?? (near ? all.map((v, i) => (i < 3 ? Math.max(v, near[i]) : Math.min(v, near[i]))) : all);
  // Grid lines fall on whole cells, so the two sides of a body are meshed as mirror images.
  const [ox, oy, oz] = [b[0], b[1], b[2]].map((v) => Math.floor((v - pad) / cell) * cell);
  const nx = Math.ceil((b[3] + pad - ox) / cell) + 1, ny = Math.ceil((b[4] + pad - oy) / cell) + 1, nz = Math.ceil((b[5] + pad - oz) / cell) + 1;
  const grid = new Float32Array(nx * ny * nz).fill(1);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const half = (BLOCK * cell) / 2, ball = half * Math.sqrt(3);
  const blocks: { f: Field; i: number; j: number; k: number }[] = [];
  for (let bk = 0; bk < nz; bk += BLOCK)
    for (let bj = 0; bj < ny; bj += BLOCK)
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const cx = ox + bi * cell + half, cy = oy + bj * cell + half, cz = oz + bk * cell + half;
        if (o.within && evaluate(o.within, cx, cy, cz) > ball + cell * 2) continue;
        const near = nearby(f, cx, cy, cz, ball);
        if (!near.solids.some((s) => !s.cut)) continue;
        const mid = evaluate(near, cx, cy, cz);
        // Ellipsoid distances are estimates, so keep a generous margin before skipping.
        const inside = mid < 0;
        if (Math.abs(mid) > ball * 2.2) {
          if (inside) fill(grid, at, bi, bj, bk, nx, ny, nz);
          continue;
        }
        blocks.push({ f: near, i: bi, j: bj, k: bk });
        const ex = Math.min(nx, bi + BLOCK), ey = Math.min(ny, bj + BLOCK), ez = Math.min(nz, bk + BLOCK);
        for (let k = bk; k < ez; k++)
          for (let j = bj; j < ey; j++) for (let i = bi, a = at(bi, j, k); i < ex; i++, a++) grid[a] = evaluate(near, ox + i * cell, oy + j * cell, oz + k * cell);
      }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], shut: number[] = [];
  const n = new Float64Array(3), c = new Float64Array(8);
  // Where the eight corners of a cell lie in the grid, counted from its first.
  const corner = Int32Array.from({ length: 8 }, (_, q) => at(q & 1, (q >> 1) & 1, q >> 2));
  for (const bl of blocks) {
    let wide: Field | null = null;
    const ex = Math.min(nx - 1, bl.i + BLOCK), ey = Math.min(ny - 1, bl.j + BLOCK), ez = Math.min(nz - 1, bl.k + BLOCK);
    for (let k = bl.k; k < ez; k++)
      for (let j = bl.j; j < ey; j++)
        for (let i = bl.i, a0 = at(bl.i, j, k); i < ex; i++, a0++) {
          const first = grid[a0] < 0;
          let mixed = false;
          for (let q = 1; q < 8 && !mixed; q++) mixed = grid[a0 + corner[q]] < 0 !== first;
          if (!mixed) continue;
          for (let q = 0; q < 8; q++) c[q] = grid[a0 + corner[q]];
          let sx = 0, sy = 0, sz = 0, e = 0;
          for (let a = 0; a < 3; a++)
            for (let q = 0; q < 8; q++) {
              if (q & (1 << a)) continue;
              const r = q | (1 << a);
              if (c[q] < 0 === c[r] < 0) continue;
              const t = c[q] / (c[q] - c[r]);
              sx += (q & 1) + (a === 0 ? t : 0);
              sy += ((q >> 1) & 1) + (a === 1 ? t : 0);
              sz += (q >> 2) + (a === 2 ? t : 0);
              e++;
            }
          let x = ox + (i + sx / e) * cell, y = oy + (j + sy / e) * cell, z = oz + (k + sz / e) * cell;
          for (let s = 0; s < 2; s++) {
            const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, gradient(bl.f, x, y, z, cell * 0.2, n)));
            x -= n[0] * d;
            y -= n[1] * d;
            z -= n[2] * d;
          }
          gradient(bl.f, x, y, z, cell * 0.45, n);
          vert[a0] = pos.length / 3;
          pos.push(x, y, z);
          nor.push(n[0], n[1], n[2]);
          wide ??= nearby(f, ox + bl.i * cell + half, oy + bl.j * cell + half, oz + bl.k * cell + half, ball + FEEL, FEEL);
          shut.push(enclosed(wide, x, y, z, n));
        }
  }
  // One quad per grid edge that changes sign, wound to face outward and split where its halves follow the surface best.
  const quad = (a: number, b2: number, c2: number, d: number, flip: boolean): void => {
    if (a < 0 || b2 < 0 || c2 < 0 || d < 0) return;
    const q = flip ? d : b2, s = flip ? b2 : d;
    if (agrees(pos, nor, a, q, c2) + agrees(pos, nor, a, c2, s) >= agrees(pos, nor, q, c2, s) + agrees(pos, nor, q, s, a)) idx.push(a, q, c2, a, c2, s);
    else idx.push(q, c2, s, q, s, a);
  };
  for (const bl of blocks)
    for (let k = Math.max(1, bl.k); k < Math.min(nz - 1, bl.k + BLOCK); k++)
      for (let j = Math.max(1, bl.j); j < Math.min(ny - 1, bl.j + BLOCK); j++)
        for (let i = Math.max(1, bl.i); i < Math.min(nx - 1, bl.i + BLOCK); i++) {
          const s = grid[at(i, j, k)] < 0;
          if (s !== grid[at(i + 1, j, k)] < 0) quad(vert[at(i, j - 1, k - 1)], vert[at(i, j, k - 1)], vert[at(i, j, k)], vert[at(i, j - 1, k)], !s);
          if (s !== grid[at(i, j + 1, k)] < 0) quad(vert[at(i - 1, j, k - 1)], vert[at(i - 1, j, k)], vert[at(i, j, k)], vert[at(i, j, k - 1)], !s);
          if (s !== grid[at(i, j, k + 1)] < 0) quad(vert[at(i - 1, j - 1, k)], vert[at(i, j - 1, k)], vert[at(i, j, k)], vert[at(i - 1, j, k)], !s);
        }
  const raw: Raw = { pos, nor, idx: o.holes ? cutHoles(pos, nor, idx, o.holes, cell) : idx, shut };
  if (o.fine) refine(raw, f, cell, o.fine);
  return { pos: Float32Array.from(raw.pos), nor: Float32Array.from(raw.nor), idx: Uint32Array.from(raw.idx), shut: Float32Array.from(raw.shut) };
}

/** How well a triangle faces the way the surface does at its corners, -1 to 1. */
function agrees(p: number[], n: number[], a: number, b: number, c: number): number {
  a *= 3;
  b *= 3;
  c *= 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, nx = n[a] + n[b] + n[c], ny = n[a + 1] + n[b + 1] + n[c + 1], nz = n[a + 2] + n[b + 2] + n[c + 2];
  const l = Math.sqrt((x * x + y * y + z * z) * (nx * nx + ny * ny + nz * nz));
  return l < 1e-14 ? -1 : (x * nx + y * ny + z * nz) / l;
}

interface Raw { pos: number[]; nor: number[]; idx: number[]; shut: number[] }

/** Drops the triangles inside the boxes and tucks those that reach in under the finer mesh there. */
function cutHoles(pos: number[], nor: number[], idx: number[], holes: readonly Box[], cell: number): number[] {
  const inset = TUCK.cells * cell, n = pos.length / 3, inside = new Uint8Array(n), out: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (!holes.some((h) => x > h[0] + inset && y > h[1] + inset && z > h[2] + inset && x < h[3] - inset && y < h[4] - inset && z < h[5] - inset)) continue;
    inside[i] = 1;
    for (let k = 0; k < 3; k++) pos[i * 3 + k] -= nor[i * 3 + k] * TUCK.depth;
  }
  for (let t = 0; t < idx.length; t += 3) if (!inside[idx[t]] || !inside[idx[t + 1]] || !inside[idx[t + 2]]) out.push(idx[t], idx[t + 1], idx[t + 2]);
  return out;
}

/**
 * Halves edges where more detail is wanted and puts the new points on the true surface. Each edge decides for itself, so
 * the triangles on both sides of it always agree and no cracks open.
 */
function refine(m: Raw, f: Field, cell: number, fine: (x: number, y: number, z: number) => number): void {
  const { pos, nor, shut } = m, n = new Float64Array(3), size = BLOCK * cell, near = new Map<string, Field>();
  /** The solids that matter round a point, worked out once per block. */
  const local = (x: number, y: number, z: number): Field => {
    const [i, j, k] = [x, y, z].map((v) => Math.floor(v / size)), key = i + ',' + j + ',' + k;
    let g = near.get(key);
    if (!g) near.set(key, (g = nearby(f, (i + 0.5) * size, (j + 0.5) * size, (k + 0.5) * size, size * 0.87 + FEEL, FEEL)));
    return g;
  };
  let most = 0;
  for (let i = 0; i < pos.length; i += 3) most = Math.max(most, fine(pos[i], pos[i + 1], pos[i + 2]));
  for (let pass = 1; pass <= most; pass++) {
    const mids = new Map<number, number>(), out: number[] = [], h = cell / 2 ** pass, idx = m.idx;
    const mid = (a: number, b: number): number => {
      const key = Math.min(a, b) * 0x4000000 + Math.max(a, b), known = mids.get(key);
      if (known !== undefined) return known;
      let [x, y, z] = [0, 1, 2].map((k) => (pos[a * 3 + k] + pos[b * 3 + k]) / 2), v = -1;
      if (fine(x, y, z) >= pass) {
        const g = local(x, y, z);
        for (let s = 0; s < 2; s++) {
          const d = Math.max(-h, Math.min(h, gradient(g, x, y, z, h * 0.25, n)));
          x -= n[0] * d;
          y -= n[1] * d;
          z -= n[2] * d;
        }
        v = pos.length / 3;
        pos.push(x, y, z);
        nor.push(0, 0, 0);
        shut.push(0);
      }
      mids.set(key, v);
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
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], level = fine(x, y, z);
    if (level < 1 && nor[i * 3] + nor[i * 3 + 1] + nor[i * 3 + 2] !== 0) continue;
    const g = local(x, y, z);
    gradient(g, x, y, z, (cell * 0.45) / 2 ** Math.max(0, level), n);
    for (let k = 0; k < 3; k++) nor[i * 3 + k] = n[k];
    shut[i] = enclosed(g, x, y, z, n);
  }
}

function fill(grid: Float32Array, at: (i: number, j: number, k: number) => number, bi: number, bj: number, bk: number, nx: number, ny: number, nz: number): void {
  for (let k = bk; k < Math.min(nz, bk + BLOCK); k++) for (let j = bj; j < Math.min(ny, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) grid[at(i, j, k)] = -1;
}
