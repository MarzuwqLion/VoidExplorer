import * as THREE from 'three';

/**
 * Sculpting with distance fields: simple solids placed on a skeleton and melted together. A shape answers "how far is
 * this point from the surface", which the mesher turns into triangles and the skinner into bone weights.
 */
export type Vec3 = readonly [number, number, number];

interface SolidBase {
  /** Index of the bone this solid belongs to. */
  bone: number;
  /** Blend radius with the solids before it (m). */
  k: number;
  /** Carve this solid out instead of adding it. */
  cut?: boolean;
}
type Shape =
  | { kind: 'ell'; r: Vec3 }
  | { kind: 'cone'; h: number; r1: number; r2: number; flat: number }
  | { kind: 'box'; half: Vec3; round: number };

/** A placed solid, ready to evaluate. m maps bind space to the solid's own space. */
export interface Solid extends SolidBase {
  shape: Shape;
  m: Float64Array;
  cx: number;
  cy: number;
  cz: number;
  reach: number;
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1);

function finish(shape: Shape, base: SolidBase, world: THREE.Matrix4, radius: number): Solid {
  const e = world.clone().invert().elements;
  const c = tmpV.setFromMatrixPosition(world);
  return { ...base, shape, m: Float64Array.of(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]), cx: c.x, cy: c.y, cz: c.z, reach: radius };
}

/** Places solids in the local frames of a posed skeleton. Later solids blend into earlier ones. */
export class Sculptor {
  readonly solids: Solid[] = [];
  constructor(
    private bones: THREE.Matrix4[],
    private names: Map<string, number>,
    /** Default blend radius (m). */
    public k = 0.02,
  ) {}
  private put(shape: Shape, bone: string, at: Vec3, rot: Vec3, radius: number, o: { k?: number; cut?: boolean }): this {
    const b = this.names.get(bone)!;
    const w = tmpM.compose(new THREE.Vector3(...at), tmpQ.setFromEuler(new THREE.Euler(...rot)), tmpS);
    this.solids.push(finish(shape, { bone: b, k: o.k ?? this.k, cut: o.cut }, new THREE.Matrix4().multiplyMatrices(this.bones[b], w), radius));
    return this;
  }
  /** Ellipsoid with radii r. */
  ell(bone: string, at: Vec3, r: Vec3, o: { k?: number; cut?: boolean; rot?: Vec3 } = {}): this {
    return this.put({ kind: 'ell', r }, bone, at, o.rot ?? [0, 0, 0], Math.max(...r), o);
  }
  /** Tapered limb from a to b with a radius at each end. flat squeezes it front to back. */
  cone(bone: string, a: Vec3, b: Vec3, r1: number, r2: number, o: { k?: number; cut?: boolean; flat?: number } = {}): this {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), h = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().divideScalar(h || 1));
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = va.addScaledVector(d, 0.5);
    return this.put({ kind: 'cone', h, r1, r2, flat: o.flat ?? 1 }, bone, [mid.x, mid.y, mid.z], [e.x, e.y, e.z], h / 2 + Math.max(r1, r2), o);
  }
  /** Rounded box from half sizes. */
  box(bone: string, at: Vec3, half: Vec3, round: number, o: { k?: number; cut?: boolean; rot?: Vec3 } = {}): this {
    return this.put({ kind: 'box', half, round }, bone, at, o.rot ?? [0, 0, 0], Math.hypot(...half), o);
  }
}

