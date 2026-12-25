import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import { Kit } from './kit';
import { shade } from './shapes';

/** Size of the collision box the model has to fill: width (x), height, depth (z). The front faces +z. */
export interface ModelBox {
  w: number;
  h: number;
  d: number;
  color: number;
}
type Build = (k: Kit, b: ModelBox) => void;

const HULL: Finish = { color: 0xe2e4de, surf: 'panel', rough: 0.5, metal: 0.15 };
const DARK: Finish = { color: 0x2b3338, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8a9298, surf: 'metal' };
const TEAL: Finish = { color: 0x2a8580, surf: 'paint' };
const AMBER: Finish = { color: 0xe0a040, surf: 'paint' };
const RUBBER: Finish = { color: 0x17191b, surf: 'leather', rough: 0.85 };
const WINDOW: Finish = { color: 0xffc070, surf: 'skin', rough: 0.15, glow: 1.5 };
const CYAN: Finish = { color: 0x7ff0e0, surf: 'skin', rough: 0.2, glow: 3 };
const LAMP: Finish = { color: 0xffc070, surf: 'skin', rough: 0.2, glow: 4 };
const HAZARD: Finish = { color: 0xe08a2a, surf: 'paint' };

/** Prefab living module: a chamfered shell on feet, ribs, lit windows, a framed door and roof machinery. */
const habitat: Build = (k, { w, h, d }) => {
  const W = w / 2, D = d / 2, c = 0.55, y0 = 0.28;
  const shell = (e: number): [number, number][] => [[-D + 0.1 - e, y0], [D - 0.1 + e, y0], [D + e, y0 + 0.15], [D + e, h - c], [D - c + e * 0.5, h - 0.05 + e], [-D + c - e * 0.5, h - 0.05 + e], [-D - e, h - c], [-D - e, y0 + 0.15]];
  k.prism(HULL, shell(0), w - 0.24, { bevel: 0.05 });
  for (const x of [-W + 0.2, -W * 0.34, W * 0.34, W - 0.2]) k.prism(x > -W + 0.3 && x < W - 0.3 ? { ...HULL, color: 0xc9ccc6 } : TEAL, shell(0.05), x > -W + 0.3 && x < W - 0.3 ? 0.16 : 0.34, { x, bevel: 0.03 });
  k.box({ ...DARK, surf: 'panel' }, 0, 0.2, 0, w - 0.35, 0.3, d - 0.3, 0.04);
  for (const x of [-W + 0.45, W - 0.45]) for (const z of [-D + 0.3, D - 0.3]) k.cyl(STEEL, x, 0.1, z, 0.2, 0.2, { top: 0.13 }).cyl(DARK, x, 0.02, z, 0.27, 0.05);
  // Door with frame, step, porthole and lamp.
  k.box(TEAL, 0, 1.36, D + 0.03, 1.5, 2.3, 0.16, 0.06).box(DARK, 0, 1.3, D + 0.09, 1.16, 2.02, 0.1, 0.04).box({ ...HULL, color: 0xb9c0c0 }, -0.29, 1.3, D + 0.13, 0.54, 1.92, 0.06, 0.03).box({ ...HULL, color: 0xb9c0c0 }, 0.29, 1.3, D + 0.13, 0.54, 1.92, 0.06, 0.03);
  for (const s of [-1, 1]) k.box(WINDOW, s * 0.29, 1.78, D + 0.155, 0.26, 0.42, 0.03, 0.02).box(AMBER, s * 0.29, 0.62, D + 0.158, 0.4, 0.1, 0.02, 0.008);
  k.box(DARK, 0, 2.62, D + 0.12, 0.7, 0.14, 0.2, 0.04).box(LAMP, 0, 2.55, D + 0.16, 0.5, 0.04, 0.1, 0.01);
  k.box({ ...STEEL, surf: 'deck' }, 0, 0.11, D + 0.42, 1.5, 0.12, 0.7, 0.03);
  k.box(DARK, 0.92, 1.3, D + 0.03, 0.16, 0.26, 0.08, 0.02).box(CYAN, 0.92, 1.34, D + 0.075, 0.1, 0.08, 0.01, 0.003);
  // Windows either side of the door and along the back.
  for (const s of [-1, 1]) {
    k.box(DARK, s * (W * 0.67), 1.75, D + 0.02, 1.02, 0.72, 0.12, 0.08).box(WINDOW, s * (W * 0.67), 1.75, D + 0.07, 0.84, 0.54, 0.05, 0.04).box(DARK, s * (W * 0.67), 1.75, D + 0.09, 0.05, 0.56, 0.04, 0.01);
    k.box({ ...AMBER, color: 0xd59434 }, s * W * 0.67, 0.86, D + 0.012, 1.1, 0.12, 0.03, 0.01);
    k.box(DARK, s * W * 0.5, 1.8, -D - 0.02, 1.3, 0.6, 0.1, 0.06).box(WINDOW, s * W * 0.5, 1.8, -D - 0.06, 1.12, 0.42, 0.04, 0.03);
    k.vent(STEEL, s * (W - 0.02), 1.0, 0, 1.1, 0.7, (s * Math.PI) / 2);
    k.box(DARK, s * (W - 0.06), 1.95, 0, 0.1, 0.6, 1.5, 0.05).box(WINDOW, s * (W - 0.02), 1.95, 0, 0.05, 0.42, 1.3, 0.03);
  }
  k.vent(STEEL, 0, 1.0, -D - 0.01, 1.3, 0.8, Math.PI);
  // Roof: ridge walkway, air plant, solar panel, mast and pipes.
  k.box({ ...TEAL, surf: 'panel' }, 0, h + 0.06, 0, w - 0.5, 0.16, d - 1.35, 0.05).box(AMBER, 0, h + 0.15, D - 0.86, w - 0.7, 0.03, 0.09, 0.01);
  k.box({ ...HULL, color: 0xb8bdb8 }, -W * 0.52, h + 0.42, -0.25, 1.3, 0.56, 1.1, 0.07).cyl(DARK, -W * 0.52, h + 0.72, -0.25, 0.42, 0.08, { seg: 24 });
  for (let i = 0; i < 4; i++) k.box(STEEL, -W * 0.52, h + 0.77, -0.25, 0.8, 0.02, 0.07, 0.005, [0, (i * Math.PI) / 4, 0]);
  k.box(STEEL, W * 0.42, h + 0.38, 0.05, 0.1, 0.5, 0.1).box({ color: 0x16263c, surf: 'panel', rough: 0.18, metal: 0.7 }, W * 0.42, h + 0.72, 0.05, 1.9, 0.05, 1.25, 0.02, [0.42, 0, 0]);
  for (let i = -1; i <= 1; i++) k.box({ ...STEEL, color: 0xb8c0c4 }, W * 0.42 + i * 0.62, h + 0.74, 0.06, 0.03, 0.05, 1.26, 0.008, [0.42, 0, 0]);
  k.pipe(STEEL, [[W * 0.05, h + 0.1, -D + 0.8], [W * 0.05, h + 1.5, -D + 0.8]], 0.03).pipe(STEEL, [[W * 0.05 - 0.28, h + 1.25, -D + 0.8], [W * 0.05 + 0.28, h + 1.25, -D + 0.8]], 0.018).ball({ ...LAMP, color: 0xff6a50 }, W * 0.05, h + 1.54, -D + 0.8, 0.05);
  k.pipe(RUBBER, [[-W * 0.2, h + 0.2, -0.3], [0, h + 0.22, -D + 0.75], [0.35, h - 0.1, -D + 0.3], [0.45, h - 0.9, -D - 0.06], [0.45, 0.3, -D - 0.08], [0.6, 0.06, -D - 0.5]], 0.05);
};

