import * as THREE from 'three';
import { active } from '../../core/quality';
import { BULB, COVER, TREE, VINE } from '../../data/flora';
import { Rng } from '../../core/rng';
import { MeshBuilder, type Finish } from '../meshBuilder';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const TAU = Math.PI * 2;
const BARK: Omit<Finish, 'color'> = { surf: 'bark' };
const LEAF: Finish = { color: 0xffffff, surf: 'leaf' };

/** Points along a smooth curve through the given ones. */
function curve(pts: THREE.Vector3[], n: number): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(pts).getPoints(n);
}
/** Leaf colours for a canopy: deep and warm in its shade, bright on top. */
function ramp(base: number): { dark: THREE.Color; mid: THREE.Color; light: THREE.Color } {
  const c = new THREE.Color(base), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return {
    dark: new THREE.Color().setHSL((hsl.h + 0.965) % 1, Math.min(1, hsl.s * 0.85), hsl.l * 0.34),
    mid: c,
    light: new THREE.Color().setHSL((hsl.h + 0.03) % 1, Math.min(1, hsl.s * 1.02), Math.min(0.86, hsl.l * 1.16)),
  };
}

export interface TreeLook {
  seed: number;
  bark: number;
  /** Leaf colour, or null for a bare snag. */
  canopy: number | null;
}

/** A coral-fan tree 10 m tall: flared, leaning trunk, spreading limbs and flat pads of leaves with hanging strands. level 0 is the finest. */
export function treeGeometry(look: TreeLook, level: number): THREE.BufferGeometry {
  const T = TREE, r = new Rng(look.seed * 7919 + 5), b = new MeshBuilder();
  const sides = T.sides[level], steps = level === 0 ? 12 : level === 1 ? 7 : 4;
  const bark: Finish = { ...BARK, color: look.bark }, barkTip = new THREE.Color(look.bark).lerp(new THREE.Color(look.canopy ?? 0xb8a898), 0.35).getHex();
  // Trunk with a slow S-bend.
  const a0 = r.range(0, TAU), bend = T.trunk.bend * (look.canopy === null ? 1.5 : 1), H = T.height;
  const at = (t: number): THREE.Vector3 => V(Math.cos(a0) * bend * Math.sin(t * 2.6) * t, -0.5 + t * (H * 0.74 + 0.5), Math.sin(a0) * bend * Math.sin(t * 2.6) * t * 0.8 + Math.sin(t * 4 + a0) * 0.16 * t);
  const trunk = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  const rad = (t: number): number => T.trunk.top + (T.trunk.base - T.trunk.top) * (1 - t) ** 1.2 + (T.trunk.flare - T.trunk.base) * Math.exp(-t * 15);
  const roots = r.int(4, 6), ph = r.range(0, TAU);
  b.tube(trunk, trunk.map((_, i) => rad(i / steps)), sides, bark, { tip: barkTip, sway: [0, 0.25], lumps: (t, a) => Math.exp(-t * 11) * 0.42 * Math.max(0, Math.cos(a * roots + ph)) + 0.05 * Math.sin(a * 3 + t * 9) });
  // Limbs reach out and up from the upper trunk; each carries a pad.
  const n = r.int(...T.branches), pads: { c: THREE.Vector3; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = T.trunk.split + (i / n) * (1 - T.trunk.split) * 0.95, s = at(t), a = a0 + i * 2.4 + r.range(-0.3, 0.3);
    const out = r.range(1.9, 3.2) * (1.1 - 0.35 * (i / n)), rise = r.range(1.1, 2.0) + (1 - i / n) * 0.5;
    const e = V(s.x + Math.cos(a) * out, Math.min(H * 0.98, s.y + rise), s.z + Math.sin(a) * out);
    const mid = s.clone().lerp(e, 0.55).add(V(Math.cos(a) * 0.35, -0.25, Math.sin(a) * 0.35));
    const pts = curve([s, mid, e], level === 0 ? 7 : 3), r0 = rad(t) * 0.62;
    b.tube(pts, pts.map((_, k) => r0 * (1 - 0.8 * (k / (pts.length - 1)))), Math.max(3, sides - 3), { ...bark, color: barkTip }, { sway: [0.2, 0.6], cap: look.canopy === null });
    pads.push({ c: e, r: r.range(...T.pad.r) });
    if (look.canopy === null && level < 2) for (let k = 0; k < 2; k++) {
      // Bare twigs.
      const q = pts[Math.floor(pts.length * (0.5 + k * 0.3))], aa = a + (k ? 0.9 : -0.9), tw = curve([q, q.clone().add(V(Math.cos(aa) * 0.6, 0.35, Math.sin(aa) * 0.6)), q.clone().add(V(Math.cos(aa) * 0.9, 1.0, Math.sin(aa) * 0.9))], 3);
      b.tube(tw, [0.07, 0.05, 0.035, 0.012], 4, { ...bark, color: barkTip }, { sway: [0.4, 0.8] });
    }
  }
  if (look.canopy !== null) {
    pads.push({ c: at(1).add(V(0, 0.55, 0)), r: T.pad.crown });
    canopy(b, r, pads, look.canopy, level);
  }
  return b.build();
}

