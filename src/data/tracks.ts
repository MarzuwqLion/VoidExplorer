import type { XZ } from './layouts';

/** Wheel ruts: tyre width and spacing between tyres (m), sample step (m), lift off the ground (m), sideways wander (m) and
 * how far a second pass strays from the first (m). */
export const RUT = { width: 0.46, gauge: 1.9, step: 0.5, lift: 0.012, wander: 0.3, stray: 0.6 } as const;
/** Boot prints: quad size (m), how far the drawn sole is squeezed across and along to fit the boots, distance of the middle of the sole ahead of the ankle (m), greatest gap from the
 * ground that still leaves a mark (m), least snow that takes one, and the share of the newest prints that are at full strength. */
export const PRINT = { width: 0.24, length: 0.42, fit: [0.9, 1.19], ahead: 0.045, gap: 0.09, snow: 0.35, fresh: 0.6 } as const;
/** Pressed snow: colour, how much darker its floor is, depth of the relief for tyres and boots, strength over snow and over bare
 * gravel, how far loose snow crumbles into the edges (m), and the patches where wind has filled it in: size (m) and cover. */
export const PRESSED = { color: 0xc6d2e4, dirt: 0x3b3633, shade: 0.42, tyre: 0.05, boot: 0.045, onSnow: 0.92, onGravel: 0.5, crumble: { tyre: 0.0028, boot: 0.0008 }, drift: 9, blown: [0.02, 0.3] } as const;
/** Where trucks keep the snow down: half width of a road (m), soft edge (m), and the share of snow worn away. */
export const WORN = { half: 1.2, edge: 1.8, share: 0.24 } as const;

/**
 * A trail trodden by people on foot: distance between one print and the next (m), distance between the left and right
 * feet (m), how many times the line was walked (there and back by turns) by quality, how far one walk lies to the side of
 * another (m), how far a walker strays as they go (m) and over what distance (m), how uneven their steps are (share of a
 * stride), how far a foot turns out of line (radians), and the strength of the oldest pass against the newest.
 */
export const TRAIL = { stride: 0.37, gauge: 0.21, passes: { low: 2, medium: 4, high: 5 }, spread: 0.34, wander: 0.2, wave: 5, uneven: 0.16, turn: 0.16, oldest: 0.45 } as const;

/** Where the survey team walked on Korr: shuttle to the ramp and down into the canyon, and from the shuttle to their stores and to their instrument. */
export const KORR_TRAILS: XZ[][] = [
  [{ x: -85.6, z: 85.2 }, { x: -83.2, z: 82.3 }, { x: -80.2, z: 79.2 }, { x: -74, z: 72.4 }, { x: -67, z: 64.9 }, { x: -60.4, z: 57.6 }, { x: -58.6, z: 51.5 }, { x: -55.4, z: 45.4 }, { x: -51.5, z: 39 }],
  [{ x: -85.2, z: 86.4 }, { x: -83.4, z: 89.6 }, { x: -81.6, z: 92.2 }],
  [{ x: -84.6, z: 85.2 }, { x: -81.4, z: 84.9 }, { x: -78.2, z: 84.2 }],
];

/** Roads the ore trucks use on Korr: main gate to hall along the north side, hall to the side door, and corridor to extraction pad. */
export const KORR_ROADS: XZ[][] = [
  [{ x: -19, z: 0.5 }, { x: -13, z: 0 }, { x: -9.5, z: -1.6 }, { x: -4.5, z: -2.2 }, { x: -1.5, z: -3.9 }, { x: 1, z: -4.5 }, { x: 8, z: -4.6 }, { x: 15, z: -4.5 }, { x: 20, z: -2.8 }, { x: 23, z: -1.8 }, { x: 26.5, z: 1.5 }, { x: 30.5, z: 4.8 }, { x: 36, z: 5.4 }, { x: 42, z: 5.2 }, { x: 47, z: 5 }, { x: 51.5, z: 2.5 }, { x: 55.5, z: -1 }, { x: 57.3, z: -5 }, { x: 57.3, z: -10.5 }, { x: 55.3, z: -14 }, { x: 55, z: -18 }, { x: 57, z: -25 }],
  [{ x: 55, z: -18 }, { x: 51.5, z: -22.7 }, { x: 46.5, z: -23 }, { x: 44, z: -22.2 }, { x: 37, z: -22 }, { x: 34, z: -24.2 }, { x: 26, z: -24.3 }, { x: 18.5, z: -24.4 }, { x: 12, z: -30.2 }, { x: 5.5, z: -33.3 }, { x: -2.5, z: -33.8 }, { x: -9, z: -35 }],
  [{ x: 75, z: -58 }, { x: 75, z: -68 }, { x: 70.6, z: -73 }, { x: 70.6, z: -78.5 }, { x: 73, z: -81.5 }, { x: 73, z: -85 }, { x: 71, z: -87.8 }, { x: 71, z: -92 }, { x: 74.5, z: -96 }],
];
