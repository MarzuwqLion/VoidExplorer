import type { CampPaint, SignPost } from './camp';
import type { XZ } from './layouts';
import { KORR } from './layouts';

/** Painted signs, bands and stains on the walls and floors of an outpost. Lengths in metres. */
export const PAINT = {
  /** Sheet size (px) per quality level, drawn from a layout this many units wide. */
  sheet: { low: 512, medium: 1024, high: 2048 },
  units: 1024,
  /** Height of letters on the sheet and the gap round every piece (units), stroke of the stencil and width of its bridges (letter units, 100 high). */
  letter: 60, gap: 8, stroke: 17, bridge: 7,
  /** How far paint stands off the wall, so it never flickers. */
  lift: 0.007,
  /** Darkest shade of a two-tone piece, how large the chips are (m), and how much paint is lost: old bands, signs, stains. */
  dark: 0.1, chips: [2.6, 0.55], wear: { band: 0.24, sign: 0.17, hazard: 0.22, stain: 0, floor: 0.27 },
  /** Band round a room: from the plinth up, the line over it, and their strength. */
  band: { from: 0.45, to: 1.24, line: [1.3, 1.37], alpha: 0.82 },
  /** Hazard stripes repeat every so many metres; height of a strip; the part of a gate post they cover. */
  hazard: { repeat: 1.1, post: [0.55, 1.75] },
  /** Rust under copings and pipes: chance per panel, width, length, strength. */
  rust: { chance: 0.62, width: [0.5, 1.5], length: [0.7, 2.3], alpha: 0.6, color: 0x4a2412 },
  /** Frost creeping up walls outdoors, and grime indoors: height up the wall, length of one piece, strength. */
  frost: { height: 1.05, run: 3.2, alpha: 0.85, color: 0xdfe9f5 },
  grime: { height: 0.95, run: 3.2, alpha: 0.42, color: 0x14110f },
  color: { white: 0xd9d6ca, hazard: 0xd99a2b, serial: 0x25282b },
  /** On a machine hall: letter heights of its name, shutter numbers and warnings; the stripes on its posts, from the ground up and across; the most rust streaks in a bay. */
  hall: { name: 0.95, number: 1.7, warning: 0.24, post: [0.1, 2.1, 0.2], streaks: 3 },
} as const;

/** A painted zone: what its walls are banded in, and whether weather gets in. */
export interface PaintZone {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  color: number;
  indoor: boolean;
}

/** A stencilled sign. (x, z) is a place in front of the wall it goes on; `to` adds an arrow that points there. */
export interface Sign extends XZ {
  text: string;
  /** Capital height (m). */
  size: number;
  to?: XZ;
  color?: number;
}
/** Words painted on a poured floor, read by someone facing `yaw` (degrees, 0 looks along -z). */
export interface FloorSign extends XZ {
  text: string;
  size: number;
  yaw: number;
  arrow?: boolean;
}

/** Paint on a machine hall: its name over some of its bays (counted from the left), and a warning on its shutters. */
export interface HallPaint {
  name: string;
  over: number[];
  shutter: string;
}

export interface PaintJob {
  zones: PaintZone[];
  hall?: HallPaint;
  /** Names and weathering on living modules, a gateway and signposts. */
  camp?: CampPaint & { posts: SignPost[] };
  signs: Sign[];
  floor: FloorSign[];
  /** Hazard strips on the floor, from a to b, this wide. */
  strips: { a: XZ; b: XZ; width: number }[];
  /** Height of the poured floors. */
  floorY: number;
  serials: string[];
}

const H = KORR.hall, D = KORR.dock, C = KORR.corridor, Y = KORR.yard, dockGate = { x: C.x, z: C.z1 }, north = { x: C.x, z: H.z0 };
/** The mine on Korr. Zones run from the inside out, and the first that holds a place wins. */
export const KORR_PAINT: PaintJob = {
  zones: [
    { x0: C.x - C.width / 2 - 0.3, x1: C.x + C.width / 2 + 0.3, z0: C.z1 - 1, z1: H.z0 - 0.3, color: 0x96502f, indoor: true },
    { x0: H.x0, x1: H.x1, z0: H.z0, z1: H.z1, color: 0x3d6468, indoor: true },
    { x0: D.x0, x1: D.x1, z0: D.z0 - 2.5, z1: D.z1, color: 0x3a5a86, indoor: false },
    { x0: Y.x0 - 14, x1: H.x0, z0: Y.z0 - 6, z1: Y.z1 + 12, color: 0xa86a2a, indoor: false },
  ],
  hall: { name: 'HALL 1', over: [4, 9], shutter: 'KEEP CLEAR' },
  signs: [
    { text: 'GATE 1', x: -23.5, z: 9.5, size: 0.9, to: KORR.mainGate },
    { text: 'HALL 2', x: 58.4, z: -30, size: 1.35, to: H.entry },
    { text: 'HALL 2', x: 58.4, z: -20.5, size: 1.1 },
    { text: 'HARD HATS', x: 64, z: -39.8, size: 0.42 },
    { text: 'DOCK 3', x: 68, z: -39.8, size: 1.15, to: north },
    { text: 'KEEP CLEAR', x: 71, z: -39.8, size: 0.4 },
    { text: '2', x: 74, z: -20, size: 1.6 },
    { text: 'HOT WORK', x: 88.8, z: -26, size: 0.45 },
    { text: 'YARD 1', x: 61, z: -29, size: 1.1, to: H.entry },
    { text: 'DOCK 3', x: 73, z: -46, size: 0.8, to: dockGate },
    { text: 'HALL 2', x: 77, z: -50, size: 0.8, to: north },
    { text: 'BAY A', x: 58.6, z: -58.5, size: 0.9 },
    { text: 'BAY B', x: 58.6, z: -82, size: 0.9 },
    { text: 'BAY C', x: 91.4, z: -66, size: 0.9 },
    { text: 'BAY D', x: 91.4, z: -80, size: 0.9 },
    { text: 'PAD 3', x: 66, z: -58.6, size: 0.8 },
    { text: 'PAD 3', x: 91.4, z: -94, size: 0.8, to: KORR.extraction },
    { text: 'KEEP CLEAR', x: 72, z: -103.6, size: 0.42 },
  ],
  floor: [
    { text: 'DOCK', x: C.x, z: -45.5, size: 0.75, yaw: 0, arrow: true },
    { text: 'KEEP CLEAR', x: 63.6, z: -25, size: 0.42, yaw: -90 },
    { text: 'STOP', x: C.x, z: -39, size: 0.8, yaw: 0 },
  ],
  strips: [
    { a: { x: C.x - 2.4, z: -41.6 }, b: { x: C.x + 2.4, z: -41.6 }, width: 0.42 },
    { a: { x: C.x - 2.4, z: -55.8 }, b: { x: C.x + 2.4, z: -55.8 }, width: 0.42 },
    { a: { x: 61, z: -27 }, b: { x: 61, z: -23 }, width: 0.42 },
  ],
  floorY: 0.027,
  serials: ['KR 417', 'KR 082', 'CB 733', 'CB 150', 'KR 296'],
};
