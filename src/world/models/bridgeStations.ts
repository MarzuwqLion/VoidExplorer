import * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type Build = (k: Kit, b: ModelBox) => void;

const HULL: Finish = { color: 0xc3c9ce, surf: 'panel', rough: 0.5, metal: 0.12 };
const SLATE: Finish = { color: 0x39434d, surf: 'panel', rough: 0.5, metal: 0.35 };
const DARK: Finish = { color: 0x1d2227, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8c959d, surf: 'metal', rough: 0.4 };
const PAD: Finish = { color: 0x6b432d, surf: 'leather', rough: 0.55 };
const COPPER: Finish = { color: 0xb87a4c, surf: 'metal', rough: 0.35 };
const AMBER: Finish = { color: 0xffa53a, surf: 'skin', glow: 2.4 };
const COOL: Finish = { color: 0xbfe0ff, surf: 'skin', glow: 2.4 };
const RED: Finish = { color: 0xff5a3a, surf: 'skin', glow: 2.2 };

/** Slope of a console's working top: lip and back as [depth from centre, height], both relative to the box. */
export const CONSOLE = { lip: [0.4, 0.8], back: [-0.24, 1.08] } as const;

/** Where a console's screen lies: distance in front of the box centre, height, depth along the slope, and lean from upright. */
export function consoleTop(h: number, d: number): { out: number; y: number; depth: number; pitch: number } {
  const dz = (CONSOLE.lip[0] - CONSOLE.back[0]) * d, dy = (CONSOLE.back[1] - CONSOLE.lip[1]) * h, a = Math.atan2(dy, dz);
  return { out: CONSOLE.lip[0] * d - dz * 0.6 + Math.sin(a) * 0.045, y: CONSOLE.lip[1] * h + dy * 0.6 + Math.cos(a) * 0.045 - 0.03, depth: Math.hypot(dz, dy) * 0.56, pitch: a - Math.PI / 2 };
}

/** Standing or sitting console: sloped top for a screen, keys along the lip, lit kick space. Front is +z. */
const console_: Build = (k, { w, h, d, color }) => {
  const lz = CONSOLE.lip[0] * d, ly = CONSOLE.lip[1] * h, bz = CONSOLE.back[0] * d, by = CONSOLE.back[1] * h, a = Math.atan2(by - ly, lz - bz), run = Math.hypot(lz - bz, by - ly), glow: Finish = { color, surf: 'skin', glow: 2.6 };
  k.prism(SLATE, [[-d / 2 + 0.04, 0.1], [d * 0.24, 0.1], [d * 0.3, ly - 0.22], [lz + 0.03, ly - 0.1], [lz + 0.03, ly - 0.03], [bz, by - 0.03], [bz - 0.1, by - 0.02], [-d / 2 + 0.04, h * 0.7]], w - 0.16, { bevel: 0.025 });
  k.prism({ ...DARK, surf: 'leather' }, [[-d / 2 + 0.1, 0], [d * 0.18, 0], [d * 0.18, 0.12], [-d / 2 + 0.1, 0.12]], w - 0.3, { bevel: 0.01 });
  for (const s of [-1, 1]) k.prism(HULL, [[-d / 2, 0], [d * 0.3, 0], [d * 0.36, ly - 0.2], [lz + 0.05, ly - 0.08], [lz + 0.05, ly + 0.03], [bz, by + 0.03], [bz - 0.14, by + 0.02], [-d / 2, h * 0.72]], 0.13, { x: s * (w / 2 - 0.065), bevel: 0.03 }).box(glow, s * (w / 2 - 0.135), 0.45, d * 0.255, 0.02, 0.5, 0.02, 0.004);
  // On the slope: t runs from the lip to the back.
  const on = (f: Finish, x: number, t: number, bw: number, bd: number, out = 0.008, bh = 0.02, r = 0.006): void => void k.box(f, x, ly + (by - ly) * t + Math.cos(a) * out - 0.03, lz - (lz - bz) * t + Math.sin(a) * out, bw, bh, bd, r, [a, 0, 0]);
  on(DARK, 0, 0.6, w - 0.42, run * 0.62, 0.03);
  const n = Math.round((w - 0.5) / 0.115);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.5), lit = (i * 7) % 5;
    on(lit === 0 ? glow : lit === 3 ? AMBER : HULL, x, 0.13, 0.082, 0.05, 0.042, 0.02);
    if (i % 2) on(lit === 1 ? glow : DARK, x, 0.22, 0.082, 0.035, 0.04, 0.02);
  }
  k.box(glow, 0, 0.13, d * 0.2, w - 0.34, 0.02, 0.02, 0.004).box(STEEL, 0, ly - 0.06, lz + 0.045, w - 0.3, 0.03, 0.03, 0.01);
  for (let i = 0; i < Math.round(w / 0.8); i++) k.box({ ...SLATE, color: 0x4c5863 }, ((i + 0.5) / Math.round(w / 0.8) - 0.5) * (w - 0.34), h * 0.36, d * 0.262, 0.68, h * 0.4, 0.03, 0.02, [-0.09, 0, 0]);
};

