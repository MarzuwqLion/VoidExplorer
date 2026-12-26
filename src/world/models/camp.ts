import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng, valueNoise } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import { crops } from './greens';
import type { ModelBox } from './outpost';
import { porch, samples, stack } from './doorstep';
import { shade } from './shapes';
import { drape } from './cloth';

type V3 = [number, number, number];
type Build = (k: Kit, b: ModelBox) => void;
const HULL: Finish = { color: 0xe2e4de, surf: 'paint', rough: 0.5, metal: 0.1 };
const DARK: Finish = { color: 0x2b3338, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8a9298, surf: 'metal' };
const TEAL: Finish = { color: 0x2a8580, surf: 'paint' };
const AMBER: Finish = { color: 0xe0a040, surf: 'paint' };
const RUST: Finish = { color: 0xb8613a, surf: 'paint' };
const CREAM: Finish = { color: 0xe6dcc0, surf: 'paint' };
const RUBBER: Finish = { color: 0x17191b, surf: 'leather', rough: 0.85 };
const CONC: Finish = { color: 0x8d918c, surf: 'concrete' };
const WOOD: Finish = { color: 0xa9845a, surf: 'wood', along: true };
const ROPE: Finish = { color: 0xcabf9c, surf: 'cloth' };
const CANVAS: Finish = { color: 0xe3d3a8, surf: 'fabric' };
const CYAN: Finish = { color: 0x7ff0e0, surf: 'skin', rough: 0.2, glow: 2.6 };
const LAMP: Finish = { color: 0xffc070, surf: 'skin', rough: 0.2, glow: 4 };
const low = (): boolean => active.q.id === 'low';
const frame = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

/** Solar panel on a post, tipped toward +z. */
const solar: Build = (k, { w, h, d }) => {
  k.box(CONC, 0, 0.12, 0, 0.95, 0.24, 0.95, 0.04).cyl(STEEL, 0, h * 0.36, 0, 0.065, h * 0.68, { seg: 12 }).box(DARK, 0, h * 0.66, 0, 0.3, 0.2, 0.24, 0.03);
  k.box(HULL, 0.2, h * 0.32, 0.02, 0.2, 0.32, 0.16, 0.025).box({ ...CYAN, glow: 1.8 }, 0.2, h * 0.38, 0.103, 0.08, 0.025, 0.006, 0).pipe(RUBBER, [[0.2, h * 0.25, 0.02], [0.24, 0.3, 0.06], [0.42, 0.14, 0.24], [0.55, 0.05, 0.5]], 0.018, { sides: 5 });
  k.within(frame(0, h * 0.74, 0, 0.72), () => {
    const D = d * 1.16, cols = 4, rows = 2, cw = (w - 0.1) / cols, cd = (D - 0.1) / rows;
    k.box({ color: 0x0b1626, surf: 'skin', rough: 0.12, metal: 0.55 }, 0, 0.02, 0, w - 0.04, 0.03, D - 0.04, 0);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.box({ color: (i + j) % 2 ? 0x1a3a66 : 0x16325c, surf: 'skin', rough: 0.1, metal: 0.6 }, (i + 0.5) * cw - w / 2 + 0.05, 0.039, (j + 0.5) * cd - D / 2 + 0.05, cw - 0.045, 0.012, cd - 0.045, 0);
    for (const s of [-1, 1]) k.box(HULL, 0, 0.02, s * (D / 2), w + 0.05, 0.07, 0.05, 0.012).box(HULL, s * (w / 2), 0.02, 0, 0.05, 0.07, D, 0.012).box(STEEL, s * w * 0.24, -0.05, 0, 0.06, 0.07, D * 0.9, 0.012);
    k.box(STEEL, 0, -0.1, 0, w * 0.62, 0.06, 0.08, 0.012);
  });
  for (const s of [-1, 1]) k.pipe(STEEL, [[s * 0.05, h * 0.42, 0], [s * w * 0.24, h * 0.74 - 0.34, 0.38]], 0.02, { smooth: false, sides: 5 });
};

