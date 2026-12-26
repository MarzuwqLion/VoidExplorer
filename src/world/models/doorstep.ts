import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import { drape, pillow } from './cloth';
import { pot } from './greens';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

/** What people keep outside their doors. All three stand with their back (-z) to a wall. */
type V3 = [number, number, number];
type Build = (k: Kit, b: ModelBox) => void;
const DARK: Finish = { color: 0x2b3338, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8a9298, surf: 'metal' };
const TEAL: Finish = { color: 0x2a8580, surf: 'paint' };
const RUST: Finish = { color: 0xb8613a, surf: 'paint' };
const CREAM: Finish = { color: 0xe9dfc4, surf: 'fabric' };
const WOOD: Finish = { color: 0xa9845a, surf: 'wood', along: true };
const LAMP: Finish = { color: 0xffc070, surf: 'skin', rough: 0.2, glow: 4 };

/** A striped awning over a bench, with potted plants, boots by the door and a lantern. */
export const porch: Build = (k, { w, h, d }) => {
  const n = 6, back = -d / 2 - 0.12, front = d / 2, r = new Rng(19);
  const roof = (x: number, t: number): V3 => [x, h - 0.5 * t - 0.05 * Math.sin(t * Math.PI), back + (front - back) * t];
  for (let i = 0; i < n; i++) {
    const x0 = (i / n - 0.5) * w, x1 = ((i + 1) / n - 0.5) * w, f: Finish = i % 2 ? CREAM : { ...TEAL, surf: 'fabric' };
    drape(k, f, 1, active.q.id === 'low' ? 3 : 6, (u, v) => roof((x0 + x1) / 2 + (u * (x1 - x0)) / 2, (v + 1) / 2), 0.3);
    // The hem hangs in tongues.
    drape(k, f, 2, 1, (u, v) => [(x0 + x1) / 2 + (u * (x1 - x0)) / 2, h - 0.5 - ((v + 1) / 2) * (u ? 0.12 : 0.18), front + 0.012 * (v + 1)]);
  }
  for (const s of [-1, 1]) k.pipe(STEEL, [[s * (w / 2 - 0.02), 0, front], [s * (w / 2 - 0.02), h - 0.49, front], roof(s * (w / 2 - 0.02), 0)], 0.022, { smooth: false }).cyl(DARK, s * (w / 2 - 0.02), 0.02, front, 0.08, 0.04, { seg: 10 });
  k.pipe(STEEL, [[-w / 2, h - 0.5, front], [w / 2, h - 0.5, front]], 0.02, { smooth: false, sides: 6 });
  // Bench with cushions against the wall.
  for (const z of [-0.12, 0.04, 0.2]) k.box({ ...WOOD, color: shade(WOOD.color, 0.9 + z) }, 0.06, 0.43, back + 0.42 + z, w - 0.5, 0.04, 0.145, 0.008);
  for (const s of [-1, 1]) k.box(DARK, 0.06 + s * (w / 2 - 0.42), 0.21, back + 0.46, 0.06, 0.42, 0.42, 0.01);
  pillow(k, { color: 0xc9673e, surf: 'cloth' }, -0.32, 0.45, back + 0.46, 0.46, 0.1, 0.42);
  pillow(k, { color: 0xe2b45a, surf: 'cloth' }, 0.5, 0.5, back + 0.27, 0.42, 0.13, 0.36, [1.15, 0.2, 0]);
  k.cyl({ color: 0xe8e2d0, surf: 'paint' }, 0.18, 0.495, back + 0.4, 0.038, 0.09, { seg: 10, bevel: 0.006 });
  pot(k, -w / 2 + 0.2, 0, front - 0.22, 0.15, 0xb8613a, 0, r);
  pot(k, w / 2 - 0.2, 0, front - 0.18, 0.17, 0x3d6468, 2, r);
  pot(k, w / 2 - 0.5, 0, front - 0.12, 0.1, 0xe0a040, 1, r);
  // A pair of boots left where they came off.
  for (const [x, a] of [[-0.42, 0.25], [-0.26, 0.05]] as const) k.box({ color: 0x4a3a2c, surf: 'leather' }, x, 0.05, 0.3, 0.095, 0.09, 0.27, 0.03, [0, a, 0]).cyl({ color: 0x4a3a2c, surf: 'leather' }, x - Math.sin(a) * 0.07, 0.17, 0.3 - Math.cos(a) * 0.07, 0.056, 0.24, { seg: 10, top: 0.062 });
  k.pipe(DARK, [[0.4, h - 0.5, front], [0.4, h - 0.66, front]], 0.006, { smooth: false, sides: 4 }).cyl(DARK, 0.4, h - 0.68, front, 0.05, 0.03, { seg: 10 }).cyl(LAMP, 0.4, h - 0.75, front, 0.038, 0.11, { seg: 10, bevel: 0 }).cyl(DARK, 0.4, h - 0.815, front, 0.045, 0.02, { seg: 10, bevel: 0 });
};

