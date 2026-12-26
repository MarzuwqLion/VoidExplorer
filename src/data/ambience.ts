/** Per-planet atmosphere and set dressing. Positions are world metres on the layout tables; heights are floor levels. */

/** Patch of ground mist: centre, floor height, size and strength. */
export interface MistPatch { x: number; z: number; y: number; w: number; d: number; alpha: number }
export interface Shaft { x: number; y: number; z: number; length: number; r0: number; r1: number }
export interface Vent { x: number; z: number; rate: number }
export interface MotesDef { count: number; box: number; height: number; colors: number[]; size: [number, number]; alpha: number; rise: number; sway: number; additive: boolean }

export interface AmbienceDef {
  motes?: MotesDef;
  mist: MistPatch[];
  mistColor: number;
  mistSpeed: number;
  /** Sun shafts follow the sky's sun direction; lamp shafts point straight down from each work light. */
  shafts: Shaft[];
  shaftColor: number;
  shaftAlpha: number;
  lampShafts: boolean;
  vents: Vent[];
  steamColor: number;
  /** Birds that wheel overhead, in flocks. */
  flocks?: FlockDef[];
  /** Snow gusts: period (s), peak wind multiplier, spindrift puffs per second at peak. */
  gust?: { period: number; peak: number; drift: number };
  /** Which of the layout's work lights is faulty, and how much of its light a stutter takes. */
  flicker?: { faulty: number; stutter: number };
}

/**
 * A flock: how many birds, the middle of the circle it wheels in, that circle's radius and height (m), how far it rises and sinks
 * (m), how fast the birds fly (m/s), how far they are strung out along the path, across it and in height (m), their size against
 * the model, their colour, and a number that sets each flock and each bird in it apart.
 */
export interface FlockDef {
  count: number;
  x: number;
  z: number;
  radius: number;
  height: number;
  swoop: number;
  speed: number;
  spread: [number, number, number];
  size: number;
  color: number;
  seed: number;
}
/**
 * A bird. shape (m): length of nose and tail from the shoulders, half-width of the body, half-width and length of the tail's fan,
 * depth of the wing, length of its inner and outer halves, and how far back the tip is swept. wing: beats per second times 2 pi,
 * how far it swings up and down (rad), how much further the outer half swings and how far behind it is (rad), the angle the wings
 * are held at in a glide (rad), how often gliding and beating take turns (per second times 2 pi) and how much of the time is spent
 * beating (-1 never, 1 always). path: how a bird moves within its flock: lead: how far it drifts ahead and behind (m) and how
 * often; breathe: how much the flock's circle draws in and out; weave, bob: sideways and up and down (m); swoopRate: how often
 * the flock rises and sinks; ahead: the time step used to find where a bird is heading (s); bank: the most it leans (rad).
 * sizes, tones: how much birds differ in size and in brightness.
 */
export const BIRD = {
  shape: { nose: 0.55, tail: 0.42, body: 0.13, fan: 0.2, fanLength: 0.3, chord: 0.5, inner: 0.72, outer: 0.95, sweep: 0.42 },
  wing: { rate: 6.4, swing: 0.62, whip: 1.35, lag: 0.95, held: 0.14, rest: 0.42, flapping: 0.15 },
  path: { lead: 5, leadRate: 0.13, breathe: 0.2, breatheRate: 0.047, weave: 3, weaveRate: 0.29, bob: 1.4, bobRate: 0.37, swoopRate: 0.061, ahead: 0.12, bank: 0.7 },
  sizes: 0.3, tones: 0.5,
};

/** Mist puffs: ground covered by each (square metres), radius range (m), depth over which they fade into the ground (m), and the distance at which they thin out near the camera (m). */
export const MIST = {
  area: 46, size: [4, 7.5] as [number, number], near: [3, 13] as [number, number],
  /** A puff's height as a share of its width, how far its middle is lifted off the ground (share of width), and the height (m) over which it melts into the ground. */
  squat: 0.17, lift: 0.13, fade: 0.5,
  /** Seen from above a puff lies down: its depth along the ground as a share of its width, and the steepness of the view (0 level, 1 straight down) between which it does so. */
  pool: 0.8, poolFrom: [0.05, 0.5] as [number, number],
  /** Wisps: how much of a puff is broken up (0 to 1), their size (per m) and how much faster they drift than the puffs. */
  wisp: 0.7, wispScale: 0.3, wispDrift: 0.5,
  /** Light: mist glows in its full colour toward the sun and is `shade` times that elsewhere, tinted. `lit` is the share of full colour it keeps away from the sun. */
  shade: 0.42, shadeTint: [0.82, 0.95, 1.12] as [number, number, number], lit: 0.22, sunPower: 3,
};