/** Framed wall display; the live screen sits just in front of the dark glass. */
const display: Build = (k, { w, h, d }) => {
  k.box(SLATE, 0, h / 2, 0, w, h, d * 0.8, 0.05).box({ color: 0x0a0e12, surf: 'skin', rough: 0.12 }, 0, h / 2, d * 0.4, w - 0.16, h - 0.16, 0.03, 0.02);
  for (const s of [-1, 1]) k.box(HULL, s * (w / 2 - 0.04), h / 2, d * 0.1, 0.08, h * 0.8, d, 0.02).box(AMBER, s * (w / 2 - 0.04), h * 0.5, d * 0.62, 0.02, h * 0.3, 0.01, 0.003);
  k.box(DARK, 0, h - 0.02, d * 0.3, w * 0.4, 0.05, d * 0.6, 0.015);
};

/** Helm chair: shell, cushions, headrest, armrests with controls, on a swivel. Faces -z. */
const seat: Build = (k, { w, h, d }) => {
  k.cyl(DARK, 0, 0.04, 0, 0.34, 0.08, { seg: 28 }).cyl(STEEL, 0, 0.18, 0, 0.09, 0.24).box(DARK, 0, h * 0.62, 0.02, w * 0.8, 0.1, d * 0.8, 0.03);
  k.box(PAD, 0, h * 0.86, -0.02, w * 0.78, 0.15, d * 0.84, 0.06).box({ ...HULL, surf: 'paint' }, 0, 0.88, d * 0.58, w * 0.94, 0.86, 0.09, 0.06, [0.1, 0, 0]);
  k.box(PAD, 0, 0.82, d * 0.49, w * 0.74, 0.6, 0.1, 0.05, [0.1, 0, 0]).box(PAD, 0, 1.24, d * 0.56, w * 0.46, 0.17, 0.11, 0.05, [0.1, 0, 0]).box(COPPER, 0, 1.12, d * 0.635, w * 0.5, 0.03, 0.05, 0.01, [0.1, 0, 0]);
  for (const s of [-1, 1]) {
    k.box(DARK, s * w * 0.46, 0.58, 0.08, 0.05, 0.22, 0.34, 0.02).box({ ...HULL, surf: 'paint' }, s * w * 0.47, 0.7, 0.0, 0.11, 0.06, 0.46, 0.025).box(s > 0 ? COOL : AMBER, s * w * 0.47, 0.735, -0.14, 0.06, 0.01, 0.1, 0.003);
    k.pipe(STEEL, [[s * w * 0.47, 0.72, -0.2], [s * w * 0.47, 0.8, -0.23]], 0.014).ball(DARK, s * w * 0.47, 0.82, -0.235, 0.028);
    k.box(AMBER, s * w * 0.4, 0.95, d * 0.655, 0.02, 0.5, 0.012, 0.004, [0.1, 0, 0]);
  }
};

