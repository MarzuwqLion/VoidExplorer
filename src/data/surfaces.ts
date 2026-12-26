/** Generated surface textures. One layer each in a shared texture array: bump, tone and roughness detail. */
export const SURF = { rock: 0, soil: 1, gravel: 2, snow: 3, panel: 4, metal: 5, concrete: 6, bark: 7, fabric: 8, ice: 9, hide: 10, deck: 11, skin: 12, paint: 13, hair: 14, cloth: 15, leather: 16, leaf: 17, stone: 18, turf: 19, moss: 20, hull: 21, coil: 22, wood: 23, comb: 24, rib: 25, quilt: 26, wrap: 27 } as const;
export type SurfId = keyof typeof SURF;
export const SURF_COUNT = Object.keys(SURF).length;

export interface SurfaceDef {
  /** Metres covered by one repeat of the texture. */
  size: number;
  /** Bump height, tone contrast and roughness contrast. */
  bump: number;
  tone: number;
  gloss: number;
  rough: number;
  metal: number;
}
export const SURFACES: Record<SurfId, SurfaceDef> = {
  rock: { size: 3.6, bump: 0.075, tone: 0.75, gloss: 0.35, rough: 0.88, metal: 0 },
  soil: { size: 2.4, bump: 0.045, tone: 0.7, gloss: 0.25, rough: 0.95, metal: 0 },
  gravel: { size: 1.6, bump: 0.03, tone: 0.7, gloss: 0.3, rough: 0.92, metal: 0 },
  snow: { size: 3.2, bump: 0.035, tone: 0.16, gloss: 0.4, rough: 0.72, metal: 0 },
  panel: { size: 3, bump: 0.018, tone: 0.5, gloss: 0.6, rough: 0.55, metal: 0.55 },
  metal: { size: 1.4, bump: 0.005, tone: 0.42, gloss: 0.65, rough: 0.46, metal: 0.75 },
  concrete: { size: 2.6, bump: 0.012, tone: 0.45, gloss: 0.3, rough: 0.9, metal: 0 },
  bark: { size: 1.3, bump: 0.035, tone: 0.75, gloss: 0.2, rough: 0.9, metal: 0 },
  fabric: { size: 0.16, bump: 0.0011, tone: 0.3, gloss: 0.15, rough: 0.92, metal: 0 },
  ice: { size: 3, bump: 0.012, tone: 0.45, gloss: 0.5, rough: 0.16, metal: 0 },
  hide: { size: 0.34, bump: 0.0042, tone: 0.5, gloss: 0.5, rough: 0.6, metal: 0 },
  deck: { size: 2.4, bump: 0.012, tone: 0.45, gloss: 0.6, rough: 0.5, metal: 0.5 },
  skin: { size: 0.075, bump: 0.00009, tone: 0.1, gloss: 0.3, rough: 0.5, metal: 0 },
  paint: { size: 0.6, bump: 0.0012, tone: 0.32, gloss: 0.6, rough: 0.48, metal: 0.25 },
  hair: { size: 0.22, bump: 0.0022, tone: 0.6, gloss: 0.5, rough: 0.5, metal: 0 },
  coil: { size: 0.085, bump: 0.0026, tone: 0.9, gloss: 0.2, rough: 0.85, metal: 0 },
  rib: { size: 0.112, bump: 0.0034, tone: 0.8, gloss: 0.4, rough: 0.62, metal: 0 },
  comb: { size: 0.176, bump: 0.0017, tone: 0.75, gloss: 0.6, rough: 0.6, metal: 0.05 },
  quilt: { size: 0.21, bump: 0.0062, tone: 0.75, gloss: 0.2, rough: 0.88, metal: 0 },
  wrap: { size: 0.112, bump: 0.0042, tone: 0.8, gloss: 0.15, rough: 0.92, metal: 0 },
  cloth: { size: 0.52, bump: 0.0075, tone: 0.4, gloss: 0.12, rough: 0.86, metal: 0 },
  leather: { size: 0.3, bump: 0.0011, tone: 0.4, gloss: 0.55, rough: 0.6, metal: 0 },
  leaf: { size: 0.9, bump: 0.004, tone: 0.42, gloss: 0.4, rough: 0.62, metal: 0 },
  hull: { size: 24, bump: 0.16, tone: 1, gloss: 0.6, rough: 0.42, metal: 0.12 },
  moss: { size: 0.8, bump: 0.034, tone: 1.15, gloss: 0.15, rough: 0.95, metal: 0 },
  turf: { size: 1.9, bump: 0.05, tone: 0.95, gloss: 0.2, rough: 0.9, metal: 0 },
  wood: { size: 1.1, bump: 0.0035, tone: 0.95, gloss: 0.3, rough: 0.78, metal: 0 },
  stone: { size: 2.1, bump: 0.19, tone: 0.8, gloss: 0.3, rough: 0.9, metal: 0 },
};

/** Wear on boxes: width of the worn edge (m), its strength, and how high grime climbs from the base (m) and how dark. */
export const WEAR = { edge: 0.05, strength: 0.55, grimeHeight: 0.7, grime: 0.4 };
/** Hard plates on figures. Paint is worn off toward the rim: how far in (m), how much scratches break that up, how pale, how much of the paint's colour is left (0 to 1) and how much smoother the plate is there.
 * Just inside runs an engraved line: how far in, its width and its depth (m), and how dark it is. Plates narrower than `narrow` (m) have none. */
