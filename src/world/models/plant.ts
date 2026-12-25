import * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type Build = (k: Kit, b: ModelBox) => void;

const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x9098a0, surf: 'metal' };
const GREEN: Finish = { color: 0x44695a, surf: 'paint', rough: 0.55 };
const ORANGE: Finish = { color: 0xb8622a, surf: 'paint', rough: 0.55 };
const COPPER: Finish = { color: 0xb87048, surf: 'metal', rough: 0.35 };
const RUBBER: Finish = { color: 0x141517, surf: 'leather', rough: 0.9 };
const SCREEN: Finish = { color: 0x66e6d4, surf: 'skin', glow: 1.8 };
const HEAT: Finish = { color: 0xff7a2a, surf: 'skin', glow: 4 };
const RED: Finish = { color: 0xff4a30, surf: 'skin', glow: 3 };
const STRIP: Finish = { color: 0xbfe4ff, surf: 'skin', glow: 3 };

/** Control box with a lit screen, on the +z face at (x, y). */
function panel(k: Kit, x: number, y: number, z: number): void {
  k.box(DARK, x, y, z, 0.62, 0.8, 0.16, 0.03).box(SCREEN, x, y + 0.16, z + 0.085, 0.44, 0.26, 0.012, 0.004);
  for (let i = 0; i < 3; i++) k.cyl(i === 1 ? RED : STEEL, x - 0.16 + i * 0.16, y - 0.16, z + 0.09, 0.035, 0.04, { rot: [Math.PI / 2, 0, 0], seg: 10 });
}

