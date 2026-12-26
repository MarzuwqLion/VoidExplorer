import { PAINT } from '../data/markings';
import type { CampPaint, SignPost } from '../data/camp';
import { hash2 } from '../core/rng';
import type { BoxPrim, Prim } from './level';
import { ARCH, CISTERN } from './models/camp';
import { HAB } from './models/outpost';
import type { Painter, PaintLook, V3 } from './painter';
import { signBoards } from './site';

/** Puts paint on a box model in the model's own space: middle of the piece, the way right along it and the way up it. */
function on(p: Painter, b: BoxPrim) {
  const a = b.rotY ?? 0, c = Math.cos(a), s = Math.sin(a), turn = (v: V3): V3 => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
  return (id: string, at: V3, right: V3, up: V3, w: number, h: number, look: PaintLook, u?: [number, number], v?: [number, number]): void => {
    const n: V3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]], q = turn([at[0] + n[0] * PAINT.lift, at[1] + n[1] * PAINT.lift, at[2] + n[2] * PAINT.lift]);
    p.quad(id, [b.x + q[0], (b.y ?? 0) + q[1], b.z + q[2]], turn(right), turn(up), w, h, look, u, v);
  };
}

/** A module's name on its roof board and across its back, rain streaks down its walls and moss at their feet. */
function paintModule(p: Painter, b: BoxPrim, name: string, job: CampPaint, seed: number): void {
  const put = on(p, b), W = b.w / 2, D = b.d / 2, C = PAINT.color, cell = p.cell(name), ratio = cell.w / cell.h, up: V3 = [0, 1, 0], hash = (i: number, k: number): number => hash2(seed * 31 + i, k, 149);
  const [bw, bh, bt] = HAB.board, size = Math.min(job.size.roof, (bw - 0.3) / ratio), look: PaintLook = { color: C.white, alpha: 0.95, wear: PAINT.wear.sign * 0.6 };
  put(name, [0, b.h + HAB.up - bh * 0.02, D - HAB.in + bt / 2], [1, 0, 0], up, size * ratio, size, look);
  // Across the shoulder at the back, which leans.
  const run = Math.hypot(HAB.cut, HAB.cut - 0.05), lean: V3 = [0, (HAB.cut - 0.05) / run, HAB.cut / run], big = Math.min(job.size.wall, 1.7 / ratio);
  put(name, [0, b.h - HAB.cut + (HAB.cut - 0.05) / 2, -D + HAB.cut / 2], [-1, 0, 0], lean, big * ratio, big, { color: b.color, alpha: 0.95, wear: PAINT.wear.sign });
  const R = job.rain, M = job.moss, eaves = b.h - HAB.cut, foot = HAB.floor + 0.15;
  for (const s of [1, -1]) {
    const right: V3 = [s, 0, 0], z = s * D;
    for (let i = 0; i < R.streaks; i++) {
      const k = i + (s > 0 ? 0 : 40), sill = hash(k, 1) < 0.4, w = 0.3 + hash(k, 2) * 0.8, l = (sill ? 0.5 : 0.7) + hash(k, 3) * 0.8, x = (hash(k, 4) - 0.5) * (b.w - 1.1 - w), top = sill ? 1.36 : eaves - 0.01;
      put('#rust' + Math.floor(hash(k, 5) * 3), [x, top - l / 2, z], right, up, w, l, { color: R.color, alpha: R.alpha * (0.4 + 0.6 * hash(k, 6)), wear: 0 });
    }
    put('#creep' + (s > 0 ? 0 : 1), [0, foot + M.height / 2, z], right, up, b.w - 0.6, M.height, { color: M.color, alpha: M.alpha, wear: 0 }, [0, 1], [0.1, 0.94]);
    // End walls.
    put('#creep' + (s > 0 ? 1 : 0), [s * (W - 0.02), foot + M.height * 0.4, 0], [0, 0, -s], up, b.d - 0.5, M.height * 0.8, { color: M.color, alpha: M.alpha * 0.8, wear: 0 }, [0, 0.7], [0.1, 0.94]);
  }
}

/** Names and weathering of a settlement. */
export function paintCamp(p: Painter, prims: readonly Prim[], job: CampPaint & { posts: SignPost[] }, ground: (x: number, z: number) => number): void {
  const C = PAINT.color, up: V3 = [0, 1, 0], boxes = (model: string): BoxPrim[] => prims.filter((q): q is BoxPrim => q.kind === 'box' && q.model === model), width = (t: string, size: number): number => (p.cell(t).w / p.cell(t).h) * size;
  boxes('habitat').forEach((b, i) => paintModule(p, b, job.modules[i], job, i + 1));
  for (const b of boxes('arch')) {
    const put = on(p, b), [first, second] = job.size.gate, y = b.h * ARCH.y, look: PaintLook = { color: ARCH.ink, alpha: 1, wear: PAINT.wear.sign * 0.8 };
    for (const s of [1, -1]) {
      put(job.gate[0], [0, y + second * 0.62, s * ARCH.off], [s, 0, 0], up, width(job.gate[0], first), first, look);
      put(job.gate[1], [0, y - first * 0.62, s * ARCH.off], [s, 0, 0], up, width(job.gate[1], second), second, { ...look, color: ARCH.accent });
    }
  }
  for (const b of boxes('cistern')) on(p, b)(job.tank, [CISTERN.plate[0], CISTERN.plate[1](b.h, b.d), CISTERN.plate[2](b.d)], [1, 0, 0], up, width(job.tank, job.size.tank), job.size.tank, { color: ARCH.ink, alpha: 1, wear: PAINT.wear.sign * 0.6 });
  for (const post of job.posts) for (const b of signBoards(post, ground)) for (const s of [1, -1]) {
    // The words read the right way from both sides; the point is on the right for one and on the left for the other.
    const right: V3 = [b.dir.x * s, 0, b.dir.z * s], out: V3 = [-right[2], 0, right[0]], d = b.t / 2 + PAINT.lift;
    p.quad(b.text, [b.at[0] + out[0] * d, b.at[1], b.at[2] + out[2] * d], right, up, width(b.text, job.size.post), job.size.post, { color: C.white, alpha: 1, wear: PAINT.wear.sign * 0.5 });
  }
}
