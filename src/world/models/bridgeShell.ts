import * as THREE from 'three';
import { BRIDGE } from '../../data/layouts';
import type { Finish } from '../meshBuilder';
import { Kit } from './kit';

const W = BRIDGE.halfX, L = BRIDGE.halfZ, H = BRIDGE.height;
const HULL: Finish = { color: 0xb9c0c6, surf: 'panel', rough: 0.55, metal: 0.12 };
const PALE: Finish = { color: 0xd6dade, surf: 'paint', rough: 0.5, metal: 0.05 };
const SLATE: Finish = { color: 0x39434d, surf: 'panel', rough: 0.5, metal: 0.35 };
const DARK: Finish = { color: 0x20262c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8c959d, surf: 'metal', rough: 0.4 };
const PAD: Finish = { color: 0x5e3b28, surf: 'leather', rough: 0.6 };
const COPPER: Finish = { color: 0xb87a4c, surf: 'metal', rough: 0.35 };
const AMBER: Finish = { color: 0xffa53a, surf: 'skin', glow: 2.6 };
const COVE: Finish = { color: 0xffe2bc, surf: 'skin', glow: 3.2 };
const COOL: Finish = { color: 0xbfe0ff, surf: 'skin', glow: 3 };
const BLACK: Finish = { color: 0x0a0c0f, surf: 'metal', rough: 0.7 };

/** Where the wall starts to lean in, and where it meets the ceiling. */
const KNEE = 2.62, BROW = 4.35, TOP = H - 0.14;
/** Frames along the room, placed clear of the stations. */
const RIBS = [-8.72, -6.3, -3.5, -0.5, 2.4, 6.15, 8.86];
/** Light troughs in the ceiling (distance from the middle, width), the lines along the walls (height, how far proud) and the ring over the map table. */
const TROUGH = { x: 2.2, w: 0.3 }, AMBER_LINE = { y: 1.03, out: 0.165 }, COVE_LINE = { y: KNEE - 0.005, out: 0.17 }, HALO = { r: 1.75, y: 3.42, drop: 0.085, w: 0.035 };
/** Where the room's lamps are and what they give off, for whatever mirrors them. */
export const SHELL_LAMPS = {
  top: TOP + 0.03, ribs: RIBS, ribDeep: 0.26, trough: TROUGH, wall: W,
  amber: { ...AMBER_LINE, w: 0.028, finish: AMBER }, cove: { ...COVE_LINE, w: 0.03, finish: COVE }, cool: COOL,
};

/** Solid from an outline in x-y (with optional hole), depth along z, centred on z. */
function slab(k: Kit, f: Finish, pts: [number, number][], z: number, depth: number, hole?: [number, number][], bevel = 0.03): void {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p))));
  k.add(new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 }).translate(0, 0, z - depth / 2 + bevel), f);
}
/** Arched frame following walls, lean and ceiling; t is how far it stands proud of them. */
function rib(k: Kit, f: Finish, z: number, depth: number, t: number): void {
  slab(k, f, [[W, 0], [W, H], [-W, H], [-W, 0], [-W + t, 0], [-W + t, KNEE - 0.05], [-BROW + t * 0.6, TOP - t], [BROW - t * 0.6, TOP - t], [W - t, KNEE - 0.05], [W - t, 0]], z, depth);
}

