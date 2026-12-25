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