/** Leaves over the upper side of each pad, thinner underneath, plus a few hanging strands. */
function canopy(b: MeshBuilder, r: Rng, pads: { c: THREE.Vector3; r: number }[], color: number, level: number): void {
  const T = TREE, low = active.q.id === 'low', leaves = low ? T.lowLeaves : T.leaves, lengths = low ? T.lowLeafLength : T.leafLength;
  const { dark, mid, light } = ramp(color), area = pads.reduce((s, p) => s + p.r * p.r, 0);
  const c0 = new THREE.Color(), c1 = new THREE.Color(), hub = V(0, T.height * 0.72, 0), side = V(0, 0, 0), dir = V(0, 0, 0);
  for (const p of pads) {
    const count = Math.round((leaves[level] * p.r * p.r) / area), hue = r.range(-0.1, 0.1);
    for (let i = 0; i < count; i++) {
      // Even spiral over a flattened dome; some of the leaves hang under it.
      const under = i % T.under[level] === T.under[level] - 1, t = (i + 0.5) / count, y = under ? -r.range(0.1, 0.55) : 1 - t * 1.02, q = Math.sqrt(Math.max(0, 1 - y * y)) * (under ? r.range(0.4, 0.95) : 1), a = i * 2.39996 + r.range(-0.2, 0.2);
      const edge = padEdge(p, a), jit = r.range(0.86, 1.08);
      const o = V(Math.cos(a) * q * p.r * edge * jit, y * p.r * T.pad.flat * jit, Math.sin(a) * q * p.r * edge * jit);
      const at = p.c.clone().add(o);
      // Leaves point outward and lift on top, droop at the rim.
      dir.set(Math.cos(a) * (0.45 + q), (0.55 - q * 0.75) + r.range(-0.25, 0.25), Math.sin(a) * (0.45 + q)).add(V(r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4))).normalize();
      side.crossVectors(dir, UP).normalize().applyAxisAngle(dir, r.range(-0.7, 0.7));
      const normal = V(o.x / p.r, (o.y / (p.r * T.pad.flat)) * 0.9 + 0.35, o.z / p.r).add(at.clone().sub(hub).multiplyScalar(0.07)).normalize();
      const lit = Math.max(0, Math.min(1, 0.5 + y * 0.55 + (at.y - T.height * 0.8) * 0.09 + r.range(-0.16, 0.16) + hue));
      c0.lerpColors(dark, mid, Math.min(1, lit * 1.25)).multiplyScalar(0.72);
      c1.lerpColors(dark, mid, Math.min(1, lit * 1.7)).lerp(light, Math.max(0, lit * 1.5 - 0.6));
      const len = lengths[level] * r.range(0.75, 1.25);
      b.leaf(at, dir, side, len, len * 0.56, normal, c0, c1, LEAF, 0.7 + q * 0.3);
    }
    // Large dark leaves inside the pad, lying nearly flat and overlapping like shingles.
    const I = T.inner, inner = Math.round(((low ? I.lowCount : I.count)[level] * p.r * p.r) / area), innerLength = (low ? I.lowLength : I.length)[level];
    for (let i = 0; i < inner; i++) {
      const a = i * 2.39996 + r.range(-0.3, 0.3), q = Math.sqrt((i + 0.5) / inner) * I.reach, y = r.range(I.low, I.high) * (1 - q * q * 0.7), turn = a + r.range(-0.7, 0.7);
      const len = innerLength * r.range(0.8, 1.2), R = q * p.r * padEdge(p, a);
      dir.set(Math.cos(turn), r.range(-0.22, 0.12), Math.sin(turn)).normalize();
      side.crossVectors(dir, UP).normalize().applyAxisAngle(dir, r.range(-0.3, 0.3));
      // Centred on its spot: a leaf is given by its stem end.
      const at = p.c.clone().add(V(Math.cos(a) * R, y * p.r * T.pad.flat, Math.sin(a) * R)).addScaledVector(dir, -len * 0.5);
      // Those low in the pad face down, and are lit only by what comes through them.
      const normal = V(Math.cos(a) * q, (y - 0.1) * 2.5, Math.sin(a) * q).normalize();
      c0.copy(dark).multiplyScalar(I.base);
      c1.lerpColors(dark, mid, I.tone * r.range(0.6, 1.2));
      b.leaf(at, dir, side, len, len * I.width, normal, c0, c1, LEAF, 0.7 + q * 0.3, 0.05);
    }
  }
  if (level > 0) return;
  for (let i = 0; i < T.strands; i++) {
    const p = pads[i % pads.length], a = r.range(0, TAU), q = r.range(0.55, 0.95), s = p.c.clone().add(V(Math.cos(a) * p.r * q, -0.1, Math.sin(a) * p.r * q)), L = r.range(...T.strandLength);
    const pts = [0, 0.33, 0.66, 1].map((t) => s.clone().add(V(Math.sin(t * 3 + a) * 0.07, -t * L, Math.cos(t * 3 + a) * 0.07)));
    b.tube(pts, [0.018, 0.015, 0.012, 0.006], 3, { ...LEAF, color: dark.getHex() }, { sway: [0.9, 1.5] });
    for (let k = 1; k < 7; k++) {
      const t = k / 7, h = s.clone().add(V(Math.sin(t * 3 + a) * 0.07, -t * L, Math.cos(t * 3 + a) * 0.07)), aa = k * 2.4 + a;
      dir.set(Math.cos(aa), -0.7, Math.sin(aa)).normalize();
      b.leaf(h, dir, side.crossVectors(dir, UP).normalize(), 0.24, 0.12, V(Math.cos(aa), 0.3, Math.sin(aa)).normalize(), dark, mid, LEAF, 0.9 + t * 0.6);
    }
  }
}

