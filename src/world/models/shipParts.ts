import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { Loft } from './shipHull';

export const SLATE: Finish = { color: 0x55606c, surf: 'metal', rough: 0.5 };
export const DARK: Finish = { color: 0x20262d, surf: 'metal', rough: 0.6 };
export const STEEL: Finish = { color: 0x8d959e, surf: 'metal', rough: 0.36 };
export const COPPER: Finish = { color: 0xb0693a, surf: 'metal', rough: 0.35 };
export const PAINT: Finish = { color: 0xd3d6d8, surf: 'paint', rough: 0.5, metal: 0.15 };
export const WARM: Finish = { color: 0xffd9a0, surf: 'skin', glow: 2.6 };
export const AMBER: Finish = { color: 0xffa53a, surf: 'skin', glow: 3.2 };
export const HOT: Finish = { color: 0xff5a20, surf: 'skin', glow: 1.7 };
export const COLD: Finish = { color: 0x7fd0ff, surf: 'skin', glow: 2.4 };
const Q = Math.PI / 2, TAU = Math.PI * 2, V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Sides of a round part, fewer on phones. */
const round = (n: number): number => Math.max(6, Math.round(n * active.q.round));

/** Place something on a body: x round it, y out of it, z along it. */
export function seat(l: Loft, z: number, a: number, lift = 0): THREE.Matrix4 {
  const f = l.frame(z, a), out = f.out, along = f.along.clone().addScaledVector(out, -f.along.dot(out)).normalize();
  return new THREE.Matrix4().makeBasis(V(0, 0, 0).crossVectors(out, along), out, along).setPosition(l.at(z, a, lift));
}

/** A flat light lying on a body. */
const pane = (w: number, d: number): THREE.BufferGeometry => new THREE.PlaneGeometry(w, d).rotateX(-Q);
/** Rows of lit cabin windows. Small and many, so the ship reads as huge. */
export function windows(k: Kit, l: Loft, z0: number, z1: number, a: number, rng: Rng, lift = 0.09): void {
  const n = Math.round((z1 - z0) / 1.35);
  for (let i = 0; i < n; i++) {
    // Cabins come in groups, with the odd one dark.
    if (i % 7 === 6 || rng.next() < 0.2) continue;
    k.add(pane(0.46, 0.8), rng.next() < 0.84 ? WARM : COLD, seat(l, z0 + ((i + 0.5) / n) * (z1 - z0), a, lift));
  }
}

/** Machinery in a recess: boxes, tanks and ducts of many sizes with the odd light, along one line on a body. */
export function clutter(k: Kit, l: Loft, z0: number, z1: number, a: number, wide: number, lift: number, rng: Rng): void {
  for (let z = z0; z < z1; ) {
    const len = 0.7 + rng.next() ** 2 * 3, w = wide * (0.35 + 0.65 * rng.next()), h = 0.25 + rng.next() * 0.55, m = seat(l, z + len / 2, a + ((rng.next() - 0.5) * wide * 0.06), lift), f = [DARK, SLATE, SLATE, STEEL][rng.int(0, 3)];
    if (rng.next() < 0.22) k.add(new THREE.CylinderGeometry(w * 0.26, w * 0.26, len, round(10)).rotateX(Q), rng.next() < 0.4 ? COPPER : STEEL, m);
    else k.add(new THREE.BoxGeometry(w, h, len), f, m);
    if (rng.next() < 0.3) k.add(pane(0.22, 0.34), rng.next() < 0.7 ? AMBER : WARM, m.clone().multiply(new THREE.Matrix4().setPosition((rng.next() - 0.5) * w * 0.6, h / 2 + 0.04, 0)));
    z += len + 0.15 + rng.next() * 0.9;
  }
}
/** A line of something along a body: a pipe, a lit strip. */
export function line(k: Kit, l: Loft, z0: number, z1: number, a: number, lift: number, r: number, f: Finish): void {
  const n = Math.max(2, Math.round((z1 - z0) / 6)), p = Array.from({ length: n + 1 }, (_, i) => l.at(z0 + ((z1 - z0) * i) / n, a, lift));
  k.tube(p, p.map(() => r), 5, f);
}

/** Rocket bell opening toward +z: cooling channels down its outside, hoops round it, a rolled rim. */
export function bell(k: Kit, x: number, y: number, z: number, r: number, len: number, big = true): void {
  const seg = round(big ? 28 : 18), ribs = active.q.id === 'low' ? 0 : big ? 14 : 8;
  const wall = (t: number): number => r * (0.46 + 0.54 * t ** 0.62), pts = [...[0, 0.05, 0.16, 0.42, 0.72, 1].map((t) => [wall(t), len * t]), [r * 0.94, len * 1.01], ...[0.66, 0.28, 0.02].map((t) => [wall(t) * 0.94, len * t])].map(([a, b]) => new THREE.Vector2(a, b));
  k.at(new THREE.LatheGeometry(pts, seg), DARK, x, y, z, Q, 0, 0);
  for (const t of big ? [0.16, 0.42, 0.72, 0.99] : [0.42, 0.99]) k.at(new THREE.TorusGeometry(wall(t) * 1.01, r * (t > 0.9 ? 0.05 : 0.03), round(5), seg), t > 0.9 ? STEEL : COPPER, x, y, z + len * t);
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.tube([0.04, 0.2, 0.55, 0.97].map((t) => V(x + c * wall(t), y + s * wall(t), z + len * t)), [0.026, 0.026, 0.024, 0.016].map((w) => r * w), 4, SLATE);
  }
}

