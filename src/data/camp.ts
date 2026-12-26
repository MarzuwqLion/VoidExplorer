import { AMARA, type Place, type XZ } from './layouts';
import { NAMES } from './names';

/** Landfall Station on Amara: what stands round its beacon, how it is wired up, and what its signs say. Lengths in metres. */
export interface CampPiece extends XZ {
  model: string;
  w: number;
  h: number;
  d: number;
  /** Degrees; 0 faces +z. */
  yaw: number;
  color?: number;
  /** Height above the ground, for things that stand on other things. */
  up?: number;
  /** People bump into it. */
  solid?: boolean;
}
/** Lamps or pennants strung between two points; heights are above the ground there. */
export interface Strung {
  a: [number, number, number];
  b: [number, number, number];
  sag: number;
  n: number;
  kind: 'lamp' | 'flag';
}
/** A post with arrow boards, each pointing at a place. */
export interface SignPost extends XZ {
  boards: { text: string; to: XZ }[];
}
/** Boards laid in a row for people to walk on. */
export interface Walkway {
  a: XZ;
  b: XZ;
}
/** What ties a settlement together. */
export interface SiteDress {
  /** Cables lying on the ground. */
  cables: XZ[][];
  walks: Walkway[];
  strung: Strung[];
  posts: SignPost[];
}

/**
 * How the ties are made. Boards: size, room between two, how far they stray and how crooked they lie (m, rad), how far they stand proud
 * of the soil. Cables: radius, spacing of points, how far they wander and over what length, and how wide a strip they keep clear of grass. Wire and lamps: radii.
 * Pennants: width and length, colours, how far they are blown about (rad).
 * Signposts: size of a board, how far out its middle is, height of the top one, spacing, colours.
 */
export const SITE = {
  board: [1.05, 0.1, 1.5], gap: 0.16, stray: 0.05, crooked: 0.07, proud: 0.045, wood: 0xa9845a,
  cable: { r: 0.019, step: 0.3, slack: 0.62, wave: 1.7, clear: 0.22 },
  wire: 0.009, bulb: 0.05, flag: { size: [0.3, 0.34], colors: [0xb8452c, 0xe6dcc0, 0x2a8580, 0xe0a040], flutter: 0.45 },
  sign: { size: [1.15, 0.21, 0.035], out: 0.5, top: 2.45, step: 0.27, colors: [0x2a8580, 0xb8613a, 0x6a7a3a] },
} as const;

const S = AMARA.beacon, at = (x: number, z: number): XZ => ({ x: S.x + x, z: S.z + z });
/** Living modules, all facing the beacon: place, name and the colour of their trim. */
const MODULES = [
  { ...at(-10.5, -1), name: 'HAB 1', trim: 0x2a8580 },
  { ...at(-2, 12), name: 'STORE 2', trim: 0xb8613a },
  { ...at(11, -10), name: 'LAB 3', trim: 0xc08a2c },
];
type Module = (typeof MODULES)[number];
/** A spot by a module, x metres right of its middle for someone looking at its door and z metres out from it. Things put there face away from it. */
function by(m: Module, x: number, z: number): XZ & { yaw: number } {
  const l = Math.hypot(S.x - m.x, S.z - m.z), ox = (S.x - m.x) / l, oz = (S.z - m.z) / l;
  return { x: m.x + ox * z + oz * x, z: m.z + oz * z - ox * x, yaw: (Math.atan2(ox, oz) * 180) / Math.PI };
}
const [HAB, STORE, LAB] = MODULES;
/** A wire of lamps from the beacon to the front of a module's roof. */
const wire = (m: Module, sag: number, n: number): Strung => {
  const p = by(m, 0, 1.55);
  return { a: [S.x, 6.4, S.z], b: [p.x, 3.3, p.z], sag, n, kind: 'lamp' };
};
/** Boards from the beacon's plinth to a module's door step. They leave the plinth turned a little (rad) where something stands on the straight line. */
const walk = (m: Module, turn = 0): Walkway => {
  const a = Math.atan2(m.z - S.z, m.x - S.x) + turn;
  return { a: { x: S.x + Math.cos(a) * 2.6, z: S.z + Math.sin(a) * 2.6 }, b: by(m, 0, 2.95) };
};
/** The gateway stands across the trail. Pennants run from its posts to the modules on either side. */
const GATE = { ...at(-17.6, 10.25), w: 5, h: 3.9, d: 0.5, yaw: -60 };
const bunting = (side: 1 | -1, m: Module, x: number, z: number, sag: number, n: number): Strung => {
  const a = (GATE.yaw * Math.PI) / 180, p = by(m, x, z);
  return { a: [GATE.x + Math.cos(a) * side * 2.38, GATE.h - 0.05, GATE.z - Math.sin(a) * side * 2.38], b: [p.x, 3.1, p.z], sag, n, kind: 'flag' };
};
const sign = (p: Place): { text: string; to: XZ } => ({ text: p.name.replace('The ', '').toUpperCase(), to: p });