/** Pressure tank in a frame. */
const tank: Build = (k, { w, h, d }) => {
  const r = Math.min(w, d) * 0.4;
  k.box(DARK, 0, 0.12, 0, w, 0.24, d, 0.04).cyl(GREEN, 0, h * 0.5, 0, r, h * 0.72, { seg: 30, bevel: 0.14 }).at(new THREE.SphereGeometry(r * 0.98, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1), GREEN, 0, h * 0.84, 0);
  for (const y of [0.24, 0.5, 0.76]) k.cyl(STEEL, 0, h * y, 0, r + 0.03, 0.09, { seg: 30 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(ORANGE, x * (w / 2 - 0.09), h * 0.46, z * (d / 2 - 0.09), 0.15, h * 0.88, 0.15, 0.025);
  for (const s of [-1, 1]) k.box(ORANGE, 0, h * 0.87, s * (d / 2 - 0.09), w, 0.12, 0.14, 0.025).box(ORANGE, s * (w / 2 - 0.09), h * 0.87, 0, 0.14, 0.12, d, 0.025);
  k.pipe(COPPER, [[-r * 0.4, h * 0.95, 0], [-r * 0.4, h * 1.1, 0], [-w * 0.42, h * 1.1, 0.4], [-w * 0.42, 0.3, d * 0.42]], 0.08).cyl(STEEL, r * 0.3, h * 0.97, 0, 0.16, 0.2);
  panel(k, w * 0.16, h * 0.42, d / 2 - 0.06);
  k.cyl(STEEL, -w * 0.18, h * 0.46, d * 0.41, 0.13, 0.06, { rot: [Math.PI / 2, 0, 0] }).cyl({ color: 0xf4f0e4, surf: 'skin', glow: 0.5 }, -w * 0.18, h * 0.46, d * 0.41 + 0.035, 0.1, 0.01, { rot: [Math.PI / 2, 0, 0] });
};
/** Generator: finned block, fan and exhaust. */
const generator: Build = (k, { w, h, d }) => {
  k.box(DARK, 0, 0.15, 0, w, 0.3, d, 0.05).box(ORANGE, 0, h * 0.44, 0, w - 0.18, h * 0.62, d - 0.3, 0.08).box({ ...ORANGE, color: 0x8a4a22 }, 0, h * 0.8, 0, w - 0.5, h * 0.12, d - 0.6, 0.05);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(STEEL, -w * 0.34 + i * w * 0.045, h * 0.46, s * (d / 2 - 0.11), 0.05, h * 0.44, 0.1, 0.012);
  k.cyl(DARK, w * 0.24, h * 0.46, d / 2 - 0.12, h * 0.22, 0.14, { rot: [Math.PI / 2, 0, 0], seg: 26 });
  for (let i = 0; i < 6; i++) k.box(STEEL, w * 0.24, h * 0.46, d / 2 - 0.04, h * 0.4, 0.05, 0.03, 0.008, [0, 0, (i * Math.PI) / 6]);
  for (const x of [-0.24, -0.08]) k.pipe({ color: 0x5a4a42, surf: 'metal' }, [[x * w, h * 0.84, -d * 0.2], [x * w, h * 1.04, -d * 0.2], [x * w, h * 1.12, -d * 0.4]], 0.11).cyl(HEAT, x * w, h * 0.865, -d * 0.2, 0.125, 0.03);
  panel(k, -w * 0.1, h * 0.5, -d / 2 + 0.1);
  k.box(RED, w * 0.36, h * 0.89, 0, 0.16, 0.14, 0.16, 0.04);
};
/** Smelter: brick-dark body with a glowing mouth and hood. */
const furnace: Build = (k, { w: L, h, d: W }) => {
  k.box(DARK, 0, 0.18, 0, L, 0.36, W, 0.05).box({ color: 0x3a3230, surf: 'concrete' }, 0, h * 0.42, 0, L - 0.24, h * 0.62, W - 0.24, 0.1);
  for (const s of [-1, 1]) {
    k.box(BLACKENED, 0, h * 0.4, s * (W / 2 - 0.1), L * 0.42, h * 0.34, 0.14, 0.05).box(HEAT, 0, h * 0.39, s * (W / 2 - 0.05), L * 0.34, h * 0.24, 0.05, 0.03);
    for (let i = 0; i < 5; i++) k.box(DARK, (i / 4 - 0.5) * L * 0.32, h * 0.39, s * (W / 2 - 0.015), 0.05, h * 0.26, 0.04, 0.01);
    for (const x of [-0.36, 0.36]) k.box(STEEL, x * L, h * 0.42, s * (W / 2 - 0.09), 0.14, h * 0.62, 0.1, 0.02).pipe(COPPER, [[x * L + 0.2 * s, 0.4, s * (W / 2 - 0.08)], [x * L + 0.2 * s, h * 0.8, s * (W / 2 - 0.08)]], 0.05);
  }
  k.at(new THREE.CylinderGeometry(W * 0.24, W * 0.62, h * 0.24, 4, 1).rotateY(Math.PI / 4).scale(L / W * 0.8, 1, 1), { color: 0x565c62, surf: 'metal' }, 0, h * 0.84, 0).cyl({ color: 0x6a7076, surf: 'metal' }, 0, h * 1.3, 0, W * 0.17, h * 0.75, { seg: 20 });
};
const BLACKENED: Finish = { color: 0x0c0a0a, surf: 'metal', rough: 0.9 };
/** Hydraulic press. */
const press: Build = (k, { w, h, d }) => {
  k.box(GREEN, 0, h * 0.16, 0, w, h * 0.32, d, 0.06).box(GREEN, 0, h * 0.88, 0, w, h * 0.24, d - 0.1, 0.08).box(ORANGE, 0, h * 0.78, 0, w + 0.01, 0.08, d - 0.08, 0.015);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(STEEL, x * (w / 2 - 0.24), h * 0.55, z * (d / 2 - 0.24), 0.1, h * 0.5);
  k.box(DARK, 0, h * 0.62, 0, w * 0.62, 0.26, d * 0.62, 0.05).cyl(STEEL, 0, h * 0.72, 0, 0.26, h * 0.12).box(HEAT, 0, h * 0.345, 0, w * 0.4, 0.08, d * 0.4, 0.02).box(DARK, 0, h * 0.4, 0, w * 0.18, 0.1, d * 0.5, 0.02);
  panel(k, w * 0.2, h * 0.17, d / 2 + 0.02);
  k.pipe(RUBBER, [[-w * 0.4, h * 0.95, d * 0.3], [-w * 0.52, h * 0.6, d * 0.42], [-w * 0.42, h * 0.3, d * 0.46]], 0.045);
};

/** Roof section with deep trusses, purlins and strip lights beneath. */
const roof: Build = (k, { w, h, d, color }) => {
  k.box({ color: shade(color, 1.1), surf: 'panel' }, 0, h / 2, 0, w, h, d, 0.03);
  const n = Math.round(w / 5);
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (w - 0.5), steel: Finish = { color: 0x59616a, surf: 'metal' }, m = Math.max(2, Math.round(d / 1.2));
    k.box(steel, x, -0.08, 0, 0.16, 0.12, d, 0.02).box(steel, x, -0.68, 0, 0.14, 0.1, d - 0.2, 0.02);
    for (let j = 0; j < m; j++) {
      const z0 = (j / m - 0.5) * (d - 0.3), z1 = ((j + 1) / m - 0.5) * (d - 0.3), up = j % 2 === 0;
      k.pipe(steel, [[x, up ? -0.1 : -0.66, z0], [x, up ? -0.66 : -0.1, z1]], 0.035, { smooth: false, sides: 6 });
    }
  }
  for (const s of d > 3 ? [-0.25, 0.25] : [0]) k.box(DARK, 0, -0.26, s * d, w - 3.4, 0.09, 0.34, 0.02).box(STRIP, 0, -0.315, s * d, w - 3.6, 0.03, 0.2, 0.008);
  k.pipe({ color: 0x8a5a3a, surf: 'metal' }, [[-w / 2 + 0.4, -0.5, d * 0.38], [w / 2 - 0.4, -0.5, d * 0.38]], 0.1);
};
/** Poured floor with joints, a painted walkway and drains. */
const floor: Build = (k, { w, h, d, color }) => {
  k.box({ color, surf: 'concrete', rough: 0.5 }, 0, h / 2, 0, w, h, d, 0.01);
  const nx = Math.round(w / 5), nz = Math.round(d / 5), line: Finish = { color: shade(color, 0.6), surf: 'concrete' };
  for (let i = 1; i < nx; i++) k.box(line, (i / nx - 0.5) * w, h + 0.001, 0, 0.04, 0.004, d, 0);
  for (let i = 1; i < nz; i++) k.box(line, 0, h + 0.001, (i / nz - 0.5) * d, w, 0.004, 0.04, 0);
  if (w > 8) for (const z of [-0.12, 0.12]) k.box({ color: 0xc88a30, surf: 'paint' }, 0, h + 0.003, z * d, w * 0.94, 0.006, 0.12, 0);
};
/** Desk with a terminal, papers and a lamp. */
const desk: Build = (k, { w, h, d }) => {
  k.box({ color: 0x6a5240, surf: 'bark' }, 0, h - 0.04, 0, w, 0.07, d, 0.015).box({ color: 0x4a5258, surf: 'panel' }, -w * 0.32, h * 0.46, 0, w * 0.3, h * 0.88, d - 0.1, 0.02);
  for (const z of [-1, 1]) k.box(DARK, w * 0.44, h * 0.46, z * (d / 2 - 0.08), 0.06, h * 0.9, 0.06, 0.01);
  k.box(DARK, 0.1, h + 0.2, -d * 0.2, 0.56, 0.36, 0.05, 0.02, [-0.12, 0, 0]).box(SCREEN, 0.1, h + 0.205, -d * 0.2 + 0.03, 0.5, 0.29, 0.01, 0.003, [-0.12, 0, 0]).box(DARK, 0.1, h + 0.02, d * 0.12, 0.46, 0.025, 0.16, 0.008);
  k.box({ color: 0xd8d2c0, surf: 'paint' }, -w * 0.3, h + 0.005, d * 0.05, 0.22, 0.012, 0.3, 0, [0, 0.3, 0]).pipe(DARK, [[w * 0.4, h, -d * 0.3], [w * 0.42, h + 0.4, -d * 0.3], [w * 0.28, h + 0.5, -d * 0.1]], 0.014).ball({ color: 0xffd9a0, surf: 'skin', glow: 3 }, w * 0.27, h + 0.47, -d * 0.08, 0.045);
};
/** Vault door: thick round plug with a wheel, in a heavy frame. */
const vault: Build = (k, { w, h, d }) => {
  k.box({ color: 0x5c646c, surf: 'panel' }, 0, h / 2, 0, w, h, d * 0.7, 0.05);
  for (const s of [-1, 1]) {
    const z = (s * d) / 2, R = Math.min(w, h) * 0.42, turn: [number, number, number] = [Math.PI / 2, 0, 0];
    k.cyl({ color: 0x8c959d, surf: 'metal', rough: 0.35 }, 0, h * 0.5, z * 0.86, R, 0.16, { rot: turn, seg: 40 }).cyl(DARK, 0, h * 0.5, z * 0.92, R * 0.78, 0.1, { rot: turn, seg: 40 }).cyl(STEEL, 0, h * 0.5, z * 1.0, R * 0.66, 0.08, { rot: turn, seg: 40 });
    for (let i = 0; i < 12; i++) k.cyl(STEEL, Math.cos((i / 12) * 6.283) * R * 0.88, h * 0.5 + Math.sin((i / 12) * 6.283) * R * 0.88, z * 0.98, 0.05, 0.08, { rot: turn, seg: 8 });
    k.at(new THREE.TorusGeometry(R * 0.34, 0.028, 8, 28), ORANGE, 0, h * 0.5, z * 1.22);
    for (let i = 0; i < 3; i++) k.box(ORANGE, 0, h * 0.5, z * 1.2, R * 0.68, 0.045, 0.04, 0.01, [0, 0, (i * Math.PI) / 3]);
    k.box(RED, w * 0.4, h * 0.88, z * 0.78, 0.12, 0.08, 0.05, 0.015);
  }
};

export const PLANT: Record<string, Build> = { tank, generator, furnace, press, roof, floor, desk, vault };
