import { FEEL, enclosed, refine, type Raw, type Rim } from './refine';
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
  /** Openings whose edge is to be sharp: with fine, triangles are split along it. */
  rims?: readonly Rim[];
}
/** How far the edge of a coarse mesh reaches under the finer one that fills its hole, how deep it goes there (both in cells), and how far inside it is that deep (m). */
const TUCK = { cells: 0.6, depth: 0.12, over: 0.003 };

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
  const raw: Raw = { pos, nor, idx: o.holes ? cutHoles(pos, idx, o.holes, cell) : idx, shut };
  if (o.fine) refine(raw, f, cell, BLOCK * cell, o.fine, o.rims);
  if (o.holes) tuck(raw, o.holes, TUCK.depth * cell);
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

/** How far inside the nearest of some boxes a point lies (m, below 0 outside). */
const within = (p: number[], i: number, holes: readonly Box[]): number => Math.max(...holes.map((h) => Math.min(...[0, 1, 2].map((k) => Math.min(p[i * 3 + k] - h[k], h[k + 3] - p[i * 3 + k])))));
/** Sinks what reaches into the boxes under the finer mesh there, the deeper the further it reaches. */
function tuck({ pos, nor }: Raw, holes: readonly Box[], depth: number): void {
  for (let i = 0; i < pos.length / 3; i++) {
    const deep = Math.min(1, within(pos, i, holes) / TUCK.over) * depth;
    if (deep > 0) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= nor[i * 3 + k] * deep;
  }
}
/** Drops the triangles inside the boxes. */
function cutHoles(pos: number[], idx: number[], holes: readonly Box[], cell: number): number[] {
  const inside = Array.from({ length: pos.length / 3 }, (_, i) => within(pos, i, holes) > TUCK.cells * cell), out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) if (!inside[idx[t]] || !inside[idx[t + 1]] || !inside[idx[t + 2]]) out.push(idx[t], idx[t + 1], idx[t + 2]);
  return out;
}

function fill(grid: Float32Array, at: (i: number, j: number, k: number) => number, bi: number, bj: number, bk: number, nx: number, ny: number, nz: number): void {
  for (let k = bk; k < Math.min(nz, bk + BLOCK); k++) for (let j = bj; j < Math.min(ny, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) grid[at(i, j, k)] = -1;
}
