/** Scrap lying about on Korr. Lengths in metres. */
export const SCRAP = {
  /** Single pieces: how many, which kinds, sizes, how far from the side of something they lie, how far apart, how far they tip, how deep they lie, and range of brightness. All are flat, since people walk over them. */
  loose: 70, kinds: ['panel', 'cable', 'pipe', 'sprocket', 'plate'], size: [0.5, 0.95] as [number, number], near: [0.35, 1.7] as [number, number], apart: 0.9, tip: 0.12, sunk: 0.035, shade: [0.7, 1.1] as [number, number],
  /** How far off scrap is drawn. */
  view: 62,
  /**
   * Snow on it: how level a face must be before any stays and before it is covered, how ragged the edge is (the snow's own grain, and
   * broad patches of a given size), how much more lies near the ground and up to what height, and its tone contrast.
   */
  snow: { from: 0.78, to: 0.98, fray: 0.5, patch: 0.9, broad: 1.1, low: 0.22, deep: 0.12, tone: 0.32 },
  /** Bank of snow under a heap: how far it reaches past the heap's box (share of its size), its height, and the points round it and out from its middle. */
  bank: { reach: 0.68, height: 0.24, round: 20, rings: 5 },
};

/** One piece of a heap: which, where (across, up, out from the wall), turned, leaning forward, tipped, and how large. */
export type HeapPiece = [kind: string, x: number, y: number, z: number, yaw: number, lean: number, tip: number, size: number];
/** Heaps put together by hand, to fill about 2.2 by 1.4 m. The wall is behind them, at -z. */
export const HEAPS: HeapPiece[][] = [
  [
    ['drum', -0.45, -0.04, 0.05, 0.35, 0, 0.05, 1.05], ['girder', 0.2, 0.2, -0.1, 2.9, 0, 0.33, 1.15], ['plate', 0.45, 0.04, 0.35, -0.6, 0.12, 0.1, 1.25], ['panel', 0.05, 0.26, 0.22, 1.9, -0.3, 0.5, 1.1],
    ['pipe', 0.55, 0.08, -0.45, 0.5, 0, 0.12, 1.1], ['sprocket', -0.05, 0.24, 0.56, 0.4, 1, 0, 1], ['cable', -0.95, 0.03, 0.5, 1, 0.05, 0, 0.9], ['plate', -1, 0.03, -0.4, 2.5, 0.1, 0, 0.85],
  ],
  [
    ['drum', -0.04, 0.38, -0.2, 0.2, 0, 1.46, 1], ['drum', 0.6, -0.04, 0.12, 1.9, 0, 0.04, 1], ['girder', 0.52, 0.36, -0.36, 3.02, 0, 0.56, 1.1], ['sprocket', -0.72, 0, 0.5, 0.3, 0.12, 0, 1.1],
    ['sprocket', -0.56, 0.28, -0.14, 0.1, 0, 1.15, 1], ['panel', 0.1, 0.05, 0.62, 0.4, 0.08, 0, 1.2], ['pipe', 1.05, 0.04, 0.45, -0.7, 0, 0.06, 1], ['cable', -1.1, 0.03, -0.35, 0, 0, 0.05, 0.95],
  ],
  [
    ['girder', -0.1, 0.02, -0.22, 0.15, 0, 0, 1.3], ['girder', 0.1, 0.22, 0.08, -0.65, 0, 0.08, 1.2], ['pipe', 0.3, 0.3, -0.12, 0.95, 0, 0.16, 1.25], ['pipe', -0.55, 0.03, 0.4, 2.4, 0, 0.03, 1.1],
    ['plate', 0.75, 0.08, 0.38, 0.9, 0.2, 0, 1.3], ['panel', -0.6, 0.2, -0.1, -0.8, 0, 0.35, 1.2], ['drum', 1.05, -0.1, -0.32, 1.2, 0, 0.06, 0.95], ['cable', -0.1, 0.03, 0.72, 2, 0.04, 0, 1],
  ],
];
