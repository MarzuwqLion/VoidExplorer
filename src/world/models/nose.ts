import type { Sculptor, Vec3 } from '../sculpt/sdf';

/** A nose. Lengths are added to an average one (m), widths are 1 = average. */
export interface NoseShape {
  /** How much further down it reaches, and how much further out the tip stands. */
  long?: number;
  out?: number;
  /** Width across the wings, and of the bridge. */
  wide?: number;
  bridge?: number;
  /** How far the middle of the bridge arches out, or in below 0. */
  hump?: number;
  /** How far the tip turns up, or hangs below 0. */
  tip?: number;
  /** How high the bridge stands between the eyes. */
  root?: number;
  /** How far a break pushed its middle to one side. */
  bent?: number;
}
export const noseShape = (n: NoseShape = {}): Required<NoseShape> => ({ long: 0, out: 0, wide: 1, bridge: 1, hump: 0, tip: 0, root: 0, bent: 0, ...n });

/** Where the wings of the nose end (m from the middle), for lines that start there. */
export const wingAt = (n: Required<NoseShape>): number => 0.0106 * n.wide;

/** The nose without its nostrils. Far figures do without the finer parts. */
export function nose(s: Sculptor, n: Required<NoseShape>, far: boolean): void {
  const { long, out, wide, bridge, hump, tip, root, bent } = n, low = 0.0885 - long, w = (wide + 1) / 2;
  // The walls that slope from the bridge to the cheeks.
  s.cone('head', [0, 0.112, -0.079 - root], [0, low + 0.002, -0.0865 - out * 0.4], 0.0075 * bridge, 0.0125 * w, { k: 0.012 });
  // Bridge: it starts in a dip under the brow, and runs out to the tip.
  s.tube('head', [
    [[0, 0.1295, -0.0785 - root * 0.6], 0.0064 * bridge],
    [[0, 0.1185, -0.0835 - root], 0.0055 * bridge],
    [[bent, 0.1065 - long * 0.3, -0.0905 - root * 0.5 - hump - out * 0.4], 0.0056 * bridge],
    [[bent * 0.7, 0.0965 - long * 0.7, -0.097 - hump * 0.45 - out * 0.8], 0.0064 * (bridge + w) / 2],
    [[bent * -0.2, low + 0.0012 + tip, -0.1015 - out], 0.0072 * w],
  ], { k: 0.0075 });
  s.ell('head', [0, low + tip, -0.1018 - out], [0.0083 * w, 0.0068, 0.0076], { k: 0.006 });
  const x = wingAt(n);
  for (const m of [-1, 1]) s.cone('head', [m * (x + 0.0016), low - 0.0044, -0.0868 - out * 0.35], [m * x * 0.68, low - 0.0024 + tip * 0.5, -0.1002 - out * 0.8], 0.0052, 0.0044, { k: 0.006 });
  // The bridge of skin between the nostrils.
  s.cone('head', [0, low - 0.0035 + tip * 0.8, -0.101 - out * 0.9], [0, low - 0.0102, -0.0905], 0.0034, 0.0042, { k: 0.006 });
  if (far) return;
  // The crease behind each wing.
  for (const m of [-1, 1]) s.tube('head', [
    [[m * (x + 0.0032), low + 0.005, -0.0965 - out * 0.5], 0.0004],
    [[m * (x + 0.0064), low + 0.0015, -0.0888 - out * 0.3], 0.001],
    [[m * (x + 0.0074), low - 0.0045, -0.085 - out * 0.3], 0.0008],
  ], { k: 0.0045, cut: true });
}
/** The two openings: where, how large, and how they are turned. They stand almost upright, so that their edge is clear cut. */
export const nostrils = (n: Required<NoseShape>): [Vec3, Vec3, Vec3][] => [-1, 1].map((m) => [[m * 0.0061 * n.wide, 0.0885 - n.long - 0.0064, -0.0966 - n.out * 0.6], [0.0028 * n.wide, 0.0064, 0.0047], [0.3, m * -0.35, m * -0.16]]);
