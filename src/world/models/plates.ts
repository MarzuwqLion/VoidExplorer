import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import type { PatchShape } from '../sculpt/patch';
import type { Field, Vec3 } from '../sculpt/sdf';
import { fit, type Kit, type Range, type Rays } from './bodyShape';
import { tube } from './shapes';

/** Thickness of the Corps undersuit and of a claim jumper's padded one (m). Plates sit above it. */
export const SUIT = 0.008, PAD = 0.016;
/** The paints of a set of armour. */
export interface Paints { plate: Finish; dark: Finish; steel: Finish }
/** The Corps has lights on its armour. */
export interface CorpsPaints extends Paints { lit: Finish }
/** Claim jumpers wear whatever they found: next gives the colour of the following piece. */
export interface Finds extends Paints { next: () => Finish }

/** How pale the rim of a plate is, and how dark the side under it. */
const EDGE = [1.12, 0.5] as const;
/** A hard plate over a field: straight sides, corners cut where the map says, a rim with the paint worn off and a line engraved inside it. */
export function plate(k: Kit, field: Field, bone: string, map: Rays, n: [number, number], height: number, fin: Finish, o: Partial<PatchShape> & { soft?: number } = {}): void {
  fit(k, field, bone, map, { n, height, bevel: 0.0045, edge: EDGE, worn: true, ...o }, fin, o);
}

const UP = new THREE.Vector3(0, 1, 0);
/** A bolt in each corner of a plate laid with the same map, `height` off the field. at: how far out from its middle they sit. */
export function bolts(k: Kit, field: Field, bone: string, map: Rays, height: number, fin: Finish, at: readonly [number, number] = [0.74, 0.72]): void {
  for (const u of [-at[0], at[0]]) for (const v of [-at[1], at[1]]) {
    const { o, d } = map(u, v), p = k.b.probe(field, bone, o, d, height + 0.0008);
    const g = tube(0.0044, 0.0052, 0.0042, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...d).normalize().negate()));
    k.b.part(g, bone, [p.x, p.y, p.z], fin);
  }
}

/** The straight cut of a corner: nothing up to `at`, then rising evenly to `by` where x is 1. */
export const cut = (x: number, at: number, by: number): number => (by * Math.max(0, x - at)) / (1 - at);
/** A crease along the middle of a plate: `by` high there, gone at `half`. */
export const crease = (x: number, half: number, by: number): number => by * Math.max(0, 1 - Math.abs(x) / half);

const val = (r: Range, u: number): number => (typeof r === 'number' ? r : r(u));
/** Rays at the middle line of a rounded form, from the front (angle 0) over the top to the back (half a turn), `half` to each side the whole way. */
export function crest(c: Vec3, half: number, lo: number, hi: number, R = 0.24): Rays {
  return (u, v) => {
    const p = lo + ((hi - lo) * (v + 1)) / 2, d: Vec3 = [0, Math.sin(p), -Math.cos(p)];
    return { o: [c[0] + u * half, c[1] + d[1] * R, c[2] + d[2] * R], d: [0, -d[1], -d[2]] };
  };
}
/** Rays along a strap that climbs the front at x, runs over the shoulder and down the back: from `low` up to `top`, where it starts to bend round. */
export function sling(x: number, half: number, low: number, top: number, R = 0.4): Rays {
  const up = top - low, bend = 0.3, all = up * 2 + bend;
  return (u, v) => {
    const s = ((v + 1) / 2) * all, a = Math.min(1, Math.max(0, (s - up) / bend)) * Math.PI, y = s < up ? low + s : s > up + bend ? low + all - s : top, d: Vec3 = [0, Math.sin(a), -Math.cos(a)];
    return { o: [x + u * half, y + d[1] * R, d[2] * R], d: [0, -d[1], -d[2]] };
  };
}
/** Rays at a shoulder from all round an axis that runs front to back: v climbs from the outside (angle 0) over the top toward the neck, u runs from the front to the back, da to each side. */
export function arch(c: Vec3, side: number, da: number, lo: Range, hi: Range, R = 0.2): Rays {
  return (u, v) => {
    const a = u * da, l = val(lo, u), p = l + (val(hi, u) - l) * (v + 1) * 0.5, d: Vec3 = [side * Math.cos(p) * Math.cos(a), Math.sin(p) * Math.cos(a), Math.sin(a)];
    return { o: [c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R], d: [-d[0], -d[1], -d[2]] };
  };
}
