/** Sky looks. Colours are sRGB hex; directions are unit-ish vectors [x, y, z]; angles are in sky units (1 is about 57 degrees). */
export interface SkyBody {
  dir: [number, number, number];
  /** Angular radius (rad). */
  size: number;
  color: number;
  band: number;
  ring: number | null;
  /** How strongly it shows through the air. */
  strength: number;
}
export interface SkyLook {
  top: number;
  mid: number;
  horizon: number;
  /** Horizon colour on the sun's side. */
  sunward: number;
  sunDir: [number, number, number];
  sunColor: number;
  sunSize: number;
  /** Brightness of the glow around the sun. */
  glow: number;
  /** `drift`: how fast the cloud layer turns about the zenith (degrees per second). */
  clouds: { cover: number; scale: number; stretch: number; lit: number; shade: number; wisps: number; drift: number };
  /** Far mountains painted into the horizon, nearest last. */
  ridges: { color: number; height: number; freq: number; haze: number }[];
  stars: number;
  /** `sway`: how far the curtains swing sideways (sky units); `pace`: how fast (1/s); `shimmer`: how much their rays brighten and fade (0 to 1). */
  aurora: { low: number; high: number; strength: number; sway: number; pace: number; shimmer: number } | null;
  bodies: SkyBody[];
}

/**
 * The once-drawn shadow map of everything that stands still, used where the map that follows the player gives out. layer: the
 * layer only its camera looks at. reach: where it starts and has taken over, between the middle (0) and the edge (1) of the
 * near map. strength: how dark its shadows are. bias, normalBias, radius: as for any shadow map; the bias is large because a
 * texel is 12 to 46 cm of ground. plainBelow: maps narrower than this (texels) are read once per pixel instead of five times. distance: how far off the map's sun stands (m). pad: margin round the ground square (m).
 * probe: spacing (m) at which the ground is sounded for its lowest and highest point; under, tall: how far below the lowest
 * and above the highest anything still throws or takes a shadow (m).
 */
export const FAR_SHADE = { layer: 3, reach: [0.78, 0.97] as [number, number], strength: 1, bias: -0.0012, normalBias: 0.3, radius: 1.6, plainBelow: 4096, distance: 320, pad: 6, probe: 4, under: 3, tall: 18 };

/** Shadows of drifting clouds on the ground. */
export interface CloudShadeLook {
  /** Width of a typical cloud shadow (m). */
  size: number;
  /** Share of the pattern's range that stays in full sun (0 to 1): higher is sunnier. */
  clear: number;
  /** Softness of a shadow's edge, as a share of the pattern's range. */
  soft: number;
  /** Share of the sun's light that the thickest cloud takes away. */
  strength: number;
  /** Wind (m/s; x, z). */
  wind: [number, number];
}

/** Everything the light needs: sun, ambient from the sky, a little hemisphere fill, fog and haze. */
export interface LightLook {
  sun: number;
  sunColor: number;
  env: number;
  hemi: number;
  hemiSky: number;
  ground: number;
  fog: { color: number; near: number; far: number };
  haze: { glow: number; density: number; falloff: number; base: number };
  cloudShade: CloudShadeLook | null;
  /** Light on people and creatures: colour, strength at their edges and in their shade. */
  figure: { color: number; rim: number; fill: number };
  shafts: number;
  ao: number;
  exposure: number;
}

export const SKIES: Record<'amara' | 'korr', SkyLook> = {
  amara: {
    top: 0x1d5a8c, mid: 0x6fa9b4, horizon: 0xe9c08c, sunward: 0xffb765, sunDir: [-0.6, 0.26, -0.5], sunColor: 0xffb868, sunSize: 0.03, glow: 1.0,
    clouds: { cover: 0.52, scale: 1.15, stretch: 1.8, lit: 0xffdfb4, shade: 0x8d8ea6, wisps: 0.55, drift: 0.3 },
    ridges: [
      { color: 0x7b9aa0, height: 0.17, freq: 2.2, haze: 0.78 },
      { color: 0x5a7f80, height: 0.115, freq: 3.4, haze: 0.58 },
      { color: 0x3d5f58, height: 0.07, freq: 5.2, haze: 0.4 },
    ],
    stars: 0,
    aurora: null,
    bodies: [
      { dir: [0.45, 0.42, -0.75], size: 0.105, color: 0xf0dcb4, band: 0xc98d5a, ring: 0xe8b27a, strength: 0.75 },
      { dir: [0.9, 0.3, -0.1], size: 0.022, color: 0xe6e2d8, band: 0xb8b0a8, ring: null, strength: 0.6 },
    ],
  },
  korr: {
    top: 0x060d22, mid: 0x1d3154, horizon: 0x7f94b4, sunward: 0xe08a5c, sunDir: [0.75, 0.15, -0.45], sunColor: 0xffab7c, sunSize: 0.026, glow: 0.8,
    clouds: { cover: 0.46, scale: 1.4, stretch: 3.2, lit: 0xb98a80, shade: 0x2c3a58, wisps: 0.35, drift: 0.45 },
    ridges: [
      { color: 0x6b82a6, height: 0.24, freq: 3.0, haze: 0.7 },
      { color: 0x455a7c, height: 0.16, freq: 4.6, haze: 0.5 },
      { color: 0x2a3a56, height: 0.1, freq: 6.5, haze: 0.34 },
    ],
    stars: 0.9,
    aurora: { low: 0x3fe0b0, high: 0x7a5cff, strength: 0.55, sway: 0.07, pace: 0.22, shimmer: 0.25 },
    bodies: [
      { dir: [-0.45, 0.42, -0.75], size: 0.07, color: 0xd8e2f2, band: 0x8ea2c4, ring: null, strength: 0.85 },
      { dir: [0.3, 0.22, 0.9], size: 0.04, color: 0xb06a50, band: 0x6a3a32, ring: 0xbac6da, strength: 0.8 },
    ],
  },
};