/** Battery store: twin doors with louvres, status lights and cables plugged in at the side. */
const power: Build = (k, { w, h, d }) => {
  k.box(CONC, 0, 0.07, 0, w, 0.14, d, 0.03).box({ ...HULL, surf: 'panel' }, 0, h / 2 + 0.05, -0.02, w - 0.12, h - 0.22, d - 0.16, 0.05).box(TEAL, 0, h - 0.05, -0.02, w - 0.04, 0.1, d - 0.08, 0.035);
  for (const s of [-1, 1]) {
    k.box(HULL, s * w * 0.225, h * 0.52, d / 2 - 0.1, w * 0.41, h * 0.68, 0.04, 0.015).vent(DARK, s * w * 0.225, h * 0.36, d / 2 - 0.085, w * 0.3, h * 0.24, 0, 4);
    k.box(DARK, s * 0.09, h * 0.56, d / 2 - 0.07, 0.03, 0.2, 0.03, 0.008).box(AMBER, s * w * 0.225, h * 0.24 - 0.04, d / 2 - 0.076, w * 0.36, 0.05, 0.01, 0);
    for (let i = 0; i < 4; i++) k.box(i < 3 ? CYAN : { ...CYAN, color: 0xffb040 }, s * w * 0.225 - 0.12 + i * 0.08, h * 0.72, d / 2 - 0.077, 0.05, 0.022, 0.01, 0);
    k.pipe(STEEL, [[s * w * 0.34, h - 0.02, -0.14], [s * w * 0.34, h + 0.07, -0.14], [s * w * 0.34, h + 0.07, 0.14], [s * w * 0.34, h - 0.02, 0.14]], 0.016, { sides: 5 });
  }
  for (const [y, z] of [[0.42, -0.16], [0.42, 0.1], [0.68, -0.16], [0.68, 0.1]]) k.cyl(DARK, w / 2 - 0.05, y, z, 0.055, 0.06, { rot: [0, 0, Math.PI / 2], seg: 10 });
  for (const [y, z, x] of [[0.42, 0.1, 0.32], [0.68, -0.16, 0.42]]) k.pipe(RUBBER, [[w / 2 - 0.03, y, z], [w / 2 + 0.1, y - 0.03, z], [w / 2 + 0.16, 0.16, z + 0.05], [w / 2 + x, 0.03, z + 0.2]], 0.022, { sides: 6 });
};

