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
  /** How hard its bone pulls at the skin nearby, 1 if left out. */
  pull?: number;
}
/** Kinds of solid. What the numbers in Shape.p mean is set where each is made. */
const ELL = 0, CONE = 1, BOX = 2, TUBE = 3;
interface Shape { kind: number; p: Float64Array }

/** A placed solid, ready to evaluate. m maps bind space to the solid's own space. */
export interface Solid extends SolidBase, Shape {
  m: Float64Array;
  cx: number;
  cy: number;
  cz: number;
  /** Radius of a ball round it, and how far its distances can fall short of the true ones: at a point l from its centre they are never below (l - reach) / short. */
  reach: number;
  short: number;
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1);

function finish(shape: Shape, base: SolidBase, world: THREE.Matrix4, reach: number, short: number): Solid {
  const e = world.clone().invert().elements;
  const c = tmpV.setFromMatrixPosition(world);
  return { bone: base.bone, k: base.k, cut: !!base.cut, pull: base.pull, kind: shape.kind, p: shape.p, m: Float64Array.of(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]), cx: c.x, cy: c.y, cz: c.z, reach, short };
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
  private put(kind: number, p: number[], bone: string, at: Vec3, rot: Vec3, reach: number, short: number, o: { k?: number; cut?: boolean; pull?: number }): this {
    const b = this.names.get(bone)!;
    const w = tmpM.compose(new THREE.Vector3(...at), tmpQ.setFromEuler(new THREE.Euler(...rot)), tmpS);
    this.solids.push(finish({ kind, p: Float64Array.from(p) }, { bone: b, k: o.k ?? this.k, cut: o.cut, pull: o.pull }, new THREE.Matrix4().multiplyMatrices(this.bones[b], w), reach, short));
    return this;
  }
  /** Ellipsoid with radii r. */
  ell(bone: string, at: Vec3, r: Vec3, o: { k?: number; cut?: boolean; rot?: Vec3; pull?: number } = {}): this {
    // Distances to long, flat ellipsoids are estimates that run short by at most this much (Kantorovich's inequality).
    const most = Math.max(...r), least = Math.min(...r), short = (most / least + least / most) / 2;
    return this.put(ELL, [1 / r[0], 1 / r[1], 1 / r[2], least], bone, at, o.rot ?? [0, 0, 0], most, short, o);
  }
  /** Tapered limb from a to b with a radius at each end. flat squeezes it front to back. */
  cone(bone: string, a: Vec3, b: Vec3, r1: number, r2: number, o: { k?: number; cut?: boolean; flat?: number } = {}): this {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), h = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().divideScalar(h || 1));
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = va.addScaledVector(d, 0.5), flat = o.flat ?? 1, lean = (r1 - r2) / (h || 1e-6);
    return this.put(CONE, [h, r1, r2, flat, lean, Math.sqrt(Math.max(0, 1 - lean * lean))], bone, [mid.x, mid.y, mid.z], [e.x, e.y, e.z], (h / 2 + Math.max(r1, r2)) * Math.max(1, flat), 1 / Math.min(1, flat), o);
  }
  /** Round tube through points, each with its radius, curving smoothly from one to the next. It has no swellings where its parts meet, as joined cones do. */
  tube(bone: string, knots: readonly (readonly [Vec3, number])[], o: { k?: number; cut?: boolean } = {}, steps = 3): this {
    const v = knots.map(([p, r]) => [...p, r]), at = [0, 1, 2].map((i) => v.reduce((t, p) => t + p[i], 0) / v.length), pts: number[] = [];
    const n = (v.length - 1) * steps, knot = (i: number): number[] => v[Math.min(v.length - 1, Math.max(0, i))];
    let reach = 0;
    for (let i = 0; i <= n; i++) {
      const s = Math.min(v.length - 2, Math.floor(i / steps)), t = i / steps - s, [a, b, c, d] = [knot(s - 1), knot(s), knot(s + 1), knot(s + 2)];
      const q = b.map((_, j) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j]))) - (at[j] ?? 0));
      pts.push(...q);
      reach = Math.max(reach, Math.hypot(q[0], q[1], q[2]) + q[3]);
    }
    return this.put(TUBE, pts, bone, at as unknown as Vec3, [0, 0, 0], reach, 1, o);
  }
  /** Rounded box from half sizes. */
  box(bone: string, at: Vec3, half: Vec3, round: number, o: { k?: number; cut?: boolean; rot?: Vec3 } = {}): this {
    return this.put(BOX, [half[0] - round, half[1] - round, half[2] - round, round], bone, at, o.rot ?? [0, 0, 0], Math.hypot(...half), 1, o);
  }
}

