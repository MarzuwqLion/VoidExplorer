import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { XZ } from '../../data/layouts';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

/**
 * The machine hall under the gantry: steel columns with ribbed sheet between them, a ribbon of windows, and in every bay a
 * shutter, a door, louvres or pipes. Lamps, painted numbers and settled snow follow the same plan of its bays.
 */
type Kind = 'shutter' | 'door' | 'vents' | 'pipes' | 'plain';
type V3 = [number, number, number];
const ORDER: readonly Kind[] = ['pipes', 'shutter', 'door', 'shutter', 'vents', 'shutter', 'door', 'plain', 'pipes', 'shutter'];
/** Length of a bay, how far the sheet stands behind the front, heights of plinth, window band and eaves (from the top), column width, and how deep the ribs are (m). */
const BAY = 6.2, SET = 0.34, PLINTH = 0.86, GLASS: [number, number] = [4.6, 5.7], EAVES = 0.55, COLUMN = 0.44, RIB = 0.035;
/** Roofs over shutters and doors: width, depth, height at the wall, and how far they slope down to the front. */
const CANOPY = { shutter: { x: 0, w: 5, d: 1.45, y: 4.06, fall: 0.16 }, door: { x: -1.2, w: 1.9, d: 0.95, y: 2.86, fall: 0.1 } };
const DOOR = { w: 1.08, h: 2.25 };
/** Shutter opening, and how far its slats and posts stand in front of the ribs. */
export const SHUTTER = { w: 4.2, h: 3.4, off: -0.06 + 0.03 - RIB, post: 0.19 - RIB };
/** Edges that paint and stains keep to: window sill and head, eaves, top of the plinth and how far it stands in front of the ribs. */
export const EDGE = { sill: GLASS, eaves: (h: number): number => h - EAVES, plinth: PLINTH - 0.14, foot: 0.24 - RIB };

export interface Bay {
  kind: Kind;
  /** Middle of the bay along the wall. */
  x: number;
  /** Shutters are numbered from the left. */
  no: number | null;
  w: number;
  /** Where in the bay a door stands, from its middle. */
  door: number;
}
function plan(w: number): Bay[] {
  const n = Math.max(1, Math.round(w / BAY)), step = w / n;
  let no = 0;
  return Array.from({ length: n }, (_, i) => {
    const kind: Kind = n === 1 ? 'vents' : ORDER[i % ORDER.length];
    return { kind, x: -w / 2 + (i + 0.5) * step, no: kind === 'shutter' ? ++no : null, w: step - COLUMN, door: CANOPY.door.x };
  });
}

/** A bay as it stands in the world. */
export interface HallBay extends Bay {
  /** Foot of the sheet in the middle of the bay, crest of its ribs. */
  o: V3;
  h: number;
  out: XZ;
  right: XZ;
  /** Where the lamp under its roof hangs, and how far in front of the wall. */
  lamp: V3 | null;
  hung: number;
  /** The roof over it: middle, width, depth and fall. */
  canopy: { at: V3; w: number; d: number; fall: number } | null;
}
/** Every bay of a hall. Halls longer in z are built along x and turned a quarter, like walls. */
export function hallBays(p: { x: number; y?: number; z: number; w: number; h: number; d: number; rotY?: number }): HallBay[] {
  const turn = p.d > p.w, w = turn ? p.d : p.w, d = turn ? p.w : p.d, a = (p.rotY ?? 0) + (turn ? Math.PI / 2 : 0), c = Math.cos(a), s = Math.sin(a);
  const at = (x: number, y: number, z: number): V3 => [p.x + x * c + z * s, (p.y ?? 0) + y, p.z - x * s + z * c], face = d / 2 - SET + RIB;
  return plan(w).map((b): HallBay => {
    const r = b.kind === 'shutter' || b.kind === 'door' ? CANOPY[b.kind] : null, hung = r ? r.d * 0.6 : 0;
    return {
      ...b, h: p.h, o: at(b.x, 0, face), out: { x: s, z: c }, right: { x: c, z: -s }, hung,
      lamp: r && at(b.x + r.x, r.y - 0.3, face + hung),
      canopy: r && { at: at(b.x + r.x, r.y - r.fall / 2 + 0.05, face + r.d / 2), w: r.w, d: r.d, fall: r.fall },
    };
  });
}

