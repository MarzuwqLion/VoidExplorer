import * as THREE from 'three';
import { RIM, type Piece } from './patch';
import { boneWeights, gradient, type Field } from './sdf';

/** Hard plates hide what lies well in from their rim and close under them (m), as long as it moves with them: share of its weight on the bone of the plate. */
const COVER = { rim: 0.015, reach: 0.045, start: 0.004, share: 0.85 } as const;

interface Shield { bone: number; mid: THREE.Vector3; r: number; tri: Float32Array }

/** The hard plates of a figure, as far as they surely cover what is worn under them. */
export class Shields {
  private readonly list: Shield[] = [];

  /** Takes in a plate that knows how its points lie to its rim. bone is what it hangs on, or -1 if it bends with the body. */
  add(p: Piece, bone: number): void {
    const { pos, idx, rim } = p, tri: number[] = [], box = new THREE.Box3(), v = new THREE.Vector3();
    if (!rim) return;
    const deep = (i: number): boolean => (rim[i] > (RIM.lined + RIM.bare) / 2 ? RIM.lined : RIM.bare) - rim[i] >= COVER.rim;
    for (let t = 0; t < idx.length; t += 3) {
      const at = idx.slice(t, t + 3);
      if (!at.every(deep)) continue;
      for (const i of at) {
        tri.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        box.expandByPoint(v.fromArray(pos, i * 3));
      }
    }
    if (tri.length) this.list.push({ bone, mid: box.getCenter(new THREE.Vector3()), r: box.getSize(v).length() / 2, tri: Float32Array.from(tri) });
  }

  /** Tells which points of a layer lie out of sight under these plates. weights: the field that says what the layer goes with, and how softly. */
  over(body: Field, weights: Field, soft: number): (x: number, y: number, z: number) => boolean {
    const n = new Float64Array(3), ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
    return (x, y, z) => {
      let held: [number[], number[]] | null = null, aimed = false;
      for (const s of this.list) {
        if (Math.hypot(x - s.mid.x, y - s.mid.y, z - s.mid.z) > s.r + COVER.reach) continue;
        if (!aimed) {
          gradient(body, x, y, z, 0.004, n);
          ray.direction.set(n[0], n[1], n[2]);
          ray.origin.set(x, y, z).addScaledVector(ray.direction, -COVER.start);
          aimed = true;
        }
        for (let t = 0; t < s.tri.length; t += 9) {
          if (!ray.intersectTriangle(a.fromArray(s.tri, t), b.fromArray(s.tri, t + 3), c.fromArray(s.tri, t + 6), false, hit) || hit.distanceTo(ray.origin) > COVER.reach) continue;
          if (s.bone < 0) return true;
          held ??= boneWeights(weights, x, y, z, soft);
          const k = held[0].indexOf(s.bone);
          if (k >= 0 && held[1][k] >= COVER.share) return true;
          break;
        }
      }
      return false;
    };
  }
}