/** Ribbed supply crate with corner guards, latches and a lit tag. */
const crate = (soft: boolean): Build => (k, { w, h, d, color }) => {
  const body: Finish = { color, surf: soft ? 'paint' : 'panel', rough: 0.6, metal: soft ? 0.05 : 0.3 }, guard: Finish = { color: shade(color, 0.42), surf: 'metal', rough: 0.6 };
  k.box(body, 0, h / 2, 0, w - 0.1, h - 0.08, d - 0.1, 0.05);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(guard, (x * (w - 0.12)) / 2, h / 2, (z * (d - 0.12)) / 2, 0.14, h, 0.14, 0.03);
  for (const y of [0.05, h - 0.05]) for (const z of [-1, 1]) k.box(guard, 0, y, (z * (d - 0.07)) / 2, w - 0.1, 0.1, 0.09, 0.025).box(guard, (z * (w - 0.07)) / 2, y, 0, 0.09, 0.1, d - 0.1, 0.025);
  for (const z of [-1, 1]) {
    for (const x of [-0.27, 0.27]) k.box({ ...body, color: shade(color, 0.86) }, x * w, h / 2, (z * (d - 0.07)) / 2, 0.09, h - 0.24, 0.05, 0.015);
    k.box(STEEL, 0, h * 0.74, (z * (d - 0.02)) / 2, 0.24, 0.12, 0.06, 0.02).box(AMBER, 0, h * 0.42, (z * (d - 0.075)) / 2, w * 0.36, 0.16, 0.03, 0.01);
  }
  // A plate set into each end with a straight grip across it.
  for (const x of [-1, 1]) {
    const e = (x * (w - 0.08)) / 2;
    k.box(guard, e, h * 0.6, 0, 0.03, 0.22, 0.46, 0.012).box(RUBBER, e + x * 0.05, h * 0.6, 0, 0.032, 0.04, 0.3, 0.014);
    for (const z of [-0.14, 0.14]) k.box(STEEL, e + x * 0.025, h * 0.6, z, 0.06, 0.055, 0.035, 0.01);
  }
  k.box(guard, 0, h - 0.01, 0, w * 0.62, 0.05, d * 0.62, 0.02).box(soft ? AMBER : CYAN, w * 0.2, h * 0.86, d / 2 - 0.02, 0.1, 0.05, 0.03, 0.008);
};

