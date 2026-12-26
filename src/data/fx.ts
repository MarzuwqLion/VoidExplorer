/** Combat effects. Pool sizes, lifetimes (s), speeds (m/s), sizes (m) and colours. */
export const FX = {
  maxChunks: 120,
  maxCasings: 48,
  maxDecals: 140,
  maxSmoke: 260,
  maxSparks: 160,
  maxRings: 6,
  gravity: -14,
  bounce: 0.35,
  friction: 0.55,
  casingLife: 3.5,
  casingSize: 0.035,
  casingSpeed: 2.6,
  casingColor: 0xc8a050,
  chunkLife: 2.2,
  chunkSize: 0.05,
  decalLife: 22,
  decalFade: 3,
  holeSize: 0.12,
  holeColor: 0x16130f,
  metalHoleColor: 0x2a2620,
  scorchSize: 3.4,
  scorchColor: 0x0c0a08,
  spatterSize: 0.45,
  spatterChance: 0.45,
  killSplat: 1.3,
  sparkTrail: 0.035,
  sparkLife: 0.32,
  muzzleSmoke: 0x9a958c,
  dustColor: 0x8a7e6e,
  /** Dust under the shuttle: how fast it spreads (m/s) and how thick it is. */
  wash: { spread: 8, alpha: 0.09 },
  /** A body landing: how fast counts as hard (m/s), puffs round it, how far out (m) and how high they start (m), how fast they spread and rise (m/s), how long they last (s), their size from and to (m), and how thick they are. */
  thump: { hard: 4, puffs: 12, from: 0.25, lift: 0.08, spread: 2.2, rise: 0.35, life: 1.1, size: [0.3, 1.1], alpha: 0.3 },
  smokeColor: 0x3a3632,
  rockChips: 0x6a645c,
  metalChips: 0x4a4e54,
  ringLife: 0.55,
  ringRadius: 7,
  blastLight: 40,
  blastLightRange: 18,
  blastLightTime: 0.35,
  /** How far the shield's flare leans up from level, as a slope. */
  shieldTilt: 0.32,
  muzzleLight: 7,
  muzzleTime: 0.05,
  /** Glowing droplet size (m). */
  partSize: 0.17,
  /** Drawn smoke: texture size (px), how much of each puff is gap, how dense the rest is, how fast it thins toward the edge, and the distance (m) over which puffs thin out in front of the camera. */
  wisp: { size: 256, gap: 0.24, dense: 2.3, round: 0.62, near: [0.4, 1.8] },
  maxTracers: 64,
  /** Tracer streak: half width (m) and share of the path it covers. */
  tracerWidth: 0.022,
  tracerLength: 0.45,
  maxFireballs: 15,
  /** Drawing rank of effects among see-through things: after drifts, ice and glass (0), before water and mist (60). */
  order: 5,
  fireballLife: 0.85,
  fireballSize: 2.1,
} as const;

/** Acid, mortar warnings, laser sights and dropped ammunition. Sizes in metres. */
export const HAZARD_LOOK = {
  maxLobs: 16,
  maxMortars: 12,
  maxPicks: 24,
  maxLasers: 12,
  lobSize: 0.25,
  /** Blobs per lob (the shot and the drips behind it) and the share of the flight between them. */
  drops: 5,
  dropGap: 0.035,
  acid: 0x9aff40,
  /** The pool: its colour deep down and where it is thin, and the sky it mirrors at a low angle. */
  acidDeep: 0x0f3a08,
  acidThin: 0x3a8a10,
  acidSky: 0xb4d8c0,
  warnGain: 1.5,
  wallHeight: 2.2,
  laser: 0xff2814,
  laserWidth: 0.011,
  dotSize: 0.22,
  marker: 0xffa53c,
  markerHeight: 1.5,
  /** Height of ground effects above the ground. */
  lift: 0.05,
} as const;

/**
 * Acid in motion. fume: puffs per second from one pool, how fast they rise (m/s), how long they last (s), their size from and to (m),
 * how thick they are and their colour. hop: glowing drops jumping off a pool per second, their speed (m/s) and life (s).
 * splash: drops in the crown, their speed outward and up (m/s) and life (s), drops in the jet up the middle, vapour puffs,
 * and the flash of light (power, seconds). trail: seconds between the puffs a shot leaves in flight.
 */
export const ACID_LOOK = {
  fume: { rate: 7, rise: 0.85, life: 1.8, size: [0.45, 1.8] as [number, number], alpha: 0.24, color: 0x86c44a },
  hop: { rate: 9, speed: 2.6, life: 0.45 },
  splash: { crown: 20, out: 3.6, up: 4.4, life: 0.7, jet: 10, puffs: 9, power: 16, time: 0.32 },
  trail: 0.045,
} as const;

/**
 * What a blast adds to its fireball. lobes: smaller bursts after the first (how many, how far out and up in m, size against
 * the first, seconds between them). smoke: rolling puffs (how many, rise in m/s, life in s, size from and to in m, how thick,
 * colour) and the lit ones underneath in the first moment. skirt: what the ground throws out low (speed in m/s, size against
 * a person). embers: how many, speed (m/s), life (s), how fast they fall (m/s2).
 */
export const BLAST_LOOK = {
  lobes: { n: 2, out: 0.8, up: 0.3, size: 0.62, gap: 0.07 },
  smoke: { n: 16, rise: 1.9, life: 4.6, size: [1.1, 4.4] as [number, number], alpha: 0.82, color: 0x2a2521, lit: 5, litColor: 0xc86a2a },
  skirt: { speed: 7, size: 5 },
  embers: { n: 28, speed: 7.5, life: 1.5, fall: -5 },
  /** Thick smoke: how many puffs at once, and its drawn look (share that is gap, density, how fast it thins toward the edge). */
  maxPuffs: 96,
  billow: { gap: 0.02, dense: 3.4, round: 1 },
} as const;

/** Splatter colour left where each enemy type falls. */
export const SPLAT: Record<string, number> = {
  stalker: 0x2e5a1c,
  spitter: 0x6aa82a,
  alpha: 0x2e5a1c,
  rifleman: 0x3a0c08,
  rusher: 0x3a0c08,
  marksman: 0x3a0c08,
  foreman: 0x0e0c0a,
};

/** Hit-stop: simulation time scale and real-time length (s) on kills and headshots. */
export const HITSTOP = { scale: 0.05, kill: 0.07, head: 0.045, boss: 0.25 };

/** What the shuttle's engines blow off the landing pad. */
export const LAND_DUST = { amara: 0xa8946c, korr: 0xb4bfd2 };

/**
 * The commander's shield taking a hit: colour, seconds it shows, half sizes of the shell round the body (m) and how far
 * its middle sits below the chest, hexes across it, and how wide a patch flares (radians). Then the ripple over the
 * armour: hex size (m), how far it runs (m), how thick it is (m) and how bright.
 */
export const SHIELD_LOOK = { color: 0x5cc8ff, time: 0.5, shell: [0.62, 1.05, 0.62] as [number, number, number], drop: 0.3, cells: 8.5, patch: 0.68, hex: 0.075, run: 1.5, wave: 0.24, glow: 1.15 };
