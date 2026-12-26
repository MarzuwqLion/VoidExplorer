import * as THREE from 'three';
import { GRAIN_X, SURF, SURFACES, type SurfId } from '../data/surfaces';

/** Look of one piece: colour, generated surface, and optional overrides. glow makes it shine in its own colour. */
export interface Finish {
  color: number;
  surf: SurfId;
  rough?: number;
  metal?: number;
  glow?: number;
  /** The surface's grain runs along x instead of up: for things that lie down. */
  along?: boolean;
}
type C3 = THREE.Color;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/** Collects many shapes with different finishes into one mesh for a material that reads its surface per vertex. */
export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private sway: number[] = [];
  private idx: number[] = [];
  private frame: THREE.Matrix4 | null = null;
  private fp = new THREE.Vector3();
  private fn = new THREE.Vector3();

  get vertices(): number {
    return this.pos.length / 3;
  }

  vertex(p: THREE.Vector3, n: THREE.Vector3, c: C3, f: Finish, sway = 0): number {
    const s = SURFACES[f.surf];
    if (this.frame) [p, n] = [this.fp.copy(p).applyMatrix4(this.frame), this.fn.copy(n).transformDirection(this.frame)];
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    this.surf.push(SURF[f.surf] + (f.along ? GRAIN_X : 0), f.rough ?? s.rough, f.metal ?? s.metal, f.glow ?? 0);
    this.sway.push(sway);
    return this.vertices - 1;
  }
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** Moves and turns everything added by draw as one piece. Frames nest. */
  within(m: THREE.Matrix4, draw: () => void): this {
    const outer = this.frame;
    this.frame = outer ? outer.clone().multiply(m) : m;
    draw();
    this.frame = outer;
    return this;
  }

  /** Add any geometry. sway may be a function of the placed position. */
  add(g: THREE.BufferGeometry, f: Finish, m?: THREE.Matrix4, sway: number | ((p: THREE.Vector3) => number) = 0): this {
    const p = g.attributes.position, n = g.attributes.normal, vc = g.attributes.color as THREE.BufferAttribute | undefined;
    const nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null, base = this.vertices, c = new THREE.Color(f.color), k = new THREE.Color();
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      w.fromBufferAttribute(n, i);
      if (m) v.applyMatrix4(m);
      if (nm) w.applyMatrix3(nm).normalize();
      k.copy(c);
      if (vc) k.multiply(new THREE.Color(vc.getX(i), vc.getY(i), vc.getZ(i)));
      this.vertex(v, w, k, f, typeof sway === 'number' ? sway : sway(v));
    }
    const flip = !!m && m.determinant() < 0;
    const count = g.index ? g.index.count : p.count, at = (i: number) => base + (g.index ? g.index.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.idx.push(at(i), at(i + (flip ? 2 : 1)), at(i + (flip ? 1 : 2)));
    g.dispose();
    return this;
  }
  /** Add a geometry at a position with Euler rotation. */
  at(g: THREE.BufferGeometry, f: Finish, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    return this.add(g, f, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  }

  /** Tube along a line of points with a radius at each. Colour and sway run from the first point to the last. */
  tube(pts: THREE.Vector3[], radii: number[], sides: number, f: Finish, o: { tip?: number; sway?: [number, number]; cap?: boolean; lumps?: (t: number, a: number) => number } = {}): this {
    const c0 = new THREE.Color(f.color), c1 = new THREE.Color(o.tip ?? f.color), c = new THREE.Color();
    const [s0, s1] = o.sway ?? [0, 0], base = this.vertices, last = pts.length - 1;
    const dir = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    dir.subVectors(pts[1], pts[0]).normalize();
    side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? X : Y).normalize();
    pts.forEach((q, i) => {
      dir.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      // Carry the frame along so the tube never twists.
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      up.crossVectors(dir, side);
      const t = i / last;
      c.lerpColors(c0, c1, t);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        this.vertex(p.copy(q).addScaledVector(n, radii[i] * (1 + (o.lumps?.(t, a) ?? 0))), n, c, f, s0 + (s1 - s0) * t);
      }
    });
    const w = sides + 1;
    for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) {
      const a = base + i * w + k, b = a + 1, d = a + w, e = d + 1;
      this.idx.push(a, b, d, b, e, d);
    }
    if (o.cap) {
      const tip = this.vertex(pts[last].clone().addScaledVector(dir, radii[last] * 0.6), dir, c1, f, s1), r = base + last * w;
      for (let k = 0; k < sides; k++) this.idx.push(r + k, r + k + 1, tip);
    }
    return this;
  }

  /** A folded diamond leaf from its base along dir. normal is the shading normal, usually that of the whole canopy. */
  leaf(b: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, wid: number, normal: THREE.Vector3, c0: C3, c1: C3, f: Finish, sway: number, droop = 0.12): this {
    const mid = b.clone().addScaledVector(dir, len * 0.42), lift = new THREE.Vector3().crossVectors(side, dir).multiplyScalar(len * 0.06);
    const cm = c0.clone().lerp(c1, 0.6);
    const a = this.vertex(b, normal, c0, f, sway * 0.85);
    const l = this.vertex(mid.clone().addScaledVector(side, wid / 2).add(lift), normal, cm, f, sway);
    const r = this.vertex(mid.clone().addScaledVector(side, -wid / 2).add(lift), normal, cm, f, sway);
    const t = this.vertex(b.clone().addScaledVector(dir, len).addScaledVector(Y, -droop * len), normal, c1, f, sway * 1.1);
    this.idx.push(a, l, r, l, t, r);
    return this;
  }

  /** Darken everything added so far by a function of position (baked contact shade). */
  shade(k: (p: THREE.Vector3, n: THREE.Vector3) => number): this {
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < this.vertices; i++) {
      const s = k(p.fromArray(this.pos, i * 3), n.fromArray(this.nor, i * 3));
      for (let j = 0; j < 3; j++) this.col[i * 3 + j] *= s;
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 4));
    if (this.sway.some((s) => s > 0)) g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    // Details are added last and sit on top, so draw them first: whatever they cover is then skipped, not shaded twice.
    const idx: number[] = [];
    for (let i = this.idx.length - 3; i >= 0; i -= 3) idx.push(this.idx[i], this.idx[i + 1], this.idx[i + 2]);
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}
