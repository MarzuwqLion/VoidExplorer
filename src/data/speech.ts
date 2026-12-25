/** Mouth shapes for the letters of a line: how far the jaw drops (0 to 1) and how wide the lips are (-1 pursed to 1 spread). */
export const VISEMES: Record<string, readonly [open: number, wide: number]> = {
  a: [0.85, 0.2], e: [0.5, 0.6], i: [0.35, 0.75], y: [0.3, 0.6], o: [0.65, -0.7], u: [0.35, -0.95], w: [0.15, -1], q: [0.2, -0.8],
  m: [0, 0], b: [0, 0], p: [0, 0], f: [0.08, 0.3], v: [0.1, 0.3],
  r: [0.25, -0.35], l: [0.35, 0.2], t: [0.18, 0.35], d: [0.2, 0.3], n: [0.2, 0.3], s: [0.1, 0.5], z: [0.12, 0.45], c: [0.18, 0.2], x: [0.15, 0.4],
  j: [0.2, -0.3], g: [0.28, 0], k: [0.28, 0], h: [0.3, 0.1],
};
/** Speaking pace (letters a second), rests in letters at commas and at full stops, how quickly lips reach a shape (1/s), how far the
 * jaw really drops at full strength, and how strongly brows lift at a question or an exclamation. */
export const SPEECH = { pace: 15, comma: 4, stop: 8, follow: 16, open: 0.62, lift: 0.8 } as const;
/** Lips: reach of a mouth shape around the lips (1/m), sideways travel (share), forward push when pursed (m), lift of the corners in a
 * full smile (m). */
export const LIPS = { reach: [34, 52, 34], wide: 0.42, push: 0.0035, smile: 0.0085 } as const;
/** Eyes: how far they dart (rad: side, up), time between darts (s), and speed (1/s). */
export const GAZE = { side: 0.13, up: 0.06, every: [0.7, 2.6], speed: 26 } as const;
