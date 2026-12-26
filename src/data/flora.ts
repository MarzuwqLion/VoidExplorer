/** Shapes, counts and motion of generated plants and rocks. Lengths in metres. */

/** Distances (m) at which trees, rocks and plants switch to simpler meshes, per quality level. The last mesh runs to the horizon. */
export const LOD = {
  low: { tree: [9, 34], rock: [9, 30], plant: [26], view: 150 },
  medium: { tree: [16, 52], rock: [16, 48], plant: [45], view: 220 },
  high: { tree: [26, 80], rock: [26, 80], plant: [70], view: 400 },
} as const;
/** One-off props are joined into one mesh per square of this size (m). */
export const PROP_PATCH = 45;
/** Re-sort plants after the camera moves this far (m) or turns past this cosine; padding (m) kept around the view. */
/**
 * Marks left in the grass. max: how many at once. down: seconds to lie flat. flat: share of its height a blade loses, and how
 * far it falls sideways (share of its height). Per kind: seconds it stays down, seconds to stand back up, and the colour it
 * takes. burn.r: radius of a blast's mark (m).
 */
export const SCAR = {
  max: 6,
  down: 0.3,
  flat: 0.86,
  fall: 0.85,
  /** How far past an acid pool's edge the grass goes down, as a share of its radius. */
  reach: 1.12,
  /** ground: the colour the soil under it takes. */
  acid: { hold: 4.5, back: 9, tint: 0x9a8a2a, ground: 0x4a4418 },
  /** singe: the colour at the edge of a burn, where the grass is only scorched. */
  burn: { hold: 20, back: 8, tint: 0x0b0906, singe: 0x5a4416, ground: 0x0c0a08, r: 2.6 },
} as const;

export const LOD_STEP = { move: 1.2, turn: 0.997, pad: 5 };

/** Coral-fan trees, modelled 10 m tall and scaled to fit. Leaves per mesh, leaf length per mesh, tube sides per mesh. */
export const TREE = {
  height: 10, leaves: [2100, 640, 150], leafLength: [0.34, 0.6, 1.25], sides: [9, 6, 4],
  /** Leaves for the low quality level: fewer and larger. */
  lowLeaves: [1150, 330, 78], lowLeafLength: [0.46, 0.84, 1.72],
  trunk: { flare: 0.82, base: 0.5, top: 0.24, bend: 0.75, split: 0.6 },
  branches: [5, 7] as [number, number], pad: { r: [1.35, 2.15] as [number, number], flat: 0.42, crown: 2.3 },
  strands: 16, strandLength: [0.7, 2.1] as [number, number],
  /**
   * Large dark leaves lying inside each pad, which close the gaps between the small ones so that little sky shows through.
   * count, length (m): per mesh, and for the low quality level. width: as a share of the length. reach: how far out from the
   * pad's middle they lie. low, high: their height in the pad, as shares of its thickness. tone: how far their tips run from
   * the canopy's darkest colour toward its plain one. base: brightness of their stems.
   */
  inner: { count: [440, 150, 56], lowCount: [220, 90, 34], length: [0.88, 1.55, 2.5], lowLength: [1.25, 1.9, 3.0], width: 0.78, reach: 0.86, low: -0.3, high: 0.5, tone: 0.66, base: 0.9 },
  /** Leaves that hang under a pad: one in this many, per mesh. */
  under: [4, 5, 6],
  /** On a slope a tree sinks until its low side meets the soil: how far out its roots spread, how much of the trunk is below ground anyway, how much further it goes to be sure, and the most it may sink (m; the first three for a tree of full height). */
  foot: 1.17, buried: 0.5, sure: 0.3, reach: 4.5,
};

/** Boulders: cutting planes, how sharp their edges are, surface noise, layers and their depth, share hidden below ground (boulders, pillars), how far (m) one may stretch down a slope, moss colour, and how far (radians) boulders that people lean on, other solid ones and loose ones are tipped. */
export const ROCK = { lean: [0.05, 0.11, 0.3], variants: 6, planes: 15, blend: 0.014, noise: 0.045, beds: 5.5, bedDepth: 0.028, buried: 0.34, pillarBuried: 0.52, reach: 1.4, moss: 0x4c6b34 };
/** Broken stone: width of worn edges, how far they stand out (0 flat, 1 sharp), brightness of an edge, change of tone from
 * face to face, shade at the foot, slope of the sides, how far out they stand, slope of the top, corners knocked off per block and how
 * deep the bites are, beds in a layered one and the share of the slope their sides keep, and width and shade of a crack. Then the longest edge (units) of the two finer meshes, and
 * how the stone is roughened: size and strength of the large and the small noise. */
