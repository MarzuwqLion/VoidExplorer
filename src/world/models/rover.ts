import * as THREE from 'three';
import { active } from '../../core/quality';
import { valueNoise } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type V3 = [number, number, number];
type P2 = [number, number];
const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x868f97, surf: 'metal' };
const RUBBER: Finish = { color: 0x1b1c1e, surf: 'leather', rough: 0.95 };
const SOOT: Finish = { color: 0x0d0d0e, surf: 'metal', rough: 0.9 };
const CAGE: Finish = { color: 0xc98a2a, surf: 'paint', rough: 0.6 };
const SEAT: Finish = { color: 0x3a3029, surf: 'leather', rough: 0.85 };
const SNOW: Finish = { color: 0xe6eef8, surf: 'snow' };
const CREAM: Finish = { color: 0xd8d2c0, surf: 'paint' };
/** Wheels: distance from the middle along and across, radius, and how high the axle of a sound one sits. */
const WHEEL = { x: 1.2, z: 0.88, r: 0.462, up: 0.45 };
/** How the body leans on the corner that lost its wheel. */
const LEAN: V3 = [-0.045, 0, -0.04];
const frame = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

/** A side view (x, y) given thickness across. */
function slab(k: Kit, f: Finish, side: P2[], z: number, thick: number, bevel = 0.02): void {
  const b = bevel < active.q.bevel ? 0 : bevel;
  k.at(new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, steps: 1 }).translate(0, 0, b - thick / 2), f, 0, 0, z);
}
/** Curved plate round a wheel, between two angles. */
function arc(k: Kit, f: Finish, x: number, y: number, z: number, r: number, thick: number, w: number, a0: number, a1: number, rz = 0): void {
  const s = new THREE.Shape();
  s.absarc(0, 0, r + thick, a0, a1, false);
  s.absarc(0, 0, r, a1, a0, true);
  k.at(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: active.q.id === 'low' ? 6 : 12 }).translate(0, 0, -w / 2), f, x, y, z, 0, 0, rz);
}

/** Snow lying on top of a mudguard, thin toward both ends. */
function rim(k: Kit, x: number, y: number, z: number, r: number, thick: number, w: number, a0: number, a1: number): void {
  const n = active.q.id === 'low' ? 6 : 12, at = (i: number, h: number): THREE.Vector2 => new THREE.Vector2(Math.cos(a0 + ((a1 - a0) * i) / n) * (r + h), Math.sin(a0 + ((a1 - a0) * i) / n) * (r + h)), pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) pts.push(at(i, 0.002 + thick * Math.sin((i / n) * Math.PI) ** 0.7));
  for (let i = n; i >= 0; i--) pts.push(at(i, -0.01));
  k.at(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2), SNOW, x, y, z);
}

/** Wheel on an axle along z, its outer side facing +z. flat is how far (m) the tyre has sunk in on itself. */
function wheel(k: Kit, hub: Finish, flat = 0): void {
  const low = active.q.id === 'low', r = WHEEL.r, turn: V3 = [Math.PI / 2, 0, 0];
  const side: P2[] = [[0.24, -0.12], [0.3, -0.165], [0.4, -0.172], [0.452, -0.13], [r, -0.05], [r, 0.05], [0.452, 0.13], [0.4, 0.172], [0.3, 0.165], [0.24, 0.12]];
  const tyre = new THREE.LatheGeometry(side.map(([x, y]) => new THREE.Vector2(x, y)), low ? 16 : 26).rotateX(Math.PI / 2), p = tyre.attributes.position as THREE.BufferAttribute;
  for (let i = 0; flat && i < p.count; i++) {
    const down = flat - r - p.getY(i);
    if (down > 0) p.setXYZ(i, p.getX(i), flat - r, p.getZ(i) * (1 + 3 * down));
  }
  k.at(tyre, RUBBER, 0, 0, 0);
  for (let i = 0, n = low ? 10 : 20; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = i % 2 ? 1 : -1;
    if (Math.sin(a) * r > flat - r + 0.04) k.at(new THREE.BoxGeometry(0.05, 0.075, 0.17).rotateX(s * 0.35), RUBBER, Math.cos(a) * r, Math.sin(a) * r, s * 0.075, 0, 0, a);
  }
  k.cyl(DARK, 0, 0, 0.03, 0.25, 0.12, { rot: turn, seg: 24, bevel: 0 }).at(new THREE.TorusGeometry(0.234, 0.03, low ? 4 : 5, low ? 14 : 22), hub, 0, 0, 0.105);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    k.box(hub, Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.1, 0.19, 0.075, 0.035, 0.012, [0, 0, a]);
    if (!low) k.cyl(STEEL, Math.cos(a + 0.63) * 0.055, Math.sin(a + 0.63) * 0.055, 0.15, 0.012, 0.02, { rot: turn, seg: 6, bevel: 0 });
  }
  k.cyl(STEEL, 0, 0, 0.115, 0.082, 0.07, { rot: turn, seg: 14, bevel: 0.012 });
}