export const LIGHTS: Record<'amara' | 'korr', LightLook> = {
  amara: {
    sun: 4.6, sunColor: 0xffc68a, env: 0.85, hemi: 0.28, hemiSky: 0xbfe2dc, ground: 0x6a6a48,
    fog: { color: 0xd9bb90, near: 30, far: 360 }, haze: { glow: 0.55, density: 0.0035, falloff: 0.09, base: 0 }, cloudShade: { size: 95, clear: 0.5, soft: 0.2, strength: 0.75, wind: [5, 2.5] }, figure: { color: 0xcfe6ee, rim: 1.2, fill: 0.34 }, shafts: 0.55, ao: 0.9, exposure: 1.0,
  },
  korr: {
    sun: 3.4, sunColor: 0xffb48e, env: 1.15, hemi: 0.5, hemiSky: 0xb4cdf0, ground: 0x8294ae,
    fog: { color: 0x60738f, near: 20, far: 270 }, haze: { glow: 0.5, density: 0.006, falloff: 0.08, base: 0 }, cloudShade: null, figure: { color: 0xbcd4ff, rim: 1.15, fill: 0.38 }, shafts: 0.45, ao: 0.95, exposure: 1.05,
  },
};

/** Edge light on figures: how tightly it hugs the outline, its share on edges facing down, its sheen on dark parts, and how much of the folds and ribs of the surface it picks out (0 to 1). */
export const FIGURE_LIGHT = { power: 2.6, below: 0.3, gloss: 0.12, detail: 0.3 };
/** Warm edge on living enemies so they can be told from the ground: colour, strength, how tightly it hugs the outline, its share up close, and the distances (m) over which it grows to full. */
export const FOE_LIGHT = { color: 0xff5422, strength: 1.1, power: 1.5, near: 0.22, from: 6, to: 20 };

/** Deep space: base colour, three gas colours, the axis the star band wraps around, key light colour. */
export interface SpaceLook {
  deep: number;
  gas: [number, number, number];
  band: [number, number, number];
  key: number;
  strength: number;
  seed: number;
  envDim: number;
}
export const SPACE_LOOKS: Record<'title' | 'map' | 'end' | 'bridge', SpaceLook> = {
  title: { deep: 0x04070f, gas: [0x1e6a86, 0x5a3a8c, 0xff9a5c], band: [0.35, 0.9, 0.28], key: 0xffb070, strength: 0.8, seed: 3.1, envDim: 0.9 },
  map: { deep: 0x050a16, gas: [0x1c6488, 0x443f84, 0xe07a50], band: [0.62, 0.4, -0.6], key: 0xffb070, strength: 0.62, seed: 7.4, envDim: 0.6 },
  end: { deep: 0x050710, gas: [0x7a3a5a, 0x2a5a8a, 0xffb46a], band: [-0.4, 0.85, 0.3], key: 0xffb070, strength: 0.8, seed: 12.6, envDim: 0.9 },
  bridge: { deep: 0x03060e, gas: [0x1a5f86, 0x37408c, 0x7a4a78], band: [0.6, 0.75, 0.2], key: 0xffb070, strength: 0.6, seed: 3.1, envDim: 0.6 },
};

/** Soft surroundings used for reflections indoors. */
export interface RoomLook {
  ceiling: number;
  wall: number;
  floor: number;
  strip: number;
  strips: number;
  key: number;
  dim?: number;
}
export const BRIDGE_ROOM: RoomLook = { ceiling: 0x55708c, wall: 0x2c3c50, floor: 0x1a222c, strip: 0xd8ecff, strips: 5, key: 0xffb678 };

type P3 = [number, number, number];
/** Bridge lighting and what hangs outside its window. Lamps are the ceiling troughs, the armory and the glow of the map table. */
export const BRIDGE_LIGHT = {
  star: [-108, 46, -300] as P3,
  starRadius: 15,
  planet: [128, 0, -430] as P3,
  planetScale: 32,
  planetSpin: 0.006,
  sky: [0xc8dcf8, 0x4a4038, 0.4] as [number, number, number],
  key: [0xffd2a0, 2.4] as [number, number],
  keyAt: [-4, 6.5, -13] as P3,
  lamps: [
    { at: [0, 3.3, -5.2] as P3, color: 0xcfe2ff, power: 7, reach: 9 },
    { at: [0, 3.3, 2.4] as P3, color: 0xffe2c0, power: 9, reach: 10 },
    { at: [-3, 3.2, 6.4] as P3, color: 0xffe2c0, power: 7, reach: 8 },
    { at: [4.4, 3.1, 6] as P3, color: 0xffb060, power: 7, reach: 7 },
    { at: [0, 1.5, -1] as P3, color: 0x4fb4ff, power: 3, reach: 4.5 },
  ],
};