export const AMBIENCE: Record<'amara' | 'korr', AmbienceDef> = {
  amara: {
    motes: { count: 320, box: 46, height: 9, colors: [0xffd890, 0xa8f0d8, 0xffc070], size: [0.05, 0.13], alpha: 0.8, rise: 0.12, sway: 0.45, additive: true },
    mist: [
      { x: 70, z: 0, y: -6, w: 13, d: 60, alpha: 0.17 },
      { x: -30, z: -60, y: -4, w: 34, d: 34, alpha: 0.2 },
      { x: 35, z: 50, y: 0, w: 44, d: 44, alpha: 0.09 },
      { x: -128, z: 0, y: -2, w: 36, d: 190, alpha: 0.12 },
    ],
    mistColor: 0xf2dcb8,
    mistSpeed: 0.6,
    shafts: [
      { x: 30, y: 0, z: 46, length: 18, r0: 0.5, r1: 1.6 },
      { x: 40, y: 0, z: 55, length: 18, r0: 0.4, r1: 1.3 },
      { x: 26, y: 0, z: 58, length: 16, r0: 0.4, r1: 1.2 },
      { x: 44, y: 0, z: 42, length: 17, r0: 0.5, r1: 1.5 },
      { x: 36, y: 0, z: 62, length: 15, r0: 0.3, r1: 1.0 },
    ],
    shaftColor: 0xffd49a,
    shaftAlpha: 0.16,
    lampShafts: false,
    vents: [],
    steamColor: 0xd8d0c4,
    flocks: [
      // Round the tall stack off the landing site, a few high over the meadow, and a few far out and high over the lake.
      { count: 11, x: -172, z: 104, radius: 32, height: 46, swoop: 9, speed: 10, spread: [46, 14, 9], size: 1, color: 0x2a2018, seed: 1 },
      { count: 3, x: 5, z: 15, radius: 70, height: 62, swoop: 6, speed: 8, spread: [60, 12, 6], size: 1.25, color: 0x2a2018, seed: 2 },
      { count: 6, x: -205, z: 40, radius: 60, height: 84, swoop: 10, speed: 11, spread: [50, 14, 10], size: 1.3, color: 0x2a2018, seed: 3 },
    ],
  },
  korr: {
    mist: [
      { x: -55, z: 45, y: 0, w: 22, d: 70, alpha: 0.15 },
      { x: -40, z: 25, y: 0.6, w: 26, d: 30, alpha: 0.12 },
      { x: 20, z: -15, y: 0, w: 70, d: 55, alpha: 0.09 },
      { x: 75, z: -80, y: 0, w: 36, d: 46, alpha: 0.12 },
    ],
    mistColor: 0xc8d6ea,
    mistSpeed: 1.1,
    shafts: [],
    shaftColor: 0xffc890,
    shaftAlpha: 0.12,
    lampShafts: true,
    vents: [
      { x: 2, z: -30, rate: 6 },
      { x: 32, z: 4, rate: 5 },
      { x: 64, z: -37, rate: 5 },
      { x: 88, z: -21, rate: 4 },
      { x: 90, z: -62, rate: 6 },
      { x: 44, z: -24, rate: 4 },
    ],
    steamColor: 0xe8eef6,
    gust: { period: 11, peak: 3.2, drift: 26 },
    flicker: { faulty: 3, stutter: 0.8 },
  },
};

/** Half the width of the square that loose stones are spread over (m). */
export const SCATTER = { extent: 104 };

/**
 * Snow drifts round objects and ice patches on open ground (Korr). Drifts: height and depth (m), the lowest object that has one, how
 * small a post's drift is beside a wall's, spacing of points along the foot on phones and elsewhere (m), how often and how far out to
 * look for room (m), how far it blows in under a wreck (m), and the steepness of ground (rise per metre) over which it gives out.
 */
