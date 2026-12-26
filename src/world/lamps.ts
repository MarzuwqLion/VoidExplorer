import { LAMP_MAP as L } from '../data/lamps';
import type { XZ } from '../data/layouts';
import { showLamps, type LampField } from './lampLight';
import type { Prim } from './level';
import { hallBays } from './models/hall';
import { wallFaces } from './paintwork';
import { snowRoofs, type Overhead } from './snow';

type Ground = (x: number, z: number) => number;
export interface SiteLamp {
  x: number;
  y: number;
  z: number;
  power: number;
  reach: number;
  /** Cosines, measured from straight down, at which its beam has ended and at which it is full. */
  beam: readonly [number, number];
  /** Hung from a wall: the way out of the wall, and how far from it the lamp is. Nothing behind the wall is lit. */
  wall?: XZ & { off: number };
}

/** Every lamp of a site: floodlights on masts, lamps hung on walls and over doors, and those named by the layout. */
export function siteLamps(prims: readonly Prim[], indoor: readonly { x: number; y: number; z: number; intensity: number; range: number }[], ground: Ground): SiteLamp[] {
  const out: SiteLamp[] = [];
  const hang = (at: readonly [number, number, number], way: XZ, off: number, k: { power: number; reach: number }, beam: SiteLamp['beam']): void => void out.push({ x: at[0], y: at[1], z: at[2], power: k.power, reach: k.reach, beam, wall: { ...way, off } });
  for (const p of prims) {
    if (p.kind === 'cyl' && p.model === 'flood') out.push({ x: p.x, y: (p.y ?? ground(p.x, p.z)) + p.h - L.flood.drop, z: p.z, power: L.flood.power, reach: L.flood.reach, beam: L.flood.beam });
    if (p.kind === 'cyl' && p.model === 'wand') out.push({ x: p.x, y: (p.y ?? ground(p.x, p.z)) + p.h * L.wand.at, z: p.z, power: L.wand.power, reach: L.wand.reach, beam: L.wand.beam });
    if (p.kind === 'box' && p.model === 'housing') for (const b of hallBays(p)) if (b.lamp) hang(b.lamp, b.out, b.hung, b.kind === 'shutter' ? L.door.shutter : L.door.door, L.door.beam);
  }
  for (const f of wallFaces(prims))
    f.fit.forEach((what, i) => {
      const x = -f.w / 2 + (i + 0.5) * f.step, o = f.t + L.wall.out;
      if (what === 'lamp') hang([f.o[0] + f.right.x * x + f.out.x * o, f.o[1] + f.h * 0.66 - 0.1, f.o[2] + f.right.z * x + f.out.z * o], f.out, L.wall.out, L.wall, L.wall.beam);
    });
  for (const l of indoor) out.push({ x: l.x, y: l.y, z: l.z, power: l.intensity * L.indoor.gain, reach: l.range, beam: L.indoor.beam });
  return out;
}

/** What light meets on its way: the height of whatever stands on each square, and roofs hanging over it. */
export interface Site {
  ground: Ground;
  prims: readonly Prim[];
  /** The square of ground it stands on, in x and z alike. */
  min: number;
  max: number;
}
interface Grid { x0: number; z0: number; w: number; h: number; cell: number }

/** Heights of solid pieces, or of the ground where there are none. Doors that open and thin posts are left out. */
function siteTops(g: Grid, { ground, prims }: Site): Float32Array {
  const tops = new Float32Array(g.w * g.h);
  for (let j = 0, k = 0; j < g.h; j++) for (let i = 0; i < g.w; i++, k++) tops[k] = ground(g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell);
  const stamp = (x: number, z: number, r: number, rot: number, top: (lx: number, lz: number) => number): void => {
    const c = Math.cos(rot), s = Math.sin(rot), at = (v: number, o: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - o) / g.cell)));
    for (let j = at(z - r, g.z0, g.h), j1 = at(z + r, g.z0, g.h); j <= j1; j++)
      for (let i = at(x - r, g.x0, g.w), i1 = at(x + r, g.x0, g.w); i <= i1; i++) {
        const dx = g.x0 + (i + 0.5) * g.cell - x, dz = g.z0 + (j + 0.5) * g.cell - z, t = top(dx * c - dz * s, dx * s + dz * c), k = j * g.w + i;
        if (t > tops[k]) tops[k] = t;
      }
  };
  for (const p of prims) {
    if (p.solid === false || p.id || p.kind === 'tree') continue;
    if (p.kind === 'ramp') {
      const dx = p.x1 - p.x0, dz = p.z1 - p.z0, len = Math.hypot(dx, dz);
      stamp((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, (len + p.width) / 2, Math.atan2(dx, dz), (lx, lz) => (Math.abs(lx) < p.width / 2 && Math.abs(lz) < len / 2 ? p.y0 + (p.y1 - p.y0) * (lz / len + 0.5) : -Infinity));
      continue;
    }
    const y = p.y ?? ground(p.x, p.z);
    if (p.kind === 'box') stamp(p.x, p.z, Math.hypot(p.w, p.d) / 2, p.rotY ?? 0, (lx, lz) => (Math.abs(lx) <= p.w / 2 && Math.abs(lz) <= p.d / 2 ? y + p.h : -Infinity));
    else if (p.kind === 'rock') stamp(p.x, p.z, Math.max(p.w, p.d) / 2, p.rotY ?? 0, (lx, lz) => y + p.h * (1 - (2 * lx / p.w) ** 2 - (2 * lz / p.d) ** 2));
    else if (p.r > L.post) stamp(p.x, p.z, p.r, 0, (lx, lz) => (Math.hypot(lx, lz) <= p.r ? y + p.h : -Infinity));
  }
  return tops;
}

