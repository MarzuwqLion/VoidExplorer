import * as THREE from 'three';
import { SNOWCAP as C } from '../data/ambience';
import { active } from '../core/quality';
import { valueNoise } from '../core/rng';
import type { BoxPrim, Prim } from './level';
import { hallBays } from './models/hall';
import { snowRoofs, type Overhead } from './snow';

/** A flat top that snow settles on: its middle, size along and across, and how far it drops toward its front. */
export interface Pad {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  thick: number;
  fall?: number;
  /** Which long side has been swept, 1 or -1: the snow ends there in a ragged edge. */
  swept?: number;
}

/** Where snow can lie on each model: middle (as shares of its size), length and breadth. */
const TOPS: Record<string, (b: BoxPrim) => { x?: number; y?: number; z?: number; w: number; d: number; thick?: number; swept?: number }[]> = {
  container: (b) => [{ w: b.w - 0.06, d: b.d - 0.06 }],
  crate: (b) => [{ w: b.w - 0.08, d: b.d - 0.08 }],
  barrier: (b) => [{ w: b.w - 0.1, d: b.d * 0.4 }],
  wall: (b) => [b.d > b.w ? { w: b.d, d: b.w + 0.1 } : { w: b.w, d: b.d + 0.1 }],
  frame: (b) => [{ w: b.w, d: b.d }],
  roof: (b) => [{ w: b.w, d: b.d }],
  sandbags: (b) => [{ w: b.w - 0.3, d: b.d * 0.5 }],
  conveyor: (b) => [{ y: 0.96, w: b.w - 0.1, d: b.d - 0.45, thick: C.dusting }],
  // Swept to both sides of a walkway.
  deck: (b) => [-1, 1].map((s) => ({ z: (s * (0.5 - C.swept / 2 / b.d)), w: b.w - 0.1, d: C.swept, thick: C.dusting, swept: -s })),
  // On the load only: the rest of a wreck has none, or its own.
  rover: (b) => [{ x: -0.295, y: 0.935, w: b.w * 0.2, d: b.d * 0.4 }],
};

/** Every top of the level that lies in the open. covered tells whether something solid stands right over a point. */
export function snowPads(prims: readonly Prim[], ground: (x: number, z: number) => number, covered: (x: number, y: number, z: number) => boolean): Pad[] {
  const out: Pad[] = [], roofs = snowRoofs(prims);
  // Looked up from the top of the box people bump into: from any lower, that box itself would seem to be a roof.
  const lay = (p: Pad, top = p.y): void => {
    if (!covered(p.x, top, p.z) && !roofs.some((r) => over(r, p.x, p.y, p.z))) out.push(p);
  };
  for (const b of prims) {
    if (b.kind !== 'box' || b.id || !b.model) continue;
    if (b.model === 'housing') for (const { canopy: c, out: o } of hallBays(b)) if (c) lay({ x: c.at[0], y: c.at[1], z: c.at[2], w: c.w, d: c.d, rotY: Math.atan2(o.x, o.z), fall: c.fall, thick: C.thick });
    const base = b.y ?? ground(b.x, b.z), a = b.rotY ?? 0, c = Math.cos(a), s = Math.sin(a);
    for (const t of TOPS[b.model]?.(b) ?? []) {
      const x = (t.x ?? 0) * b.w, z = (t.z ?? 0) * b.d, turn = b.model === 'wall' && b.d > b.w;
      lay({ x: b.x + x * c + z * s, y: base + b.h * (t.y ?? 1), z: b.z - x * s + z * c, w: t.w, d: t.d, rotY: a + (turn ? Math.PI / 2 : 0), thick: t.thick ?? C.thick * Math.min(1, C.narrow + t.d / C.broad), swept: t.swept }, base + b.h);
    }
  }
  return out;
}
/** Whether a roof hangs over a point. */
function over(r: Overhead, x: number, y: number, z: number): boolean {
  const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rotY), s = Math.sin(r.rotY);
  return r.y >= y - 0.05 && Math.abs(dx * c - dz * s) < r.hw && Math.abs(dx * s + dz * c) < r.hd;
}

/** Lines across a side: close together at the rim, where the snow rounds off, and further apart between. */
function lines(size: number, step: number, rim: readonly number[]): number[] {
  const half = size / 2, near = rim.filter((r) => r < half * 0.75), from = half - (near[near.length - 1] ?? 0), n = Math.max(1, Math.round((from * 2) / step)), out: number[] = [];
  for (const r of near) out.push(-half + r);
  for (let i = 1; i < n; i++) out.push(-from + (i / n) * from * 2);
  for (const r of [...near].reverse()) out.push(half - r);
  return out;
}

/** Snow on one top: rounded and slightly drooping at the rim, thin on the side the wind comes from, with places blown bare. */
export function padGeometry(p: Pad, roofs: readonly Overhead[] = []): THREE.BufferGeometry {
  const low = active.q.id === 'low', step = C.step[low ? 0 : 1] * Math.max(1, Math.min(p.w, p.d) / C.wide), rim = low ? [-0.03, 0.16] : [-0.035, 0.05, 0.2], us = lines(p.w, step, rim), vs = lines(p.d, step, rim), n = us.length, m = vs.length;
  const c = Math.cos(p.rotY), s = Math.sin(p.rotY), pos = new Float32Array(n * m * 3), col = new Float32Array(n * m * 4), idx: number[] = [];
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      // Swept snow reaches a different way in at every step.
      const u = us[i], side = p.swept ?? 0, bank = 1 - C.ragged * valueNoise((p.x + u) * 0.9, p.z + u * 0.31, 63), v = side ? side * ((p.d / 2 + side * vs[j]) * bank - p.d / 2) : vs[j];
      const x = p.x + u * c + v * s, z = p.z - u * s + v * c, k = j * n + i;
      const inside = Math.min(p.w / 2 - Math.abs(u), p.d / 2 - Math.abs(vs[j])), wide = valueNoise(x * 0.55 + 7, z * 0.55, 61), fine = valueNoise(x * 1.9, z * 1.9 + 3, 62);
      // How far toward the sheltered side: the wind blows along x.
      const lee = Math.min(1, Math.max(0, 0.5 + (x - p.x) / (Math.abs(p.w * c) + Math.abs(p.d * s) + 0.01)));
      const swell = Math.pow(Math.min(1, Math.max(0, inside / Math.min(C.round, p.d * 0.45))), 0.36), depth = p.thick * (0.35 + 0.8 * wide + 0.35 * fine) * (0.6 + 0.65 * lee);
      const hidden = roofs.some((r) => over(r, x, p.y + 0.1, z));
      pos.set([x, p.y - (p.fall ?? 0) * (v / p.d) + (inside < 0 ? -C.droop * (0.4 + fine) : 0.004 + depth * swell), z], k * 3);
      const lies = Math.min(1, Math.max(0, (wide * 0.7 + fine * 0.3 + lee * C.shelter - C.bare) / C.fade));
      col.set([1, 1, 1, hidden ? 0 : lies * (inside > 0.02 ? 1 : side * vs[j] > 0 ? C.trodden : C.edge)], k * 4);
    }
  for (let j = 0; j + 1 < m; j++)
    for (let i = 0; i + 1 < n; i++) {
      const a = j * n + i;
      if (col[a * 4 + 3] + col[a * 4 + 7] + col[(a + n) * 4 + 3] + col[(a + n) * 4 + 7] > 0) idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