/** How far a pad's rim stands out at an angle round it: 1 on average. */
const padEdge = (p: { c: THREE.Vector3 }, a: number): number => 1 + 0.16 * Math.sin(a * 3 + p.c.x * 5) + 0.09 * Math.sin(a * 7 + p.c.z * 3);

/** An arching frond with paired leaflets. */
function frond(b: MeshBuilder, r: Rng, a: number, len: number, rise: number, pairs: number, c: ReturnType<typeof ramp>, wid = 0.3): void {
  const d = V(Math.cos(a), 0, Math.sin(a)), across = V(-d.z, 0, d.x);
  const at = (t: number): THREE.Vector3 => d.clone().multiplyScalar(t * len * 0.8).add(V(0, rise * Math.sin(Math.min(1, t * 1.25) * 1.75) * len, 0));
  b.tube([0, 0.33, 0.66, 1].map(at), [0.016, 0.013, 0.009, 0.004], 3, { ...LEAF, color: c.dark.getHex() }, { sway: [0, 1] });
  for (let i = 1; i <= pairs; i++) {
    const t = i / (pairs + 0.6), p = at(t), L = len * wid * Math.sin(0.35 + t * 2.5) * r.range(0.88, 1.1);
    for (const s of [-1, 1]) {
      const dir = across.clone().multiplyScalar(s).addScaledVector(d, 0.65).add(V(0, 0.12, 0)).normalize(), side = V(0, 0, 0).crossVectors(dir, UP).normalize();
      b.leaf(p, dir, side, L, L * 0.34, V(d.x * 0.35, 0.9, d.z * 0.35).normalize(), c.dark.clone().lerp(c.mid, 0.35 + t * 0.4), c.mid.clone().lerp(c.light, t), LEAF, t, 0.25);
    }
  }
}