export const BOULDER = { wear: 0.026, round: 0.42, edge: 1.34, tone: 0.13, foot: 0.52, slope: [-0.1, 0.42] as [number, number], reach: [0.8, 1] as [number, number], top: 0.26, chips: 8, bite: [0.7, 0.93] as [number, number], beds: [3, 5] as [number, number], bedLean: 0.12, crack: 0.026, crackShade: 0.74,
  span: [0.21, 0.4], rough: [{ scale: 2.1, push: 0.2 }, { scale: 6.5, push: 0.06 }] };

/** Moss and snow on rocks: how level a face must be, how much the stone's grain, the cover's own texture and large patches
 * break its edge, its tone contrast, and how fully it hides the rock. */
export const ROCK_TOP = {
  moss: { from: 0.62, to: 0.94, grain: 0.7, fray: 0.7, patch: 0.9, tone: 2.3, hides: 0.85 },
  snow: { from: 0.5, to: 0.62, grain: 0.35, fray: 0.45, patch: 0.5, tone: 0.32, hides: 1 },
};

/** Grass and flowers that follow the camera. Share of the quality level's grass count, size range (m), and how the wind bends it. */
export const COVER = {
  /** Steepest ground (1 minus the upward part of the normal) that still grows grass. */
  slope: 0.3,
  amara: {
    grass: { share: 1, size: [0.34, 0.78] as [number, number], sway: 0.2, blades: 6, segments: 3, width: 0.052, clear: 0 },
    flowers: { share: 0.05, size: [0.3, 0.55] as [number, number], sway: 0.12, clear: 0.55, colors: [0xffb347, 0xff7f6a, 0xf6e7c1] },
    ferns: { share: 0.015, size: [0.55, 1.05] as [number, number], sway: 0.07, clear: 0.4, color: 0x2f9a78 },
  },
  /** How far blades of one tuft spread from its middle (share of its height). */
  spread: 0.62,
  tip: { warm: 0xe8d078, mix: 0.3, bright: 1.4 },
  root: 0.5,
  /** Brightness of bare soil between the blades. */
  under: 0.8,
  /** Player footprint radius (m) that presses grass aside. */
  press: 1.05,
  /** Fraction of the range where grass starts to shrink away. */
  fade: 0.68,
  /** How far ahead of the camera the patch is centred, as a share of its range. */
  ahead: 0.5,
};

/**
 * Vines on cliffs: the chance of a curtain at each spot along a rim and at every so many points of a ledge, lengths made
 * (m), size range, how far below the rim they start, the room left under them, and
 * how far out from the rock (m) they must hang free of it.
 * Curtain: width per length, strands, gap between leaves and leaf size, each for full and low detail; colours; wind; how far
 * off they are drawn (share of the level's view distance).
 */
export const VINE = {
  rim: 0.5, ledge: 0.42, every: 4, lengths: [1.5, 2.9, 4.8], scale: [0.85, 1.25] as [number, number], lip: 0.12, clear: 1.6, stand: 0.45,
  width: [1.3, 2.0, 2.7], strands: [[7, 4], [11, 6], [15, 7]], gap: [0.12, 0.3], leaf: [0.27, 0.46], colors: [0x3f9470, 0x5f9a4e], bloom: 0xffd9a0, sway: 0.4, view: 0.5,
};

/** Light passing through leaves: when lit from behind, and when looking toward the sun. */
export const LEAF_LIGHT = { through: 0.55, toward: 1.1, power: 4 };
/** Wind: metres of travel at the tips, gust size (per m), speed. */
export const WIND = { lean: 0.35, gust: 0.045, speed: 1.15, flutter: 0.35 };
/** Glowing pods: brightness on wild plants and on plants to harvest, how much of it is left at the ends of a pod, and along its ribs. */
export const BULB = { glow: 2.1, node: 1.3, edge: 0.3, rib: 0.42 };

/**
 * River and lake: colours, ripple sizes (m), ripple height and how fast it calms with distance, flow speed (m/s), and the depth at
 * which the bed disappears (m). gust: patches of wind on the water: how many per metre, how fast they travel, how much ripple is left
 * between them, how much duller the water is under one, and the distances (m) between which that dullness takes over from the ripples.
 */
export const WATER = {
  deep: 0x0d4a58, shallow: 0x4f9c92, foam: 0xe8f2ea, rough: 0.07, ripple: [5.5, 3.1], height: 0.11, calm: 0.0012, flow: 0.55, clear: 1.7,
  gust: { size: 0.011, speed: 0.022, calm: 0.3, dull: 0.2, from: [25, 110] as [number, number] },
};

