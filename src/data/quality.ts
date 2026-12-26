/** Quality levels: what each class of device draws. Everything visual that costs frame time reads from here. */
export type QualityId = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityId;

export interface Quality {
  id: QualityId;
  /** Device pixel ratio cap, and how far adaptive resolution may scale it down. */
  maxPixelRatio: number;
  minScale: number;
  /** Multisample antialiasing samples on the scene target. */
  msaa: number;
  /** Depth-based contact shadows, and samples per pixel. */
  ao: boolean;
  aoSamples: number;
  bloomLevels: number;
  /** Light shafts from the sun, and background blur in conversations. */
  sunShafts: boolean;
  dof: boolean;
  /** Shadows of drifting clouds on the ground. */
  cloudShadows: boolean;
  shadowMap: number;
  /** Half-size of the sun's shadow area around the player (m). */
  shadowRange: number;
  /** Size of the generated surface textures (px) and texture filtering. */
  textureSize: number;
  anisotropy: number;
  envSize: number;
  /** Mesh generation cell size multiplier (larger is coarser). */
  meshCell: number;
  /** How far away people are still drawn (m). */
  people: number;
  /** Beyond this distance people and enemies use their lighter mesh (m). */
  figureNear: number;
  /** How finely the shadows of figures and guns follow their shape (m). */
  shadowCell: number;
  /** Boot prints kept behind the commander. */
  prints: number;
  /** Smallest bevel worth drawing on props (m), and segment multiplier for round parts. */
  bevel: number;
  round: number;
  /** Grass clumps drawn around the player, and how far out (m). */
  grass: number;
  grassRange: number;
  /** Multiplier on scatter and particle counts. */
  density: number;
  /** Loose leaves around the commander, in the air or lying where they fell. */
  leaves: number;
  /** Whether what stands in open water is mirrored in it. */
  waterMirror: boolean;
  /** Width in texels of the once-drawn shadow map of everything that stands still, used beyond shadowRange (0 for none). */
  farShadow: number;
}

export const QUALITY: Record<QualityId, Quality> = {
  low: { id: 'low', maxPixelRatio: 1.25, minScale: 0.55, msaa: 2, ao: false, aoSamples: 0, bloomLevels: 4, sunShafts: false, dof: false, cloudShadows: false, shadowMap: 1024, shadowRange: 24, textureSize: 256, anisotropy: 2, envSize: 128, meshCell: 1.5, people: 45, figureNear: 9, shadowCell: 0.045, prints: 48, bevel: 0.055, round: 0.55, grass: 4400, grassRange: 17, density: 0.4, leaves: 110, waterMirror: false, farShadow: 1024 },
  medium: { id: 'medium', maxPixelRatio: 1.5, minScale: 0.6, msaa: 4, ao: true, aoSamples: 8, bloomLevels: 5, sunShafts: true, dof: true, cloudShadows: true, shadowMap: 2048, shadowRange: 34, textureSize: 512, anisotropy: 4, envSize: 256, meshCell: 1.15, people: 75, figureNear: 18, shadowCell: 0.03, prints: 110, bevel: 0.022, round: 0.8, grass: 17000, grassRange: 27, density: 0.75, leaves: 300, waterMirror: true, farShadow: 2048 },
  high: { id: 'high', maxPixelRatio: 2, minScale: 0.7, msaa: 4, ao: true, aoSamples: 14, bloomLevels: 6, sunShafts: true, dof: true, cloudShadows: true, shadowMap: 4096, shadowRange: 48, textureSize: 512, anisotropy: 8, envSize: 256, meshCell: 1, people: 110, figureNear: 26, shadowCell: 0.02, prints: 200, bevel: 0.012, round: 1, grass: 36000, grassRange: 37, density: 1, leaves: 420, waterMirror: true, farShadow: 4096 },
};

/** Automatic choice: graphics chip names that mark a phone, a laptop or a software renderer. */
export const GPU_HINTS = {
  low: /swiftshader|llvmpipe|softpipe|software|basic render|mali|adreno|powervr|videocore|apple gpu/i,
  high: /rtx|radeon rx|radeon pro|geforce gtx 1[06-9]|geforce gtx 2|arc a\d|apple m\d (pro|max|ultra)|quadro|titan/i,
};

/** Adaptive resolution (automatic quality only): frame time that triggers a drop or allows a rise, sample window (frames),
 * step per change, and seconds of smooth running needed before trying a higher resolution. */
export const ADAPT = { slowMs: 21, fastMs: 17.4, window: 40, step: 0.1, riseAfter: 6, warmup: 1.5 };
