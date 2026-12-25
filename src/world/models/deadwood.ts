import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng, valueNoise } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const sm = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);
const parts = (n: number, least = 4): number => Math.max(least, Math.round(n * active.q.round));

type Skin = (u: number, v: number) => THREE.Vector3;
type Tint = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => THREE.Color;

/** A skin over a grid of points, u along it and v across it (0 to 1). It faces the way u crossed with v points. */
function sheet(k: Kit, nu: number, nv: number, at: Skin, tint: Tint, f: Finish, loop = false): void {
  const p: THREE.Vector3[][] = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => at(i / nu, loop ? (j % nv) / nv : j / nv)));
  const n = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), base = k.vertices, w = nv + 1;
  const over = (i: number, j: number): THREE.Vector3 => b.subVectors(p[i][loop ? (j + 1) % nv : Math.min(nv, j + 1)], p[i][loop ? (j + nv - 1) % nv : Math.max(0, j - 1)]);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    a.subVectors(p[Math.min(nu, i + 1)][j], p[Math.max(0, i - 1)][j]);
    // Where a row shrinks to a point, its neighbour knows which way the skin runs.
    if (over(i, j).lengthSq() < 1e-8) over(i > 0 ? i - 1 : 1, j);
    n.crossVectors(a, b).normalize();
    k.vertex(p[i][j], n, tint(p[i][j], n, i / nu, j / nv), f);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const q = base + i * w + j;
    k.tri(q, q + w, q + 1);
    k.tri(q + 1, q + w, q + w + 1);
  }
}

/** Profile of a shelf fungus from the middle of its top over the rim and back underneath: distance out and height, in widths. */
const SHELF: [number, number][] = [[0, 0.36], [0.35, 0.35], [0.62, 0.27], [0.84, 0.17], [0.97, 0.07], [1, 0], [0.93, -0.055], [0.6, -0.07], [0, -0.2]];
const RIM = 5;
/** Shelf fungus growing out of a trunk: banded cap with a pale rim, and gills below that may glow. */
function shelf(k: Kit, at: THREE.Vector3, out: THREE.Vector3, size: number, cap: number, gills: Finish): void {
  const side = V(0, 0, 0).crossVectors(UP, out).normalize(), n = parts(12, 5), dark = new THREE.Color(shade(cap, 0.58)), mid = new THREE.Color(cap), rim = new THREE.Color(0xffe6c4), c = new THREE.Color(), g = new THREE.Color(gills.color);
  const piece = (from: number, to: number, tint: Tint, f: Finish): void => sheet(k, to - from, n, (u, v) => {
    const [d, y] = SHELF[from + Math.round(u * (to - from))], a = (v - 0.5) * Math.PI * 1.06, wave = 1 + 0.07 * Math.sin(v * 17 + size * 90) * d;
    return at.clone().addScaledVector(out, Math.cos(a) * d * size * wave - size * 0.06).addScaledVector(side, Math.sin(a) * d * size * 1.18 * wave).addScaledVector(UP, y * size * (0.9 + 0.1 * wave) - d * d * size * 0.07);
  }, tint, f);
  // Growth rings: dark where it joins the bark, paler outward, a cream rim.
  piece(0, RIM, (_p, _n, u) => c.lerpColors(dark, mid, sm(0.05, 0.6, u)).multiplyScalar(0.86 + 0.2 * Math.cos(u * 15)).lerp(rim, sm(0.72, 1, u) * 0.85).clone(), { color: cap, surf: 'skin', rough: 0.55 });
  piece(RIM, SHELF.length - 1, (_p, _n, u) => c.copy(g).multiplyScalar(1 - u * 0.5).clone(), gills);
}

/** Stub of a broken limb: swollen where it leaves the trunk, pale and jagged where it snapped. */
function stub(k: Kit, r: Rng, at: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, bark: Finish, wood: number): void {
  const bend = V(r.range(-0.3, 0.3), 0.25, r.range(-0.3, 0.3)), pts = [0, 0.14, 0.45, 0.8, 1].map((t) => at.clone().addScaledVector(dir, t * len).addScaledVector(bend, t * t * len * 0.4));
  k.tube(pts, [1.9, 1.2, 0.95, 0.86, 0.82].map((q) => q * rad), parts(9, 5), bark, { lumps: (t, a) => 0.09 * Math.sin(a * 4 + t * 3) });
  splinters(k, r, pts[4], pts[4].clone().sub(pts[3]).normalize(), rad * 0.62, rad * 2.4, 5, wood);
}