/** Round map table: faceted pedestal, lit seams, controls around the rim and a glass bed for the hologram. */
const maptable: Build = (k, { w, h }) => {
  const R = w / 2, seg = 48;
  k.cyl(DARK, 0, 0.05, 0, R * 0.7, 0.1, { seg }).cyl(SLATE, 0, h * 0.42, 0, R * 0.62, h * 0.7, { top: R * 0.76, seg: 12, bevel: 0.01 }).cyl(HULL, 0, h * 0.86, 0, R * 0.95, h * 0.14, { top: R, seg, bevel: 0.03 }).cyl(SLATE, 0, h * 0.96, 0, R * 0.985, h * 0.08, { top: R * 0.95, seg, bevel: 0.015 });
  k.at(new THREE.CylinderGeometry(R * 0.955, R * 0.955, 0.02, seg, 1, true), COOL, 0, h * 0.915, 0).at(new THREE.TorusGeometry(R * 0.72, 0.018, 8, seg).rotateX(Math.PI / 2), AMBER, 0, 0.11, 0);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    k.box(STEEL, c * R * 0.71, h * 0.43, s * R * 0.71, 0.05, h * 0.62, 0.07, 0.015, [0, -a, -0.19]).box(COOL, Math.cos(a + 0.26) * R * 0.692, h * 0.45, Math.sin(a + 0.26) * R * 0.692, 0.012, h * 0.3, 0.05, 0.004, [0, -a - 0.26, -0.19]);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, on = i % 10;
    if (on > 5) continue;
    k.box(on === 2 ? AMBER : on === 4 ? COOL : DARK, Math.cos(a) * R * 0.875, h + 0.006, Math.sin(a) * R * 0.875, 0.07, 0.02, 0.13, 0.006, [0, -a, 0]);
  }
  k.cyl({ color: 0x0a2438, surf: 'skin', rough: 0.3, glow: 0.35 }, 0, h + 0.005, 0, R * 0.8, 0.03, { seg, bevel: 0.008 });
  for (const [r, f] of [[0.795, COOL], [0.4, { ...COOL, glow: 1.2 }], [0.16, AMBER]] as [number, Finish][]) k.at(new THREE.RingGeometry(R * r - 0.012, R * r, 64).rotateX(-Math.PI / 2), f, 0, h + 0.024, 0);
};

/** Crew lockers with vents, name plates and a stowed case on top. Front is +z. */
const lockers: Build = (k, { w, h, d }) => {
  const n = Math.round(w / 0.7), step = (w - 0.1) / n;
  k.box(SLATE, 0, h / 2, -0.03, w, h, d - 0.1, 0.05).box(DARK, 0, 0.06, 0, w - 0.1, 0.12, d - 0.06, 0.02);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.1), z = d / 2 - 0.05;
    k.box(HULL, x, h * 0.53, z, step - 0.05, h * 0.84, 0.07, 0.035).box(i % 3 === 1 ? { color: 0x9c5a30, surf: 'paint' } : { color: 0x2f6076, surf: 'paint' }, x, h * 0.83, z + 0.036, step - 0.18, 0.1, 0.012, 0.004);
    for (let j = 0; j < 4; j++) k.box(DARK, x, h * 0.2 + j * 0.055, z + 0.036, step - 0.24, 0.022, 0.01, 0.003);
    k.box(DARK, x + step * 0.3, h * 0.52, z + 0.045, 0.045, 0.24, 0.03, 0.01).box(i === 2 ? RED : { ...COOL, color: 0x7be3a0 }, x + step * 0.3, h * 0.6, z + 0.062, 0.02, 0.02, 0.006, 0.002);
  }
  k.box({ color: 0x55684e, surf: 'paint' }, -w * 0.24, h + 0.17, 0, 1.0, 0.34, 0.56, 0.05).box(DARK, -w * 0.24, h + 0.18, 0.285, 0.22, 0.05, 0.03, 0.01).box(COPPER, w * 0.18, h + 0.1, 0.05, 0.5, 0.2, 0.4, 0.03);
};