/** One bay of side wall between two frames. */
function bay(k: Kit, s: number, z0: number, z1: number, kind: number): void {
  const len = z1 - z0 - 0.3, z = (z0 + z1) / 2, at = (f: Finish, proud: number, y: number, h: number, l: number, dz = 0, t = 0.1, r = 0.03): void => void k.box(f, s * (W - proud), y, z + dz, t, h, l, r);
  k.box(DARK, s * (W + 0.02), H / 2, z, 0.1, H, z1 - z0, 0);
  // Skirting, padded lower wall, amber line, main panel, cove at the knee.
  at(DARK, 0.06, 0.1, 0.2, len + 0.2, 0, 0.16);
  const pads = Math.max(1, Math.round(len / 0.8));
  for (let i = 0; i < pads; i++) at(PAD, 0.08, 0.57, 0.68, len / pads - 0.05, ((i + 0.5) / pads - 0.5) * len, 0.12, 0.05);
  at(SLATE, 0.09, 1.03, 0.16, len + 0.1, 0, 0.14);
  at(AMBER, AMBER_LINE.out, AMBER_LINE.y, 0.028, len, 0, 0.02, 0.004);
  if (kind === 0) {
    at(HULL, 0.05, 1.82, 1.34, len, 0, 0.1, 0.05);
    at(SLATE, 0.1, 1.82, 0.9, len * 0.42, -len * 0.23, 0.05, 0.03);
    k.vent({ ...SLATE, color: 0x55606a }, s * (W - 0.115), 1.98, z + len * 0.24, len * 0.36, 0.5, (-s * Math.PI) / 2, 6);
    for (let i = 0; i < 3; i++) at(i === 1 ? AMBER : COOL, 0.13, 1.5, 0.05, 0.14, len * (0.13 + i * 0.1), 0.02, 0.006);
    for (const y of [1.55, 1.82, 2.09]) at(DARK, 0.13, y, 0.04, len * 0.34, -len * 0.23, 0.02, 0.005);
  } else if (kind === 1) {
    for (const o of [-0.25, 0.25]) at(HULL, 0.05, 1.82, 1.34, len / 2 - 0.04, o * len, 0.1, 0.05);
    for (const o of [-0.25, 0.25]) at(PALE, 0.1, 1.86, 1.0, len / 2 - 0.34, o * len, 0.03, 0.02);
    at({ ...PALE, color: 0x9c5a30 }, 0.12, 2.24, 0.07, len / 2 - 0.34, 0.25 * len, 0.012, 0.004);
  } else {
    // Service bay: pipes and cable trays behind an open frame.
    at(BLACK, 0.0, 1.82, 1.34, len, 0, 0.06, 0);
    for (const o of [-0.5, 0.5]) at(HULL, 0.07, 1.82, 1.34, 0.16, o * (len - 0.16), 0.13, 0.03);
    const x = s * (W - 0.1), run = (y: number, r: number, f: Finish): void => void k.pipe(f, [[x, y, z - len / 2], [x, y, z + len / 2]], r);
    run(2.32, 0.06, COPPER); run(2.14, 0.05, STEEL); run(1.98, 0.035, { color: 0x9c3f2a, surf: 'paint' }); run(1.3, 0.05, STEEL);
    k.box(SLATE, x, 1.62, z - len * 0.16, 0.16, 0.4, 0.7, 0.03).box(COOL, x - s * 0.085, 1.7, z - len * 0.16, 0.01, 0.1, 0.4, 0.003);
    for (const o of [-0.3, 0.05, 0.4]) k.cyl(DARK, x, 2.14, z + o * len, 0.075, 0.08, { rot: [Math.PI / 2, 0, 0] });
    k.cyl({ color: 0xa8482c, surf: 'paint' }, x - s * 0.03, 1.62, z + len * 0.25, 0.1, 0.03, { rot: [0, 0, Math.PI / 2] }).pipe(STEEL, [[x, 1.3, z + len * 0.25], [x, 1.98, z + len * 0.25]], 0.03);
  }
  at(SLATE, 0.08, KNEE - 0.06, 0.13, len + 0.1, 0, 0.16);
  at(COVE, COVE_LINE.out, COVE_LINE.y, 0.03, len, 0, 0.05, 0.004);
  // Upper wall leaning in to the ceiling.
  const dx = W - 0.05 - BROW, dy = TOP - KNEE, a = Math.atan2(dx, dy), run = Math.hypot(dx, dy), m = (o: number): [number, number] => [s * (W - 0.05 - dx * o), KNEE + dy * o];
  const lean = (f: Finish, o: number, h: number, l: number, dz: number, t: number, out = 0): void => void k.box(f, m(o)[0] - s * Math.cos(a) * out, m(o)[1] - Math.sin(a) * out, z + dz, t, h, l, 0.03, [0, 0, s * a]);
  lean(HULL, 0.5, run - 0.08, len, 0, 0.1);
  lean(SLATE, 0.5, run * 0.5, len * 0.62, 0, 0.05, 0.05);
  for (let i = 0; i < 3; i++) lean(DARK, 0.36 + i * 0.14, 0.05, len * 0.52, 0, 0.03, 0.08);
}