/** Ground fern, one unit tall. */
export function fernGeometry(seed: number, color: number, fronds = 8, pairs = 7): THREE.BufferGeometry {
  const r = new Rng(seed * 31 + 3), b = new MeshBuilder(), c = ramp(color);
  for (let i = 0; i < fronds; i++) frond(b, r, (i / fronds) * TAU + r.range(-0.25, 0.25), r.range(0.85, 1.2), r.range(0.45, 0.85), pairs, c);
  return b.build();
}

/** Low leafy bush, about 2 m wide and 1 m tall. */
export function shrubGeometry(seed: number, color: number, leaves = 260): THREE.BufferGeometry {
  const r = new Rng(seed * 53 + 11), b = new MeshBuilder(), { dark, mid, light } = ramp(color), side = V(0, 0, 0);
  const lobes = Array.from({ length: 4 }, (_, i) => ({ c: V(Math.cos(i * 1.9 + seed) * 0.42 * Math.min(1, i), 0.32 + r.range(0, 0.18), Math.sin(i * 1.9 + seed) * 0.42 * Math.min(1, i)), r: r.range(0.42, 0.6) }));
  for (let i = 0; i < leaves; i++) {
    const l = lobes[i % lobes.length], y = 1 - r.next() * 1.35, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, o = V(Math.cos(a) * q, y, Math.sin(a) * q);
    const p = l.c.clone().addScaledVector(o, l.r * r.range(0.85, 1.05));
    if (p.y < 0.02) continue;
    const dir = o.clone().add(V(r.range(-0.4, 0.4), 0.35, r.range(-0.4, 0.4))).normalize(), lit = Math.min(1, Math.max(0, p.y * 1.1 + r.range(-0.15, 0.2)));
    side.crossVectors(dir, UP).normalize().applyAxisAngle(dir, r.range(-0.6, 0.6));
    const len = r.range(0.2, 0.32);
    b.leaf(p, dir, side, len, len * 0.55, o.clone().add(V(0, 0.4, 0)).normalize(), dark.clone().lerp(mid, lit), mid.clone().lerp(light, lit), LEAF, p.y);
  }
  return b.build();
}

/** A curtain of vines from a rim at the origin: x along the wall, y up it, z out of it. size picks its length, far the light version. */
export function vineGeometry(size: number, color: number, far: boolean): THREE.BufferGeometry {
  const L = VINE.lengths[size], W = VINE.width[size], k = far ? 1 : 0, r = new Rng(size * 71 + (color % 97)), b = new MeshBuilder(), { dark, mid, light } = ramp(color), side = V(0, 0, 0), bloom = new THREE.Color(VINE.bloom);
  const n = VINE.strands[size][k];
  for (let i = 0; i < n; i++) {
    // Long in the middle of the curtain and shorter toward its ends.
    const u = ((i + r.range(0.2, 0.8)) / n) * 2 - 1, x = (u * W) / 2, len = L * (1 - 0.5 * u * u) * r.range(0.55, 1), a = r.range(0, TAU);
    const at = (t: number): THREE.Vector3 => V(x + Math.sin(t * 3.5 + a) * 0.09, -t * len, 0.08 + 0.05 * Math.sin(t * 5 + a * 2));
    b.tube([V(x, 0.02, -0.5), V(x, 0.07, -0.08), ...[0.12, 0.4, 0.7, 1].map(at)], [0.022, 0.02, 0.017, 0.013, 0.009, 0.004], 3, { ...LEAF, color: dark.getHex() }, { sway: [0, 0.8] });
    const gap = VINE.gap[k], leaves = Math.floor((len + 0.4) / gap);
    for (let q = 0; q < leaves; q++) {
      const t = (q * gap - 0.4) / len, p = t < 0 ? V(x, 0.07, t * len) : at(t), s = q % 2 ? 1 : -1, lit = r.range(0.1, 1) * (1 - 0.35 * Math.max(0, t)), wide = VINE.leaf[k] * r.range(0.75, 1.2) * (1 - 0.35 * Math.max(0, t));
      const dir = V(s * r.range(0.5, 1), t < 0 ? 0.3 : -r.range(0.35, 0.95), r.range(0.15, 0.6)).normalize(), face = V(s * 0.3, 0.4, 0.85).normalize();
      side.crossVectors(dir, face).normalize();
      const flower = !far && r.chance(0.035);
      b.leaf(p, dir, side, flower ? wide * 0.7 : wide, wide * 0.62, face, flower ? bloom : dark.clone().lerp(mid, lit), flower ? bloom : mid.clone().lerp(light, lit), LEAF, 0.15 + Math.max(0, t) * 0.8);
    }
  }
  return b.build();
}