export const SNOWDRESS = { driftHeight: 0.5, driftDepth: 1.5, minWall: 1.05, least: 0.3, step: [0.9, 0.5], probe: 1, reach: 0.6, under: 0.5, climb: [0.45, 0.9] as [number, number], icePatches: 34, iceRadius: [1.2, 3.2] as [number, number], iceColor: 0xb8d4ea, driftColor: 0xe6eef8 };
/**
 * Snow settled on flat tops of built things. Depth on broad tops (m), what is left of it on narrow ones and the breadth that counts as
 * broad, depth of a dusting and the breadth swept to the sides of a walkway (m), how raggedly it ends there and how thin; spacing of
 * points on phones and elsewhere (m), and the breadth from which it grows; how far from the rim it takes to rise to full depth and how
 * far it droops over the rim (m), how thin it is there; how much lies in shelter rather than in the wind, below which share a place is
 * blown bare, and how gradually.
 */
export const SNOWCAP = { thick: 0.26, narrow: 0.38, broad: 1.8, dusting: 0.07, swept: 0.65, ragged: 0.7, trodden: 0.3, step: [1, 0.5], wide: 2.6, round: 0.3, droop: 0.06, edge: 0.85, shelter: 0.45, bare: 0.34, fade: 0.3 };

/**
 * Dressing on cliff faces. Walls are searched for in steps (m) out to extent: a wall climbs at least `steep` metres per
 * metre and `rise` in all; it is followed in steps of `probe` for up to `walk`, until it climbs less than `level` per
 * metre. Ledges: tries per spot, chance, how far above the foot and below the rim they stay and how strongly they keep
 * low, length, how far they stand out and how thick they are, spacing of points along one, the length of its broken
 * blocks and of its thin ends, the room it leaves above people's heads, how sharply a wall may turn under it (cosine),
 * how far (m) the rock may lie from its height before it ends, how far apart ledges lie (along, up), how deep they are set, the squares of land they are joined
 * over, and the shade along the outline.
 */
export const CLIFF = {
  extent: 104, step: 3.1, probe: 0.5, steep: 1.6, walk: 9, level: 0.8, rise: 4.2, clear: 1.2,
  ledge: {
    perSpot: 2, chance: 0.85, above: 3.4, below: 0.8, lowly: 1.5, length: [5, 26] as [number, number], stand: [0.45, 1.25] as [number, number], thick: [0.45, 1.3] as [number, number], step: 0.5,
    block: 1.9, taper: 2.2, head: 2.5, turn: 0.35, stray: 1.4, apart: [4, 1.7] as [number, number], sunk: 0.6, patch: 74, shade: [0.8, 1.05, 1.1, 0.95, 0.6, 0.5],
  },
};
/** Fallen rock at the foot of cliffs. Ground is searched in steps (m) out to extent; a foot is where it rises at least
 * `rise` within `look` on one side and stays within `level` on the other. Size range (m), how far pieces lean into the
 * cliff (share of width) and how much of their height the slope may swallow at their middle, room kept around level pieces (m). Colours match the levels' own rocks, so they share meshes. */
export const SCREE = {
  extent: 100, step: 1.7, chance: 0.6, look: 1.6, rise: 1.5, level: 0.7, size: [0.45, 1.9] as [number, number], lean: 0.42, sunk: 0.4, clear: 0.5,
  /** Pieces narrower than this (m) need ground that rises less than `steep` over a metre. */
  pebble: 0.9, steep: 1.1,
  /** Spacing (m) of the rocks packed around the steep mounds under ledges, and how far out they sit, and the lowest bank that gets them (m). */
  ring: 1.05, ringOut: 0.75, bank: 0.7,
  color: { amara: [0x8c7466, 0x6f6a62], korr: [0x7d4a38, 0x64392c] },
};

/** The commander's suit lamp on dark worlds. Gentle falloff, so a wall close by is lit rather than burnt out. */
export const SUIT_LAMP = { color: 0xdce8ff, power: 1.6, reach: 12, decay: 0.8, up: 2.2, ahead: 1.5 };

