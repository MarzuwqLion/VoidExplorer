import * as THREE from 'three';
import { active } from '../../core/quality';

/** One cross-section of a hull: z, half width, height above and depth below its centre line, centre offset. */
export interface Rib {
  z: number;
  w: number;
  top: number;
  bot: number;
  x?: number;
  y?: number;
}
const TAU = Math.PI * 2, V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Faces of a cross-section: which way each looks and how far out it lies, in half widths and heights. */
export type Section = readonly (readonly [x: number, y: number, out: number])[];
const both = (s: Section): Section => s.flatMap(([x, y, o]) => (x ? [[x, y, o] as const, [-x, y, o] as const] : [[x, y, o] as const]));
/** Flat deck, sloped shoulders, upright waist, tucked keel. */
export const WEDGE = both([[0, 1, 1], [0.825, 0.565, 0.944], [0.99, 0.141, 0.973], [0.869, -0.494, 0.928], [0, -1, 1]]);
/** Eight even sides, for barrels. */
export const BARREL = both([[0, 1, 1], [0.7071, 0.7071, 1], [1, 0, 1], [0.7071, -0.7071, 1], [0, -1, 1]]);

/** Value at x of a curve through points that never overshoots them. */
function through(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 0;
  while (x > xs[i + 1]) i++;
  const slope = (k: number): number => (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]);
  const lean = (k: number): number => {
    if (k <= 0) return slope(0);
    if (k >= n - 1) return slope(n - 2);
    const a = slope(k - 1), b = slope(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
  return ys[i] * (2 * t3 - 3 * t2 + 1) + ys[i + 1] * (3 * t2 - 2 * t3) + h * (lean(i) * (t3 - 2 * t2 + t) + lean(i + 1) * (t3 - t2));
}

/** A smooth body through cross-sections along z. Angles run round it from the right (0) over the top (a quarter turn). */
export class Loft {
  private z: number[];
  constructor(private ribs: Rib[], private section: Section = WEDGE, private edge = 20) {
    this.z = ribs.map((r) => r.z);
  }
  private get(z: number, f: (r: Rib) => number): number {
    return through(this.z, this.ribs.map(f), z);
  }
  at(z: number, a: number, lift = 0): THREE.Vector3 {
    const c = Math.cos(a), s = Math.sin(a);
    let t = 0;
    for (const [x, y, o] of this.section) {
      const k = (x * c + y * s) / o;
      if (k > 0) t += k ** this.edge;
    }
    const q = t ** (-1 / this.edge), p = V(this.get(z, (r) => r.x ?? 0) + c * q * this.get(z, (r) => r.w), this.get(z, (r) => r.y ?? 0) + s * q * this.get(z, (r) => (s > 0 ? r.top : r.bot)), z);
    return lift ? p.addScaledVector(this.normal(z, a), lift) : p;
  }
  /** Directions round the hull and along it, and out of it. */
  frame(z: number, a: number): { round: THREE.Vector3; along: THREE.Vector3; out: THREE.Vector3 } {
    const round = this.at(z, a + 0.03).sub(this.at(z, a - 0.03)).normalize(), along = this.at(z + 0.4, a).sub(this.at(z - 0.4, a)).normalize();
    return { round, along, out: V(0, 0, 0).crossVectors(round, along).normalize() };
  }
  normal(z: number, a: number): THREE.Vector3 {
    return this.frame(z, a).out;
  }
}

export interface Plate {
  color: number;
  /** Height of the skin above the body, how far its edges reach down, and the width of its bevel (m). */
  lift?: number;
  thick?: number;
  bevel?: number;
  /** Shifts the pattern of seams. */
  seed?: number;
}

/** Collects hull skins. Each carries metres along and across it as texture coordinates, so seams run with the hull. */
export class Skins {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  private put(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, k: number, u: number, v: number): number {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r * k, c.g * k, c.b * k);
    this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  /** A triangle that faces the way its first corner does. */
  private tri(a: number, b: number, c: number): void {
    const at = (i: number): THREE.Vector3 => V(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]), o = at(a), n = at(b).sub(o).cross(at(c).sub(o));
    if (n.x * this.nor[a * 3] + n.y * this.nor[a * 3 + 1] + n.z * this.nor[a * 3 + 2] < 0) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
  }
  /** Join two rows of points. */
  private join(first: number[], second: number[]): void {
    for (let i = 0; i + 1 < first.length; i++) {
      this.tri(first[i], first[i + 1], second[i + 1]);
      this.tri(first[i], second[i + 1], second[i]);
    }
  }

  /** Armour plate on a body between two stations and two angles: a skin with bevelled edges that turn down toward the frame. */
  plate(l: Loft, z0: number, z1: number, a0: number, a1: number, o: Plate): this {
    const low = active.q.id === 'low', lift = o.lift ?? 0, b = low ? 0.04 : (o.bevel ?? 0.14), thick = o.thick ?? 0.7, seed = o.seed ?? 0, c = new THREE.Color(o.color);
    const nz = Math.max(1, Math.ceil((z1 - z0) / (low ? 8 : 4.5))), na = Math.max(2, Math.ceil(((a1 - a0) / TAU) * (low ? 24 : 48)));
    const mid = (z0 + z1) / 2, size = l.at(mid, Math.PI / 2).distanceTo(l.at(mid, -Math.PI / 2)) / 2 + l.at(mid, 0).distanceTo(l.at(mid, Math.PI)) / 2;
    const ring = a1 - a0 > TAU - 0.01, pad = ring ? 0 : Math.min(b / (size / 2), (a1 - a0) / 4), pz = Math.min(b, (z1 - z0) / 4);
    // Seams mirror about the middle of the plate.
    const v = (a: number): number => Math.abs(a - (a0 + a1) / 2) * size * 0.5 + seed * 3.7, u = (z: number): number => z + seed * 5.3;
    const skin = Array.from({ length: na + 1 }, (_, j) => {
      const a = a0 + pad + ((a1 - a0 - pad * 2) * j) / na;
      return Array.from({ length: nz + 1 }, (_, i) => {
        const z = z0 + pz + ((z1 - z0 - pz * 2) * i) / nz;
        return this.put(l.at(z, a, lift), l.normal(z, a), c, 1, u(z), v(a));
      });
    });
    for (let j = 0; j < na; j++) this.join(skin[j], skin[j + 1]);
    /** One edge of the plate: from its skin over the bevel and down. */
    const edge = (inner: [number, number][], outer: [number, number][], side: (z: number, a: number) => THREE.Vector3): void => {
      const rows: number[][] = [[], [], [], []];
      inner.forEach(([z, a], i) => {
        const [zo, ao] = outer[i], n = l.normal(z, a), t = side(zo, ao), m = n.clone().add(t).normalize();
        rows[0].push(this.put(l.at(z, a, lift), m, c, 1.08, u(z), v(a)));
        rows[1].push(this.put(l.at(zo, ao, lift - b), m, c, 1.02, u(zo), v(ao)));
        rows[2].push(this.put(l.at(zo, ao, lift - b), t, c, 0.6, u(zo), v(ao)));
        rows[3].push(this.put(l.at(zo, ao, lift - thick), t, c, 0.22, u(zo), v(ao)));
      });
      // Too fine to see on a phone.
      if (!low) this.join(rows[0], rows[1]);
      this.join(rows[2], rows[3]);
    };
    const zi = (i: number): number => z0 + pz + ((z1 - z0 - pz * 2) * i) / nz, ze = (i: number): number => z0 + ((z1 - z0) * i) / nz, ai = (j: number): number => a0 + pad + ((a1 - a0 - pad * 2) * j) / na, ae = (j: number): number => a0 + ((a1 - a0) * j) / na;
    const along = Array.from({ length: nz + 1 }, (_, i) => i), round = Array.from({ length: na + 1 }, (_, j) => j);
    if (!ring) {
      edge(along.map((i) => [zi(i), ai(0)]), along.map((i) => [ze(i), a0]), (z, a) => l.frame(z, a).round.negate());
      edge(along.map((i) => [zi(i), ai(na)]), along.map((i) => [ze(i), a1]), (z, a) => l.frame(z, a).round);
    }
    edge(round.map((j) => [zi(0), ai(j)]), round.map((j) => [z0, ae(j)]), (z, a) => l.frame(z, a).along.negate());
    edge(round.map((j) => [zi(nz), ai(j)]), round.map((j) => [z1, ae(j)]), (z, a) => l.frame(z, a).along);
    return this;
  }

  /** The whole body, closed at both ends. */
  body(l: Loft, z0: number, z1: number, o: Plate): this {
    const low = active.q.id === 'low', nz = Math.ceil((z1 - z0) / 9), na = low ? 16 : 24, c = new THREE.Color(o.color), lift = o.lift ?? 0;
    const rows = Array.from({ length: na + 1 }, (_, j) => Array.from({ length: nz + 1 }, (_, i) => {
      const z = z0 + ((z1 - z0) * i) / nz, a = (j / na) * TAU;
      return this.put(l.at(z, a, lift), l.normal(z, a), c, 1, z, j * (24 / na));
    }));
    for (let j = 0; j < na; j++) this.join(rows[j], rows[j + 1]);
    for (const [z, s] of [[z0, -1], [z1, 1]]) {
      const ring = Array.from({ length: na + 1 }, (_, j) => l.at(z, (j / na) * TAU, lift)), mid = ring.slice(1).reduce((t, p) => t.add(p), V(0, 0, 0)).divideScalar(na), n = V(0, 0, s);
      const hub = this.put(mid, n, c, 0.8, mid.x, mid.y), rim = ring.map((p) => this.put(p, n, c, 0.8, p.x, p.y));
      for (let j = 0; j < na; j++) this.tri(hub, rim[j], rim[j + 1]);
    }
    return this;
  }

  /** Wing or fin: leading and trailing edge and thickness at the root and the tip, with a rounded section and a closed tip. */
  vane(root: [THREE.Vector3, THREE.Vector3, number], tip: [THREE.Vector3, THREE.Vector3, number], up: THREE.Vector3, o: Plate): this {
    const low = active.q.id === 'low', nv = low ? 12 : 22, nu = low ? 2 : 5, c = new THREE.Color(o.color), seed = o.seed ?? 0;
    const at = (u: number, v: number): THREE.Vector3 => {
      const f = v * TAU, chord = 0.5 + 0.5 * Math.cos(f), t = root[2] + (tip[2] - root[2]) * u;
      const a = root[0].clone().lerp(tip[0], u), b = root[1].clone().lerp(tip[1], u);
      return a.lerp(b, chord).addScaledVector(up, Math.sign(Math.sin(f)) * (t / 2) * (1 - Math.abs(2 * chord - 1) ** 2.6) ** 0.62);
    };
    const dir = tip[0].clone().sub(root[0]), flip = dir.clone().cross(root[1].clone().sub(root[0])).dot(up) > 0;
    // The texture lies flat in true metres, so seams keep their size however swept the wing is.
    const aft = root[1].clone().sub(root[0]).normalize(), out = dir.addScaledVector(aft, -dir.dot(aft)).normalize();
    const lay = (p: THREE.Vector3): [number, number] => [p.dot(aft) - root[0].dot(aft) + seed * 5.3, p.dot(out) - root[0].dot(out) + seed * 3.7];
    const rows = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => {
      const u = i / nu, v = j / nv, du = at(Math.min(1, u + 0.02), v).sub(at(Math.max(0, u - 0.02), v)), dv = at(u, v + 0.01).sub(at(u, v - 0.01)), n = du.cross(dv).normalize();
      return this.put(at(u, v), flip ? n.negate() : n, c, 1, ...lay(at(u, v)));
    }));
    for (let i = 0; i < nu; i++) this.join(rows[i], rows[i + 1]);
    const n = tip[0].clone().sub(root[0]).normalize(), hub = this.put(tip[0].clone().add(tip[1]).multiplyScalar(0.5), n, c, 0.9, 0, 0), rim = Array.from({ length: nv + 1 }, (_, j) => this.put(at(1, j / nv), n, c, 0.9, j, 0));
    for (let j = 0; j < nv; j++) this.tri(hub, rim[j], rim[j + 1]);
    return this;
  }

  /** Darken everything so far by a function of position (soot, contact shade). */
  shade(f: (p: THREE.Vector3, n: THREE.Vector3) => number): this {
    const p = V(0, 0, 0), n = V(0, 0, 0);
    for (let i = 0; i < this.pos.length; i += 3) {
      const s = f(p.fromArray(this.pos, i), n.fromArray(this.nor, i));
      for (let j = 0; j < 3; j++) this.col[i + j] *= s;
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
