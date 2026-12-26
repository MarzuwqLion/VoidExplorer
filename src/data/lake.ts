/** A rock stack standing in open water. x, z: where; r: radius at the waterline; h: height above the water (m). */
export interface StackDef {
  x: number;
  z: number;
  r: number;
  h: number;
  seed: number;
}

/** The stacks in Amara's lake, west of the river. The first two stand off the landing site; the rest fall back into the haze. */
export const AMARA_STACKS: StackDef[] = [
  { x: -172, z: 104, r: 13, h: 40, seed: 1 },
  { x: -191, z: 128, r: 6.5, h: 21, seed: 2 },
  { x: -150, z: 34, r: 8.5, h: 25, seed: 3 },
  { x: -216, z: 52, r: 16, h: 48, seed: 4 },
  { x: -240, z: 126, r: 11, h: 31, seed: 5 },
  { x: -198, z: -30, r: 12, h: 35, seed: 6 },
  { x: -158, z: -76, r: 8, h: 20, seed: 7 },
  { x: -246, z: -8, r: 17, h: 54, seed: 8 },
  { x: -246, z: -98, r: 10, h: 29, seed: 9 },
  { x: -140, z: 126, r: 5, h: 12, seed: 10 },
];

/**
 * How a stack is cut. corners: how many its plan has; edge: points along each side (fine, coarse); spread: corner radius as a share
 * of r; squash: how far the plan may be squeezed along one line; under: depth it goes on below the water (m); foot: width of the
 * foot, which the waves have cut back, and notch: how high that cut goes and where the rock above is back to its full width (m).
 * Layers: bed: thickness of a hard one (m) and step: how far it may stand in or out; thin: chance of a soft layer between two
 * hard ones, its thickness (m), how far it is worn back and how dark it is; block: how much each corner of a hard layer differs
 * from the one under it; joint: chance that a crack runs up a corner of a hard layer, and how dark it is; taper: how much narrower the top is, and bulge: how much wider the middle; lean: most it tips (m per m).
 * bite: chance per layer that a block has fallen from a corner, how deep, and how many layers it took. shoulder: chance per layer
 * above `from` (share of the height) that one side steps back for good, how many corners wide, how deep, and the most a stack has.
 * rough: how far noise pushes the faces; cap: rise of the top as a share of r; crease: angle (rad) past which an edge stays sharp.
 * Colour: wet: height the water darkens (m) and by how much; salt: width of the pale line above that, its colour and strength;
 * stain: share of the height dark streaks run down, and their strength; below: shade of faces that look down; ledge: shade in the
 * corner behind a ledge; bedTone: how much one layer differs from the next in brightness, and bedHue: in colour; band: turns of
 * the colour banding per metre.
 */
export const STACK = {
  corners: [7, 11] as [number, number], edge: [4, 2] as [number, number], spread: [0.7, 1.1] as [number, number], squash: 0.72, under: 3, foot: 0.93,
  notch: [1.2, 2.1] as [number, number], bed: [2.6, 8] as [number, number], step: [-0.03, 0.03] as [number, number],
  thin: { chance: 0.55, t: [0.5, 1.3] as [number, number], back: [0.04, 0.085] as [number, number], tone: 0.62 }, block: 0.05, joint: { chance: 0.5, shade: 0.6 },
  taper: [0.12, 0.3] as [number, number], bulge: [-0.03, 0.07] as [number, number], lean: 0.05,
  bite: { chance: 0.35, depth: [0.1, 0.22] as [number, number], beds: [2, 5] as [number, number] },
  shoulder: { chance: 0.3, from: 0.3, span: [2, 4] as [number, number], depth: [0.16, 0.3] as [number, number], most: 2 }, rough: 0.035,
  cap: 0.14, crease: 0.4, wet: { y: 1.0, shade: 0.5 }, salt: { width: 0.7, color: 0xd9cdb8, strength: 0.3 }, stain: { run: 0.5, strength: 0.3 }, below: 0.5, ledge: 0.78,
  bedTone: 0.12, bedHue: 0.3, band: 0.9,
  /** Trees on top: one for every so many square metres of flat top, at most this many, their heights (m), and how far from the middle they may stand as a share of the top's radius. */
  trees: { per: 34, most: 5, height: [4.5, 8.5] as [number, number], out: 0.62 },
  /** Low rocks in the water at the foot: how many, their size as a share of r, how far out as a share of r, and how flat they lie. */
  skerries: { n: [2, 4] as [number, number], size: [0.14, 0.3] as [number, number], out: [1.2, 1.7] as [number, number], flat: 0.42 },
  /** Water round the foot: width of the foam and of the pale shallows (m), their colours and strengths, and how far the foam breathes (0 to 1). */
  skirt: { foam: 1.0, shelf: 5, foamColor: 0xeef4ea, shelfColor: 0x5aa89c, foamAlpha: 0.8, shelfAlpha: 0.26, lap: 0.55 },
};

/** Bark and leaf colour of the trees on a stack where the land has none to copy. */
export const STACK_TREE = { bark: 0x6a4030, canopy: 0xd86a50 };

/**
 * Stacks mirrored in the water. lit, shade: how much of the sun and of the sky's light reaches their sides; headOn, glancing: how
 * much of the mirror image shows looking straight down and along the water; soft: how soft its edges are; drum: radius of the upright
 * drum that stands for a stack, as a share of r; crown: what its trees add to its height (m); most: how many the water can show.
 */
export const STACK_MIRROR = { lit: 0.7, shade: 1, headOn: 0.1, glancing: 0.94, soft: 0.14, drum: 0.88, crown: 3, most: 10 };