/** A long folded leaf that rises from its base and arches over: rows of three points, the middle one sunk into the fold. both: for materials that
 * only draw front faces. */
export function archLeaf(b: MeshBuilder, dir: THREE.Vector3, len: number, wid: number, rise: number, c0: THREE.Color, c1: THREE.Color, rows: number, both = false): void {
  const side = V(0, 0, 0).crossVectors(UP, dir).normalize(), n = V(dir.x * 0.4, 0.9, dir.z * 0.4).normalize(), c = new THREE.Color();
  let last: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, w = wid * 0.5 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7, p = dir.clone().multiplyScalar(len * t).setY(rise * len * (1.9 * t - 1.7 * t * t));
    const row = [-1, 0, 1].map((e) => b.vertex(p.clone().addScaledVector(side, e * w).add(V(0, e ? w * 0.35 : 0, 0)), n, c.copy(c0).lerp(c1, Math.min(1, t * 0.8 + (e ? 0.2 : 0))), LEAF, 0.3 * t));
    if (i)
      for (const k of [0, 1]) {
        b.tri(last[k], row[k], last[k + 1]);
        b.tri(last[k + 1], row[k], row[k + 1]);
        if (!both) continue;
        b.tri(last[k], last[k + 1], row[k]);
        b.tri(last[k + 1], row[k + 1], row[k]);
      }
    last = row;
  }
}

