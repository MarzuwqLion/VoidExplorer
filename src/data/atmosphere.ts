/** Colour grade applied after bloom, in linear light: gain and lift per channel, saturation, contrast around mid grey,
 * vignette strength and film grain. */
export interface Grade {
  lift: [number, number, number];
  gain: [number, number, number];
  sat: number;
  contrast: number;
  vignette: number;
  grain: number;
  /** Bloom strength and threshold, and exposure; defaults in POST. */
  bloom?: number;
  threshold?: number;
  exposure?: number;
}

export const GRADES = {
  neutral: { lift: [0, 0, 0], gain: [1, 1, 1], sat: 1, contrast: 1, vignette: 0.18, grain: 0 },
  title: { lift: [0, 0.001, 0.004], gain: [1, 1, 1.03], sat: 1.05, contrast: 1.05, vignette: 0.38, grain: 0.012 },
  bridge: { lift: [0, 0.002, 0.006], gain: [0.98, 1, 1.05], sat: 1.05, contrast: 1.06, vignette: 0.3, grain: 0.014 },
  systemMap: { lift: [0, 0, 0.003], gain: [1, 1, 1.02], sat: 1.08, contrast: 1.04, vignette: 0.34, grain: 0.01 },
  amara: { lift: [0, 0.005, 0.007], gain: [1.03, 1.01, 0.95], sat: 1.07, contrast: 1.08, vignette: 0.3, grain: 0.014 },
  korr: { lift: [0.002, 0.004, 0.01], gain: [0.95, 0.99, 1.06], sat: 0.94, contrast: 1.12, vignette: 0.4, grain: 0.024 },
} satisfies Record<string, Grade>;
export type GradeId = keyof typeof GRADES;

/** Screen effects: sprint edge blur, hit colour fringing, contact shadow radius (m) and the distance it fades by (m),
 * and bloom strength, threshold and spread per step. */
export const POST = { runBlur: 0.65, hitFringe: 1, aoRadius: 0.75, aoFade: 60, bloom: 0.07, threshold: 1.1, bloomSpread: 0.85 };

/**
 * Sharpening in the last pass. `shown` is the share of the screen's real pixels (per side) that the scene is drawn at: 1 on a
 * desktop screen at full size, well under 1 on a phone, where the picture is drawn small and stretched. The more it is stretched,
 * the more it is sharpened: from `full` of `peak` at 1 to all of it at `small` and below. `peak` is the weight of each of the four
 * neighbours at most; the shader needs 4 x peak to stay under 1.
 */
export const SHARPEN = { peak: 0.17, full: 0.3, small: 0.7 };