/** Front of a nacelle: rolled lip, tunnel, stator, swept fan blades and spinner, faintly lit from inside. */
export function intake(k: Kit, x: number, y: number, z: number, r: number): void {
  k.at(new THREE.TorusGeometry(r * 1.02, r * 0.085, round(8), round(32)), STEEL, x, y, z);
  k.at(new THREE.CylinderGeometry(r * 0.97, r * 0.9, 4, round(28), 1, true).rotateX(Q).scale(-1, 1, 1), DARK, x, y, z + 2);
  k.at(new THREE.CircleGeometry(r * 0.92, round(28)).rotateY(Math.PI), { ...COLD, color: 0x18425c, glow: 0.7 }, x, y, z + 3.6);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, m = new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, z + 2.3);
    k.add(new THREE.BoxGeometry(r * 0.17, r * 0.72, 0.1).translate(0, r * 0.54, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(0.7)), i % 9 ? STEEL : COPPER, m);
  }
  k.at(new THREE.ConeGeometry(r * 0.27, 2.2, round(18)).rotateX(-Q), PAINT, x, y, z + 1.3).at(new THREE.TorusGeometry(r * 0.94, 0.09, 4, round(32)), COLD, x, y, z + 1.1);
}

/** Ribs, coils and glowing slots round a bare stretch of engine. */
export function coils(k: Kit, l: Loft, z0: number, z1: number, x: number, y: number, r: number): void {
  for (let i = 0; i < 4; i++) k.at(new THREE.TorusGeometry(r, 0.42, round(7), round(30)), i % 2 ? COPPER : STEEL, x, y, z0 + ((i + 0.5) / 4) * (z1 - z0));
  for (let i = 0; i < 12; i++) k.add(new THREE.BoxGeometry(0.34, 0.2, (z1 - z0) * 0.86), HOT, seat(l, (z0 + z1) / 2, (i / 12) * TAU, -0.62));
}

/** Survey dish on a slewing mount: ribbed bowl, feed on three struts. */
export function dish(k: Kit, x: number, y: number, z: number, r: number, tilt: number, turn: number): void {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')).setPosition(x, y, z), put = (g: THREE.BufferGeometry, f: Finish): void => void k.add(g, f, m);
  const bowl = (o: number): THREE.Vector2[] => [0.02, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector2(t * r, t * t * r * 0.42 + o));
  put(new THREE.LatheGeometry([...bowl(0), new THREE.Vector2(r * 1.03, r * 0.44), ...bowl(-0.16).reverse()], round(32)), PAINT);
  put(new THREE.TorusGeometry(r * 1.02, 0.13, round(6), round(32)).rotateX(Q).translate(0, r * 0.43, 0), STEEL);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, p = [0.12, 0.45, 0.75, 1].map((t) => V(Math.cos(a) * t * r, t * t * r * 0.42 - 0.24, Math.sin(a) * t * r).applyMatrix4(m));
    k.tube(p, [0.16, 0.13, 0.1, 0.07], 4, SLATE);
  }
  const feed = V(0, r * 0.92, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    k.tube([V(Math.cos(a) * r * 0.86, r * 0.31, Math.sin(a) * r * 0.86).applyMatrix4(m), feed.clone().applyMatrix4(m)], [0.08, 0.06], 4, STEEL);
  }
  put(new THREE.CylinderGeometry(0.42, 0.26, 0.9, 12).translate(0, r * 0.92, 0), DARK);
  put(new THREE.SphereGeometry(0.2, 8, 6).translate(0, r * 0.92 + 0.6, 0), AMBER);
  put(new THREE.CylinderGeometry(r * 0.16, r * 0.22, 1.1, 14).translate(0, -0.6, 0), DARK);
}

/** Lettering or a stripe that follows a body: a thin skin over it carrying a picture, read from outside. */
export function decal(l: Loft, z0: number, z1: number, a: number, high: number, lift: number): THREE.BufferGeometry {
  const right = Math.cos(a) > 0, nz = 18, na = 4, mid = l.at((z0 + z1) / 2, a), per = l.at((z0 + z1) / 2, a + 0.05).distanceTo(mid) / 0.05, g = new THREE.PlaneGeometry(1, 1, nz, na), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    // Seen from outside, the right side reads toward the bow and the left side toward the stern.
    const u = uv.getX(i), v = uv.getY(i), z = right ? z1 + (z0 - z1) * u : z0 + (z1 - z0) * u, q = a + (((v - 0.5) * high) / per) * (right ? 1 : -1), at = l.at(z, q, lift), d = l.normal(z, q);
    p.setXYZ(i, at.x, at.y, at.z);
    n.setXYZ(i, d.x, d.y, d.z);
  }
  return g;
}