/** Where the plate on a tank is: x, then height and depth for a tank this tall and deep. */
export const CISTERN = { plate: [-0.02, (h: number, d: number): number => h - d * 0.44 - 0.08, (d: number): number => d * 0.44 + 0.045] } as const;
/** Water tank on saddles, with a hatch, gauge, name plate and a valve that feeds the beds. */
const cistern: Build = (k, { w, h, d }) => {
  const r = d * 0.44, y = h - r - 0.08, L = w / 2 - 0.04, side = [[0.001, -L], [r * 0.5, -L + 0.03], [r * 0.82, -L + 0.11], [r * 0.96, -L + 0.2], [r, -L + 0.3], [r, L - 0.3], [r * 0.96, L - 0.2], [r * 0.82, L - 0.11], [r * 0.5, L - 0.03], [0.001, L]];
  k.at(new THREE.LatheGeometry(side.map(([a, b]) => new THREE.Vector2(a, b)), low() ? 16 : 30).rotateZ(-Math.PI / 2), HULL, 0, y, 0);
  for (const x of [-0.62, 0.62]) {
    k.cyl(TEAL, x, y, 0, r + 0.012, 0.09, { rot: [0, 0, Math.PI / 2], seg: 30, bevel: 0 }).box({ ...DARK, surf: 'panel' }, x, 0.26, 0, 0.16, 0.44, d * 0.72, 0.02).box(CONC, x, 0.05, 0, 0.36, 0.1, d * 0.92, 0.02);
    for (const s of [-1, 1]) k.box(DARK, x, 0.42, s * d * 0.3, 0.14, 0.42, 0.1, 0.02, [s * 0.5, 0, 0]);
  }
  k.cyl(HULL, 0, y + r, 0, 0.2, 0.12, { seg: 16 }).cyl(TEAL, 0, y + r + 0.08, 0, 0.225, 0.05, { seg: 16 }).box(DARK, 0, y + r + 0.12, 0, 0.26, 0.025, 0.04, 0.006);
  // Plate for the name, then a level gauge beside it.
  k.box(CREAM, -0.02, y, r + 0.03, 0.92, 0.32, 0.03, 0.01);
  for (const x of [-0.36, 0.32]) k.box(DARK, x, y, r, 0.05, 0.2, 0.06, 0.006);
  k.cyl(DARK, 1.02, y + 0.12, r * 0.97, 0.085, 0.07, { rot: [Math.PI / 2, 0, 0], seg: 14 }).cyl({ color: 0xf0ead8, surf: 'paint' }, 1.02, y + 0.12, r * 0.97 + 0.036, 0.068, 0.01, { rot: [Math.PI / 2, 0, 0], seg: 14, bevel: 0 }).box(RUST, 1.035, y + 0.135, r * 0.97 + 0.044, 0.012, 0.06, 0.004, 0, [0, 0, -0.7]);
  k.pipe(STEEL, [[L - 0.3, y - r + 0.04, 0], [L - 0.3, 0.42, 0], [L - 0.3, 0.32, 0.16], [L - 0.3, 0.32, 0.62]], 0.035, { sides: 7 }).cyl(DARK, L - 0.3, 0.32, 0.42, 0.06, 0.12, { rot: [Math.PI / 2, 0, 0], seg: 10 }).pipe(STEEL, [[L - 0.3, 0.32, 0.42], [L - 0.3, 0.5, 0.42]], 0.014, { smooth: false, sides: 5 }).at(new THREE.TorusGeometry(0.075, 0.014, 5, 14).rotateX(Math.PI / 2), RUST, L - 0.3, 0.5, 0.42);
  k.pipe({ color: 0x3f7f8c, surf: 'leather' }, [[L - 0.3, 0.32, 0.62], [L - 0.28, 0.12, 0.78], [L + 0.1, 0.04, 0.9], [L + 0.7, 0.04, 0.66], [L + 1.3, 0.05, 0.86]], 0.024, { sides: 6 });
  for (const z of [-0.17, 0.17]) k.pipe(STEEL, [[-L - 0.05, 0.05, z], [-L - 0.05, y + 0.42, z], [-L + 0.22, y + r + 0.02, z]], 0.018, { sides: 5 });
  for (let i = 0; i < 5; i++) k.pipe(STEEL, [[-L - 0.05, 0.28 + i * 0.27, -0.17], [-L - 0.05, 0.28 + i * 0.27, 0.17]], 0.013, { smooth: false, sides: 5 });
};

/** Hoop house over a bed: bent ribs, a shade cloth over the crown and its sides rolled up. */
const hoop: Build = (k, { w, h, d }) => {
  const rib = (x: number, a: number, r = 0): V3 => [x, Math.sin(a) ** 0.85 * (h + r), Math.cos(a) * (d / 2 + r)], n = 5;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * (w - 0.1);
    k.pipe({ color: 0xc9d0cc, surf: 'metal' }, Array.from({ length: 11 }, (_, j) => rib(x, 0.001 + (j / 10) * (Math.PI - 0.002))), 0.022, { sides: 6 });
  }
  for (const a of [0.55, Math.PI / 2, Math.PI - 0.55]) k.pipe({ color: 0xc9d0cc, surf: 'metal' }, [rib(-w / 2, a, -0.03), rib(w / 2, a, -0.03)], 0.016, { smooth: false, sides: 5 });
  const cloth: Finish = { color: 0xdfe8cf, surf: 'fabric', glow: 0.12 }, from = 0.92;
  // It hangs a little between the ribs.
  drape(k, cloth, low() ? 8 : 16, low() ? 5 : 10, (u, v) => rib((u * (w + 0.16)) / 2, Math.PI / 2 + v * (Math.PI / 2 - from), 0.03 - 0.035 * Math.abs(Math.sin(((u + 1) / 2) * (n - 1) * Math.PI))), 0.3);
  for (const a of [from, Math.PI - from]) {
    const [, y, z] = rib(0, a, 0.05);
    k.cyl({ ...cloth, glow: 0 }, 0, y, z, 0.065, w + 0.18, { rot: [0, 0, Math.PI / 2], seg: 10, bevel: 0 });
    for (const x of [-0.36, 0, 0.36]) k.cyl(ROPE, x * w, y, z, 0.071, 0.03, { rot: [0, 0, Math.PI / 2], seg: 10, bevel: 0 });
  }
};