export const CAMP = {
  modules: MODULES,
  pieces: [
    // Where the trail comes in.
    { model: 'arch', ...GATE },
    // Power: panels turned to the afternoon sun, and the store they charge.
    { model: 'solar', ...at(-17, -8.5), w: 2.7, h: 2.1, d: 1.5, yaw: -130, solid: true },
    { model: 'solar', ...at(-17.8, -5), w: 2.7, h: 2.1, d: 1.5, yaw: -130, solid: true },
    { model: 'solar', ...at(-18.6, -1.5), w: 2.7, h: 2.1, d: 1.5, yaw: -130, solid: true },
    { model: 'power', ...at(-13.6, 4.2), w: 1.8, h: 1.3, d: 0.9, yaw: 62, solid: true },
    // The garden.
    { model: 'hoop', ...at(-8.3, -14.2), w: 4.6, h: 2.25, d: 3.1, yaw: 0 },
    { model: 'bed', ...at(-8.3, -14.2), w: 4.2, h: 0.5, d: 2.3, yaw: 0, solid: true },
    { model: 'crops', ...at(-8.3, -14.2), w: 3.9, h: 1, d: 2, yaw: 0, up: 0.47 },
    { model: 'cistern', ...at(-13.4, -13.2), w: 2.9, h: 1.85, d: 1.4, yaw: 22, solid: true },
    // What people keep outside their doors.
    { model: 'porch', ...by(HAB, 2.05, 2.85), w: 1.9, h: 2.35, d: 1.5, solid: true },
    { model: 'stack', ...by(STORE, -2.05, 2.75), w: 1.8, h: 1.35, d: 1.1, solid: true },
    { model: 'samples', ...by(LAB, 2.05, 2.7), w: 1.8, h: 1.7, d: 0.9, solid: true },
    // Meals, work and stores.
    { model: 'table', ...at(-4.7, -4.4), w: 1.9, h: 0.74, d: 2.05, yaw: 24, solid: true },
    { model: 'shelter', ...at(13.9, -0.7), w: 5.3, h: 3.35, d: 4.1, yaw: 0 },
    { model: 'drums', ...at(4.2, 12.6), w: 1.5, h: 1.02, d: 1.35, yaw: 15, solid: true },
    { model: 'drums', ...at(6, 13.7), w: 1.5, h: 1.02, d: 1.35, yaw: 78, solid: true, color: 0xb8613a },
  ] as CampPiece[],
  /** Things on a mast: model, place, height. */
  masts: [
    { model: 'weather', ...at(16.6, -7.2), h: 3.4 },
    { model: 'banner', ...at(-12.6, 11.6), h: 5.2 },
    { model: 'windsock', x: AMARA.shuttle.x + 8.6, z: AMARA.shuttle.z - 3.2, h: 4.4 },
  ],
  /** Posts people walk round, of things that are otherwise open: model, places as a share of its size, radius. */
  posts: { arch: { at: [[-0.476, 0], [0.476, 0]], r: 0.16 }, shelter: { at: [[-0.52, -0.525], [0.52, -0.525], [-0.52, 0.525], [0.52, 0.525]], r: 0.06 } } as Record<string, { at: [number, number][]; r: number }>,
  /** Ground worn bare: lines people take between places, spots where they stand (radius), and how thin the grass is all round the station. */
  wear: {
    lines: [
      [at(-13, 2), at(-7.6, -0.7), at(-3, 0), at(0, 2.6), at(-1.6, 9)],
      [at(-7.6, -0.7), at(-4.7, -3), at(-4, -10.8), at(1.4, -11.6)],
      [at(1, -2.6), at(8.9, -8)],
      [at(2.6, 0), at(12, -0.6)],
      [at(-14, -6), at(-14.8, 1), at(-12.6, 5.4)],
    ],
    spots: [{ ...at(-4.7, -4.4), r: 2 }, { ...at(13.2, -0.6), r: 2.6 }, { ...S, r: 2.4 }, { ...by(HAB, 1, 3.2), r: 1.7 }, { ...by(STORE, -1, 3.1), r: 1.7 }, { ...by(LAB, 1, 3.1), r: 1.7 }],
    width: 0.55, edge: 1.7, thin: 0.42, radius: 17, fade: 8,
  },
  dress: {
    cables: [
      [at(-17, -8.5), at(-17.8, -5), at(-18.6, -1.5), at(-16.6, 2.2), at(-14.2, 3.9)],
      [at(-13.2, 3.6), at(-12.9, 2.6), at(-11.6, 1.6)],
      [at(-13, 4.8), at(-9.6, 5.6), at(-4.6, 3), at(-1.2, 0.8)],
      [at(-3.8, 9.7), at(-4.8, 6.4), at(-4.6, 3)],
      [at(1.2, -0.7), at(3.3, -4.6), at(4.6, -8.2), at(8.6, -9.6)],
      [at(1.3, 0.3), at(7.4, -2.1), at(11.6, -3), at(14.1, -1)],
    ],
    walks: [walk(HAB), walk(STORE), walk(LAB, 0.44)],
    strung: [wire(HAB, 0.9, 9), wire(STORE, 1, 10), wire(LAB, 1.2, 12), { a: [S.x, 6.2, S.z], b: [S.x + 11.14, 3.4, S.z - 2.85], sag: 1.1, n: 11, kind: 'lamp' }, bunting(-1, HAB, -2.6, -1.4, 0.7, 19), bunting(1, STORE, 2.6, 0, 0.8, 21)],
    posts: [{ ...at(4.4, 5), boards: [sign(AMARA.places.grove), { text: 'PAD 1', to: AMARA.places.lz }, { text: 'GARDEN', to: at(-4, -13) }] }],
  } as SiteDress,
};

/** Words and weathering on a settlement's buildings and boards. */
export interface CampPaint {
  /** On the gateway, in two lines. */
  gate: [string, string];
  /** Names of the modules, in the order they stand. */
  modules: string[];
  tank: string;
  /** Heights of the letters: the two lines of the gateway, roof boards, the module's wall, the tank and signposts. */
  size: { gate: [number, number]; roof: number; wall: number; tank: number; post: number };
  /** Rain streaks under roofs and windows: colour, strength, how many to a side. Moss at the foot of the walls: colour, strength, height. */
  rain: { color: number; alpha: number; streaks: number };
  moss: { color: number; alpha: number; height: number };
}
const [first, second] = NAMES.teams.amara.toUpperCase().split(' ');
export const CAMP_PAINT: CampPaint = {
  gate: [first, second],
  modules: MODULES.map((m) => m.name),
  tank: 'WATER',
  size: { gate: [0.4, 0.17], roof: 0.31, wall: 0.42, tank: 0.2, post: 0.13 },
  rain: { color: 0x4c4a3a, alpha: 0.5, streaks: 7 },
  moss: { color: 0x55683a, alpha: 0.7, height: 0.62 },
};
