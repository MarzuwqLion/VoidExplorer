import type { Sculptor, Vec3 } from '../sculpt/sdf';
import type { FaceShape } from './humanoid';

/** What the jaw does to a point while the head is sculpted with its mouth ajar; w is how much the point goes with it. */
export type Drop = (p: Vec3, w?: number) => Vec3;

/** The planes of a head without nose, lids, lips and ears: skull, brow, cheekbones, cheeks, jaw and chin. build is the width of the body under it. */
export function skull(s: Sculptor, f: Required<FaceShape>, build: number, drop: Drop, far: boolean): void {
  const jw = f.jaw * (0.95 + (build - 1) * 0.3), slim = f.soft * 0.0015, low = 0.0165 - f.long, out = -0.0795 - f.jut, bone = (f.cheek - 1) * 0.01;
  s.ell('head', [0, 0.143, 0.0135], [0.0765, 0.088, 0.0935]);
  // The front of the face, then its lower half.
  s.ell('head', [0, 0.118, -0.028], [0.0575, 0.075, 0.055]);
  s.ell('head', drop([0, 0.062, -0.03], 0.4), [0.04 * jw, 0.045, 0.053], { k: 0.024 });
  for (const m of [-1, 1]) {
    // Jaw: down in front of the ear, round the corner and forward to the chin.
    s.tube('head', [
      [drop([m * 0.054 * jw, 0.092, 0.001], 0.1), 0.0125 - slim],
      [drop([m * 0.0455 * jw, 0.054 + slim * 2, -0.0035], 0.4), 0.0125 - slim],
      [drop([m * 0.0365 * jw, 0.0305 - f.long * 0.4, -0.034], 0.8), 0.0118 - slim],
      [drop([m * 0.0135 * f.chin, low + 0.0005, out + 0.009]), 0.0122],
    ], { k: 0.0165 });
    // The muscle that shuts the jaw, from the cheekbone down to that corner. It keeps the face's outline straight.
    s.ell('head', drop([m * 0.0482 * jw, 0.071, -0.0125], 0.4), [0.0118 - slim, 0.034, 0.0215], { k: 0.018 });
    // Cheekbone: from below the eye back to the ear.
    s.tube('head', [
      [[m * 0.024, 0.0925, -0.0675 - bone * 0.3], 0.0095],
      [[m * (0.0405 + bone * 0.5), 0.0945, -0.0565 - bone * 0.5], 0.0105 + bone * 0.3],
      [[m * (0.0535 + bone * 0.6), 0.0985, -0.031], 0.0088],
      [[m * 0.0605, 0.103, -0.004], 0.007],
    ], { k: 0.02 });
    // The cheek below it, full or hollow.
    s.ell('head', drop([m * (0.032 - f.hollow * 0.003) * jw, 0.066, -0.0455 + f.hollow * 0.002], 0.5), [0.0205 - f.hollow * 0.003, 0.029, 0.022 - f.hollow * 0.002], { k: 0.024 });
  }
  if (!far && f.hollow > 0) for (const m of [-1, 1]) s.ell('head', drop([m * (0.0815 - 0.004 * f.hollow) * jw, 0.0625, -0.0615], 0.4), [0.0265, 0.033, 0.033], { k: 0.03, cut: true, rot: [0.35, 0, 0] });
  s.ell('head', drop([0, low, out]), [0.0165 * f.chin, 0.0125, 0.0135], { k: 0.012 });
  // Brow: a ridge over each eye that sinks between them, softer faces are flatter here.
  const ridge = (f.ridge - 1) * 0.004 - f.soft * 0.0028;
  s.tube('head', [
    [[-0.051, 0.1295, -0.0555], 0.0085], [[-0.0345, 0.1375, -0.0715 - ridge], 0.009], [[-0.015, 0.1378, -0.0768 - ridge], 0.0085], [[0, 0.1395, -0.075 - ridge], 0.0085],
    [[0.015, 0.1378, -0.0768 - ridge], 0.0085], [[0.0345, 0.1375, -0.0715 - ridge], 0.009], [[0.051, 0.1295, -0.0555], 0.0085],
  ], { k: 0.015 });
  // The round of the teeth under the lips, back to where the corners of the mouth lie.
  s.ell('head', [0, 0.058, -0.0325], [0.0425, 0.039, 0.0622], { k: 0.011 });
  s.ell('head', drop([0, 0.045, -0.0325]), [0.0405, 0.0345, 0.0592], { k: 0.011 });
}

/** Neck and nape, down into the chest. */
export function neck(s: Sculptor, soft: number, build: number, far: boolean): void {
  s.cone('neck', [0, -0.05, 0.02], [0, 0.1, 0.012], (0.056 - soft * 0.009) * (0.6 + 0.4 * build), (0.048 - soft * 0.007) * (0.7 + 0.3 * build), { k: 0.014 });
  // The nape runs from the back of the skull into the shoulders.
  s.cone('head', [0, 0.082, 0.05], [0, -0.03, 0.038], 0.034, 0.036 - soft * 0.004, { k: 0.03 });
  s.cone('chest', [-0.07, 0.262, 0.01], [0.07, 0.262, 0.01], 0.045, 0.045, { k: 0.04 });
  // The muscle from behind the ear to the collarbones.
  if (!far) for (const m of [-1, 1]) s.cone('neck', [m * 0.041, 0.095, 0.01], [m * 0.014, -0.02, -0.036], 0.0095, 0.007, { k: 0.018 });
}