/** Ceiling between two frames: recessed spine with ducts, a light trough on each side. */
function ceiling(k: Kit, z0: number, z1: number): void {
  const len = z1 - z0 - 0.28, z = (z0 + z1) / 2;
  k.box(DARK, 0, H + 0.02, z, W * 2, 0.06, z1 - z0, 0);
  for (const s of [-1, 1]) {
    k.box(HULL, s * 3.45, TOP, z, 1.75, 0.1, len, 0.04).box(SLATE, s * 3.45, TOP - 0.06, z, 1.1, 0.04, len * 0.7, 0.02);
    k.box(SLATE, s * 2.42, TOP - 0.03, z, 0.12, 0.18, len, 0.03).box(SLATE, s * 1.98, TOP - 0.03, z, 0.12, 0.18, len, 0.03).box(COOL, s * TROUGH.x, TOP + 0.03, z, TROUGH.w, 0.03, len - 0.1, 0.008);
    k.box(HULL, s * 1.42, TOP + 0.01, z, 0.95, 0.1, len, 0.04);
    k.pipe(COPPER, [[s * 0.3, TOP + 0.02, z - len / 2], [s * 0.3, TOP + 0.02, z + len / 2]], 0.07);
  }
  k.pipe(STEEL, [[0, TOP, z - len / 2], [0, TOP, z + len / 2]], 0.1);
  for (const o of [-0.3, 0.3]) k.box(DARK, 0, TOP + 0.03, z + o * len, 0.9, 0.08, 0.14, 0.02);
}

/** Viewport wall: one deep chamfered frame, leaning mullions, a lit sill and a brow of readouts. */
function viewport(k: Kit): void {
  const z = BRIDGE.viewport.z - 0.05, x = 4.95;
  slab(k, HULL, [[-W - 0.1, 0], [W + 0.1, 0], [W + 0.1, H + 0.1], [-W - 0.1, H + 0.1]], z - 0.12, 0.5, [[-x, 0.62], [-x + 0.35, 0.3], [x - 0.35, 0.3], [x, 0.62], [x, 2.75], [x - 0.95, 3.62], [-x + 0.95, 3.62], [-x, 2.75]], 0.07);
  slab(k, DARK, [[-x - 0.12, 0.24], [x + 0.12, 0.24], [x + 0.12, 3.74], [-x - 0.12, 3.74]], z - 0.2, 0.2, [[-x + 0.1, 0.68], [-x + 0.42, 0.4], [x - 0.42, 0.4], [x - 0.1, 0.68], [x - 0.1, 2.7], [x - 1.0, 3.52], [-x + 1.0, 3.52], [-x + 0.1, 2.7]], 0.03);
  for (const s of [-1, 1]) {
    k.box(SLATE, s * 2.28, 1.98, z - 0.16, 0.13, 3.3, 0.24, 0.04, [0, 0, s * 0.12]).box(STEEL, s * 2.28, 1.98, z - 0.02, 0.05, 3.2, 0.03, 0.01, [0, 0, s * 0.12]);
    k.box(PALE, s * 5.52, 1.75, z + 0.16, 0.62, 1.7, 0.05, 0.03).box(AMBER, s * 5.2, 1.75, z + 0.19, 0.03, 1.5, 0.03, 0.006);
    for (let i = 0; i < 4; i++) k.box(i === 2 ? AMBER : COOL, s * 5.62, 1.2 + i * 0.16, z + 0.19, 0.22, 0.05, 0.015, 0.004);
  }
  k.box(SLATE, 0, 0.17, z + 0.24, 10, 0.28, 0.16, 0.05).box(AMBER, 0, 0.29, z + 0.325, 9.4, 0.025, 0.02, 0.004);
  k.box(SLATE, 0, 3.72, z + 0.26, 6.6, 0.3, 0.2, 0.05);
  for (let i = 0; i < 9; i++) k.box(i % 4 === 1 ? AMBER : COOL, -2.6 + i * 0.65, 3.72, z + 0.365, 0.36, 0.08, 0.015, 0.004);
}