/** Canvas sail over a work place: two corners high and two low, held out by ropes, with a lamp in the middle. */
const shelter: Build = (k, { w, h, d }) => {
  const mid = h - 0.38, top = (u: number, v: number): V3 => [u * (1 - 0.13 * (1 - v * v)) * (w / 2), mid + 0.36 * u * v - 0.12 * (1 - u * u) * (1 - v * v) + (valueNoise(u * 3 + 6, v * 3 + 2, 71) - 0.5) * 0.03, v * (1 - 0.13 * (1 - u * u)) * (d / 2)], n = low() ? 8 : 16;
  drape(k, CANVAS, n, n, top, 0.34);
  for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) k.pipe(TEAL, Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 2 - 1; return top(a || t, b || t); }), 0.02, { sides: 5 });
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const [x, y, z] = top(u, v), px = x + u * 0.1, pz = z + v * 0.1;
    k.pipe(STEEL, [[px, 0, pz], [px, y + 0.08, pz]], 0.032, { smooth: false }).cyl(DARK, px, 0.03, pz, 0.12, 0.06, { seg: 10 }).cyl(AMBER, px, y + 0.1, pz, 0.045, 0.06, { seg: 8, bevel: 0 });
    k.pipe(ROPE, [[px, y + 0.03, pz], [px + u * 0.95, 0.04, pz + v * 0.75]], 0.009, { smooth: false, sides: 4 }).box(DARK, px + u * 0.97, 0.06, pz + v * 0.77, 0.03, 0.2, 0.03, 0.004, [v * 0.4, 0, -u * 0.4]);
  }
  k.pipe(RUBBER, [[0, mid - 0.1, 0], [0, mid - 0.42, 0]], 0.008, { smooth: false, sides: 4 }).cyl(TEAL, 0, mid - 0.45, 0, 0.17, 0.13, { top: 0.05, seg: 14 }).ball(LAMP, 0, mid - 0.52, 0, 0.055);
};

/** Folding table with stools drawn up to it, mugs, a map and a lantern. The box takes in the stools. */
const table: Build = (k, { w, h, d }) => {
  const W = w * 0.9, D = d * 0.42;
  for (let i = 0; i < 5; i++) k.box(WOOD, 0, h - 0.02, ((i + 0.5) / 5 - 0.5) * D, W, 0.035, D / 5 - 0.012, 0.008);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) k.pipe(STEEL, [[s * W * 0.4, h - 0.05, e * D * 0.38], [s * W * 0.4, 0.01, -e * D * 0.42]], 0.016, { smooth: false, sides: 5 });
    k.pipe(STEEL, [[s * W * 0.4, h - 0.06, -D * 0.4], [s * W * 0.4, h - 0.06, D * 0.4]], 0.014, { smooth: false, sides: 5 });
  }
  k.box({ color: 0xe9e2c8, surf: 'cloth' }, -0.18, h + 0.003, 0.02, 0.62, 0.004, 0.46, 0, [0, 0.16, 0]).box(DARK, 0.3, h + 0.012, 0.14, 0.24, 0.016, 0.17, 0.005, [0, -0.3, 0]).box({ ...CYAN, glow: 1.5 }, 0.3, h + 0.021, 0.14, 0.21, 0.003, 0.14, 0, [0, -0.3, 0]);
  for (const [x, z, f] of [[-0.62, -0.24, RUST], [0.12, 0.31, TEAL], [0.05, -0.3, CREAM]] as const) k.cyl(f, x, h + 0.045, z, 0.038, 0.085, { seg: 12, bevel: 0.006 }).at(new THREE.TorusGeometry(0.024, 0.007, 4, 10), f, x + 0.042, h + 0.045, z);
  k.cyl(DARK, 0.62, h + 0.02, -0.2, 0.075, 0.04, { seg: 12 }).cyl(LAMP, 0.62, h + 0.11, -0.2, 0.05, 0.14, { seg: 12, bevel: 0 }).cyl(DARK, 0.62, h + 0.195, -0.2, 0.07, 0.035, { seg: 12 }).pipe(STEEL, [[0.56, h + 0.2, -0.2], [0.58, h + 0.29, -0.2], [0.66, h + 0.29, -0.2], [0.68, h + 0.2, -0.2]], 0.006, { sides: 4 });
  for (const [x, s, a, f] of [[-0.42, 1, 0.2, TEAL], [0.46, 1, -0.35, RUST], [0.1, -1, 0.1, AMBER]] as const) k.within(frame(x, 0, s * (d / 2 - 0.22), 0, a), () => {
    k.box({ ...f, surf: 'cloth' }, 0, 0.43, 0, 0.38, 0.035, 0.34, 0.014);
    for (const u of [-1, 1]) for (const e of [-1, 1]) k.pipe(STEEL, [[u * 0.17, 0.42, e * 0.15], [u * 0.17, 0.01, -e * 0.17]], 0.012, { smooth: false, sides: 5 });
  });
};