const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x868f97, surf: 'metal' };
const ORANGE: Finish = { color: 0xc8742a, surf: 'paint' };
const RUST: Finish = { color: 0x8a5034, surf: 'metal', rough: 0.75 };
const RUBBER: Finish = { color: 0x141517, surf: 'leather', rough: 0.9 };
const LAMP: Finish = { color: 0xffe2b0, surf: 'skin', glow: 5 };
const RED: Finish = { color: 0xff4a30, surf: 'skin', glow: 3.5 };
const TEAL: Finish = { color: 0x5fe0d0, surf: 'skin', glow: 2.2 };
const ICE: Finish = { color: 0xcfe6f6, surf: 'ice', rough: 0.08 };
const BLIND: Finish = { color: 0x0d1116, surf: 'skin', rough: 0.12 };

/** Ribbed steel sheet, w by h, facing +z, ribs upright. */
function sheet(w: number, h: number, pitch: number, deep = RIB): THREE.BufferGeometry {
  const n = Math.max(1, Math.round(w / pitch)), p = w / n, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const line = [[0, 0]];
  for (let i = 0; i < n; i++) line.push([(i + 0.3) * p, 0], [(i + 0.4) * p, deep], [(i + 0.9) * p, deep], [(i + 1) * p, 0]);
  for (let i = 0; i + 1 < line.length; i++) {
    const [x0, z0] = line[i], [x1, z1] = line[i + 1], l = Math.hypot(x1 - x0, z1 - z0), b = pos.length / 3;
    for (const [x, z] of [[x0, z0], [x1, z1]]) for (const y of [-h / 2, h / 2]) {
      pos.push(x - w / 2, y, z);
      nor.push(-(z1 - z0) / l, 0, (x1 - x0) / l);
    }
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Icicles of uneven length along an edge. */
function icicles(k: Kit, x0: number, x1: number, y: number, z: number, per: number, long: number): void {
  // Their own chance, so that phones, which get fewer, still light the same windows.
  const r = new Rng(Math.round(Math.abs(x0) * 31 + y * 7));
  for (let i = 0, n = Math.round((x1 - x0) * per); i < n; i++) {
    const l = long * Math.pow(r.next(), 2.2) + 0.06, w = 0.008 + l * 0.045;
    k.at(new THREE.CylinderGeometry(w, 0.002, l, active.q.id === 'low' ? 3 : 5, 1, true), ICE, r.range(x0, x1), y - l / 2, z + r.range(-0.015, 0.015));
  }
}

/** Sheet-steel roof on brackets, hung from the wall by rods, with a lamp beneath. */
function canopy(k: Kit, x: number, z: number, o: { w: number; d: number; y: number; fall: number }, lit: number): void {
  const tilt = Math.atan2(o.fall, o.d), low = active.q.id === 'low', len = Math.hypot(o.d, o.fall), y = o.y - o.fall / 2, zm = z + o.d / 2, out = z + o.d;
  k.at(sheet(o.w, len, low ? 0.6 : 0.3, 0.025), { color: 0x5f6a70, surf: 'metal' }, x, y + 0.015, zm, -Math.PI / 2 + tilt, 0, 0).box({ color: 0x3f464c, surf: 'metal' }, x, y - 0.01, zm, o.w, 0.03, len, 0.005, [tilt, 0, 0]);
  k.box(ORANGE, x, o.y - o.fall - 0.03, out, o.w + 0.06, 0.16, 0.05, 0.012).box(DARK, x, o.y - 0.06, z + 0.03, o.w, 0.12, 0.08, 0.02);
  const n = Math.max(2, Math.round(o.w / 1.6) + 1);
  for (let i = 0; i < n; i++) {
    const px = x + (i / (n - 1) - 0.5) * (o.w - 0.16);
    k.box(DARK, px, y - 0.08, zm, 0.06, 0.13, len - 0.06, 0.012, [tilt, 0, 0]);
    if (i === 0 || i === n - 1) k.pipe(STEEL, [[px, o.y + o.d * 0.42, z + 0.02], [px, o.y - o.fall + 0.05, out - 0.12]], 0.016, { sides: 5 });
  }
  k.box(DARK, x, y - 0.17, z + o.d * 0.6, lit + 0.12, 0.09, 0.16, 0.02).box(LAMP, x, y - 0.225, z + o.d * 0.6, lit, 0.03, 0.1, 0.01);
  icicles(k, x - o.w / 2, x + o.w / 2, o.y - o.fall - 0.1, out, low ? 2 : 5, 0.42);
}

/** Ladder with safety hoops, up to the gantry. */
function ladder(k: Kit, x: number, z: number, y0: number, y1: number): void {
  const low = active.q.id === 'low', f: Finish = { color: 0xc9a23a, surf: 'paint' };
  for (const s of [-1, 1]) k.pipe(f, [[x + s * 0.23, y0, z], [x + s * 0.23, y1, z]], 0.022, { sides: 5 });
  for (let y = y0 + 0.15; y < y1; y += low ? 0.6 : 0.3) k.box(f, x, y, z, 0.46, 0.024, 0.024, 0.004);
  const hoop = (y: number): V3[] => [[-0.23, 0], [-0.34, 0.24], [-0.24, 0.55], [0, 0.68], [0.24, 0.55], [0.34, 0.24], [0.23, 0]].map(([a, b]): V3 => [x + a, y, z + b]);
  for (let y = y0 + 1; y < y1; y += 1.05) k.pipe(f, hoop(y), 0.014, { sides: 4 });
  for (const [a, b] of [[-0.24, 0.55], [0, 0.68], [0.24, 0.55]]) k.pipe(f, [[x + a, y0 + 1, z + b], [x + a, y1 - 0.1, z + b]], 0.011, { sides: 4 });
  for (let y = y0 + 0.4; y < y1; y += 1.7) for (const s of [-1, 1]) k.box(DARK, x + s * 0.23, y, z - 0.1, 0.03, 0.05, 0.2, 0.006);
}

type Put = (k: Kit, r: Rng, b: Bay, z: number, skin: Finish) => void;
/** Sheet over part of a bay, from the plinth to the windows. Leaves room for what the bay holds. */
const clad = (k: Kit, skin: Finish, x0: number, x1: number, y0: number, y1: number, z: number): void => void k.at(sheet(x1 - x0, y1 - y0, active.q.id === 'low' ? 0.6 : 0.3), skin, (x0 + x1) / 2, (y0 + y1) / 2, z);
const plinth = (k: Kit, x0: number, x1: number, z: number): void => void k.prism({ color: 0x6e7076, surf: 'concrete' }, [[z - 0.1, 0], [z + 0.24, 0], [z + 0.24, PLINTH - 0.12], [z + 0.1, PLINTH], [z - 0.1, PLINTH]], x1 - x0, { x: (x0 + x1) / 2, bevel: active.q.id === 'low' ? 0 : 0.02 });

const FILL: Record<Kind, Put> = {
  shutter: (k, _r, b, z, skin) => {
    const { w: W, h: H } = SHUTTER, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, half = W / 2 + 0.2, open = b.no === 1 ? 0.62 : 0;
    clad(k, skin, x0, b.x - half, PLINTH, GLASS[0], z);
    clad(k, skin, b.x + half, x1, PLINTH, GLASS[0], z);
    clad(k, skin, b.x - half, b.x + half, H + 0.5, GLASS[0], z);
    plinth(k, x0, b.x - half, z);
    plinth(k, b.x + half, x1, z);
    // Slats in their rails, a rubber foot, the drum above.
    k.at(sheet(H - open, W, active.q.id === 'low' ? 0.28 : 0.14, 0.03), { color: 0x7b858a, surf: 'metal', rough: 0.55 }, b.x, (H + open) / 2, z - 0.06, 0, 0, Math.PI / 2);
    k.box(DARK, b.x, open + 0.07, z - 0.03, W, 0.14, 0.09, 0.02).box(RUBBER, b.x, open + 0.01, z - 0.03, W, 0.05, 0.06, 0.01);
    for (const s of [-1, 1]) k.box({ color: 0x3a4147, surf: 'panel' }, b.x + s * (W / 2 + 0.09), H / 2, z + 0.06, 0.22, H, 0.26, 0.03);
    k.box({ color: 0x4a5258, surf: 'panel' }, b.x, H + 0.24, z + 0.1, W + 0.42, 0.5, 0.36, 0.05).box(ORANGE, b.x, H + 0.05, z + 0.29, W + 0.42, 0.07, 0.03, 0.008).box(RED, b.x + W / 2 - 0.1, H + 0.28, z + 0.3, 0.16, 0.12, 0.08, 0.03);
    if (open) {
      // Work going on inside: a lit floor, and the feet of things standing on it.
      k.box({ color: 0xffb765, surf: 'skin', glow: 1.5 }, b.x, open / 2, z - 0.09, W, open, 0.02, 0.001);
      for (const [x, w] of [[-1.5, 0.7], [-0.35, 0.12], [-0.08, 0.12], [1.2, 1.1]]) k.box({ color: 0x14100c, surf: 'metal' }, b.x + x, open / 2 - 0.05, z - 0.065, w, open, 0.03, 0.005);
    }
    for (const s of [-1, 1]) {
      const px = b.x + s * (W / 2 + 0.42);
      k.cyl({ color: 0xc99a2e, surf: 'paint' }, px, 0.5, z + 0.21, 0.1, 1, { seg: 12, bevel: 0.03 });
      for (const y of active.q.id === 'low' ? [0.66] : [0.42, 0.74]) k.cyl({ color: 0x1a1b1d, surf: 'paint' }, px, y, z + 0.21, 0.104, 0.13, { seg: 12, bevel: 0 });
    }
    // Number plate and push buttons beside the opening.
    k.box({ color: 0x3a5a86, surf: 'paint' }, b.x, H + 0.26, z + 0.285, 0.9, 0.42, 0.02, 0.006);
    k.box({ color: 0xc9a23a, surf: 'paint' }, b.x + W / 2 + 0.42, 1.45, z + 0.09, 0.2, 0.34, 0.12, 0.02).box(RED, b.x + W / 2 + 0.42, 1.38, z + 0.16, 0.06, 0.06, 0.03, 0.01).box(TEAL, b.x + W / 2 + 0.42, 1.52, z + 0.16, 0.06, 0.06, 0.03, 0.01);
    canopy(k, b.x, z, CANOPY.shutter, 2.4);
  },
  door: (k, _r, b, z, skin) => {
    const { w: W, h: H } = DOOR, x = b.x + CANOPY.door.x, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, half = W / 2 + 0.12;
    clad(k, skin, x0, x - half, PLINTH, H + 0.12, z);
    clad(k, skin, x + half, x1, PLINTH, H + 0.12, z);
    clad(k, skin, x0, x1, H + 0.12, GLASS[0], z);
    plinth(k, x0, x - half, z);
    plinth(k, x + half, x1, z);
    const leaf: Finish = { color: 0x3d6468, surf: 'paint', rough: 0.55 };
    k.box({ color: 0x33393e, surf: 'metal' }, x, H / 2 + 0.05, z - 0.02, W + 0.24, H + 0.12, 0.14, 0.02).box(leaf, x, H / 2 + 0.02, z + 0.05, W, H, 0.07, 0.015).box({ ...leaf, color: shade(leaf.color, 0.75) }, x, 0.75, z + 0.088, W * 0.74, 0.8, 0.02, 0.006);
    k.box({ color: 0xffc27a, surf: 'skin', glow: 1.4 }, x + 0.2, 1.62, z + 0.088, 0.22, 0.6, 0.015, 0.004).box(DARK, x + 0.2, 1.62, z + 0.097, 0.025, 0.6, 0.015, 0.002).box(STEEL, x - 0.4, 1.05, z + 0.12, 0.05, 0.3, 0.05, 0.015).box(STEEL, x, 0.12, z + 0.09, W * 0.94, 0.2, 0.015, 0.004);
    k.box(DARK, x + 0.86, 1.35, z + 0.08, 0.17, 0.28, 0.08, 0.02).box(TEAL, x + 0.86, 1.41, z + 0.125, 0.1, 0.07, 0.01, 0.003);
    // Switch cabinet with its cables going up to the tray.
    const cx = b.x + 0.75;
    k.box({ color: 0x8b9389, surf: 'paint' }, cx, 1.62, z + 0.12, 1.15, 1.45, 0.26, 0.035);
    for (const s of [-1, 1]) k.box({ color: 0x7c847a, surf: 'paint' }, cx + s * 0.28, 1.62, z + 0.255, 0.5, 1.3, 0.02, 0.008).box(DARK, cx + s * 0.07, 1.6, z + 0.275, 0.03, 0.16, 0.03, 0.006).vent({ color: 0x6c746a, surf: 'metal' }, cx + s * 0.28, 1.15, z + 0.262, 0.34, 0.22, 0, 4);
    k.box({ color: 0xe0b62e, surf: 'paint' }, cx - 0.28, 2.05, z + 0.268, 0.16, 0.16, 0.006, 0.001, [0, 0, 0.785]).box(RED, cx + 0.4, 2.2, z + 0.268, 0.04, 0.04, 0.02, 0.008);
    for (const [o, s] of [[-0.3, 0.035], [-0.18, 0.025], [0.1, 0.035], [0.3, 0.025]]) k.pipe(RUBBER, [[cx + o, 2.3, z + 0.12], [cx + o, 4.25, z + 0.14]], s, { sides: 6 });
    ladder(k, b.x + 2.2, z + 0.24, 2.3, 7.7);
    canopy(k, x, z, CANOPY.door, 0.7);
  },
  vents: (k, _r, b, z, skin) => {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, W = Math.min(2.1, b.w * 0.42);
    clad(k, skin, x0, x1, PLINTH, GLASS[0], z);
    plinth(k, x0, x1, z);
    for (const s of [-1, 1]) {
      const x = b.x + s * b.w * 0.24;
      k.box(DARK, x, 1.98, z + 0.07, W + 0.2, 1.9, 0.12, 0.03).vent({ color: 0x5c666c, surf: 'metal' }, x, 1.98, z + 0.14, W, 1.7, 0, 9);
      // A duct from each, up and into the wall.
      k.box({ color: 0x79838a, surf: 'metal' }, x, 3.4, z + 0.2, 0.74, 1.0, 0.36, 0.03);
      for (const y of [2.95, 3.4, 3.86]) k.box(STEEL, x, y, z + 0.2, 0.84, 0.05, 0.44, 0.01);
    }
    k.box(ORANGE, b.x, 0.98, z + 0.09, b.w * 0.94, 0.08, 0.1, 0.02).bolts(STEEL, b.x - b.w * 0.44, b.x + b.w * 0.44, 2.84, z + 0.14, 9, 0.022);
  },
  pipes: (k, r, b, z, skin) => {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, top = GLASS[0] - 0.05;
    clad(k, skin, x0, x1, PLINTH, GLASS[0], z);
    plinth(k, x0, x1, z);
    const run: [number, number, Finish][] = [[-2.2, 0.14, STEEL], [-1.78, 0.07, RUST], [-1.55, 0.07, RUST], [0.1, 0.13, { color: 0x6d7a80, surf: 'paint' }], [0.62, 0.09, STEEL], [1.95, 0.12, RUST]];
    for (const [x, s, f] of run) {
      k.pipe(f, [[b.x + x, PLINTH - 0.2, z + 0.06 + s], [b.x + x, top, z + 0.06 + s]], s, { sides: 10 });
      for (const y of active.q.id === 'low' ? [2.7] : [1.35, 2.7, 3.9]) k.cyl(DARK, b.x + x, y, z + 0.06 + s, s * 1.22, 0.07, { seg: 12, bevel: 0.01 }).box(DARK, b.x + x, y, z + 0.05, s * 2 + 0.16, 0.05, 0.08, 0.008);
    }
    // A header joining two of them, with valve wheel and gauges.
    k.pipe(STEEL, [[b.x - 2.2, 3.2, z + 0.2], [b.x + 0.1, 3.2, z + 0.2]], 0.085, { sides: 8 });
    k.at(new THREE.TorusGeometry(0.2, 0.022, 6, 16), { color: 0xb23a24, surf: 'paint' }, b.x + 0.1, 1.9, z + 0.36).box({ color: 0xb23a24, surf: 'paint' }, b.x + 0.1, 1.9, z + 0.36, 0.38, 0.03, 0.02, 0.005).box({ color: 0xb23a24, surf: 'paint' }, b.x + 0.1, 1.9, z + 0.36, 0.03, 0.38, 0.02, 0.005).pipe(STEEL, [[b.x + 0.1, 1.9, z + 0.26], [b.x + 0.1, 1.9, z + 0.37]], 0.03, { sides: 6 });
    for (const x of [-0.75, -1.1]) k.cyl(DARK, b.x + x, 3.42, z + 0.24, 0.1, 0.06, { rot: [Math.PI / 2, 0, 0], seg: 14 }).cyl({ color: 0xe9e4d2, surf: 'skin', glow: 0.5 }, b.x + x, 3.42, z + 0.275, 0.082, 0.01, { rot: [Math.PI / 2, 0, 0], seg: 14, bevel: 0 });
    if (r.chance(0.8)) k.box({ color: 0x8b9389, surf: 'paint' }, b.x + 1.3, 1.6, z + 0.1, 0.55, 0.8, 0.2, 0.03).box(TEAL, b.x + 1.3, 1.78, z + 0.205, 0.26, 0.12, 0.01, 0.003);
  },
  plain: (k, _r, b, z, skin) => {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, dx = b.w - 0.3, dy = GLASS[0] - PLINTH - 0.3, len = Math.hypot(dx, dy), a = Math.atan2(dy, dx), y = (PLINTH + GLASS[0]) / 2;
    clad(k, skin, x0, x1, PLINTH, GLASS[0], z);
    plinth(k, x0, x1, z);
    for (const s of [-1, 1]) k.box({ color: 0x4c545a, surf: 'metal' }, b.x, y, z + 0.08 + s * 0.012, len, 0.13, 0.024, 0.004, [0, 0, s * a]);
    k.box({ color: 0x4c545a, surf: 'metal' }, b.x, y, z + 0.1, 0.42, 0.42, 0.03, 0.006).bolts(STEEL, b.x - 0.13, b.x + 0.13, y + 0.1, z + 0.12, 3, 0.02).bolts(STEEL, b.x - 0.13, b.x + 0.13, y - 0.1, z + 0.12, 3, 0.02);
  },
};

/** Panes between bars, some lit, some dark. */
function windows(k: Kit, r: Rng, b: Bay, z: number): void {
  const [y0, y1] = GLASS, cols = Math.max(2, Math.round(b.w / 1.15)), pw = b.w / cols, ph = (y1 - y0) / 2, on = r.chance(0.72);
  for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) {
    const lit = on && r.chance(0.86), f: Finish = lit ? { color: j ? 0xffc684 : 0xffb869, surf: 'skin', glow: r.range(0.75, 1.45) } : BLIND;
    k.at(new THREE.PlaneGeometry(pw, ph), f, b.x - b.w / 2 + (i + 0.5) * pw, y0 + (j + 0.5) * ph, z - 0.03);
  }
  const bar: Finish = { color: 0x2b3136, surf: 'metal' };
  for (let i = 0; i <= cols; i++) k.box(bar, b.x - b.w / 2 + i * pw, (y0 + y1) / 2, z, 0.055, y1 - y0, 0.08, 0.008);
  k.box(bar, b.x, (y0 + y1) / 2, z, b.w, 0.045, 0.07, 0.008);
  for (const y of [y0, y1]) k.box({ color: 0x4a5258, surf: 'metal' }, b.x, y, z + 0.03, b.w + 0.1, 0.13, 0.16, 0.02);
}

export const housing = (k: Kit, { w, h, d, color }: ModelBox): void => {
  const r = new Rng(Math.round(w * 97 + h * 31 + d * 13 + (color % 101))), bays = plan(w), step = w / bays.length, f = d / 2, z = f - SET, low = active.q.id === 'low', eaves = h - EAVES;
  const skin: Finish = { color: 0x7f8b8c, surf: 'paint', rough: 0.62, metal: 0.15 }, dim: Finish = { ...skin, color: shade(skin.color, 0.8) }, conc: Finish = { color, surf: 'concrete' };
  k.box({ color: 0x16191c, surf: 'concrete' }, 0, h / 2, -(SET + 0.06) / 2, w - 0.1, h - 0.04, d - SET - 0.14, 0.02);
  // Ends: the same sheet and plinth on both.
  for (const s of [-1, 1]) {
    k.at(sheet(d - SET - 0.05, eaves - PLINTH, 0.3), skin, s * (w / 2 - 0.05), (eaves + PLINTH) / 2, -SET / 2, 0, (s * Math.PI) / 2, 0);
    k.box(conc, s * (w / 2 - 0.12), PLINTH / 2, -0.05, 0.3, PLINTH, d - 0.12, 0.04).box({ color: 0x4c545a, surf: 'metal' }, s * (w / 2 - 0.03), h / 2, -f + 0.14, 0.12, h, 0.2, 0.02);
  }
  for (const b of bays) {
    FILL[b.kind](k, r, b, z, skin);
    windows(k, r, b, z);
    clad(k, dim, b.x - b.w / 2, b.x + b.w / 2, GLASS[1], eaves, z);
  }
  // Columns on concrete feet, bolted down.
  for (let i = 0; i <= bays.length; i++) {
    const x = Math.max(-w / 2 + COLUMN / 2, Math.min(w / 2 - COLUMN / 2, -w / 2 + i * step)), iron: Finish = { color: 0x59636a, surf: 'paint', rough: 0.6 };
    k.box(conc, Math.max(0.33 - w / 2, Math.min(w / 2 - 0.33, x)), 0.5, z + SET / 2 - 0.05, 0.66, 1, SET + 0.08, 0.05).box(DARK, x, 1.02, z + 0.16, 0.5, 0.05, 0.3, 0.01).bolts(STEEL, x - 0.19, x + 0.19, 1.07, z + 0.27, 2, 0.026);
    k.box(iron, x, (h + 1) / 2, z + 0.29, COLUMN, h - 1, 0.04, 0.01).box(iron, x, (h + 1) / 2, z + 0.15, 0.05, h - 1, 0.26, 0.004).box(iron, x, (h + 1) / 2, z + 0.03, COLUMN, h - 1, 0.04, 0.01);
    if (!low) for (const y of [2.4, 3.9, 5.75]) k.box(iron, x, y, z + 0.16, COLUMN - 0.03, 0.03, 0.24, 0.004);
    // Every other column carries a downpipe.
    if (i % 2 && bays.length > 1) k.pipe({ color: 0x6f5a48, surf: 'metal' }, [[x + 0.32, eaves + 0.05, z + 0.3], [x + 0.32, eaves - 0.25, z + 0.14], [x + 0.32, 0.4, z + 0.14], [x + 0.32, 0.22, z + 0.26]], 0.06, { smooth: false, sides: 8 });
  }
  // Eaves: fascia, stripe and gutter with ice hanging from it; below the windows a tray of cables.
  k.box({ color: 0x4d565c, surf: 'panel' }, 0, h - EAVES / 2, z + 0.12, w, EAVES, 0.42, 0.03).box(ORANGE, 0, h - EAVES + 0.12, z + 0.335, w, 0.1, 0.02, 0.005).box({ color: 0x3f464c, surf: 'metal' }, 0, eaves + 0.02, z + 0.31, w, 0.14, 0.16, 0.05);
  icicles(k, -w / 2 + 0.1, w / 2 - 0.1, eaves - 0.04, z + 0.35, low ? 1.2 : 3.2, 0.75);
  if (bays.length === 1) return;
  const y = 4.36;
  for (const o of [0.08, 0.3]) k.box(DARK, 0, y, z + o, w - 0.2, 0.08, 0.02, 0.004);
  for (const [o, s, c] of [[0.13, 0.03, 0x1a1b1d], [0.2, 0.038, 0x7a3a24], [0.265, 0.026, 0x1f2a33]]) k.pipe({ color: c, surf: 'leather', rough: 0.8 }, [[-w / 2 + 0.2, y, z + o], [w / 2 - 0.2, y, z + o]], s, { sides: 6 });
  for (let i = 0, n = Math.round(w / (low ? 3 : 1.5)); i < n; i++) k.box(DARK, ((i + 0.5) / n - 0.5) * (w - 0.4), y - 0.045, z + 0.19, 0.05, 0.02, 0.26, 0.003);
};