/** The end of a snapped piece of wood: a ragged face with slivers standing out of it. */
function splinters(k: Kit, r: Rng, at: THREE.Vector3, dir: THREE.Vector3, rad: number, len: number, count: number, wood: number, fat = 0.62): void {
  const side = V(0, 0, 0).crossVectors(dir, Math.abs(dir.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), up = V(0, 0, 0).crossVectors(side, dir);
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + r.range(-0.3, 0.3), q = Math.sqrt((i + 0.6) / count) * rad * 0.86, l = len * (i % 3 === 0 ? r.range(0.75, 1.15) : r.range(0.25, 0.5)), foot = at.clone().addScaledVector(side, Math.cos(a) * q).addScaledVector(up, Math.sin(a) * q);
    const lean = dir.clone().addScaledVector(side, Math.cos(a) * 0.12).addScaledVector(up, Math.sin(a) * 0.12);
    k.tube([foot.clone().addScaledVector(dir, -len * 0.3), foot.clone().addScaledVector(lean, l * 0.45), foot.clone().addScaledVector(lean, l)], [rad * fat, rad * fat * 0.6, 0.002], 4, { color: shade(wood, r.range(0.55, 1)), surf: 'hair', rough: 0.85, along: Math.abs(dir.x) > 0.7 }, { tip: shade(wood, 1.15) });
  }
}

