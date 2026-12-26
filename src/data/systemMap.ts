/** System map flight and camera values. */
export const MAP = {
  cruise: 32,
  boost: 85,
  accelTime: 0.6,
  turnRate: 6,
  boundary: 440,
  sunWarn: 30,
  sunPush: 60,
  approachMul: 3,
  approachAdd: 8,
  approachSlow: 0.6,
  labelRange: 60,
  tilt: 55,
  zoomMin: 40,
  zoomMax: 900,
  zoomStart: 75,
  zoomStep: 1.15,
  /** Zoom distance above which all labels show. */
  zoomLabels: 220,
  /** Planets are drawn at least this big on screen (radius / camera distance), up to this many times true size. */
  planetMinAngle: 0.018,
  planetMaxInflate: 4,
  /** Ship starts between the orbits of Amara and Korr. */
  start: { x: 0, z: 109, heading: 0 },
  shipScale: 0.08,
  returnHold: 0.5,
};

/** How the map looks: orbit lines, landing rings, names (pixels), ship light and engines. */
export const MAP_LOOK = {
  orbitSteps: 180,
  /** Line width in pixels, far behind the planet and right at it. */
  orbitWidth: [1.7, 3.4] as [number, number],
  orbit: 0x4a78a8,
  orbitLanding: 0x4fc07c,
  landing: 0x7be38a,
  /** Landing ring, in planet radii. */
  ring: { inner: 1.6, outer: 1.66, tick: 1.42 },
  /** Names sit this far under the planet, are taken to be this wide per letter (half) and this tall. */
  labelGap: 16,
  labelChar: 6,
  labelLine: 20,
  /** Names clear rings only up to this many planet radii. */
  labelRim: 1.7,
  /** Arrows toward missions circle the ship this far out, as a share of the shorter side of the screen. */
  arrowRing: 0.35,
  key: 0xffe2c4,
  keyPower: 2.4,
  keyFrom: [-0.5, 1, 0.55] as [number, number, number],
  idleBurn: 0.25,
  bankPerTurn: 9,
  bankMax: 0.5,
  /** Zoom beyond which the ship is drawn larger so it never becomes a speck. */
  shipKeep: 110,
  /** Sunlight for the survey card's close-up: over the viewer's left shoulder. */
  cardSun: [-60, 35, 70] as [number, number, number],
};

/**
 * Dust between the planets: span from the star, ring sizes with their share, how clean orbits are swept and how wide
 * (planet radii), colours by the star and far out, and brightness halving distance. Then the motes about the ship: how
 * many by quality, the box they fill (map units), size, and the camera distances over which they fade.
 */
export const MAP_DUST = {
  seed: 23,
  steps: 1024,
  inner: 24,
  outer: 440,
  rings: [[46, 0.62], [13, 0.26], [3.1, 0.12]] as [number, number][],
  sweep: 0.82,
  gap: 1.5,
  fadeIn: 0.05,
  fadeOut: 0.22,
  near: 0xffa860,
  far: 0x5a7cc0,
  power: 0.27,
  reach: 130,
  octaves: { low: 2, medium: 4, high: 5 },
  /**
   * Close up the broad bands break into ringlets. `px`: map units per screen pixel between which they fade out (finer
   * than a pixel they would only shimmer); `rings` and `hair`: how many per map unit; `floor`: light left between
   * ringlets; `gain`: how much the two kinds add; `dim`: overall light close up; `glint`: pale light on the brightest.
   */
  fine: { px: [0.2, 0.55] as [number, number], rings: 0.85, hair: 3.1, floor: 0.24, gain: [1.35, 0.8] as [number, number], dim: 0.8, glint: 0.4, octaves: { low: 2, medium: 3, high: 3 }, hairs: { low: 0, medium: 2, high: 2 } },
  /**
   * A planet's shadow through the dust, pointing away from the star: length in planet radii and its cap (map units),
   * darkness, how much it narrows to its tip, and the soft edge (outer and inner, in radii).
   */
  shadow: { reach: 30, max: 110, dark: 0.92, taper: 0.45, edge: [1.2, 0.55] as [number, number] },
  motes: { low: 260, medium: 520, high: 800 },
  box: [190, 44, 190] as [number, number, number],
  mote: 0xffdcb8,
  moteSize: 0.42,
  moteFar: [130, 320] as [number, number],
};

/** Engine trail particles: pool size, emission per second at full throttle, lifetime (s), point size and jitter
 * (map units), nozzle positions on the ship model (m), and hot and cooled colours. */
export const TRAIL = {
  count: 600,
  rate: 120,
  life: 1.2,
  size: 1.5,
  jitter: 0.25,
  nozzles: [[-26, -1, 62], [26, -1, 62]] as [number, number, number][],
  hot: 0xbfe6ff,
  cold: 0x2a5aa0,
};
