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

/** Bounds of a field's solids. */
function bounds(f: Field): [number, number, number, number, number, number] {
  const b: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const s of f.solids) {
    if (s.cut) continue;
    b[0] = Math.min(b[0], s.cx - s.reach);
    b[1] = Math.min(b[1], s.cy - s.reach);
    b[2] = Math.min(b[2], s.cz - s.reach);
    b[3] = Math.max(b[3], s.cx + s.reach);
    b[4] = Math.max(b[4], s.cy + s.reach);
    b[5] = Math.max(b[5], s.cz + s.reach);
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
export function sculptMesh(f: Field, cell: number): SculptMesh {
  const b = bounds(f), pad = cell * 1.5;
  const ox = b[0] - pad, oy = b[1] - pad, oz = b[2] - pad;
  const nx = Math.ceil((b[3] + pad - ox) / cell) + 1, ny = Math.ceil((b[4] + pad - oy) / cell) + 1, nz = Math.ceil((b[5] + pad - oz) / cell) + 1;
  const grid = new Float32Array(nx * ny * nz).fill(1);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const half = (BLOCK * cell) / 2, ball = half * Math.sqrt(3);
  const blocks: { f: Field; i: number; j: number; k: number }[] = [];
  for (let bk = 0; bk < nz; bk += BLOCK)
    for (let bj = 0; bj < ny; bj += BLOCK)
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const cx = ox + bi * cell + half, cy = oy + bj * cell + half, cz = oz + bk * cell + half;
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
        for (let k = bk; k < Math.min(nz, bk + BLOCK); k++)
          for (let j = bj; j < Math.min(ny, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) grid[at(i, j, k)] = evaluate(near, ox + i * cell, oy + j * cell, oz + k * cell);
      }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], shut: number[] = [];
  const n = new Float64Array(3), c = new Float64Array(8);
  for (const bl of blocks) {
    let wide: Field | null = null;
    for (let k = bl.k; k < Math.min(nz - 1, bl.k + BLOCK); k++)
      for (let j = bl.j; j < Math.min(ny - 1, bl.j + BLOCK); j++)
        for (let i = bl.i; i < Math.min(nx - 1, bl.i + BLOCK); i++) {
          let mask = 0;
          for (let q = 0; q < 8; q++) {
            c[q] = grid[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
            if (c[q] < 0) mask |= 1 << q;
          }
          if (mask === 0 || mask === 255) continue;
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
          vert[at(i, j, k)] = pos.length / 3;
          pos.push(x, y, z);
          nor.push(n[0], n[1], n[2]);
          wide ??= nearby(f, ox + bl.i * cell + half, oy + bl.j * cell + half, oz + bl.k * cell + half, ball + CREASE.reach[CREASE.reach.length - 1]);
          shut.push(enclosed(wide, x, y, z, n));
        }
  }
  // One quad per grid edge that changes sign, wound to face outward.
  const quad = (a: number, b2: number, c2: number, d: number, flip: boolean): void => {
    if (a < 0 || b2 < 0 || c2 < 0 || d < 0) return;
    if (flip) idx.push(a, c2, b2, a, d, c2);
    else idx.push(a, b2, c2, a, c2, d);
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
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx), shut: Float32Array.from(shut) };
}

function fill(grid: Float32Array, at: (i: number, j: number, k: number) => number, bi: number, bj: number, bk: number, nx: number, ny: number, nz: number): void {
  for (let k = bk; k < Math.min(nz, bk + BLOCK); k++) for (let j = bj; j < Math.min(ny, bj + BLOCK); j++) for (let i = bi; i < Math.min(nx, bi + BLOCK); i++) grid[at(i, j, k)] = -1;
}