/** Weapon rack: pegged backing with cradles and a lamp. The guns are hung on it by the scene. Front is +z. */
const rack: Build = (k, { w, h, d }) => {
  k.box(DARK, 0, h / 2, 0, w, h, d * 0.5, 0.04);
  for (let i = 0; i < 4; i++) k.box({ ...SLATE, color: 0x2d353d }, 0, h * (0.16 + i * 0.22), d * 0.27, w - 0.14, h * 0.17, 0.03, 0.015);
  for (const s of [-1, 1]) k.box(HULL, s * (w / 2 - 0.05), h / 2, 0.02, 0.1, h, d * 0.8, 0.03);
  k.box(HULL, 0, h - 0.04, d * 0.3, w, 0.09, d * 0.9, 0.025).box(COOL, 0, h - 0.09, d * 0.42, w - 0.3, 0.02, 0.08, 0.006).box(HULL, 0, 0.05, d * 0.25, w, 0.1, d * 0.8, 0.025);
  for (const y of RACK_ROWS) for (const x of [-0.26, 0.16]) k.box(STEEL, x * w, y * h - 0.06, d * 0.45, 0.05, 0.05, d * 0.5, 0.012).box(PAD, x * w, y * h - 0.03, d * 0.55, 0.06, 0.03, d * 0.28, 0.01);
};
/** Heights of the gun cradles as a share of the rack. */
export const RACK_ROWS = [0.26, 0.5, 0.74];

/** Requisition kiosk: pedestal with a tilted head. Front is +z. */
const kiosk: Build = (k, { w, h, d }) => {
  k.box(DARK, 0, 0.05, 0, w, 0.1, d, 0.03).prism(HULL, [[-d * 0.42, 0.08], [d * 0.34, 0.08], [d * 0.2, h * 0.7], [d * 0.46, h * 0.88], [d * 0.46, h * 0.94], [-d * 0.4, h * 1.06], [-d * 0.42, h * 0.6]], w - 0.08, { bevel: 0.03 });
  k.box(SLATE, 0, h * 0.4, d * 0.29, w * 0.62, h * 0.44, 0.04, 0.02, [-0.16, 0, 0]).box(AMBER, 0, h * 0.7, d * 0.27, w * 0.6, 0.02, 0.02, 0.004).box({ color: shade(0x9c5a30, 1), surf: 'paint' }, 0, h * 0.24, d * 0.345, w * 0.5, 0.07, 0.02, 0.006, [-0.16, 0, 0]);
  for (let i = 0; i < 6; i++) k.box(i === 4 ? AMBER : DARK, (i / 5 - 0.5) * w * 0.7, h * 0.965, d * 0.3, 0.07, 0.03, 0.06, 0.008, [0.14, 0, 0]);
};

/** Partition between the bridge and the armory, open-framed at the top. */
const partition: Build = (k, { w, h, d }) => {
  k.box(SLATE, 0, h / 2, 0, w, h, d * 0.5, 0.03).box(HULL, -w / 2 + 0.13, h / 2, 0, 0.26, h, d, 0.06).box(AMBER, -w / 2 - 0.006, h * 0.42, 0, 0.03, h * 0.62, 0.05, 0.004);
  for (const s of [-1, 1]) {
    k.box(PAD, 0.13, 0.57, s * d * 0.3, w - 0.34, 0.68, 0.1, 0.05).box(HULL, 0.13, 1.8, s * d * 0.29, w - 0.36, 1.3, 0.09, 0.05).box(AMBER, 0.13, 1.03, s * d * 0.32, w - 0.36, 0.028, 0.04, 0.004).box(DARK, 0.13, 0.1, s * d * 0.32, w - 0.3, 0.2, 0.1, 0.03);
    k.box({ color: 0xffe2bc, surf: 'skin', glow: 3 }, 0.13, 2.62, s * d * 0.34, w - 0.4, 0.03, 0.05, 0.004).box(HULL, 0.13, 3.2, s * d * 0.29, w - 0.36, 1.0, 0.09, 0.05);
  }
  k.box({ color: 0x9c5a30, surf: 'paint' }, w * 0.12, 1.85, -d * 0.42, 1.0, 0.7, 0.02, 0.01);
};

export const STATIONS: Record<string, Build> = { console: console_, display, seat, maptable, lockers, rack, kiosk, partition };