/** Three drums on a pallet. */
const drums: Build = (k, { w, h, d, color }) => {
  for (let i = 0; i < 5; i++) k.box(WOOD, ((i + 0.5) / 5 - 0.5) * w, 0.12, 0, w / 5 - 0.05, 0.035, d, 0.006);
  for (const z of [-0.4, 0, 0.4]) k.box(WOOD, 0, 0.05, z * d, w, 0.09, 0.1, 0.008);
  const H = h - 0.16, r = 0.3, kinds: Finish[] = [TEAL, { color: color || AMBER.color, surf: 'paint' }, HULL];
  for (const [i, [x, z]] of [[-0.36, -0.28], [0.34, -0.3], [-0.02, 0.33]].entries()) {
    const f = kinds[i % 3], y = 0.14 + H / 2;
    k.cyl(f, x, y, z, r, H, { seg: 24, bevel: 0.015 });
    for (const t of [-0.17, 0.17]) k.at(new THREE.TorusGeometry(r, 0.014, 4, low() ? 12 : 24).rotateX(Math.PI / 2), f, x, y + t * H, z);
    k.cyl({ ...f, color: shade(f.color, 0.72) }, x, y + H / 2 + 0.002, z, r * 0.9, 0.012, { seg: 20, bevel: 0 }).cyl(STEEL, x + 0.14, y + H / 2 + 0.015, z + 0.08, 0.035, 0.03, { seg: 8, bevel: 0 });
  }
  k.pipe(RUBBER, [[-0.62, 0.62, -0.3], [-0.34, 0.64, -0.6], [0.36, 0.64, -0.62], [0.66, 0.62, -0.3], [0.3, 0.6, 0.42], [-0.02, 0.6, 0.65], [-0.34, 0.6, 0.42], [-0.62, 0.62, -0.3]], 0.012, { sides: 4 });
};

/** Slatted boards to walk on, along z. */
export const boards: Build = (k, { w, h, d, color }) => {
  const r = new Rng(41), n = 8;
  for (const s of [-1, 1]) k.box({ ...WOOD, along: false, color: shade(color, 0.7) }, s * w * 0.36, h * 0.3, 0, 0.09, h * 0.7, d, 0);
  for (let i = 0; i < n; i++) k.box({ ...WOOD, color: shade(color, r.range(0.78, 1.12)) }, r.range(-0.015, 0.015), h - 0.02, ((i + 0.5) / n - 0.5) * d, w - r.range(0, 0.05), 0.04, d / n - 0.028, 0.006, [0, r.range(-0.012, 0.012), 0]);
};