/** Sliding security gate: two leaves with a hazard band, cross-bracing and a lock. */
const gate: Build = (k, { w, h, d }) => {
  for (const s of [-1, 1]) {
    const x = (s * w) / 4;
    k.box({ color: 0x4a5258, surf: 'panel' }, x, h / 2, 0, w / 2 - 0.04, h, d * 0.55, 0.05);
    for (const z of [-1, 1]) {
      const f = (z * d) / 2;
      k.box(HAZARD, x, h * 0.62, f * 0.62, w / 2 - 0.16, h * 0.24, 0.06, 0.02);
      for (let i = 0; i < Math.round(w); i++) k.box({ color: 0x1c1f22, surf: 'paint' }, (s * w * 0.5 * (i + 0.5)) / Math.round(w), h * 0.62, f * 0.62 + z * 0.032, 0.13, h * 0.27, 0.012, 0.003, [0, 0, z * 0.6]);
      for (const y of [0.12, h * 0.4, h * 0.84, h - 0.1]) k.box(STEEL, x, y, f * 0.7, w / 2 - 0.08, 0.13, 0.1, 0.03);
      k.box(STEEL, x, h * 0.25, f * 0.66, 0.1, h * 0.28, 0.08, 0.02, [0, 0, s * 0.7]);
    }
  }
  k.cyl(STEEL, 0, h * 0.5, 0, 0.36, d * 1.02, { rot: [Math.PI / 2, 0, 0], seg: 24 }).cyl({ ...LAMP, color: 0xff4a30, glow: 3 }, 0, h * 0.5, 0, 0.14, d * 1.1, { rot: [Math.PI / 2, 0, 0] });
};
/** Gate post or lintel. */
const frame: Build = (k, { w, h, d }) => {
  const f: Finish = { color: 0x5a6268, surf: 'panel' }, tall = h > w;
  k.box(f, 0, h / 2, 0, w, h, d, 0.06);
  const n = Math.max(2, Math.round(tall ? h : w));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (tall) k.box(DARK, 0, t * h, 0, w + 0.07, 0.14, d + 0.07, 0.03);
    else k.box(DARK, (t - 0.5) * w, h / 2, 0, 0.14, h + 0.07, d + 0.07, 0.03);
  }
  if (tall) for (const z of [-1, 1]) k.box(LAMP, 0, h * 0.72, z * (d / 2 + 0.03), 0.12, 0.5, 0.05, 0.02);
  else for (const z of [-1, 1]) k.box(HAZARD, 0, h / 2, z * (d / 2 + 0.01), w * 0.5, h * 0.4, 0.05, 0.02);
};