export const PLATE = { worn: 0.0065, ragged: 3.2, pale: 0.5, tint: 0.35, shine: 0.2, line: 0.0135, width: 0.0026, deep: 0.0011, dark: 0.55, narrow: 0.044 };
/** Large-scale tone variation that hides texture repeats: scale relative to the detail and strength. */
export const MACRO = { scale: 0.137, strength: 0.5 };

/** Brightness of glowing level pieces (light strips, lamps). */
export const LEVEL_GLOW = 2.6;

/** Added to a vertex's layer number to say that the grain runs along x instead of up. */
export const GRAIN_X = 0.25;

/** Ground blending: how much texture height decides a border, its softness, the large-scale tone variation, and how fast
 * bumps fade with distance squared so far ground does not shimmer. */
export const TERRAIN_BLEND = { contrast: 0.7, depth: 0.25, macro: 0.031, macroStrength: 1.1, bumpFade: 0.0006 };

/** How ground textures judge which way a face points: how far they trust the face over its smoothed corners, the distances (m)
 * over which they go back to the corners, and how steep a face must be (1 - up) before rock layers show on it. */
export const FACING = { share: 0.75, smooth: [38, 80], beds: [0.08, 0.26] };

/** Rock layers on cliffs: bed thickness (m), how far beds wander (m) and over what distance (m), colour contrast, ledge depth,
 * how much the rock texture breaks their edges (m), and the steepness where they appear. */
export const STRATA = { bed: 1.9, warp: 1.6, warpSize: 26, rough: 0.55, tone: 0.3, ledge: 0.7, from: 0.28, to: 0.6 };

/**
 * Rock walls painted in formations, for land where no snow picks out the beds. from, to: the steepness (1 minus the upward part
 * of the normal) where beds appear and are complete, gentler than STRATA's, because these hills are slopes more than cliffs.
 * formation: how many beds a run of one colour has on average, and uneven: how much that varies (under 1 / (1.3 formation), or
 * formations would fold back on themselves). tints: what each kind of formation multiplies the rock's colour by, and shares:
 * how much of the wall the first three kinds take. shade: how dark the rock is under the lip of a hard formation, and under:
 * how much of a bed's height that shadow takes. growth: colour of what grows on ledges, the share of beds that carry any, how
 * long its runs are (m), how ragged its edges are and how much of it shows. even: how much of the soft banding by height is
 * left in the corner colours (0 none).
 */
export interface BedLook {
  from: number;
  to: number;
  formation: number;
  uneven: number;
  tints: [number, number, number][];
  shares: number[];
  shade: number;
  under: number;
  growth: { color: number; beds: number; run: number; rag: number; cover: number };
  even: number;
}
export const PAINTED_BEDS: BedLook = {
  from: 0.2, to: 0.42, formation: 2.6, uneven: 0.28,
  tints: [[1.24, 1.17, 1.02], [1.02, 0.98, 0.95], [0.97, 0.74, 0.6], [0.68, 0.56, 0.52]],
  shares: [0.24, 0.3, 0.28],
  shade: 0.32, under: 0.3,
  growth: { color: 0x4a8a5c, beds: 0.55, run: 17, rag: 0.5, cover: 0.85 },
  even: 0.3,
};

/** Chipped stone, the close-up look of a cliff: the distances (m) over which it fades out, and how strongly its steepest creases are levelled. */
export const GRAIN = { fade: [7, 20], soften: 3.5 };

/** Snow that settles on cliffs: upward part of the normal where it starts and is complete, how ragged its edge is (fine, broad),
 * the share of beds that stay bare, how thickly it lies along the others how long its unbroken runs are (m),
 * and the distance (m) over which slopes switch from the face to its smooth normal. At the foot of a wall it gives out over the last
 * metre of level ground: how steep the steepest face at a corner may be (1 minus its upward part) for no snow and for all of it, and how ragged that is. */
export const SETTLED = { face: [0.6, 0.76], foot: [0.4, 0.14], torn: 2.4, smooth: [80, 130], fray: 0.4, ice: 0.3, from: 0.62, to: 0.8, rag: 0.5, patch: 0.5, beds: 0.5, dust: 0.8, run: 21 };

/** Skin tint for light in shade, at grazing angles and in direct light. Dark skin lets less light through, so it takes only
 * `least` of the tint; `pale` is the range of the skin's own red over which that grows to all of it. */
export const SKIN = { shade: ['1.36', '1.06', '0.92'], edge: ['1.85', '1.05', '0.82'], lit: ['1.05', '0.99', '0.96'], least: 0.3, pale: [0.06, 0.4] as [number, number] };

/**
 * Upright cracks that split the beds of a wall into blocks: narrowest and widest block (m), how many beds share a crack,
 * the share of cracks left out, crack width (m), how far they wander (m), how dark they are, how much blocks differ in
 * tone, and how far their faces lean. Then dark stains where water runs down: width and length (m), and strength.
 */
export const JOINTS = { block: [1.3, 5.6] as [number, number], beds: 2, skip: 0.36, width: 0.055, wander: 0.34, dark: 0.2, tone: 0.17, lean: 0.17, stain: [7, 46] as [number, number], stainDark: 0.2 };