/** Aft wall with the lift door, its frame, and crew notice panels. */
function aft(k: Kit): void {
  const z = L + 0.02;
  k.box(DARK, 0, H / 2, z + 0.12, W * 2, H, 0.1, 0);
  slab(k, SLATE, [[-1.55, 0], [-1.55, 2.7], [-1.15, 3.1], [1.15, 3.1], [1.55, 2.7], [1.55, 0], [1.0, 0], [1.0, 2.35], [0.75, 2.6], [-0.75, 2.6], [-1.0, 2.35], [-1.0, 0]], z - 0.02, 0.36, undefined, 0.05);
  for (const s of [-1, 1]) {
    k.box(PALE, s * 0.5, 1.28, z + 0.05, 0.96, 2.56, 0.1, 0.03).box({ ...PALE, color: 0x9c5a30 }, s * 0.5, 0.75, z - 0.005, 0.8, 0.16, 0.02, 0.006).box(BLACK, s * 0.36, 1.72, z, 0.3, 0.62, 0.03, 0.02).box({ color: 0x28455c, surf: 'skin', rough: 0.1, glow: 0.35 }, s * 0.36, 1.72, z - 0.012, 0.25, 0.56, 0.02, 0.01);
    k.box(AMBER, s * 1.24, 1.35, z - 0.21, 0.035, 2.1, 0.02, 0.006).box(DARK, s * 1.36, 1.25, z - 0.22, 0.14, 0.26, 0.04, 0.015);
    k.box(COOL, s * 1.36, 1.3, z - 0.245, 0.09, 0.07, 0.01, 0.003);
    // Panels either side.
    const x = s * 3.7;
    k.box(PAD, x, 0.57, z - 0.02, 3.9, 0.7, 0.12, 0.05).box(SLATE, x, 1.03, z - 0.02, 4.1, 0.16, 0.14, 0.03).box(AMBER, x, 1.03, z - 0.095, 4.0, 0.028, 0.02, 0.004).box(HULL, x, 1.82, z, 4.0, 1.34, 0.1, 0.05).box(DARK, x, 0.1, z - 0.02, 4.1, 0.2, 0.16, 0.03);
    k.box(SLATE, x, KNEE - 0.06, z - 0.02, 4.1, 0.13, 0.16, 0.03).box(COVE, x, KNEE - 0.005, z - 0.11, 4.0, 0.03, 0.05, 0.004).box(HULL, x, 3.25, z, 4.2, 1.15, 0.1, 0.05);
    k.box(SLATE, x - s * 0.7, 1.85, z - 0.07, 1.5, 0.95, 0.06, 0.03);
  }
  k.box(AMBER, 0, 2.82, z - 0.21, 1.2, 0.05, 0.02, 0.006).box(HULL, 0, 3.5, z, 3.4, 0.7, 0.1, 0.05);
}

function floor(k: Kit): void {
  const T = BRIDGE.mapTable;
  k.box({ color: 0x4b545d, surf: 'deck', rough: 0.45, metal: 0.4 }, 0, -0.06, 0, W * 2 + 0.4, 0.12, L * 2 + 0.8, 0);
  // Walkway from the lift to the helm, dark and polished so that it mirrors the ceiling, with lit edges.
  k.box({ color: 0x1d2228, surf: 'leather', rough: 0.3 }, 0, 0.004, 5.2, 2.2, 0.012, 7.2, 0.004);
  for (const s of [-1, 1]) k.box(STEEL, s * 1.16, 0.006, 5.2, 0.1, 0.018, 7.2, 0.004).box(AMBER, s * 1.16, 0.016, 5.2, 0.03, 0.004, 7.2, 0);
  const ring = (r0: number, r1: number, y: number, f: Finish, seg = 72): void => void k.at(new THREE.RingGeometry(r0, r1, seg).rotateX(-Math.PI / 2), f, T.x, y, T.z);
  ring(1.4, 2.55, 0.008, { color: 0x2f3740, surf: 'panel', rough: 0.45, metal: 0.4 });
  ring(2.55, 2.62, 0.011, STEEL);
  ring(2.44, 2.47, 0.012, AMBER);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = i % 6 ? 2.33 : 2.25;
    k.box(i % 6 ? STEEL : AMBER, T.x + Math.cos(a) * r, 0.011, T.z + Math.sin(a) * r, i % 6 ? 0.1 : 0.26, 0.006, 0.03, 0, [0, -a, 0]);
  }
  for (const s of [-1, 1]) k.box({ color: 0x1d2329, surf: 'deck', rough: 0.6 }, s * 4.35, 0.004, 0.4, 0.5, 0.01, 15.6, 0.003);
}

