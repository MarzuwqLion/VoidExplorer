/** Shapes, counts and motion of generated plants and rocks. Lengths in metres. */

/** Distances (m) at which trees, rocks and plants switch to simpler meshes, per quality level. The last mesh runs to the horizon. */
export const LOD = {
  low: { tree: [16, 42], rock: [14], plant: [26], view: 150 },
  medium: { tree: [30, 75], rock: [30], plant: [45], view: 220 },
  high: { tree: [48, 120], rock: [60], plant: [70], view: 400 },
} as const;
/** Re-sort plants after the camera moves this far (m) or turns past this cosine; padding (m) kept around the view. */
export const LOD_STEP = { move: 1.2, turn: 0.997, pad: 5 };

/** Coral-fan trees, modelled 10 m tall and scaled to fit. Leaves per mesh, leaf length per mesh, tube sides per mesh. */
export const TREE = {
  height: 10, leaves: [1150, 420, 130], leafLength: [0.44, 0.74, 1.35], sides: [9, 6, 4],
  trunk: { flare: 0.82, base: 0.5, top: 0.24, bend: 0.75, split: 0.6 },
  branches: [5, 7] as [number, number], pad: { r: [1.35, 2.15] as [number, number], flat: 0.42, crown: 2.3 },
  strands: 16, strandLength: [0.7, 2.1] as [number, number],
};

/** Boulders: cutting planes, how sharp their edges are, surface noise, subdivision per mesh, moss cover. */
export const ROCK = { variants: 6, planes: 13, blend: 0.045, noise: 0.055, detail: [4, 2], moss: 0x5d8f52, mossFrom: 0.62 };

/** Grass and flowers that follow the camera. Share of the quality level's grass count, size range (m), and how the wind bends it. */
export const COVER = {
  amara: {
    grass: { share: 1, size: [0.34, 0.78] as [number, number], sway: 0.2, blades: 6, segments: 3, width: 0.052, clear: 0 },
    flowers: { share: 0.05, size: [0.3, 0.55] as [number, number], sway: 0.12, clear: 0.55, colors: [0xffb347, 0xff7f6a, 0xf6e7c1] },
    ferns: { share: 0.022, size: [0.55, 1.05] as [number, number], sway: 0.07, clear: 0.4, color: 0x2f9a78 },
  },
  tip: { warm: 0xe8d078, mix: 0.4, bright: 1.55 },
  root: 0.42,
  /** Player footprint radius (m) that presses grass aside. */
  press: 1.05,
  /** Fraction of the range where grass starts to shrink away. */
  fade: 0.68,
  /** How far ahead of the camera the patch is centred, as a share of its range. */
  ahead: 0.5,
};

/** Light passing through leaves: when lit from behind, and when looking toward the sun. */
export const LEAF_LIGHT = { through: 0.55, toward: 1.1, power: 4 };
/** Wind: metres of travel at the tips, gust size (per m), speed. */
export const WIND = { lean: 0.35, gust: 0.045, speed: 1.15, flutter: 0.35 };
/** Brightness of glowing bulbs and pods. */
export const BULB_GLOW = 3.4;