/** Strut with a coil spring round it. */
function spring(k: Kit, a: V3, b: V3): void {
  k.pipe(STEEL, [a, b], 0.022, { smooth: false });
  if (active.q.id === 'low') return void k.pipe(CAGE, [a, b], 0.045, { smooth: false });
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), u = new THREE.Vector3(0, 0, 1).cross(d).normalize(), v = u.clone().cross(d).normalize(), at: THREE.Vector3[] = [];
  for (let i = 0; i <= 33; i++) at.push(p.clone().addScaledVector(d, 0.12 + (i / 33) * 0.76).addScaledVector(u, Math.cos(i * 1.047) * 0.05).addScaledVector(v, Math.sin(i * 1.047) * 0.05));
  k.tube(at, at.map(() => 0.011), 4, CAGE);
}

/** Stencilled digits from straight strokes, on a plate facing z (s = 1) or away from it (s = -1). */
const STROKES: Record<string, number[]> = { 0: [0, 1, 2, 3, 4, 5], 4: [1, 2, 5, 6], 7: [0, 1, 2] };
const STROKE: [number, number, boolean][] = [[0, 1, true], [0.5, 0.5, false], [0.5, -0.5, false], [0, -1, true], [-0.5, -0.5, false], [-0.5, 0.5, false], [0, 0, true]];
function digits(k: Kit, f: Finish, text: string, x: number, y: number, z: number, s: number): void {
  [...text].forEach((c, i) => {
    for (const j of STROKES[c]) {
      const [u, v, flat] = STROKE[j];
      k.box(f, x + s * ((i - (text.length - 1) / 2) * 0.17 + u * 0.1), y + v * 0.09, z, flat ? 0.07 : 0.028, flat ? 0.028 : 0.068, 0.006, 0);
    }
  });
}

/** Tarpaulin roped down over a load: flat on top, folded at the sides. */
function load(k: Kit, x: number, y: number, z: number, w: number, d: number, top: number): void {
  const low = active.q.id === 'low', nx = low ? 6 : 12, nz = low ? 8 : 16, g = new THREE.PlaneGeometry(2, 2, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i), e = Math.max(Math.abs(u), Math.abs(v)), over = Math.max(0, e - 0.72) / 0.28, inner = e > 0.72 ? 0.72 / e : 1, along = Math.abs(u) > Math.abs(v) ? v * 9 : u * 7;
    const fold = over * (valueNoise(along + 20, u > 0 ? 3 : 8, 77) - 0.4) * 0.09, out = 1 + over * 0.06 + fold;
    p.setXYZ(i, x + ((u * inner) / 0.72) * (w / 2) * out, top - over ** 1.3 * (top - y) + (over ? 0 : (valueNoise(u * 3 + 4, v * 3, 78) - 0.5) * 0.05), z + ((v * inner) / 0.72) * (d / 2) * out);
  }
  g.computeVertexNormals();
  k.at(g, { color: 0x6c5f43, surf: 'cloth' }, 0, 0, 0);
  for (const s of [-0.24, 0.24]) k.pipe({ color: 0x9a8a68, surf: 'cloth' }, [[x + s * w, y, z - d / 2 - 0.05], [x + s * w, top - 0.02, z - d / 2 + 0.01], [x + s * w * 0.9, top + 0.02, z], [x + s * w, top - 0.02, z + d / 2 - 0.01], [x + s * w, y, z + d / 2 + 0.05]], 0.011, { sides: 5 });
}