/** Landing pad: segmented deck, raised rim, target rings and edge lights. */
const pad: Build = (k, { w, h }) => {
  const r = w / 2, y = h;
  k.cyl({ color: 0x3c464b, surf: 'concrete' }, 0, y - 0.18, 0, r * 1.08, 0.36, { seg: 8, bevel: 0.08 });
  k.cyl({ color: 0x5b666b, surf: 'deck', rough: 0.7, metal: 0.25 }, 0, y - 0.1, 0, r * 0.99, 0.26, { seg: 8, bevel: 0.03 });
  const ring = (ri: number, ro: number, f: Finish): void => void k.at(new THREE.RingGeometry(ri, ro, 64).rotateX(-Math.PI / 2), f, 0, y + 0.034, 0);
  ring(r * 0.8, r * 0.84, AMBER);
  ring(r * 0.42, r * 0.46, { ...HULL, surf: 'paint' });
  for (let i = 0; i < 4; i++) k.at(new THREE.PlaneGeometry(0.34, r * 0.26).rotateX(-Math.PI / 2), { ...HULL, surf: 'paint' }, Math.sin((i * Math.PI) / 2) * r * 0.63, y + 0.034, Math.cos((i * Math.PI) / 2) * r * 0.63, 0, (i * Math.PI) / 2, 0);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.cos(a) * r * 1.0, z = Math.sin(a) * r * 1.0;
    k.cyl(DARK, x, y + 0.05, z, 0.16, 0.14, { seg: 12 }).cyl(LAMP, x, y + 0.13, z, 0.09, 0.05, { seg: 12 });
  }
};

/** Raised planter with a drip frame and grow light. */
const planter: Build = (k, { w, h, d }) => {
  k.box({ color: 0xb9beb6, surf: 'concrete' }, 0, h / 2, 0, w, h, d, 0.07).box({ color: 0x4a3626, surf: 'soil' }, 0, h - 0.01, 0, w - 0.22, 0.06, d - 0.22, 0.02);
  for (const z of [-1, 1]) k.box(TEAL, 0, h * 0.55, z * (d / 2 + 0.005), w * 0.9, 0.1, 0.03, 0.01);
  for (const x of [-1, 1]) k.pipe(STEEL, [[x * (w / 2 - 0.12), h * 0.4, -d / 2 + 0.1], [x * (w / 2 - 0.12), h + 1.1, -d / 2 + 0.1], [x * (w / 2 - 0.12), h + 1.25, 0]], 0.028);
  k.box(DARK, 0, h + 1.25, 0, w - 0.2, 0.08, 0.2, 0.03).box({ color: 0xf6c8ff, surf: 'skin', glow: 2.4 }, 0, h + 1.2, 0, w - 0.4, 0.03, 0.1, 0.008);
};