/**
 * Leaves that come off the trees near the commander. reach: how far away a tree may be (m), and perTree: how many of its leaves are
 * loose at once; size: length of a leaf (m); fall: how fast one sinks (m/s); drift: how fast a full gust carries it (m/s); swing: how
 * far it slides from side to side (m) and rate: how often (per second); tumble: share that turn over and over, and tumbleRate: how
 * fast (turns per second); rest: how long one lies where it landed, and fade: how long it takes to shrink away (s); wait: longest
 * pause before a leaf comes loose again (s), and round: about how long one takes to fall, lie and go (s); probe: how often a falling leaf looks for what is under it (s); onGrass: how high in
 * the grass one is caught, as a share of a tall blade, and askew: how far it tips there (rad); tint: range of brightness, hue: how far
 * the colour may turn, dry: how far toward dryColor a leaf may have gone; shape: rows of points along a leaf, its width, how steeply
 * it folds, how much it curls and the length of its stalk (all for a leaf one unit long); stir: how fast a blast throws leaves (m/s) and
 * stirTime: for how long (s); shake: how many more it shakes out of the trees within shakeWithin (m); kick: how near a runner's
 * feet lying leaves fly up (m), and kickSpeed: how fast the runner must be (m/s).
 */
export const LEAF_FALL = {
  reach: 17, perTree: 28, size: [0.24, 0.36] as [number, number], fall: [0.55, 0.95] as [number, number], drift: 1.3,
  swing: [0.25, 0.6] as [number, number], rate: [0.35, 0.6] as [number, number], tumble: 0.3, tumbleRate: [0.5, 1.1] as [number, number],
  rest: [6, 11] as [number, number], fade: 1.2, wait: 6, round: 24, probe: 0.3, onGrass: 0.26, askew: 0.5, tint: [0.78, 1.12] as [number, number], hue: 0.025, dry: 0.55, dryColor: 0x9a6a3a,
  shape: { rows: 5, width: 0.52, fold: 0.42, curl: 0.24, stalk: 0.16 },
  stir: 5.5, stirTime: 0.9, shake: 26, shakeWithin: 14, kick: 0.7, kickSpeed: 2.5,
};

/** Undergrowth placed around trees and boulders: bushes per tree, ring they stand in (m), height range (m), colours. */
export const UNDERGROWTH = { perTree: 1.6, ring: [1.0, 2.8] as [number, number], height: [0.5, 0.95] as [number, number], colors: [0x2c8f74, 0x4f9a5a, 0xb06a5c], keep: 2.6 };
/**
 * Loose stones on open ground, too small to stop anyone. Seeds of the broken shapes the larger ones are cut to, and of the small ones;
 * widths (m), and the width from which a stone counts as large; height as a share of width, how far one may lean, share of its height
 * below ground, and range of brightness. Then how level the ground must be (upward part of its normal), how many lie alone, how many
 * groups there are, stones in one and how far they spread (m); the width of a boulder that has shed pieces, and how likely that is.
 * Last, where the finer mesh ends (m) and how far off large and small ones are drawn (m).
 */
export const STONES = {
  shapes: [5, 4, 2], chips: [8, 16], size: [0.07, 0.5] as [number, number], big: 0.24, flat: [0.45, 0.8] as [number, number], tilt: 0.3, sunk: 0.14, shade: [0.72, 1.12] as [number, number],
  level: 0.83, alone: 330, groups: 52, count: [5, 11] as [number, number], around: 1.5, sheds: 1.1, shed: 0.6,
  near: 9, view: [72, 30] as [number, number],
};
/**
 * Rocks along Amara's river, in three sizes: how often each comes, its breadth and its height (m). They stand `line` metres from the
 * water's edge, up to `stray` to either side of that, and so close that no gap is wider than `gap`, which nobody fits through.
 * Then how many more lie down the bank toward the water, and how far from its edge.
 */
export const RIVER_BANK = {
  from: 19, to: 104, line: 4.4, stray: 0.75, gap: 0.45, shape: [0.95, 1.4] as [number, number],
  sizes: [{ share: 0.28, wide: [2.7, 3.7], high: [1.5, 2.3] }, { share: 0.4, wide: [1.7, 2.5], high: [0.9, 1.5] }, { share: 0.32, wide: [1.05, 1.6], high: [0.6, 0.9] }] as { share: number; wide: [number, number]; high: [number, number] }[],
  strewn: 26, down: [0.6, 3] as [number, number],
};