/** Fallen trunk along x: a hollow root end with snapped roots, plated bark worn through in places, moss, shelf fungi, a splintered top. */
export function fallenLog(k: Kit, { w, h, d, color }: ModelBox): void {
  const r = Math.min(h, d) / 2, rng = new Rng(Math.round(w * 100)), wood = 0xb58d62, cols = parts(40, 14), rows = parts(44, 12), ph = 0.7, fine = cols > 24;
  const bark: Finish = { color, surf: 'bark', along: true }, dark = new THREE.Color(shade(color, 0.6)), light = new THREE.Color(shade(color, 1.05)), pale = new THREE.Color(wood), moss = new THREE.Color(0x4c7a3c), c = new THREE.Color();
  const flare = (u: number): number => Math.exp(-u * 13);
  /** Ragged outline of each break: how far the skin runs on past it at angle v. */
  const jag = (v: number, s: number): number => valueNoise(Math.cos(v * TAU) * 3.1 + s, Math.sin(v * TAU) * 3.1, s) * 0.7 + valueNoise(Math.cos(v * TAU) * 8 + s, Math.sin(v * TAU) * 8, s + 3) * 0.5;
  const ends = (v: number): [number, number] => [-w / 2 + jag(v, 5) * 0.2, w / 2 - 0.62 + jag(v, 21) * 0.62];
  const girth = (u: number): number => r * (1.02 - 0.2 * u + 0.1 * flare(u));
  const mid = (u: number): THREE.Vector3 => V((u - 0.5) * w, girth(u) * 0.93 + 0.02 * Math.sin(u * 9), 0.07 * Math.sin(u * 5.2 + 0.4));
  /** Where the bark has fallen away, 0 to 1. */
  const worn = (u: number, v: number): number => sm(0.74, 0.84, valueNoise(u * 5.5 + 3, Math.cos(v * TAU) * 1.3 + 7, 44) + 0.12 * valueNoise(u * 30, v * 21, 9) - 0.25 * flare(u));
  /** Ridges of bark, 0 in the cracks between them. They wander and merge; coarse meshes cannot show them. */
  const plate = (u: number, v: number): number => (fine ? Math.abs(Math.sin((v * TAU + u * 1.1) * 5.5 + 2.6 * valueNoise(u * 9, Math.cos(v * TAU) * 2 + 5, 8))) ** 0.6 : 0.75);
  const rad = (u: number, v: number): number => {
    const a = v * TAU, plates = plate(u, v);
    return girth(u) * (1 + flare(u) * 0.24 * Math.max(0, Math.cos(a * 5 + ph)) + (0.085 * plates - 0.05 + 0.05 * (valueNoise(u * 9, Math.sin(a) * 2 + 4, 17) - 0.5)) * (1 - 0.8 * worn(u, v)) - 0.05 * worn(u, v));
  };
  const at = (u: number, v: number, q = 1, off = 0): THREE.Vector3 => {
    const a = v * TAU, m = mid(u), R = rad(u, v) * q + off;
    return m.add(V(0, Math.sin(a) * R, Math.cos(a) * R));
  };
  /** Along the trunk at angle v, from one ragged end to the other. */
  const run = (t: number, v: number): number => {
    const [x0, x1] = ends(v);
    return (x0 + (x1 - x0) * t) / w + 0.5;
  };
  sheet(k, rows, cols, (t, v) => at(run(t, v), v), (p, _n, t, v) => {
    const u = run(t, v), g = valueNoise(u * 26, v * 34, 6);
    return c.lerpColors(dark, light, g * 0.5 + 0.5 * plate(u, v)).multiplyScalar(0.5 + 0.5 * plate(u, v)).lerp(pale, worn(u, v) * (0.5 + 0.35 * g)).multiplyScalar(0.42 + 0.58 * sm(-0.05, r * 1.1, p.y)).clone();
  }, bark, true);

  // Root end: a lip of broken wood round a rotten hollow.
  const lip: [number, number, number][] = [[1, 0, 0.95], [0.9, 0.05, 1.05], [0.74, 0, 0.8], [0.66, 0.1, 0.5], [0.58, 0.45, 0.16], [0.42, 0.95, 0.05], [0.02, 1.1, 0.03]];
  const ring = (rowsOf: [number, number, number][], end: 0 | 1, way: 1 | -1): void => sheet(k, rowsOf.length - 1, cols, (t, v0) => {
    const v = way > 0 ? v0 : 1 - v0, row = rowsOf[Math.round(t * (rowsOf.length - 1))], u = run(end, v), ragged = (jag(v * 1.7 + row[0], 31 + end) - 0.55) * 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.6));
    const p = at(u, v, row[0]);
    p.x += (end ? -1 : 1) * row[1] + ragged;
    return p;
  }, (_p, _n, t, v) => {
    const row = rowsOf[Math.round(t * (rowsOf.length - 1))], v1 = way > 0 ? v : 1 - v;
    return c.copy(pale).multiplyScalar(row[2] * (0.55 + 0.75 * valueNoise(Math.cos(v1 * TAU) * 9, Math.sin(v1 * TAU) * 9, 12 + Math.round(row[0] * 9)))).clone();
  }, { color: wood, surf: 'hair', rough: 0.9, along: true }, true);
  ring(lip, 0, -1);
  // Thin roots, torn off short: they fan out from the flare and droop. The low ones lie along the ground.
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + rng.range(-0.2, 0.2), y = Math.sin(a), z = Math.cos(a), m = mid(0.03), low = y < -0.15, len = rng.range(0.24, 0.42) * (low ? 1.5 : 1), n = parts(7, 3), w0 = rng.range(0.03, 0.062), turn = rng.range(-0.5, 0.5);
    const p = Array.from({ length: n + 1 }, (_, j) => {
      const t = j / n, R = r * (0.86 + 0.2 * t) + len * 0.3 * t;
      return V(-w / 2 + 0.24 - t * (0.24 + (low ? len : 0.2)), Math.max(0.02, m.y + y * R + Math.sin(t * 5 + i) * 0.03 - t * t * len * 0.5), Math.max(-0.7, Math.min(0.7, z * R + t * t * turn * len)));
    });
    k.tube(p, p.map((_, j) => 0.006 + w0 * (1 - j / n) ** 0.8), 5, { color: shade(color, rng.range(0.7, 1.05)), surf: 'bark', along: true }, { tip: shade(wood, 0.5) });
  }
  // Top end: the face drops away from the ragged skin, slivers stand out of it.
  ring([[1, 0, 1], [0.86, 0.12, 0.9], [0.6, 0.1, 0.75], [0.3, 0.2, 0.6], [0.02, 0.16, 0.55]], 1, 1);
  const top = mid(0.93);
  splinters(k, rng, top, V(1, 0.03, 0.02).normalize(), r * 0.74, 0.42, parts(34, 9), wood, 0.2);

  // Limbs broken off short along the upper side.
  for (const [u, v, len, q] of [[0.3, 0.2, 0.42, 0.1], [0.52, 0.31, 0.3, 0.12], [0.74, 0.22, 0.4, 0.075], [0.62, 0.02, 0.17, 0.09]]) {
    const a = v * TAU, p = at(u, v, 0.9);
    stub(k, rng, p, V(0.38, Math.sin(a), Math.cos(a) * 0.8).normalize(), len, q, { color, surf: 'bark' }, wood);
  }

  // Moss lies on the upper side as cushions that sink back under the bark at their edges.
  const deep = (t: number, v: number): number => 0.075 * (sm(0.38, 0.72, valueNoise(t * 7 + 2, v * 7, 61) + 0.16 * valueNoise(t * 31, v * 25, 62)) * sm(0, 0.3, Math.min(v, 1 - v)) * sm(0, 0.06, Math.min(t, 1 - t)) - 0.24);
  sheet(k, parts(40, 10), parts(16, 6), (t, v) => at(0.04 + t * 0.84, 0.06 + v * 0.38, 1, deep(t, v) + 0.006), (_p, _n, t, v) => c.copy(moss).multiplyScalar(0.5 + 9 * Math.max(0, deep(t, v)) + 0.5 * valueNoise(t * 60, v * 22, 5)).clone(), { color: 0x4c7a3c, surf: 'moss' });

  // Shelf fungi climb the flanks in tiers.
  const glow: Finish = { color: 0x7fe6d2, surf: 'skin', rough: 0.5, glow: 0.9 }, cream: Finish = { color: 0xe8cfae, surf: 'skin', rough: 0.7 };
  for (const [u0, s, n, lit] of [[0.2, 1, 5, 0], [0.45, -1, 4, 1], [0.6, 1, 4, 1], [0.82, -1, 5, 0], [0.84, 1, 3, 0]]) for (let i = 0; i < n; i++) {
    const u = u0 + rng.range(-0.022, 0.022) + (i % 2 ? 0.03 : -0.012), lift = -0.55 + (i / n) * 1.25, a = s > 0 ? lift : Math.PI - lift, v = (a / TAU + 1) % 1;
    shelf(k, at(u, v, 0.97), V(rng.range(-0.25, 0.25), 0, s).normalize(), (0.2 - 0.022 * i) * rng.range(0.85, 1.15), lit ? 0xd9764a : 0xc2553a, lit ? glow : cream);
  }
}