/** Field workbench: steel top, drawers, vice, tools and a task lamp. Long side runs along z. */
const bench: Build = (k, { w, h, d }) => {
  k.box({ color: 0x9a7a52, surf: 'bark', rough: 0.7 }, 0, h - 0.05, 0, w, 0.1, d, 0.02).box(STEEL, 0, h - 0.13, 0, w - 0.1, 0.07, d - 0.1, 0.015);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(DARK, x * (w / 2 - 0.09), h / 2 - 0.06, z * (d / 2 - 0.09), 0.09, h - 0.14, 0.09, 0.015);
  k.box(TEAL, 0, h * 0.42, d * 0.24, w - 0.24, h * 0.62, d * 0.38, 0.03);
  for (let i = 0; i < 3; i++) k.box({ ...TEAL, color: 0x216c68 }, -w / 2 + 0.11, h * (0.22 + i * 0.2), d * 0.24, 0.03, h * 0.17, d * 0.34, 0.01).box(STEEL, -w / 2 + 0.085, h * (0.24 + i * 0.2), d * 0.24, 0.03, 0.025, 0.24, 0.008);
  k.box(DARK, 0, h * 0.24, -d * 0.22, w - 0.2, 0.05, d * 0.46, 0.01).box({ color: 0xc8742a, surf: 'paint' }, 0.02, h * 0.38, -d * 0.24, 0.42, 0.24, 0.5, 0.03);
  k.box(AMBER, 0.1, h + 0.13, -0.5, 0.42, 0.26, 0.5, 0.03).box(DARK, 0.1, h + 0.27, -0.5, 0.1, 0.05, 0.3, 0.015).box(CYAN, -0.12, h + 0.15, -0.5, 0.012, 0.14, 0.3, 0.004);
  k.cyl(STEEL, -0.22, h + 0.09, 0.42, 0.07, 0.18).box(STEEL, -0.22, h + 0.2, 0.42, 0.18, 0.08, 0.24, 0.015);
  k.pipe(DARK, [[0.36, h, 0.9], [0.36, h + 0.45, 0.95], [0.12, h + 0.66, 0.7]], 0.018).cyl(DARK, 0.08, h + 0.62, 0.66, 0.1, 0.12, { top: 0.05, rot: [0.4, 0, 0.3] }).cyl(LAMP, 0.09, h + 0.56, 0.66, 0.07, 0.02, { rot: [0.4, 0, 0.3] });
  for (let i = 0; i < 4; i++) k.box(i % 2 ? STEEL : RUBBER, -0.1 + i * 0.09, h + 0.02, 0.05 + (i % 2) * 0.1, 0.03, 0.025, 0.24 + (i % 3) * 0.05, 0.008, [0, 0.2 * i - 0.3, 0]);
};

/** Fallen trunk along x, hollow at the ends, with stubs and shelf fungus. */
const log: Build = (k, { w, h, d, color }) => {
  const r = Math.min(h, d) / 2, bark: Finish = { color, surf: 'bark' }, n = 9, rng = new Rng(Math.round(w * 100));
  const pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3((i / n - 0.5) * w, r * 0.96 + Math.sin(i * 1.3) * 0.05, Math.sin(i * 0.8) * 0.06));
  k.tube(pts, pts.map((_, i) => r * (1.04 + 0.06 * Math.sin(i * 2.1) + (i === 0 || i === n ? 0.06 : 0))), 14, bark, { lumps: (t, a) => 0.07 * Math.sin(a * 5 + t * 7) + 0.03 * Math.sin(a * 11) });
  for (const s of [-1, 1]) {
    k.cyl({ color: shade(color, 1.35), surf: 'bark' }, (s * w) / 2, r * 0.97, s > 0 ? Math.sin(n * 0.8) * 0.06 : 0, r * 1.0, 0.06, { rot: [0, 0, Math.PI / 2], bevel: 0.01 });
    k.cyl({ color: 0x1d120c, surf: 'bark' }, (s * (w + 0.05)) / 2, r * 0.97, 0, r * 0.62, 0.04, { rot: [0, 0, Math.PI / 2], bevel: 0.005 });
  }
  for (let i = 0; i < 4; i++) {
    const x = rng.range(-0.38, 0.38) * w, a = rng.range(-1.1, 1.1);
    k.tube([new THREE.Vector3(x, r + Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7), new THREE.Vector3(x + 0.12, r + Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.4), new THREE.Vector3(x + 0.3, r + Math.cos(a) * r * 1.9, Math.sin(a) * r * 1.7)], [0.12, 0.08, 0.03], 7, bark);
  }
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-0.44, 0.44) * w, s = rng.chance(0.5) ? 1 : -1, y = rng.range(0.5, 1.4) * r;
    k.at(new THREE.SphereGeometry(rng.range(0.1, 0.2), 10, 5, 0, Math.PI * 2, 0, 1.4).scale(1, 0.35, 1), { color: i % 3 ? 0xffa27a : 0x6ff0d8, surf: 'skin', rough: 0.6, glow: i % 3 ? 0 : 1.2 }, x, y, s * r * 1.02);
  }
  // Moss on the upper side.
  k.shade((p, nrm) => 0.55 + 0.45 * Math.min(1, Math.max(0, p.y / r)) + 0.1 * nrm.y);
};