/** Whether a line passes through a roof that is only there to be seen, and so has no height of its own on the grid. */
function throughRoof(r: Overhead, ax: number, ay: number, az: number, b: { x: number; y: number; z: number }): boolean {
  if ((ay - r.y) * (b.y - r.y) >= 0) return false;
  const t = (ay - r.y) / (ay - b.y), x = ax + (b.x - ax) * t - r.x, z = az + (b.z - az) * t - r.z, c = Math.cos(r.rotY), s = Math.sin(r.rotY);
  return Math.abs(x * c - z * s) < r.hw && Math.abs(x * s + z * c) < r.hd;
}

const ss = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** One stand-in lamp for every square, giving the light that all lamps together give there. */
export function bakeLamps(lamps: readonly SiteLamp[], site: Site): LampField {
  const cell = L.cell, from = (k: 'x' | 'z'): number => Math.max(site.min, (Math.floor(Math.min(...lamps.map((l) => l[k] - l.reach)) / cell) - 1) * cell), x0 = from('x'), z0 = from('z');
  const size = (k: 'x' | 'z', a: number): number => Math.floor((Math.min(site.max, Math.max(...lamps.map((l) => l[k] + l.reach)) + cell) - a) / cell), w = size('x', x0), h = size('z', z0);
  const tops = siteTops({ x0, z0, w, h, cell }, site), roofs = snowRoofs(site.prims), sum = new Float32Array(w * h * 4);
  for (const l of lamps) {
    const at = (v: number, o: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - o) / cell))), i1 = at(l.x + l.reach, x0, w), j1 = at(l.z + l.reach, z0, h);
    const over = roofs.filter((r) => Math.hypot(r.x - l.x, r.z - l.z) < Math.hypot(r.hw, r.hd) + l.reach);
    for (let j = at(l.z - l.reach, z0, h); j <= j1; j++)
      for (let i = at(l.x - l.reach, x0, w); i <= i1; i++) {
        const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, dx = l.x - x, dz = l.z - z, flat = Math.sqrt(dx * dx + dz * dz), k = j * w + i, y = tops[k] + L.at, dy = l.y - y;
        if (flat > l.reach || dy <= 0 || (l.wall && dx * l.wall.x + dz * l.wall.z > l.wall.off)) continue;
        const d2 = flat * flat + dy * dy, edge = 1 - (flat / l.reach) ** 4, e = (l.power / Math.max(d2, 0.3)) * ss(l.beam[0], l.beam[1], dy / Math.sqrt(d2)) * edge * edge;
        if (e < L.least) continue;
        // Walk towards the lamp, and stop short of whatever holds it.
        const far = l.wall ? flat - L.held : flat, n = Math.floor(far / cell), a = dx / flat, b = dz / flat, c = (dy / flat) * cell;
        let free = true;
        for (let s = 1, u = i + 0.5 + a, v = j + 0.5 + b, up = y + c; free && s <= n; s++, u += a, v += b, up += c) free = tops[(v | 0) * w + (u | 0)] < up;
        if (!free || over.some((r) => throughRoof(r, x, y, z, l))) continue;
        sum[k * 4] += e;
        sum[k * 4 + 1] += dx * e;
        sum[k * 4 + 2] += dz * e;
        sum[k * 4 + 3] += l.y * e;
      }
  }
  return { data: settle(sum, tops, w, h), w, h, x0, z0, cell };
}

/** Turns gathered light into stand-in lamps: softens the rims of shadows, and keeps light from leaking round walls. */
function settle(sum: Float32Array, tops: Float32Array, w: number, h: number): Float32Array {
  const cell = L.cell, data = new Float32Array(sum.length);
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      // The edge of a wall or container takes the light at its darker foot. Elsewhere squares are blended with those beside them at the same height.
      const k = j * w + i, t = tops[k];
      if (!(sum[k * 4] || sum[k * 4 - 4] || sum[k * 4 + 4] || sum[(k - w) * 4] || sum[(k + w) * 4])) continue;
      let low = -1, e = 0, ox = 0, oz = 0, ly = 0, foot = 0, all = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const o = k + b * w + a, q = o * 4;
          if (tops[o] < t - L.edge) {
            if (low < 0 || sum[q] < sum[low]) [low, ox, oz, foot] = [q, a * cell, b * cell, tops[o]];
          } else if (low < 0 && tops[o] < t + L.edge) {
            const f = (a ? 1 : 2) * (b ? 1 : 2);
            all += f;
            e += sum[q] * f;
            ox += (sum[q + 1] + a * cell * sum[q]) * f;
            oz += (sum[q + 2] + b * cell * sum[q]) * f;
            ly += sum[q + 3] * f;
          }
        }
      if (low >= 0) {
        e = sum[low];
        if (e < L.least) continue;
        [ox, oz, ly] = [ox + sum[low + 1] / e, oz + sum[low + 2] / e, sum[low + 3] / e];
      } else {
        if (e < L.least * all) continue;
        [ox, oz, ly, e, foot] = [ox / e, oz / e, ly / e, e / all, t];
      }
      // Light falls off from the stand-in lamp as it would from a real one, so what is kept is its strength.
      const up = ly - foot - L.at, power = e * (ox * ox + oz * oz + up * up);
      data[k * 4] = power;
      data[k * 4 + 1] = ox * power;
      data[k * 4 + 2] = oz * power;
      data[k * 4 + 3] = ly * power;
    }
  return data;
}

/** Lights a site: gathers what its lamps give, held back by walls and roofs, and hands it to the materials. */
export function lightSite(site: Site, indoor: Parameters<typeof siteLamps>[1]): void {
  showLamps(bakeLamps(siteLamps(site.prims, indoor, site.ground), site));
}
