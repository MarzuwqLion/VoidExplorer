/**
 * Lamps of a site, gathered in one map instead of being lit one by one: for each square of ground, one stand-in lamp that
 * gives the light all of them give together. Everything drawn there reads it once, however many lamps there are. Lengths in metres.
 */
export const LAMP_MAP = {
  /** Size of a square. */
  cell: 0.5,
  /** Light is gathered this far above whatever stands on a square, and read this far out from a wall, clear of its inside. */
  at: 1.1,
  off: 0.35,
  /** Squares this much taller than the one beside them are the edge of something, and take the light from its darker foot. Posts thinner than this cast no shadow. */
  edge: 1,
  post: 0.3,
  color: 0xffbe7c,
  /** Weakest light worth keeping. */
  least: 0.006,
  /** How far light wraps round a surface turned away from it, its share of shine, and the most that reaches anything. */
  wrap: 0.08,
  shine: 0.8,
  most: 6,
  /** How soon light dies away above a lamp: its shade ends between these slopes. */
  shade: [-0.12, 0.2],
  /** Floodlights on masts: strength (candela), reach, how far below the head they shine from, and the cosines between which the beam thins out. */
  flood: { power: 150, reach: 26, drop: 0.06, beam: [0.36, 0.84] },
  /** Lanterns on trail wands: `at` is how far up the wand one hangs, as a share of its height. */
  wand: { power: 17, reach: 8, at: 0.78, beam: [-0.35, 0.25] },
  /** Small lamps on walls: distance from the face of the wall. Light starts this far from what holds a lamp. */
  wall: { power: 5, reach: 7, out: 0.1, beam: [-0.02, 0.5] },
  held: 0.6,
  /** Lamps under the roofs over the machine hall's shutters and doors. */
  door: { shutter: { power: 26, reach: 11 }, door: { power: 9, reach: 8 }, beam: [-0.02, 0.45] },
  /** Work lights indoors take their strength and reach from the layout. */
  indoor: { gain: 3, beam: [-0.4, 0.3] },
  /** A faulty lamp stutters for everything within these distances of it, fading out. */
  faulty: [1, 4],
} as const;
