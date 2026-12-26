import * as THREE from 'three';
import { shoot, type Piece, type RayMap } from './patch';
import { gradient, type Field } from './sdf';

/** One line of a painted mark: its points in the unit square of a map (-1..1 both ways) and its width there. */
export interface Stroke {
  path: readonly (readonly [number, number])[];
  wide: number;
}
/** Longest stretch laid in one piece, so that a mark follows a curved plate. */
const STEP = 0.45;
/** Joints sharper than this are not drawn out to a point (as a multiple of the half width). */
const POINT = 1.6;

/** Flat strips of paint that follow a field, `height` above it. Strokes turn corners without a gap. */
export function decal(f: Field, map: RayMap, strokes: readonly Stroke[], height: number): Piece {
  const p: Piece = { pos: [], nor: [], idx: [] }, n = new Float64Array(3);
  const put = (x: number, y: number): THREE.Vector3 => {
    const { o, d } = map(x, y), q = shoot(f, o, d, height, 0.5);
    gradient(f, q.x, q.y, q.z, 0.004, n);
    p.pos.push(q.x, q.y, q.z);
    p.nor.push(n[0], n[1], n[2]);
    return q;
  };
  const e = new THREE.Vector3(), g = new THREE.Vector3();
  for (const s of strokes) {
    const pts = s.path, last = pts.length - 1, closed = pts[0][0] === pts[last][0] && pts[0][1] === pts[last][1];
    const side = (i: number): [number, number] => {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    /** From a point of the path to the edge of the stroke. */
    const edge = (i: number): [number, number] => {
      const before = i > 0 ? side(i - 1) : closed ? side(last - 1) : side(0), after = i < last ? side(i) : closed ? side(0) : side(last - 1);
      const x = before[0] + after[0], y = before[1] + after[1], l = Math.hypot(x, y) || 1, k = Math.min(POINT, 1 / Math.max(0.2, (x * after[0] + y * after[1]) / l));
      return [(x / l) * k * s.wide * 0.5, (y / l) * k * s.wide * 0.5];
    };
    let prev: [number, THREE.Vector3, THREE.Vector3] | null = null;
    for (let i = 0; i <= last; i++) {
      const steps = i < last ? Math.ceil(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / STEP) : 1, a = edge(i), b = edge(Math.min(last, i + 1));
      for (let k = 0; k < steps; k++) {
        const t = k / steps, c = pts[i], d = pts[Math.min(last, i + 1)], x = c[0] + (d[0] - c[0]) * t, y = c[1] + (d[1] - c[1]) * t, w = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const at = p.pos.length / 3, l = put(x + w[0], y + w[1]), r = put(x - w[0], y - w[1]);
        if (prev) {
          // Wound to face the way the plate does, whichever way the map runs.
          const [was, pl, pr] = prev, flip = e.subVectors(pr, pl).cross(g.subVectors(l, pl)).dot(g.fromArray(p.nor, at * 3)) < 0;
          p.idx.push(...(flip ? [was, was + 2, was + 1, was + 1, was + 2, was + 3] : [was, was + 1, was + 2, was + 1, was + 3, was + 2]));
        }
        prev = [at, l, r];
      }
    }
  }
  return p;
}