/** The gateway's name board: size, height as a share of the gateway's, half its thickness; colours of the letters on it. */
export const ARCH = { board: [3.2, 0.86], y: 0.8, off: 0.055, ink: 0x1f4f50, accent: 0xa85026 } as const;
/** Gateway over a trail: two posts, a beam, and a name board hung under it. */
const arch: Build = (k, { w, h }) => {
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.12);
    k.box(TEAL, x, h * 0.49, 0, 0.2, h * 0.98, 0.2, 0.03).cyl(CONC, x, 0.12, 0, 0.3, 0.3, { seg: 14, bevel: 0.04 }).box(AMBER, x, h - 0.02, 0, 0.26, 0.08, 0.26, 0.02);
    for (const y of [0.55, 1.5]) k.box(DARK, x, y, 0, 0.235, 0.07, 0.235, 0.012);
    k.pipe(STEEL, [[x - s * 0.08, h * 0.62, 0], [x - s * 0.75, h * 0.925, 0]], 0.028, { smooth: false }).cyl(LAMP, x, h * 0.55, 0.115, 0.05, 0.03, { rot: [Math.PI / 2, 0, 0], seg: 12, bevel: 0 }).cyl(LAMP, x, h * 0.55, -0.115, 0.05, 0.03, { rot: [Math.PI / 2, 0, 0], seg: 12, bevel: 0 });
  }
  k.box(TEAL, 0, h * 0.94, 0, w - 0.3, 0.14, 0.12, 0.02);
  const [bw, bh] = ARCH.board, y = h * ARCH.y;
  k.box(CREAM, 0, y, 0, bw, bh, ARCH.off * 2 - 0.012, 0.012);
  for (const s of [-1, 1]) k.box({ ...TEAL, color: 0x1f6663 }, 0, y + s * (bh / 2), 0, bw + 0.08, 0.05, 0.13, 0.01).box({ ...TEAL, color: 0x1f6663 }, s * (bw / 2), y, 0, 0.05, bh, 0.13, 0.01).pipe(DARK, [[s * bw * 0.36, h * 0.92, 0], [s * bw * 0.36, y + bh / 2, 0]], 0.014, { smooth: false, sides: 5 });
};

/** Weather mast: a tripod, a stack of white shades over the sensors, and a wind cup and vane on its arm. */
export function weatherMast(k: Kit, h: number): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    k.pipe(STEEL, [[Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62], [0, 1.15, 0]], 0.02, { smooth: false, sides: 5 }).cyl(DARK, Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62, 0.07, 0.04, { seg: 8 });
  }
  k.cyl(HULL, 0, h * 0.5, 0, 0.035, h, { seg: 10, bevel: 0 }).pipe(STEEL, [[-0.5, h * 0.93, 0], [0.5, h * 0.93, 0]], 0.014, { smooth: false, sides: 5 });
  for (let i = 0; i < 6; i++) k.cyl(HULL, 0.17, h * 0.56 + i * 0.045, 0, 0.1, 0.016, { top: 0.07, seg: 14, bevel: 0 });
  k.box(DARK, 0.09, h * 0.6, 0, 0.1, 0.03, 0.03, 0.005).box(TEAL, 0, 1.05, 0.1, 0.34, 0.42, 0.16, 0.03).box(CYAN, 0, 1.13, 0.184, 0.2, 0.1, 0.008, 0);
  k.pipe(STEEL, [[-0.48, h * 0.93, 0], [-0.48, h * 0.93 + 0.16, 0]], 0.01, { smooth: false, sides: 5 }).pipe(STEEL, [[0.48, h * 0.93, 0], [0.48, h * 0.93 + 0.16, 0]], 0.01, { smooth: false, sides: 5 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.pipe(DARK, [[-0.48, h * 0.93 + 0.16, 0], [-0.48 + Math.cos(a) * 0.15, h * 0.93 + 0.16, Math.sin(a) * 0.15]], 0.006, { smooth: false, sides: 4 }).ball(RUST, -0.48 + Math.cos(a) * 0.16, h * 0.93 + 0.16, Math.sin(a) * 0.16, 0.045, [0.8, 1, 0.8]);
  }
  k.box(DARK, 0.48, h * 0.93 + 0.17, 0, 0.4, 0.014, 0.014, 0).box(RUST, 0.63, h * 0.93 + 0.19, 0, 0.14, 0.13, 0.008, 0);
}