/** Light ring hung over the map table. */
function halo(k: Kit): void {
  const T = BRIDGE.mapTable, y = HALO.y;
  k.at(new THREE.TorusGeometry(HALO.r, 0.11, 10, 72).rotateX(Math.PI / 2).scale(1, 0.8, 1), HULL, T.x, y, T.z).at(new THREE.TorusGeometry(HALO.r, HALO.w, 8, 72).rotateX(Math.PI / 2), COVE, T.x, y - HALO.drop, T.z);
  k.at(new THREE.TorusGeometry(1.45, 0.03, 8, 64).rotateX(Math.PI / 2), COPPER, T.x, y + 0.02, T.z);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    k.pipe(STEEL, [[T.x + c * 1.75, y + 0.06, T.z + s * 1.75], [T.x + c * 1.5, TOP, T.z + s * 1.5]], 0.028).box(DARK, T.x + c * 1.6, y + 0.01, T.z + s * 1.6, 0.36, 0.05, 0.08, 0.015, [0, -a, 0]);
  }
}

/** The bridge's walls, frames, ceiling, floor and viewport in one mesh. Collision comes from bridgePrims. */
export function bridgeShell(): THREE.BufferGeometry {
  const k = new Kit();
  floor(k);
  viewport(k);
  aft(k);
  RIBS.forEach((z, i) => {
    rib(k, SLATE, z, 0.26, 0.24);
    rib(k, PALE, z, 0.12, 0.27);
    if (i === 0) return;
    const z0 = RIBS[i - 1];
    ceiling(k, z0, z);
    bay(k, -1, z0, z, [1, 1, 2, 0, 1, 1][i - 1]);
    bay(k, 1, z0, z, [1, 0, 1, 2, 1, 1][i - 1]);
  });
  halo(k);
  return k.build();
}

/** The ship's bow as seen through the viewport: a long plated wedge falling away from the sill. */
export function bowGeometry(): THREE.BufferGeometry {
  const k = new Kit(), z0 = BRIDGE.viewport.z - 0.6, N = 7, len = 3.6;
  for (let i = 0; i < N; i++) {
    const z = z0 - (i + 0.5) * len, t = (i + 0.5) / N, w = 5.6 * (1 - t * 0.72), y = -0.28 - t * t * 1.5, tilt = Math.atan2(3 * t, 25) * 1.6;
    k.box(i % 3 === 1 ? { ...HULL, color: 0x9aa4ad } : HULL, 0, y - 0.3, z, w * 1.1, 0.6, len - 0.09, 0.08, [tilt, 0, 0]).box(SLATE, 0, y + 0.02, z, w * 0.3, 0.1, len - 0.3, 0.04, [tilt, 0, 0]);
    for (const s of [-1, 1]) {
      k.box(HULL, s * w * 0.78, y - 0.42, z, w * 0.62, 0.36, len - 0.09, 0.08, [tilt, 0, s * -0.34]);
      if (i % 2 === 0) k.box({ ...PALE, color: 0x9c5a30 }, s * w * 0.42, y + 0.015, z, 0.16, 0.03, len * 0.7, 0.01, [tilt, 0, 0]);
      else k.box(DARK, s * w * 0.36, y + 0.03, z, 0.5, 0.06, 0.9, 0.03, [tilt, 0, 0]);
    }
  }
  k.box(SLATE, 0, -0.1, z0 - 7, 0.5, 0.5, 1.6, 0.12).cyl(STEEL, 0, 0.35, z0 - 7, 0.03, 0.8).cyl(STEEL, 0.14, 0.25, z0 - 7.3, 0.02, 0.5);
  return k.build();
}