/** Bleached rib: rooted in the soil, thinning along its curve to a point, stained where it meets the ground. */
const rib: Build = (k, { d, color }) => {
  const n = 9, t = Array.from({ length: n }, (_, i) => i / (n - 1));
  k.tube(t.map((q) => new THREE.Vector3(Math.sin(q * 2.6) * d * 0.3, -0.18 + Math.sin(q * 2.75) * d * 0.66, (q - 0.5) * d)), t.map((q) => 0.006 + 0.052 * (1 - q ** 3) * (0.82 + 0.18 * Math.cos(q * 9))), 8, { color, surf: 'leather', rough: 0.75 });
  k.shade((v) => 0.5 + 0.5 * Math.min(1, Math.max(0, v.y / 0.22)));
};

/** Beacon tower: tapered lattice mast on a plinth with dishes and cable stays. Height excludes the lamp head. */
export function beaconTower(k: Kit, h: number): void {
  k.cyl({ color: 0x59636a, surf: 'concrete' }, 0, 0.2, 0, 1.35, 0.5, { seg: 8, bevel: 0.08 }).cyl(STEEL, 0, 0.6, 0, 0.6, 0.5, { top: 0.42, seg: 12 });
  const rad = (y: number): number => 0.42 - 0.24 * (y / h);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.pipe({ ...HULL, surf: 'paint' }, [[Math.cos(a) * rad(0), 0.4, Math.sin(a) * rad(0)], [Math.cos(a) * rad(h), h, Math.sin(a) * rad(h)]], 0.055, { smooth: false });
  }
  const levels = 9;
  for (let j = 0; j < levels; j++) for (let i = 0; i < 3; i++) {
    const y0 = 0.9 + ((h - 1.1) * j) / levels, y1 = 0.9 + ((h - 1.1) * (j + 1)) / levels, a = (i / 3) * Math.PI * 2, b = ((i + 1) / 3) * Math.PI * 2;
    k.pipe(STEEL, [[Math.cos(a) * rad(y0), y0, Math.sin(a) * rad(y0)], [Math.cos(b) * rad(y1), y1, Math.sin(b) * rad(y1)]], 0.024, { smooth: false, sides: 5 });
    k.pipe(j % 3 === 0 ? { ...AMBER } : STEEL, [[Math.cos(a) * rad(y0), y0, Math.sin(a) * rad(y0)], [Math.cos(b) * rad(y0), y0, Math.sin(b) * rad(y0)]], j % 3 === 0 ? 0.045 : 0.024, { smooth: false, sides: 5 });
  }
  k.cyl(DARK, 0, h * 0.5, 0, 0.09, h * 0.98, { seg: 10 });
  for (const [y, a, s] of [[h * 0.66, 0.6, 0.55], [h * 0.8, 2.9, 0.4]]) {
    const x = Math.cos(a), z = Math.sin(a);
    k.pipe(STEEL, [[x * 0.2, y, z * 0.2], [x * 0.55, y, z * 0.55]], 0.035);
    k.at(new THREE.SphereGeometry(s, 20, 8, 0, Math.PI * 2, 0, 0.95).scale(1, 0.7, 1).translate(0, -s * 0.62, 0), { ...HULL, surf: 'paint' }, x * 0.62, y, z * 0.62, Math.PI / 2, Math.atan2(-x, -z), 0);
    k.pipe(DARK, [[x * 0.6, y, z * 0.6], [x * (0.6 + s * 0.8), y, z * (0.6 + s * 0.8)]], 0.02);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    k.pipe(RUBBER, [[Math.cos(a) * 0.26, h * 0.78, Math.sin(a) * 0.26], [Math.cos(a) * 1.2, 0.42, Math.sin(a) * 1.2]], 0.014, { smooth: false, sides: 5 });
    k.box(DARK, Math.cos(a) * 1.2, 0.46, Math.sin(a) * 1.2, 0.18, 0.14, 0.18, 0.03);
  }
  k.box(TEAL, 0.0, 1.25, 0.42, 0.5, 0.62, 0.22, 0.04).box(CYAN, 0, 1.36, 0.535, 0.34, 0.2, 0.012, 0.004);
}

export const OUTPOST: Record<string, Build> = { habitat, crate: crate(false), chest: crate(true), gate, frame, pad, planter, bench, log, rib };