/** The ground is drawn in this many squares a side. */
export const TERRAIN_PATCHES = 5;
/** Land beyond the playable square: distances (m) of the rows that carry the real ground outward, their spacing along the
 * edge (and on phones), and the grid step from there to the horizon. The rows must include every whole step, or the two would not meet,
 * and start close together: rock ledges are little more than a metre deep. They stay close as far out as the cliffs that end
 * high ground at the border (MESA_EDGE), or those cliffs would be saw teeth. */
export const OUTER_LAND = { rows: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 40, 45, 50], along: 2, alongLow: 4, step: 10 };
/**
 * Mesas beyond the playable square. tiers: where in the noise each step up begins (0 to 1) and how high it is (m); cliff: how much
 * of the noise a cliff takes, which sets how steep it is; bench: how far into the noise the ledge half-way up a tier reaches,
 * and split: the share of the tier's height below that ledge; roll: how much the ground between cliffs rolls (m).
 * edge: where high ground at the border of the square ends. It runs on for `out` metres, give or take, and falls away in a cliff
 * `cliff` metres wide; ground less than drop[0] higher than the land beyond keeps the old gentle ramp over `ramp` metres, and
 * from drop[1] up the cliff is at its steepest.
 */
export const MESA_EDGE = { out: [13, 30] as [number, number], cliff: 5, ramp: [4, 50] as [number, number], drop: [4, 16] as [number, number], wander: 0.045 };
export const MESAS = {
  amara: { tiers: [[0.46, 26], [0.56, 24], [0.66, 20]] as [number, number][], cliff: 0.012, bench: 0.024, split: 0.56, roll: 5 },
  korr: { tiers: [[0.47, 24], [0.56, 28], [0.65, 22]] as [number, number][], cliff: 0.012, bench: 0.022, split: 0.5, roll: 6 },
};
/** Terrain shading: crease darkening from the height field's curvature and fine colour variation. */
export const TERRAIN_SHADE = { crease: 0.22, ridge: 0.08, variation: 0.1, variationScale: 0.35 };

/** Bridge dressing: dust motes in the light, hull running-light blink period (s). */
export const BRIDGE_FX = {
  motes: 90,
  moteColor: 0xcfe2ff,
  blink: 1.6,
  /** Hologram height above the deck (m) and turning speed (rad/s); size of the guns on the rack. */
  holoHeight: 1.5,
  holoSpin: 0.12,
  gunScale: 1.15,
  /** Running lights along the bow outside the viewport. */
  lamps: [[-4.6, -0.72, -13], [4.6, -0.72, -13], [-3, -1.1, -24], [3, -1.1, -24]] as [number, number, number][],
};
/**
 * The deck mirrors the room's lamps. `strength`: overall; `blur`: how much a reflection spreads per metre the light
 * travels, at full roughness; `wobble`: how far plate seams and scuffs bend it (0 is a flat mirror); `stretch`: how much
 * longer than wide a reflection is smeared, toward the eye; `floorTop`: what counts as deck (m); `head`: light the
 * face-on deck returns (the rest comes in at a low angle).
 */
export const DECK_SHINE = { strength: 3.2, blur: 0.04, wobble: 0.55, stretch: 3, floorTop: 0.03, head: 0.06 };
/** Instrument displays: highlight colour and brightness. */
export const SCREEN_LOOK = { warm: 0xffa53a, gain: 1.5, glass: 0x3a6a9a, glassOpacity: 0.05 };
/** Map table hologram: model radius (m), colours and brightness. */
export const HOLO = { radius: 1.12, star: 0xffb060, orbit: 0x3a9ae0, planet: 0x8fd0ff, landing: 0x7dffa0, beam: 0x1c5f9c, gain: 1.35 };

/** Moving machine parts: how near (m) they must be to run, fan speed (radians a second), and the press: seconds per stroke,
 * the shares of it at which the ram drops, strikes, lifts and is open again, and how far off (m) it can be heard. */
export const MACHINERY = { reach: 48, fan: 9, press: { period: 5.6, beats: [0.5, 0.545, 0.62, 0.86] as const, heard: 26 } };
/** Share of their light that beams keep during a conversation. At full strength they lie like fog over the speaker. */
export const SHAFT_TALK = 0.25;
/** Share of their strength that light beams and the sun's rays keep while a cloud covers the sun. */
export const SHAFT_SHADE = 0.3;

/** Sparks thrown by each blow. */
export const PRESS_SPARKS = { n: 14, speed: 4.5, color: 0xffa050 };