/** Tall cloth banner with the station's mark, hanging from a yard. */
export function bannerPole(k: Kit, h: number): void {
  k.cyl(CONC, 0, 0.12, 0, 0.3, 0.3, { seg: 14, bevel: 0.04 }).cyl(HULL, 0, h / 2, 0, 0.05, h, { top: 0.035, seg: 12, bevel: 0 }).ball(AMBER, 0, h + 0.04, 0, 0.075).pipe(STEEL, [[-0.06, h - 0.25, 0], [1.16, h - 0.25, 0]], 0.02, { smooth: false });
  const L = 2.6, wave = (u: number, v: number): number => 0.07 * Math.sin(v * 3.4 + u * 1.6) * (0.35 + 0.65 * (v + 1) * 0.5), at = (u: number, v: number, o = 0): V3 => [0.6 + u * 0.5, h - 0.3 - ((v + 1) / 2) * L, wave(u, v) + o];
  // Hangs in the z = 0 plane, so its two sides look along z.
  drape(k, { ...TEAL, surf: 'fabric' }, 6, low() ? 10 : 20, (u, v) => at(u, v));
  for (const s of [-1, 1]) {
    const m: Finish = { ...CREAM, surf: 'fabric' }, dot = (u: number, v: number, w: number, t: number, rot = 0): void => void k.box(m, ...at(u, v, s * 0.014), w, t, 0.004, 0, [0, 0, rot]);
    for (let i = 0; i < 14; i++) dot(Math.cos((i / 14) * 6.283) * 0.58, -0.42 + Math.sin((i / 14) * 6.283) * 0.225, 0.135, 0.05, -(i / 14) * 6.283 + Math.PI / 2);
    dot(0, -0.42, 0.42, 0.045, 0.6);
    for (const v of [0.3, 0.42]) dot(0, v, 0.66, 0.06);
  }
  k.pipe(STEEL, [[0.08, h - 0.32 - L, wave(-1, 1)], [1.12, h - 0.32 - L, wave(1, 1)]], 0.02, { smooth: false, sides: 6 });
}

/** Striped windsock by a landing pad, blown along +x. */
export function windsock(k: Kit, h: number): void {
  k.cyl(CONC, 0, 0.1, 0, 0.32, 0.26, { seg: 14, bevel: 0.04 });
  for (let i = 0; i < 6; i++) k.cyl(i % 2 ? HULL : RUST, 0, (i + 0.5) * (h / 6), 0, 0.055 - i * 0.004, h / 6, { seg: 12, bevel: 0 });
  k.cyl(DARK, 0, h, 0, 0.06, 0.08, { seg: 10 }).ball({ ...LAMP, color: 0xff6a50 }, 0, h + 0.08, 0, 0.045);
  const at = (t: number): THREE.Vector3 => new THREE.Vector3(0.12 + t * 1.75, h - 0.06 - 0.42 * t ** 1.6, 0.05 * Math.sin(t * 5)), r = (t: number): number => 0.25 - 0.12 * t;
  for (let i = 0; i < 5; i++) {
    const p = [0, 0.5, 1].map((s) => (i + s) / 5);
    k.tube(p.map(at), p.map(r), low() ? 8 : 14, { ...(i % 2 ? HULL : { color: 0xe06a2a, surf: 'paint' }), surf: 'cloth' });
  }
  k.at(new THREE.CircleGeometry(0.235, 14).rotateY(-Math.PI / 2), { color: 0x7a3a1c, surf: 'cloth' }, 0.15, h - 0.06, 0).at(new THREE.TorusGeometry(0.25, 0.014, 5, 18).rotateY(Math.PI / 2), STEEL, 0.12, h - 0.06, 0);
}

/** Raised bed framed in planks. */
const bed: Build = (k, { w, h, d }) => {
  k.box({ color: 0x3e2c1f, surf: 'soil' }, 0, h * 0.5 - 0.04, 0, w - 0.08, h - 0.08, d - 0.08, 0);
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) {
    const y = (i + 0.5) * (h / 2), f = { ...WOOD, color: shade(WOOD.color, i ? 1 : 0.86) };
    k.box(f, 0, y, s * (d / 2 - 0.03), w, h / 2 - 0.012, 0.06, 0.01).box({ ...f, along: false }, s * (w / 2 - 0.03), y, 0, 0.06, h / 2 - 0.012, d - 0.12, 0.01);
  }
  for (const x of [-1, 0, 1]) for (const z of [-1, 1]) k.box(DARK, x * (w / 2 - 0.05), h / 2, z * (d / 2 + 0.01), 0.1, h + 0.04, 0.05, 0.01);
};

export const CAMP_MODELS: Record<string, Build> = { solar, power, cistern, hoop, shelter, table, drums, arch, bed, crops, porch, stack, samples };