/** Sacks on a pallet beside two boxes, and a hand truck leaning on them. */
export const stack: Build = (k, { w, h, d }) => {
  const r = new Rng(23), px = -w * 0.18;
  for (let i = 0; i < 4; i++) k.box({ ...WOOD, along: false }, px + ((i + 0.5) / 4 - 0.5) * 1.1, 0.12, 0, 0.21, 0.035, d * 0.9, 0.006);
  for (const z of [-0.36, 0, 0.36]) k.box(WOOD, px, 0.05, z * d, 1.1, 0.09, 0.09, 0.008);
  for (const [i, [x, y, z]] of [[-0.27, 0, -0.24], [0.27, 0, -0.24], [-0.27, 0, 0.22], [0.27, 0, 0.23], [-0.24, 1, -0.2], [0.25, 1, -0.2], [0, 1, 0.22], [0.02, 2, -0.12]].entries())
    pillow(k, { color: i % 3 === 1 ? 0xb9a47a : 0xd6c79e, surf: 'cloth' }, px + x, 0.14 + y * 0.215, z, 0.58, 0.25, 0.46, [r.range(-0.04, 0.04), r.range(-0.14, 0.14), r.range(-0.04, 0.04)]);
  for (const [x, y, z, s, c, a] of [[w * 0.33, 0, -0.1, 0.52, 0x3d6468, 0.12], [w * 0.32, 0.52, -0.13, 0.42, 0xb8613a, -0.2]] as const) k.box({ color: c, surf: 'paint' }, x, y + s / 2, z, s, s - 0.02, s, 0.025, [0, a, 0]).box({ color: shade(c, 0.6), surf: 'paint' }, x, y + s - 0.05, z, s + 0.03, 0.06, s + 0.03, 0.012, [0, a, 0]).box({ color: 0xe9e2c8, surf: 'paint' }, x + Math.sin(a) * (s / 2 + 0.004), y + s * 0.46, z + Math.cos(a) * (s / 2 + 0.004), s * 0.5, s * 0.26, 0.008, 0, [0, a, 0]);
  // The hand truck: frame, toe plate and wheels.
  const lean = 0.24, at = (x: number, y: number, z: number): V3 => [px + 0.1 + x, y * Math.cos(lean), d / 2 - 0.02 + z - y * Math.sin(lean)];
  for (const s of [-1, 1]) k.pipe(RUST, [at(s * 0.19, 0.03, 0.12), at(s * 0.19, h * 0.86, 0.12), at(s * 0.17, h * 0.97, 0.2)], 0.018, { sides: 6 }).cyl(DARK, px + 0.1 + s * 0.24, 0.11, d / 2 + 0.03, 0.11, 0.06, { rot: [0, 0, Math.PI / 2], seg: 16 }).cyl(STEEL, px + 0.1 + s * 0.275, 0.11, d / 2 + 0.03, 0.05, 0.02, { rot: [0, 0, Math.PI / 2], seg: 10 });
  for (const y of [0.3, 0.62, 0.94]) k.pipe(RUST, [at(-0.19, y, 0.12), at(0.19, y, 0.12)], 0.013, { smooth: false, sides: 5 });
  k.box(STEEL, px + 0.1, 0.03, d / 2 + 0.2, 0.42, 0.016, 0.24, 0);
};