/** A papery pod hanging from its top, `s` across: six ribs, pinched at the tip, brightest low down where its light sits. Vertex colours tint the finish. */
export function podGeometry(s: number, rows: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, rows), p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = (y + 1) / 2, rib = i % 13 % 2 === 0, body = Math.exp(-(((t - 0.36) / 0.3) ** 2)), k = s * (1 + 0.16 * (t - 0.5)) * (rib ? 0.88 : 1);
    p.setXYZ(i, p.getX(i) * k, (y - (t < 0.12 ? 0.18 : 0)) * s * 1.4, p.getZ(i) * k);
    const lit = (rib ? BULB.rib : 1) * (BULB.edge + (1 - BULB.edge) * body);
    // Hot at the heart, deeper in colour toward both ends.
    col.set([lit, lit * (0.86 + 0.14 * body), lit * (0.62 + 0.38 * body)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Glowing lantern plant, one unit tall: a rosette of arching leaves and bent stems, each hung with a lit pod. */
export function lanternGeometry(seed: number, glow: number): THREE.BufferGeometry {
  const r = new Rng(seed * 101 + 7), b = new MeshBuilder(), leaf = ramp(new THREE.Color(0x2b8f7e).lerp(new THREE.Color(glow), 0.12).getHex()), side = V(0, 0, 0), low = active.q.id === 'low';
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU * 2 + r.range(-0.2, 0.2), inner = i > 6, L = inner ? r.range(0.26, 0.36) : r.range(0.42, 0.62);
    archLeaf(b, V(Math.cos(a), 0, Math.sin(a)), L, L * 0.3, inner ? 1.5 : 0.75, leaf.dark, leaf.light, low ? 3 : 5);
  }
  const stems = r.int(2, 4);
  for (let i = 0; i < stems; i++) {
    const a = r.range(0, TAU), h = i ? r.range(0.5, 0.85) : 1, o = r.range(0.12, 0.3), end = V(Math.cos(a) * o, h, Math.sin(a) * o);
    const pts = curve([V(0, 0, 0), V(Math.cos(a) * o * 0.25, h * 0.6, Math.sin(a) * o * 0.25), V(Math.cos(a) * o * 0.7, h * 1.04, Math.sin(a) * o * 0.7), end], 6);
    b.tube(pts, pts.map((_, k) => 0.02 - k * 0.0018), 5, { color: 0x2f6a5c, surf: 'leaf' }, { tip: glow, sway: [0, 0.8] });
    const s = r.range(0.07, 0.115);
    b.add(podGeometry(s, low ? 6 : 9), { color: glow, surf: 'leaf', rough: 0.5, glow: BULB.glow }, new THREE.Matrix4().makeTranslation(end.x, end.y - s * 1.2, end.z), 0.8);
    // Sepals hugging the bulb.
    for (let k = 0; k < 6; k++) {
      const aa = ((k + 0.5) / 6) * TAU, dir = V(Math.cos(aa) * 0.95, -0.55, Math.sin(aa) * 0.95).normalize();
      b.leaf(V(end.x, end.y + s * 0.15, end.z), dir, side.crossVectors(dir, UP).normalize(), s * 1.5, s * 0.8, V(Math.cos(aa), 0.4, Math.sin(aa)).normalize(), leaf.mid, leaf.dark, LEAF, 0.8);
    }
  }
  return b.build();
}

/** Tuft of grass blades one unit tall, wide at the root and curling over. */
export function grassGeometry(blades: number, segments: number, width: number): THREE.BufferGeometry {
  const r = new Rng(77), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + r.range(-0.5, 0.5), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), h = r.range(0.62, 1), out = Math.sqrt(r.next()) * COVER.spread, curl = r.range(0.16, 0.46), base = pos.length / 3;
    for (let k = 0; k <= segments; k++) {
      const t = k / segments, w = width * (1 - t * t * 0.85) * 0.5, p = d.clone().multiplyScalar(out + curl * t * t).add(V(0, h * (t - 0.12 * t * t * curl), 0));
      const n = V(d.x * 0.55, 0.8, d.z * 0.55).normalize();
      if (k === segments) {
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
      } else for (const e of [-1, 1]) {
        pos.push(p.x + s.x * w * e, p.y, p.z + s.z * w * e);
        nor.push(n.x, n.y, n.z);
      }
    }
    for (let k = 0; k < segments - 1; k++) idx.push(base + k * 2, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
    idx.push(base + (segments - 1) * 2, base + (segments - 1) * 2 + 1, base + segments * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Meadow flowers in one tuft: thin stems, open petals and a bright heart. */
export function flowerGeometry(seed: number, colors: readonly number[], petals = 6): THREE.BufferGeometry {
  const r = new Rng(seed * 17 + 1), b = new MeshBuilder(), side = V(0, 0, 0);
  colors.forEach((color, i) => {
    const a = (i / colors.length) * TAU + r.range(-0.4, 0.4), h = r.range(0.7, 1), top = V(Math.cos(a) * 0.22, h, Math.sin(a) * 0.22), c = ramp(color);
    b.tube([V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), ...(petals < 6 ? [] : [V(Math.cos(a) * 0.09, h * 0.6, Math.sin(a) * 0.09)]), top], petals < 6 ? [0.012, 0.008] : [0.012, 0.01, 0.008], 3, { ...LEAF, color: 0x2f7a5c }, { sway: [0, 1] });
    for (let k = 0; k < petals; k++) {
      const aa = (k / petals) * TAU, dir = V(Math.cos(aa), 0.42, Math.sin(aa)).normalize();
      b.leaf(top, dir, side.crossVectors(dir, UP).normalize(), 0.17, 0.72 / petals, V(Math.cos(aa) * 0.3, 0.9, Math.sin(aa) * 0.3).normalize(), c.mid, c.light, LEAF, 1, 0.1);
    }
    b.add(new THREE.OctahedronGeometry(0.035, 0), { color: 0xffe08a, surf: 'skin', glow: 0.5 }, new THREE.Matrix4().makeTranslation(top.x, top.y + 0.015, top.z), 1);
  });
  return b.build();
}
/** Blade shape used for the meadow at a quality level: fewer, wider blades on phones. */
export function meadowTuft(low: boolean): THREE.BufferGeometry {
  const g = COVER.amara.grass;
  return low ? grassGeometry(g.blades - 1, g.segments - 1, g.width * 1.5) : grassGeometry(g.blades, g.segments, g.width);
}
