import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type V3 = [number, number, number];
const GREEN: Finish = { color: 0x5f9a3c, surf: 'leather', rough: 0.62 };
const PALE: Finish = { color: 0x9cc060, surf: 'leather', rough: 0.6 };
const PLUM: Finish = { color: 0x8a4a6a, surf: 'leather', rough: 0.6 };
const STAKE: Finish = { color: 0xb89a6a, surf: 'wood' };

/** A folded leaf seen from both sides. It leaves its root `up` radians above level, turned to yaw, and droops by curl on its way out. */
function leaf(k: Kit, f: Finish, [x, y, z]: V3, yaw: number, up: number, len: number, wid: number, curl: number): void {
  const n = active.q.id === 'low' ? 2 : 3, c = Math.cos(yaw), s = Math.sin(yaw), pos: number[] = [], idx: number[] = [];
  let out = 0, rise = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = up - curl * t, half = (wid / 2) * Math.sin(Math.PI * (0.14 + 0.83 * t)) ** 0.8;
    if (i) [out, rise] = [out + (Math.cos(a) * len) / n, rise + (Math.sin(a) * len) / n];
    // Edges stand above the rib.
    for (const e of [-1, 0, 1]) pos.push(x + c * out - s * half * e, y + rise + Math.abs(e) * half * 0.34, z + s * out + c * half * e);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const a = i * 3 + j;
    idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
  }
  const side = (flip: boolean): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(flip ? [...idx].reverse() : idx);
    g.computeVertexNormals();
    return g;
  };
  k.add(side(false), { ...f, color: shade(f.color, 0.72) }).add(side(true), f);
}

/** A head of leaves close to the ground: outer ones flat, inner ones upright. */
export function rosette(k: Kit, f: Finish, at: V3, r: number, n: number, rng: Rng): void {
  for (let i = 0; i < n; i++) {
    const t = i / n, yaw = i * 2.4 + rng.range(-0.2, 0.2);
    leaf(k, { ...f, color: shade(f.color, 0.86 + 0.34 * t) }, at, yaw, 0.35 + 0.95 * t, r * (1.05 - 0.4 * t), r * 0.72, 0.9 - 0.5 * t);
  }
}
/** Long arching blades from one root. */
export function tuft(k: Kit, f: Finish, at: V3, h: number, n: number, rng: Rng): void {
  for (let i = 0; i < n; i++) leaf(k, { ...f, color: shade(f.color, rng.range(0.8, 1.15)) }, at, i * 2.4 + rng.range(-0.3, 0.3), rng.range(1.05, 1.4), h * rng.range(0.8, 1.15), h * 0.2, rng.range(0.6, 1.4));
}
/** A vine tied to a stake, with fruit. */
function vine(k: Kit, x: number, z: number, h: number, fruit: number, rng: Rng): void {
  k.pipe(STAKE, [[x, 0, z], [x + rng.range(-0.02, 0.02), h, z]], 0.014, { smooth: false, sides: 5 });
  const n = active.q.id === 'low' ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / n;
    leaf(k, { ...GREEN, color: shade(GREEN.color, 0.78 + 0.4 * t) }, [x, h * t, z], i * 2.4, 0.5, 0.26 - 0.1 * t, 0.17, 1.2);
    if (i % 2 && t < 0.85) {
      const a = i * 2.4 + 1.2, d = 0.075;
      k.at(new THREE.IcosahedronGeometry(0.044, active.q.id === 'low' ? 0 : 1), { color: fruit, surf: 'skin', rough: 0.3 }, x + Math.cos(a) * d, h * t - 0.05, z + Math.sin(a) * d);
    }
  }
}

/** Rows of vegetables: vines on stakes at the back, heads of leaves in the middle, tufts in front. */
export function crops(k: Kit, { w, h, d }: ModelBox): void {
  const r = new Rng(77), low = active.q.id === 'low', row = (n: number, z: number, put: (x: number, z: number, i: number) => void): void => {
    for (let i = 0; i < n; i++) put(((i + 0.5) / n - 0.5) * w + r.range(-0.03, 0.03), z + r.range(-0.03, 0.03), i);
  };
  row(8, -d * 0.36, (x, z, i) => vine(k, x, z, h * r.range(0.82, 1), i % 3 ? 0xd8432c : 0xe8a030, r));
  row(8, -d * 0.02, (x, z, i) => rosette(k, i % 4 === 3 ? PLUM : PALE, [x, 0, z], 0.23, low ? 7 : 11, r));
  row(9, d * 0.34, (x, z) => tuft(k, GREEN, [x, 0, z], 0.36, low ? 5 : 8, r));
}
/** A pot with a plant in it. kind picks what grows there. */
export function pot(k: Kit, x: number, y: number, z: number, r: number, color: number, kind: number, rng: Rng): void {
  k.cyl({ color, surf: 'paint', rough: 0.7 }, x, y + r * 0.8, z, r * 0.74, r * 1.6, { top: r, seg: 14, bevel: 0.01 }).cyl({ color: 0x3e2c1f, surf: 'soil' }, x, y + r * 1.57, z, r * 0.88, 0.02, { seg: 12, bevel: 0 });
  const at: V3 = [x, y + r * 1.56, z];
  if (kind === 0) tuft(k, GREEN, at, r * 3.4, 9, rng);
  else if (kind === 1) rosette(k, PLUM, at, r * 1.7, 9, rng);
  else rosette(k, PALE, at, r * 1.9, 11, rng);
}