/** A rack of glowing samples in jars, and two gas bottles strapped beside it. */
export const samples: Build = (k, { w, h, d }) => {
  const rw = w * 0.66, rx = -w / 2 + rw / 2 + 0.03, r = new Rng(31), glows = [0x7ff0e0, 0xffc060, 0xff8a70, 0xa8f0a0], D = d * 0.55, z = -d * 0.16;
  for (const x of [-1, 1]) for (const s of [-1, 1]) k.box(STEEL, rx + (x * rw) / 2, h / 2, z + (s * D) / 2, 0.045, h, 0.045, 0.008);
  k.pipe(STEEL, [[rx - rw / 2, 0.3, z - D / 2], [rx + rw / 2, h - 0.2, z - D / 2]], 0.01, { smooth: false, sides: 4 }).pipe(STEEL, [[rx + rw / 2, 0.3, z - D / 2], [rx - rw / 2, h - 0.2, z - D / 2]], 0.01, { smooth: false, sides: 4 });
  for (let j = 0; j < 3; j++) {
    const y = 0.32 + j * 0.45, n = 5;
    k.box({ ...STEEL, surf: 'deck' }, rx, y, z, rw + 0.02, 0.035, D + 0.04, 0.008).box(TEAL, rx, y - 0.005, z + D / 2 + 0.025, rw + 0.05, 0.07, 0.014, 0.004);
    for (let i = 0; i < n; i++) {
      if (r.chance(0.16)) continue;
      const x = rx + ((i + 0.5) / n - 0.5) * (rw - 0.06), hh = r.range(0.17, 0.25), jz = z + r.range(-0.06, 0.08), c = r.pick(glows);
      // Glass with something glowing in its lower part.
      k.cyl({ color: c, surf: 'skin', rough: 0.12, glow: 1.5 }, x, y + 0.02 + hh * 0.32, jz, 0.062, hh * 0.62, { seg: 12, bevel: 0.008 }).cyl({ color: 0xcfe4e4, surf: 'skin', rough: 0.06, metal: 0.25 }, x, y + 0.02 + hh * 0.78, jz, 0.064, hh * 0.34, { seg: 12, bevel: 0 }).cyl(DARK, x, y + 0.03 + hh, jz, 0.068, 0.035, { seg: 12, bevel: 0.006 });
    }
  }
  k.box({ color: 0xe6ebe8, surf: 'paint' }, rx, h + 0.02, z, rw + 0.1, 0.04, D + 0.14, 0.012);
  for (const [i, c] of [0xc08a2c, 0x7a3f5c].entries()) {
    const x = w / 2 - 0.36 + i * 0.27, f: Finish = { color: c, surf: 'paint' }, tall = 1.25, rr = 0.115;
    k.cyl(f, x, tall * 0.44, z + 0.02, rr, tall * 0.88, { seg: 18, bevel: 0.02 }).at(new THREE.SphereGeometry(rr, active.q.id === 'low' ? 10 : 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), f, x, tall * 0.87, z + 0.02).cyl(STEEL, x, tall * 0.98 + 0.03, z + 0.02, 0.03, 0.12, { seg: 10 }).at(new THREE.TorusGeometry(0.05, 0.01, 5, 12).rotateX(Math.PI / 2), RUST, x, tall + 0.08, z + 0.02).box({ color: 0xe9e2c8, surf: 'paint' }, x, tall * 0.6, z + 0.02 + rr, 0.11, 0.15, 0.006, 0);
  }
  k.box(DARK, w / 2 - 0.225, 0.72, z + 0.02 + 0.118, 0.5, 0.035, 0.01, 0).box(DARK, w / 2 - 0.225, 0.72, z - 0.1, 0.52, 0.05, 0.02, 0);
};