function distance(s: Solid, px: number, py: number, pz: number): number {
  const m = s.m;
  const x = m[0] * px + m[1] * py + m[2] * pz + m[3], y = m[4] * px + m[5] * py + m[6] * pz + m[7], z = m[8] * px + m[9] * py + m[10] * pz + m[11];
  const g = s.shape;
  if (g.kind === 'ell') {
    const a = x / g.r[0], b = y / g.r[1], c = z / g.r[2];
    const k0 = Math.sqrt(a * a + b * b + c * c);
    if (k0 < 1e-6) return -Math.min(g.r[0], g.r[1], g.r[2]);
    const u = a / g.r[0], v = b / g.r[1], w = c / g.r[2];
    return (k0 * (k0 - 1)) / Math.sqrt(u * u + v * v + w * w);
  }
  if (g.kind === 'cone') {
    const f = g.flat, zz = z / f, yy = y + g.h / 2;
    const q = Math.sqrt(x * x + zz * zz), b = (g.r1 - g.r2) / (g.h || 1e-6);
    const d = b >= 1 || b <= -1 ? Math.min(Math.hypot(q, yy) - g.r1, Math.hypot(q, yy - g.h) - g.r2) : roundCone(q, yy, g.h, g.r1, g.r2, b);
    return f < 1 ? d * f : d;
  }
  const h = g.half, qx = Math.abs(x) - h[0] + g.round, qy = Math.abs(y) - h[1] + g.round, qz = Math.abs(z) - h[2] + g.round;
  const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - g.round;
}
function roundCone(q: number, y: number, h: number, r1: number, r2: number, b: number): number {
  const a = Math.sqrt(1 - b * b), k = -b * q + a * y;
  if (k < 0) return Math.sqrt(q * q + y * y) - r1;
  if (k > a * h) return Math.sqrt(q * q + (y - h) * (y - h)) - r2;
  return q * a + y * b - r1;
}

/** Smooth minimum: melts two surfaces together over k metres. */
function smin(a: number, b: number, k: number): number {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
}
function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

/** A set of solids evaluated together, optionally as a shell that hugs another field. */
export interface Field {
  solids: Solid[];
  /** Hug this field at a distance, only where the field's own solids are (armour plates, cuffs, coats). */
  over?: { field: Field; offset: number; edge: number };
}

/** Everything of a field that can matter inside a ball, so a block of samples only looks at nearby solids. */
export function nearby(f: Field, x: number, y: number, z: number, r: number): Field {
  const solids = f.solids.filter((s) => Math.hypot(s.cx - x, s.cy - y, s.cz - z) < s.reach + r + s.k + 0.012);
  return { solids, over: f.over && { ...f.over, field: nearby(f.over.field, x, y, z, r + f.over.offset) } };
}

const FAR = 1e3;
export function evaluate(f: Field, x: number, y: number, z: number): number {
  let d = FAR;
  for (let i = 0; i < f.solids.length; i++) {
    const s = f.solids[i], v = distance(s, x, y, z);
    d = s.cut ? smax(d, -v, s.k) : d === FAR ? v : smin(d, v, s.k);
  }
  if (f.over && d < FAR) d = smax(d, evaluate(f.over.field, x, y, z) - f.over.offset, f.over.edge);
  return d;
}

/** Outward direction at a point. Returns the distance and writes the unit normal to out. */
export function gradient(f: Field, x: number, y: number, z: number, e: number, out: Float64Array): number {
  const a = evaluate(f, x + e, y - e, z - e), b = evaluate(f, x - e, y - e, z + e), c = evaluate(f, x - e, y + e, z - e), d = evaluate(f, x + e, y + e, z + e);
  const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  out[0] = nx / l;
  out[1] = ny / l;
  out[2] = nz / l;
  return (a + b + c + d) / 4;
}

/** Bone influence at a point: nearer solids pull harder, over a softness of `soft` metres. Returns up to four bones. */
export function boneWeights(f: Field, x: number, y: number, z: number, soft: number): [number[], number[]] {
  const sum = new Map<number, number>();
  let min = Infinity;
  const ds: number[] = [];
  const src = f.over ? f.over.field.solids : f.solids;
  for (const s of src) {
    const d = s.cut ? Infinity : distance(s, x, y, z);
    ds.push(d);
    if (d < min) min = d;
  }
  src.forEach((s, i) => {
    if (ds[i] === Infinity) return;
    const w = Math.exp(-(ds[i] - min) / soft);
    if (w > 0.02) sum.set(s.bone, Math.max(sum.get(s.bone) ?? 0, w));
  });
  const top = [...sum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((t, e) => t + e[1], 0) || 1;
  const idx = [0, 0, 0, 0], wt = [0, 0, 0, 0];
  top.forEach((e, i) => ((idx[i] = e[0]), (wt[i] = e[1] / total)));
  return [idx, wt];
}