/** Wrecked hauler: three wheels left, one of them flat, its bonnet thrown open over a burnt engine. The load is still roped down. */
export const rover = (k: Kit, { color }: ModelBox): void => {
  const skin: Finish = { color, surf: 'paint', rough: 0.6, metal: 0.2 }, dim: Finish = { ...skin, color: shade(color, 0.62) }, low = active.q.id === 'low', pale = new THREE.Color(color).g > 0.3;
  const mark = pale ? CAGE : CREAM, no = pale ? '07' : '04';
  const { x: X, z: Z, up: U } = WHEEL;
  // Wheels stand on the ground, whatever the body does.
  k.within(frame(-X, U, Z), () => wheel(k, CREAM));
  k.within(frame(X, U, Z, 0, 0.32), () => wheel(k, CREAM));
  k.within(frame(-X, U - 0.1, -Z, 0, Math.PI), () => wheel(k, CREAM, 0.12));
  // The lost one lies on its side, propped against the wreck.
  k.within(frame(X - 0.12, 0.15, -Z - 0.1, -Math.PI / 2 - 0.1, 0, 0.05), () => wheel(k, CREAM));
  k.within(frame(0, 0.02, 0, ...LEAN), () => {
    // Ladder frame, axles, arms and springs.
    for (const s of [-1, 1]) k.box(DARK, 0, 0.5, s * 0.36, 3.2, 0.13, 0.07, 0.01);
    for (const x of [-1.5, -0.6, 0.5, 1.45]) k.box(DARK, x, 0.5, 0, 0.09, 0.09, 0.72, 0.01);
    for (const x of [-X, X]) {
      k.ball(DARK, x, 0.46, 0, 0.13).pipe(STEEL, [[x, 0.46, -0.72], [x, 0.46, 0.72]], 0.032, { smooth: false });
      for (const s of [-1, 1]) {
        for (const e of [-0.26, 0.26]) k.pipe(DARK, [[x + e, 0.47, s * 0.38], [x, 0.41, s * 0.72]], 0.02, { smooth: false, sides: 5 });
        spring(k, [x, 0.47, s * 0.68], [x - Math.sign(x) * 0.1, 0.96, s * 0.56]);
      }
    }
    k.cyl(STEEL, X, 0.46, -0.76, 0.1, 0.05, { rot: [Math.PI / 2, 0, 0], seg: 12 }).cyl(SOOT, X, 0.46, -0.8, 0.04, 0.08, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    // Tub: nose, cabin well and bed in one side view.
    slab(k, skin, [[-1.56, 0.54], [0.72, 0.54], [1.5, 0.58], [1.66, 0.7], [1.66, 0.9], [1.54, 1], [0.7, 1.05], [0.62, 0.72], [-0.58, 0.72], [-0.63, 0.84], [-1.62, 0.84]], 0, 1.12, 0.035);
    for (const s of [-1, 1]) {
      const z = s * 0.562;
      slab(k, mark, [[-1.5, 0.61], [0.76, 0.61], [1.52, 0.65], [1.52, 0.7], [0.76, 0.67], [-1.5, 0.67]], z, 0.02, 0.004);
      // Low doors with latches, vents behind the engine, and its number on the nose.
      slab(k, dim, [[-0.52, 0.6], [0.54, 0.6], [0.56, 0.9], [0.34, 0.96], [-0.5, 0.9]], s * 0.56, 0.05, 0.014);
      k.box(DARK, -0.4, 0.84, s * 0.592, 0.14, 0.03, 0.02, 0.006).box(DARK, -0.5, 0.75, s * 0.575, 0.03, 0.2, 0.04, 0.006);
      if (!low) for (let i = 0; i < 4; i++) k.box(SOOT, 0.72 + i * 0.06, 0.88, z, 0.026, 0.15, 0.012, 0, [0, 0, -0.3]);
      digits(k, mark, no, s > 0 ? 0.32 : 0.05, 0.79, s * 0.588, s);
      // Step between the wheels, with fuel cans strapped to it.
      k.box({ ...DARK, surf: 'deck' }, 0, 0.42, s * 0.74, 1.1, 0.04, 0.26, 0.01);
      for (const x of [-0.42, 0.42]) k.box(DARK, x, 0.46, s * 0.58, 0.05, 0.05, 0.34, 0.01);
      if (s > 0) for (const [x, c] of [[-0.28, 0x8c2f22], [-0.02, 0x6a6a3a]]) {
        k.box({ color: c, surf: 'paint' }, x, 0.65, 0.75, 0.2, 0.4, 0.15, 0.03).box({ color: shade(c, 0.7), surf: 'paint' }, x, 0.63, 0.828, 0.13, 0.26, 0.012, 0.005);
        k.box({ color: shade(c, 0.7), surf: 'paint' }, x - 0.03, 0.88, 0.75, 0.11, 0.035, 0.03, 0.01).cyl(DARK, x + 0.06, 0.88, 0.75, 0.028, 0.06, { seg: 8, bevel: 0 });
      }
    }
    k.box(RUBBER, -0.15, 0.72, 0.83, 0.5, 0.035, 0.02, 0.004);
    // Mudguards. The one over the lost wheel is torn half off.
    for (const [x, s, a, b, rz] of [[-X, 1, 0.35, 2.75, 0], [X, 1, 0.45, 2.7, 0], [-X, -1, 0.35, 2.75, 0], [X, -1, 0.9, 2.7, -0.5]] as const) {
      arc(k, dim, x, 0.47, s * 0.8, 0.55, 0.028, 0.4, a, b, rz);
      if (!rz) rim(k, x, 0.47, s * 0.8, 0.578, 0.06, 0.37, 0.95 + 0.1 * s, 2.15);
    }
    // Burnt engine in its open bay, and the bonnet.
    k.box(SOOT, 1.14, 1.0, 0, 0.7, 0.07, 0.84, 0.01).box({ ...DARK, color: 0x17181a }, 1.12, 1.04, 0, 0.44, 0.13, 0.4, 0.02);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cyl({ ...STEEL, color: 0x4a4744 }, 0.98 + i * 0.15, 1.1, s * 0.13, 0.052, 0.13, { seg: 10, rot: [s * 0.5, 0, 0], bevel: 0.01 });
    k.cyl({ color: 0x5a3a26, surf: 'metal' }, 0.92, 1.12, -0.28, 0.1, 0.12, { seg: 14 }).pipe(SOOT, [[1.3, 1.08, 0.16], [1.42, 1.17, 0.22], [1.46, 1.08, 0.34], [1.5, 0.98, 0.36]], 0.028).pipe(SOOT, [[0.94, 1.16, -0.24], [1.08, 1.24, -0.08], [1.24, 1.16, 0.02]], 0.03).pipe({ color: 0x7c3a20, surf: 'leather' }, [[1.28, 1.08, -0.2], [1.36, 1.2, -0.34], [1.3, 1.0, -0.5], [1.34, 0.7, -0.6]], 0.016);
    k.within(frame(0.66, 1.07, 0, 0, 0, 1.02), () => {
      k.box(skin, 0.42, 0.02, 0, 0.84, 0.03, 0.96, 0.012).box(mark, 0.42, 0.037, 0, 0.8, 0.006, 0.14, 0);
      for (const z of [-0.3, 0.3]) k.box(SOOT, 0.42, -0.012, z, 0.72, 0.04, 0.06, 0.008);
    });
    // Nose: grille, lamps (one smashed), bull bar and winch.
    k.vent(DARK, 1.665, 0.78, 0, 0.46, 0.2, Math.PI / 2, 4);
    for (const s of [-1, 1]) {
      k.cyl(DARK, 1.65, 0.8, s * 0.4, 0.115, 0.08, { rot: [0, 0, Math.PI / 2], seg: 18 }).cyl(s > 0 ? { color: 0xffc27a, surf: 'skin', glow: 0.9 } : SOOT, 1.688, 0.8, s * 0.4, 0.085, 0.02, { rot: [0, 0, Math.PI / 2], seg: 18, bevel: 0 });
      k.pipe(CAGE, [[1.6, 0.52, s * 0.4], [1.84, 0.5, s * 0.4], [1.85, 0.82, s * 0.36], [1.72, 0.98, s * 0.32]], 0.026);
    }
    for (const y of [0.5, 0.8]) k.pipe(CAGE, [[1.845, y, -0.56], [1.845, y, 0.56]], 0.026, { smooth: false });
    k.cyl(STEEL, 1.76, 0.6, 0, 0.06, 0.34, { rot: [Math.PI / 2, 0, 0], seg: 12 }).pipe(STEEL, [[1.8, 0.56, 0.06], [1.9, 0.42, 0.1], [1.88, 0.16, 0.2], [1.8, 0.04, 0.42]], 0.009, { sides: 5 });
    for (const s of [-1, 1]) k.box(DARK, 1.76, 0.6, s * 0.19, 0.16, 0.17, 0.03, 0.01);
    // Seats, one with its stuffing out, dashboard and wheel.
    for (const s of [-1, 1]) {
      k.box(SEAT, -0.16, 0.8, s * 0.27, 0.46, 0.15, 0.42, 0.05).box(SEAT, -0.42, 1.08, s * 0.27, 0.13, 0.56, 0.42, 0.05, [0, 0, 0.16]).box(SEAT, -0.48, 1.42, s * 0.27, 0.1, 0.15, 0.24, 0.035, [0, 0, 0.16]);
      if (!low) for (const z of [-0.1, 0.1]) k.box({ ...SEAT, color: 0x2a221d }, -0.345, 1.09, s * 0.27 + z, 0.012, 0.46, 0.012, 0, [0, 0, 0.16]);
      k.box(SNOW, -0.15 - s * 0.02, 0.885, s * 0.27, 0.36, 0.07, 0.34 + s * 0.03, 0.034, [0, s * 0.12, 0.05]).box(SNOW, -0.3, 0.92, s * 0.28, 0.13, 0.1, 0.3, 0.045, [0, 0, 0.3]);
    }
    k.box({ color: 0xb8a888, surf: 'cloth' }, -0.33, 1.2, -0.2, 0.05, 0.16, 0.12, 0.02, [0.3, 0, 0.16]);
    k.box(DARK, 0.52, 0.94, 0, 0.2, 0.22, 1.02, 0.04, [0, 0, 0.25]).box({ color: 0x0b1012, surf: 'skin', rough: 0.15 }, 0.425, 0.985, -0.18, 0.012, 0.13, 0.26, 0.004, [0, 0, 0.25]).box({ color: 0xff5a3a, surf: 'skin', glow: 1.6 }, 0.42, 1.0, 0.04, 0.012, 0.03, 0.05, 0.002, [0, 0, 0.25]);
    k.at(new THREE.TorusGeometry(0.15, 0.017, low ? 4 : 7, low ? 14 : 24).rotateY(Math.PI / 2), RUBBER, 0.27, 1.07, 0.27, 0, 0, 0.5).pipe(DARK, [[0.27, 1.07, 0.27], [0.46, 0.97, 0.27]], 0.02, { smooth: false });
    for (const a of [0, 2.1, 4.2]) k.box(DARK, 0.27 - Math.cos(a) * 0.036, 1.07 + Math.cos(a) * 0.066, 0.27 + Math.sin(a) * 0.075, 0.014, 0.15, 0.022, 0.003, [a, 0, 0.5]);
    // Roll cage: the front hoop has buckled on the right.
    const hoop = (x: number, lean: number, top: number, dent: number): V3[] => [[x, 0.96, -0.54], [x - lean * 0.8, top - 0.2 - dent, -0.5 - dent * 0.6], [x - lean, top - dent * 0.7, -0.34], [x - lean, top, 0.34], [x - lean * 0.8, top - 0.16, 0.5], [x, 0.96, 0.54]];
    k.pipe(CAGE, hoop(0.62, 0.24, 1.66, 0.16), 0.032).pipe(CAGE, hoop(-0.56, 0, 1.72, 0), 0.034);
    k.pipe(CAGE, [[0.4, 1.62, 0.4], [-0.56, 1.7, 0.4]], 0.027, { smooth: false }).pipe(CAGE, [[0.4, 1.52, -0.4], [-0.1, 1.6, -0.46], [-0.56, 1.7, -0.4]], 0.027).pipe(CAGE, [[0.4, 1.62, 0.36], [-0.56, 1.7, -0.36]], 0.02, { smooth: false });
    for (const s of [-1, 1]) k.pipe(CAGE, [[-0.56, 1.6, s * 0.46], [-1.5, 0.98, s * 0.52]], 0.027, { smooth: false });
    k.box(DARK, -0.54, 1.78, 0, 0.08, 0.05, 0.8, 0.01);
    for (const z of [-0.3, -0.1, 0.1, 0.3]) k.cyl(DARK, -0.49, 1.82, z, 0.062, 0.07, { rot: [0, 0, Math.PI / 2], seg: 12, bevel: 0.01 }).cyl({ color: 0x8f9a9c, surf: 'skin', rough: 0.2 }, -0.452, 1.82, z, 0.047, 0.01, { rot: [0, 0, Math.PI / 2], seg: 12, bevel: 0 });
    // Bed: boards, a dropped tailgate, and the load.
    for (const s of [-1, 1]) {
      k.box(dim, -1.12, 0.97, s * 0.57, 1.04, 0.24, 0.04, 0.012);
      for (const x of [-1.54, -1.12, -0.7]) k.box(DARK, x, 0.97, s * 0.597, 0.05, 0.27, 0.03, 0.008);
      k.box({ color: 0x5a1a12, surf: 'skin', rough: 0.3 }, -1.655, 0.72, s * 0.46, 0.02, 0.07, 0.14, 0.006);
    }
    k.box(dim, -0.62, 0.99, 0, 0.04, 0.28, 1.1, 0.012).box(dim, -1.72, 0.74, 0, 0.04, 0.26, 1.06, 0.012, [0, 0, 0.22]).box(DARK, -1.63, 0.62, 0, 0.05, 0.08, 1.1, 0.01);
    load(k, -1.12, 0.88, 0, 0.84, 0.98, 1.2);
    k.pipe(RUBBER, [[-1.56, 0.98, -0.52], [-1.6, 1.5, -0.53], [-1.7, 1.98, -0.48], [-1.96, 2.3, -0.4]], 0.007, { sides: 4 });
  });
  // Scorched round the engine, dirty underneath.
  const fire = new THREE.Vector3(1.15, 1.1, 0);
  k.shade((p) => (0.3 + 0.7 * THREE.MathUtils.smoothstep(p.distanceTo(fire) + (valueNoise(p.x * 5 + 9, p.y * 5 + p.z * 4, 79) - 0.5) * 0.35, 0.28, 0.72)) * (0.68 + 0.32 * THREE.MathUtils.smoothstep(p.y, 0.1, 0.75)));
};