function distance(s: Solid, px: number, py: number, pz: number): number {
  const m = s.m, g = s.p;
  const x = m[0] * px + m[1] * py + m[2] * pz + m[3], y = m[4] * px + m[5] * py + m[6] * pz + m[7], z = m[8] * px + m[9] * py + m[10] * pz + m[11];
  if (s.kind === ELL) {
    const a = x * g[0], b = y * g[1], c = z * g[2];
    const k0 = Math.sqrt(a * a + b * b + c * c);
    if (k0 < 1e-6) return -g[3];
    const u = a * g[0], v = b * g[1], w = c * g[2];
    return (k0 * (k0 - 1)) / Math.sqrt(u * u + v * v + w * w);
  }
  if (s.kind === CONE) {
    const h = g[0], r1 = g[1], r2 = g[2], f = g[3], b = g[4], a = g[5], zz = z / f, yy = y + h / 2;
    const q = Math.sqrt(x * x + zz * zz), k = a * yy - b * q;
    // a is 0 when one end swallows the other: then only the two end balls count.
    const d = a === 0 ? Math.min(Math.sqrt(q * q + yy * yy) - r1, Math.sqrt(q * q + (yy - h) * (yy - h)) - r2) : k < 0 ? Math.sqrt(q * q + yy * yy) - r1 : k > a * h ? Math.sqrt(q * q + (yy - h) * (yy - h)) - r2 : q * a + yy * b - r1;
    return f < 1 ? d * f : d;
  }
  if (s.kind === TUBE) {
    const p = g;
    let best = Infinity;
    for (let i = 0; i + 7 < p.length; i += 4) {
      const ax = x - p[i], ay = y - p[i + 1], az = z - p[i + 2], bx = p[i + 4] - p[i], by = p[i + 5] - p[i + 1], bz = p[i + 6] - p[i + 2];
      const u = (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), t = u < 0 ? 0 : u > 1 ? 1 : u, dx = ax - bx * t, dy = ay - by * t, dz = az - bz * t;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - p[i + 3] - (p[i + 7] - p[i + 3]) * t;
      if (d < best) best = d;
    }
    return best;
  }
  const qx = Math.abs(x) - g[0], qy = Math.abs(y) - g[1], qz = Math.abs(z) - g[2];
  const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - g[3];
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
  /** How far the surface stands off the solids, all round (m). */
  grow?: number;
  /**
   * Hug this field at a distance, only where the field's own solids are (armour plates, cuffs, coats). With taper it
   * starts thin at their border and reaches the full distance that far in (hair). less makes it thinner by place. With hem
   * it is cloth cut sharply at their border and turned under by that much (see tailor).
   */
  over?: { field: Field; offset: number; edge: number; hem?: number; taper?: number; less?: (x: number, y: number, z: number) => number };
}

/**
 * Everything of a field that can matter inside a ball, so a block of samples only looks at nearby solids. Values further
 * than slack (m) from the surface may differ from the whole field's, but never their sign.
 */
export function nearby(f: Field, x: number, y: number, z: number, r: number, slack = 0.012): Field {
  const more = slack + (f.over?.taper ?? 0) + (f.grow ?? 0) * 1.5;
  const solids = f.solids.filter((s) => Math.hypot(s.cx - x, s.cy - y, s.cz - z) < s.reach + r + s.k + more);
  return { solids, grow: f.grow, over: f.over && { ...f.over, field: nearby(f.over.field, x, y, z, r + f.over.offset, slack) } };
}

const FAR = 1e3;
export function evaluate(f: Field, x: number, y: number, z: number): number {
  const all = f.solids;
  let d = FAR;
  for (let i = 0; i < all.length; i++) {
    const s = all[i];
    // Most solids are too far from here to change anything, and their ball says so without the full sum.
    const t = s.cut ? s.k - d : d + s.k, r = t > 0 ? s.reach + t * s.short : s.reach, a = x - s.cx, b = y - s.cy, c = z - s.cz;
    if (a * a + b * b + c * c >= r * r) continue;
    const v = distance(s, x, y, z);
    d = s.cut ? smax(d, -v, s.k) : d === FAR ? v : smin(d, v, s.k);
  }
  if (f.over && d < FAR) {
    const o = f.over, t = o.taper ? Math.min(1, Math.max(0, -d / o.taper)) : 1;
    const e = evaluate(o.field, x, y, z);
    d = smax(d, e - (o.less && e < o.offset + o.edge ? o.offset - o.less(x, y, z) : o.offset) * (0.1 + 0.9 * t * (2 - t)), o.edge);
  }
  return f.grow ? d - f.grow : d;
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
    // Fades to nothing rather than stopping short, or cloth would step where a bone lets go of it.
    const w = (Math.exp(-(ds[i] - min) / soft) - 0.02) * (s.pull ?? 1);
    if (w > 0) sum.set(s.bone, Math.max(sum.get(s.bone) ?? 0, w));
  });
  const top = [...sum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((t, e) => t + e[1], 0) || 1;
  const idx = [0, 0, 0, 0], wt = [0, 0, 0, 0];
  top.forEach((e, i) => ((idx[i] = e[0]), (wt[i] = e[1] / total)));
  return [idx, wt];
}
