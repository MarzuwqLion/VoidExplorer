import * as THREE from 'three';
import { active } from '../../core/quality';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type Build = (k: Kit, b: ModelBox) => void;
type V3 = [number, number, number];

const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const SEAM: Finish = { color: 0x101214, surf: 'metal', rough: 0.9 };
const STEEL: Finish = { color: 0x9098a0, surf: 'metal' };
const WORN: Finish = { color: 0x6a7076, surf: 'metal', rough: 0.5 };
const CHROME: Finish = { color: 0xc4ccd2, surf: 'metal', rough: 0.18 };
const GREEN: Finish = { color: 0x44695a, surf: 'paint', rough: 0.55 };
const ORANGE: Finish = { color: 0xb8622a, surf: 'paint', rough: 0.55 };
const CREAM: Finish = { color: 0xcfc7b0, surf: 'paint', rough: 0.55 };
const YELLOW: Finish = { color: 0xd09a2c, surf: 'paint', rough: 0.55 };
const COPPER: Finish = { color: 0xb87048, surf: 'metal', rough: 0.35 };
const RUBBER: Finish = { color: 0x141517, surf: 'leather', rough: 0.9 };
const BRICK: Finish = { color: 0x5a4038, surf: 'concrete', rough: 0.9 };
const SOOT: Finish = { color: 0x0c0a0a, surf: 'metal', rough: 0.9 };
const SCREEN: Finish = { color: 0x66e6d4, surf: 'skin', glow: 1.8 };
const DIAL: Finish = { color: 0xf4f0e4, surf: 'skin', glow: 0.12 };
const HEAT: Finish = { color: 0xff7a2a, surf: 'skin', glow: 4 };
const EMBER: Finish = { color: 0xd8380e, surf: 'skin', glow: 1.6 };
const RED: Finish = { color: 0xff4a30, surf: 'skin', glow: 3 };
const LIME: Finish = { color: 0x8cf06a, surf: 'skin', glow: 2 };

/** Puts parts on one upright side of a machine: u runs along it, v is height, o stands out from it. */
class Side {
  private c: number;
  private s: number;
  constructor(private k: Kit, private yaw: number, private dist: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  p(u: number, v: number, o: number): V3 {
    const z = this.dist + o;
    return [u * this.c + z * this.s, v, z * this.c - u * this.s];
  }
  box(f: Finish, u: number, v: number, o: number, w: number, h: number, d: number, r = 0.012, roll = 0): this {
    this.k.box(f, ...this.p(u, v, o), w, h, d, r, [0, this.yaw, roll]);
    return this;
  }
  /** Round part whose axis points out of the side. */
  disc(f: Finish, u: number, v: number, o: number, r: number, depth: number, seg = 18): this {
    this.k.cyl(f, ...this.p(u, v, o), r, depth, { rot: [Math.PI / 2, this.yaw, 0], seg });
    return this;
  }
  pipe(f: Finish, pts: V3[], r: number, smooth = true): this {
    this.k.pipe(f, pts.map(([u, v, o]) => this.p(u, v, o)), r, { smooth });
    return this;
  }
  vent(f: Finish, u: number, v: number, o: number, w: number, h: number, slats = 6): this {
    this.k.vent(f, ...this.p(u, v, o), w, h, this.yaw, slats);
    return this;
  }
  /** Service door: a dark gap all round, a panel standing proud, two hinges and a handle. */
  door(f: Finish, u: number, v: number, w: number, h: number, hand: 1 | -1 = 1): this {
    this.box(SEAM, u, v, 0.004, w, h, 0.012, 0).box(f, u, v, 0.016, w - 0.035, h - 0.035, 0.03);
    for (const y of [-0.3, 0.3]) this.box(DARK, u - hand * (w / 2 - 0.015), v + h * y, 0.034, 0.035, 0.1, 0.03, 0);
    return this.box(DARK, u + hand * (w / 2 - 0.09), v, 0.032, 0.05, 0.17, 0.02, 0).box(CHROME, u + hand * (w / 2 - 0.09), v, 0.054, 0.024, 0.13, 0.026, 0.008);
  }
  gauge(u: number, v: number, o: number, r: number, turn: number): this {
    this.disc(DARK, u, v, o, r, 0.06, 16).disc(DIAL, u, v, o + 0.031, r * 0.8, 0.006, 16);
    // Marks round the dial, the last ones red.
    for (let i = 0; i < 7; i++) {
      const a = -2.1 + i * 0.7;
      this.box(i > 4 ? RED : SEAM, u + Math.sin(a) * r * 0.62, v + Math.cos(a) * r * 0.62, o + 0.036, r * 0.09, r * 0.24, 0.004, 0, -a);
    }
    return this.box(RED, u + Math.sin(turn) * r * 0.28, v + Math.cos(turn) * r * 0.28, o + 0.038, 0.012, r * 0.62, 0.006, 0, -turn);
  }
  /** Control box with a lit screen, buttons and a cable to the floor. */
  panel(u: number, v: number, o: number): this {
    this.box(DARK, u, v, o + 0.06, 0.62, 0.8, 0.14, 0.03).box(WORN, u, v + 0.43, o + 0.09, 0.68, 0.05, 0.2, 0.01).box(SEAM, u, v + 0.16, o + 0.13, 0.5, 0.32, 0.012, 0.004).box(SCREEN, u, v + 0.16, o + 0.138, 0.44, 0.26, 0.008, 0);
    for (let i = 0; i < 4; i++) this.box(SEAM, u - 0.2 + i * 0.07, v + 0.1 + (i % 3) * 0.02, o + 0.144, 0.04, 0.08 + (i % 3) * 0.04, 0.004, 0);
    [LIME, YELLOW, RED].forEach((f, i) => this.disc(f, u - 0.18 + i * 0.12, v - 0.12, o + 0.14, 0.03, 0.03, 10));
    this.disc(YELLOW, u + 0.2, v - 0.2, o + 0.135, 0.075, 0.014, 14).disc({ color: 0xa82418, surf: 'paint' }, u + 0.2, v - 0.2, o + 0.16, 0.05, 0.05, 14);
    return this.box(CREAM, u - 0.12, v - 0.27, o + 0.134, 0.26, 0.09, 0.006, 0).pipe(RUBBER, [[u, v - 0.38, o + 0.05], [u + 0.03, v - 0.6, o + 0.07], [u - 0.02, 0.04, o + 0.08]], 0.028);
  }
  /** Maker's plate: pale metal with printed lines. */
  plate(u: number, v: number, o: number, w = 0.34, h = 0.2): this {
    this.box(CREAM, u, v, o, w, h, 0.014, 0.003);
    for (let i = 0; i < 3; i++) this.box(SEAM, u - w * 0.08 * i, v + h * (0.26 - i * 0.25), o + 0.008, w * (0.76 - 0.16 * i), h * 0.1, 0.003, 0);
    return this;
  }
  /** Warning triangle. */
  warn(u: number, v: number, o: number, r = 0.14): this {
    const tri = (f: Finish, s: number, at: number): void => void this.k.at(new THREE.CylinderGeometry(s, s, 0.008, 3).rotateY(Math.PI).rotateX(Math.PI / 2), f, ...this.p(u, v, at), 0, this.yaw, 0);
    tri(SEAM, r, o);
    tri(YELLOW, r * 0.8, o + 0.005);
    return this.box(SEAM, u, v + r * 0.1, o + 0.011, r * 0.13, r * 0.42, 0.004, 0).box(SEAM, u, v - r * 0.26, o + 0.011, r * 0.13, r * 0.12, 0.004, 0);
  }
  /** Black and yellow edge strip. */
  hazard(u: number, v: number, o: number, w: number, h: number): this {
    this.box(YELLOW, u, v, o, w, h, 0.02, 0.004);
    const n = Math.round(w / (h * 1.9));
    for (let i = 0; i < n; i++) this.box(SEAM, u + ((i + 0.5) / n - 0.5) * (w - h), v, o + 0.0075, h * 0.6, h * 0.98, 0.008, 0, 0);
    return this;
  }
  /** Flat flame, foot at (u, v). */
  tongue(f: Finish, u: number, v: number, o: number, w: number, h: number, lean: number): this {
    this.k.at(new THREE.LatheGeometry([[w * 0.36, 0], [w * 0.5, h * 0.24], [w * 0.3, h * 0.58], [0.001, h]].map(([x, y]) => new THREE.Vector2(x, y)), 4).scale(1, 1, 0.06), f, ...this.p(u, v, o), 0, this.yaw, lean);
    return this;
  }
  /** Rivet heads, left out where they would be smaller than a pixel. */
  rivets(f: Finish, u0: number, u1: number, v: number, o: number, n: number): this {
    if (active.q.id === 'low') return this;
    for (let i = 0; i < n; i++) this.k.at(new THREE.CylinderGeometry(0.014, 0.024, 0.016, 6, 1, false).rotateX(Math.PI / 2), f, ...this.p(u0 + ((u1 - u0) * i) / Math.max(1, n - 1), v, o), 0, this.yaw, 0);
    return this;
  }
}
const sides = (k: Kit, w: number, d: number): [Side, Side, Side, Side] => [new Side(k, 0, d / 2), new Side(k, Math.PI / 2, w / 2), new Side(k, Math.PI, d / 2), new Side(k, -Math.PI / 2, w / 2)];

/** Handwheel on a stem, facing out. */
function valve(s: Side, k: Kit, u: number, v: number, o: number, r: number): void {
  s.disc(STEEL, u, v, o - 0.06, 0.05, 0.16, 10);
  const [x, y, z] = s.p(u, v, o + 0.03), [nx, , nz] = s.p(u, v, 1.03 + o);
  k.at(new THREE.TorusGeometry(r, 0.022, 6, 18), { color: 0xa82418, surf: 'paint' }, x, y, z, 0, Math.atan2(nx - x, nz - z), 0);
  for (let i = 0; i < 2; i++) s.box({ color: 0xa82418, surf: 'paint' }, u, v, o + 0.03, r * 2, 0.028, 0.02, 0, (i * Math.PI) / 2 + 0.4);
}

/** Pressure tank in a braced frame: welded seams, hatch, sight glass, ladder and pipework. */
const tank: Build = (k, { w, h, d }) => {
  const r = Math.min(w, d) * 0.4, [front, right, back, left] = sides(k, w, d);
  k.box(DARK, 0, 0.09, 0, w, 0.18, d, 0.03).box(WORN, 0, 0.19, 0, w - 0.3, 0.04, d - 0.3, 0.01);
  k.cyl({ ...GREEN, color: 0x35544a }, 0, h * 0.24, 0, r + 0.012, h * 0.2, { seg: 32, bevel: 0.03 }).cyl(GREEN, 0, h * 0.52, 0, r, h * 0.68, { seg: 32, bevel: 0.1 }).cyl(CREAM, 0, h * 0.6, 0, r + 0.006, 0.2, { seg: 32, bevel: 0.004 });
  k.at(new THREE.SphereGeometry(r * 0.97, 32, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1), GREEN, 0, h * 0.84, 0);
  for (const y of [0.35, 0.7, 0.845]) k.cyl(shadeOf(GREEN, 0.8), 0, h * y, 0, r + 0.018, 0.035, { seg: 32, bevel: 0.012 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.box(ORANGE, x * (w / 2 - 0.08), h * 0.48, z * (d / 2 - 0.08), 0.13, h * 0.8, 0.13, 0.02).box(DARK, x * (w / 2 - 0.11), 0.2, z * (d / 2 - 0.11), 0.22, 0.05, 0.22, 0.01);
    k.pipe(STEEL, [[x * (w / 2 - 0.12), h * 0.52, z * (d / 2 - 0.12)], [x * r * 0.7, h * 0.5, z * r * 0.7]], 0.04, { smooth: false });
  }
  for (const s of [front, right, back, left]) s.box(ORANGE, 0, h * 0.87, -0.08, w, 0.12, 0.12, 0.02).rivets(STEEL, -w / 2 + 0.16, w / 2 - 0.16, h * 0.87, -0.015, 5);
  // Cross braces on the two sides nobody works at.
  for (const s of [right, back]) for (const t of [-1, 1]) s.pipe(shadeOf(ORANGE, 0.85), [[t * (w / 2 - 0.12), 0.28, -0.08], [-t * (w / 2 - 0.12), h * 0.8, -0.08 - (t + 1) * 0.02]], 0.032, false);
  // Hatch on the left, with a ring of bolts and a hinge arm.
  const hv = h * 0.42;
  left.disc(STEEL, 0, hv, r - w / 2 + 0.04, 0.36, 0.14, 24).disc(GREEN, 0, hv, r - w / 2 + 0.13, 0.31, 0.06, 24);
  for (let i = 0; i < 10; i++) left.disc(CHROME, Math.cos((i / 10) * 6.283) * 0.325, hv + Math.sin((i / 10) * 6.283) * 0.325, r - w / 2 + 0.12, 0.025, 0.04, 6);
  left.box(DARK, 0.36, hv, r - w / 2 + 0.1, 0.12, 0.2, 0.08).warn(0, hv + 0.02, r - w / 2 + 0.165, 0.15);
  // Ladder up the right-hand end of the front.
  const lu = w / 2 - 0.42;
  for (const s of [-1, 1]) front.box(YELLOW, lu + s * 0.19, h * 0.5, -0.05, 0.035, h * 0.84, 0.05, 0.008);
  for (let i = 0; i < 8; i++) front.box(STEEL, lu, 0.36 + i * h * 0.098, -0.05, 0.36, 0.03, 0.03, 0.006);
  // Control box, gauges and the sight glass.
  front.panel(-0.12, h * 0.4, -0.18).gauge(-0.62, h * 0.72, -0.24, 0.12, -0.7).gauge(-0.32, h * 0.74, -0.2, 0.09, 0.9).pipe(COPPER, [[-0.62, h * 0.72, -0.28], [-0.6, h * 0.8, -0.4], [-0.45, h * 0.86, -0.7]], 0.022);
  front.box(DARK, -w / 2 + 0.34, h * 0.42, -0.2, 0.12, h * 0.42, 0.06, 0.01).box({ color: 0x5cf2b8, surf: 'skin', glow: 1.4 }, -w / 2 + 0.34, h * 0.36, -0.165, 0.05, h * 0.24, 0.02, 0).box(SEAM, -w / 2 + 0.34, h * 0.54, -0.165, 0.05, h * 0.12, 0.016, 0);
  // Riser from the crown over the frame and down a corner, with a stop valve.
  k.cyl(STEEL, 0, h * 0.965, 0, 0.2, 0.1, { seg: 18 }).cyl(CHROME, 0, h * 1.0, 0, 0.13, 0.08, { seg: 14 });
  k.pipe(COPPER, [[0, h * 1.0, 0], [0, h * 1.08, 0], [-w * 0.2, h * 1.1, -0.1], [-w * 0.4, h * 1.06, -0.3], [-w * 0.44, h * 0.8, -d * 0.32], [-w * 0.44, 0.3, -d * 0.32]], 0.075);
  for (const y of [0.3, 0.55, 0.75]) k.cyl(STEEL, -w * 0.44, h * y, -d * 0.32, 0.105, 0.05, { seg: 12 });
  valve(left, k, -d * 0.32, h * 0.62, -0.02, 0.15);
  k.pipe({ color: 0x5a4a42, surf: 'metal' }, [[w * 0.2, h * 0.93, -0.2], [w * 0.2, h * 1.04, -0.2], [w * 0.34, h * 1.04, -0.2]], 0.045, { smooth: false });
};
const shadeOf = (f: Finish, s: number): Finish => ({ ...f, color: shade(f.color, s) });

/** The generator's enclosure and where its fans sit. */
const genset = ({ w, h, d }: ModelBox): { W: number; D: number; base: number; top: number; mid: number; bh: number; R: number; fy: number } => {
  const base = 0.32, top = h * 0.8, bh = top - base, mid = (base + top) / 2;
  return { W: w - 0.16, D: d - 0.16, base, top, mid, bh, R: bh * 0.31, fy: mid - bh * 0.05 };
};
export function fanSpots(b: ModelBox): { at: V3; yaw: number }[] {
  const { W, D, fy } = genset(b);
  return [{ at: [W * 0.31, fy, D / 2 + 0.05], yaw: 0 }, { at: [W * 0.31, fy, -D / 2 - 0.05], yaw: Math.PI }];
}
/** Fan facing +z, centred on its axle. */
export const fanBlades: Build = (k, b) => {
  const { R } = genset(b);
  for (let i = 0; i < 7; i++) k.box(WORN, Math.cos((i / 7) * 6.283) * R * 0.52, Math.sin((i / 7) * 6.283) * R * 0.52, 0, R * 0.78, R * 0.3, 0.012, 0, [0, 0, (i / 7) * 6.283]);
  k.cyl(DARK, 0, 0, 0.01, R * 0.24, 0.05, { rot: [Math.PI / 2, 0, 0], seg: 14 }).box(YELLOW, R * 0.12, 0, 0.037, R * 0.1, 0.03, 0.004, 0);
};

/** Generator set in its enclosure: radiator fan behind a guard, engine doors, lagged exhausts, control end. */
const generator: Build = (k, b) => {
  const { W, D, base, top, mid, bh, R, fy } = genset(b), { w, d } = b, [front, right, back, left] = sides(k, W, D), low = shadeOf(ORANGE, 0.62);
  // Skid with fork pockets.
  k.box(DARK, 0, 0.2, 0, w, 0.24, d, 0.03);
  for (const z of [-1, 1]) for (const x of [-0.24, 0.24]) k.box(SEAM, x * w, 0.18, z * (d / 2 + 0.002), 0.34, 0.12, 0.02, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(RUBBER, x * (w / 2 - 0.2), 0.04, z * (d / 2 - 0.2), 0.3, 0.08, 0.3, 0.02).cyl(STEEL, x * (w / 2 - 0.07), 0.25, z * (d / 2 - 0.02), 0.06, 0.06, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  // Enclosure: dirty skirt, body, pale band, roof lip.
  k.box(low, 0, base + bh * 0.09, 0, W + 0.012, bh * 0.18, D + 0.012, 0.03).box(ORANGE, 0, mid, 0, W, bh, D, 0.06).box(CREAM, 0, top - bh * 0.13, 0, W + 0.008, 0.09, D + 0.008, 0.01).box(low, 0, top + 0.03, 0, W + 0.06, 0.08, D + 0.06, 0.025);
  k.box(shadeOf(ORANGE, 0.85), -w * 0.06, top + 0.14, 0, W * 0.66, 0.16, D * 0.62, 0.05);
  for (const s of [front, back]) {
    const m = s === front ? 1 : -1, fan = m * W * 0.31;
    // Dark well for the fan, and the rings and spokes of a wire guard over it.
    s.box(low, fan, fy, 0.012, R * 2.35, R * 2.35, 0.05, 0.03).disc(SOOT, fan, fy, 0.036, R, 0.02, 26);
    const [gx, gy, gz] = s.p(fan, fy, 0.085);
    for (const q of [0.36, 0.68, 1.0]) k.at(new THREE.TorusGeometry(R * q, 0.011, 5, 24), STEEL, gx, gy, gz);
    for (let i = 0; i < 4; i++) s.box(STEEL, fan, fy, 0.085, R * 2.04, 0.018, 0.012, 0, (i * Math.PI) / 4);
    // Two engine doors with louvres.
    for (const [i, u] of [-0.02, -0.3].entries()) s.door(ORANGE, m * u * W, mid - bh * 0.05, W * 0.255, bh * 0.66, i ? 1 : -1).vent(shadeOf(ORANGE, 0.78), m * u * W, mid + bh * 0.1, 0.045, W * 0.17, bh * 0.22, 5);
    s.warn(m * -0.3 * W, mid - bh * 0.17, 0.036, 0.11).plate(m * -0.02 * W, mid - bh * 0.17, 0.038, 0.26, 0.15).rivets(STEEL, -W / 2 + 0.1, W / 2 - 0.1, top - bh * 0.055, 0.006, 9);
  }
  // Radiator end and control end.
  right.vent(WORN, 0, mid + bh * 0.02, 0.0, D * 0.72, bh * 0.68, 11).rivets(STEEL, -D * 0.4, D * 0.4, top - bh * 0.055, 0.006, 6);
  left.panel(-D * 0.2, mid + bh * 0.02, -0.02).gauge(D * 0.12, mid + bh * 0.14, 0.02, 0.09, 0.8).gauge(D * 0.32, mid + bh * 0.14, 0.02, 0.09, -0.6).door(shadeOf(ORANGE, 0.9), D * 0.22, mid - bh * 0.19, D * 0.4, bh * 0.36);
  for (const [i, c] of [0xa82418, 0x24282c, 0x3a5a9a].entries()) left.disc(CHROME, D * 0.1 + i * 0.13, base + 0.07, 0.03, 0.045, 0.08, 10).pipe({ ...RUBBER, color: shade(c, 0.6) }, [[D * 0.1 + i * 0.13, base + 0.07, 0.06], [D * 0.1 + i * 0.14, 0.14, 0.12], [D * 0.12 + i * 0.16, 0.03, 0.06], [D * 0.2 + i * 0.16, 0.03, -0.12]], 0.03);
  // Exhausts: lagged up to the elbow, hot at the root, rain flap on the end.
  for (const x of [-0.24, -0.06]) {
    k.cyl(DARK, x * w, top + 0.24, -d * 0.12, 0.16, 0.06, { seg: 16 }).cyl(EMBER, x * w, top + 0.275, -d * 0.12, 0.125, 0.02, { seg: 14 }).cyl({ color: 0xa8a294, surf: 'cloth' }, x * w, top + 0.4, -d * 0.12, 0.115, 0.24, { seg: 14 });
    for (const y of [0.32, 0.48]) k.cyl(STEEL, x * w, top + y, -d * 0.12, 0.125, 0.03, { seg: 14 });
    k.pipe({ color: 0x5a4a42, surf: 'metal', rough: 0.6 }, [[x * w, top + 0.5, -d * 0.12], [x * w, top + 0.62, -d * 0.14], [x * w, top + 0.72, -d * 0.26]], 0.09).box(SOOT, x * w, top + 0.735, -d * 0.275, 0.13, 0.13, 0.02, 0, [-0.7, 0, 0]);
  }
  // Air filter, lifting eyes and a beacon.
  k.cyl(DARK, w * 0.14, top + 0.34, d * 0.06, 0.19, 0.26, { seg: 20 }).cyl(CREAM, w * 0.14, top + 0.32, d * 0.06, 0.196, 0.09, { seg: 20 }).cyl(DARK, w * 0.14, top + 0.49, d * 0.06, 0.23, 0.05, { seg: 20 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.at(new THREE.TorusGeometry(0.06, 0.018, 6, 12), STEEL, x * (W / 2 - 0.12), top + 0.11, z * (D / 2 - 0.12));
  k.cyl(DARK, w * 0.4, top + 0.1, 0, 0.09, 0.06, { seg: 12 }).cyl(RED, w * 0.4, top + 0.19, 0, 0.065, 0.13, { seg: 12 }).cyl(STEEL, w * 0.4, top + 0.265, 0, 0.075, 0.025, { seg: 12 });
};

/** Smelter: banded brick body, a barred glowing mouth over an ash tray on both sides, riveted hood and flue. */
const furnace: Build = (k, { w: L, h, d: W }) => {
  const body = h * 0.62, y0 = 0.3, sd = sides(k, L - 0.2, W - 0.2);
  k.box(DARK, 0, 0.15, 0, L, 0.3, W, 0.04).box(BRICK, 0, y0 + body / 2, 0, L - 0.2, body, W - 0.2, 0.05);
  // Courses: joints all round, bricks set a little proud here and there.
  const n = 8;
  for (let i = 1; i < n; i++) k.box(SEAM, 0, y0 + (body * i) / n, 0, L - 0.192, 0.018, W - 0.192, 0);
  sd.forEach((s, q) => {
    const len = q % 2 ? W - 0.2 : L - 0.2;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const t = ((i * 7 + j * 11 + q * 5) % 13) / 13, u = (t - 0.5) * (len - 0.7), v = y0 + (body * (i + 0.5)) / n;
      if (q % 2 === 0 && Math.abs(u) < L * 0.26) continue;
      s.box(shadeOf(BRICK, 0.7 + ((i * 5 + j * 3 + q) % 7) * 0.05), u, v, 0.004, 0.36, body / n - 0.03, 0.03, 0.006);
    }
  });
  // Iron: corner angles and two bands with bolts.
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(WORN, x * (L / 2 - 0.13), y0 + body / 2, z * (W / 2 - 0.13), 0.15, body + 0.02, 0.15, 0.015);
  for (const v of [0.13, 0.9]) {
    k.box(WORN, 0, y0 + body * v, 0, L - 0.15, 0.11, W - 0.15, 0.012);
    sd.forEach((s, q) => s.rivets(STEEL, -(q % 2 ? W : L) / 2 + 0.3, (q % 2 ? W : L) / 2 - 0.3, y0 + body * v, 0.035, q % 2 ? 5 : 8));
  }
  for (const q of [0, 2]) {
    const s = sd[q], m = q ? -1 : 1, mw = L * 0.4, mv = y0 + body * 0.52, mh = body * 0.52;
    // Mouth: soot, fire bed, bars and a raised shutter on chains.
    s.box(DARK, 0, mv, 0.02, mw + 0.2, mh + 0.2, 0.1, 0.03).box(SOOT, 0, mv, 0.062, mw, mh, 0.03, 0.01);
    // Fire: a white-hot bed with overlapping tongues, the cooler ones behind and taller.
    s.box(HEAT, 0, mv - mh * 0.38, 0.079, mw * 0.94, mh * 0.16, 0.012, 0);
    for (let i = 0; i < 9; i++) {
      const u = ((i + 0.5) / 9 - 0.5) * mw * 0.84, t = mh * (0.42 + 0.34 * (((i * 5 + q) % 9) / 9)), lean = (((i * 4 + q) % 5) - 2) * 0.07;
      s.tongue(EMBER, u, mv - mh * 0.46, 0.074, mw * 0.17, t, lean).tongue(HEAT, u + mw * 0.03, mv - mh * 0.44, 0.08, mw * 0.12, t * 0.62, -lean);
    }
    for (let i = 0; i < 7; i++) s.box(DARK, (i / 6 - 0.5) * mw * 0.9, mv - mh * 0.02, 0.1, 0.035, mh * 0.96, 0.035, 0.008);
    s.box(DARK, 0, mv - mh * 0.12, 0.112, mw * 0.98, 0.04, 0.03, 0.006).box(WORN, 0, mv + mh * 0.56, 0.1, mw * 1.02, mh * 0.26, 0.05, 0.015).rivets(STEEL, -mw * 0.44, mw * 0.44, mv + mh * 0.56, 0.13, 7);
    // Ash tray with embers.
    s.box(DARK, 0, y0 + 0.02, 0.06, mw * 1.05, 0.05, 0.22, 0.01).box(SOOT, 0, y0 + 0.055, 0.05, mw * 0.95, 0.04, 0.16, 0.02).hazard(0, 0.16, 0.112, L - 0.5, 0.1);
    for (let i = 0; i < 6; i++) s.box(i % 2 ? EMBER : HEAT, ((i * 0.37) % 1 - 0.5) * mw * 0.86, y0 + 0.08, 0.05 + ((i * 0.61) % 1) * 0.06, 0.07, 0.035, 0.05, 0.01, i);
    s.gauge(m * L * 0.36, y0 + body * 0.68, 0.04, 0.11, 0.9 * m).warn(-m * L * 0.36, y0 + body * 0.62, 0.03, 0.15).pipe(COPPER, [[m * L * 0.36, y0 + body * 0.6, 0.04], [m * L * 0.36, y0 + body * 0.32, 0.05], [m * L * 0.36, 0.2, 0.06]], 0.035);
  }
  // Hood: four sloping plates, ribs, collar and flue.
  const hy = y0 + body, hh = h - hy;
  k.box(DARK, 0, hy + 0.04, 0, L + 0.04, 0.1, W + 0.04, 0.02);
  k.at(new THREE.CylinderGeometry(W * 0.27, W * 0.68, hh, 4, 1).toNonIndexed().rotateY(Math.PI / 4).scale((L / W) * 0.94, 1, 0.98), { color: 0x5c6268, surf: 'metal', rough: 0.55 }, 0, hy + 0.08 + hh / 2, 0);
  k.cyl(DARK, 0, h + 0.1, 0, W * 0.21, 0.1, { seg: 20 }).cyl(WORN, 0, h + 0.75, 0, W * 0.16, 1.3, { seg: 20 });
  for (const y of [0.4, 0.95, 1.36]) k.cyl(DARK, 0, h + y, 0, W * 0.175, 0.05, { seg: 20 });
};

/** Heights in a press: bed, underside of the head, the platen when open, and the space between die and billet. */
const pressLines = (h: number): { bed: number; head: number; open: number; billet: number } => {
  const bed = h * 0.3, head = h * 0.76;
  return { bed, head, open: bed + (head - bed) * 0.74, billet: bed + 0.305 };
};
export function pressGap({ h }: ModelBox): { gap: number; top: number } {
  const { open, billet } = pressLines(h);
  return { gap: open - 0.25 - billet, top: billet };
}
/** What moves in a press, drawn open: platen on its guides, top die and a rod long enough to stay in the head. */
export const pressRam: Build = (k, { w, h, d }) => {
  const { head, open } = pressLines(h), { gap } = pressGap({ w, h, d, color: 0 });
  k.cyl(CHROME, 0, (open + head + gap) / 2 + 0.05, 0, 0.17, head + gap + 0.1 - open, { seg: 20 });
  k.box(shadeOf(ORANGE, 0.9), 0, open, 0, w - 0.2, 0.2, d - 0.24, 0.03).box(DARK, 0, open - 0.17, 0, w * 0.44, 0.16, d * 0.44, 0.02);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(STEEL, x * (w / 2 - 0.22), open, z * (d / 2 - 0.24), 0.125, 0.28, { seg: 16 });
};
/** Hydraulic press: a hot billet between dies, chrome columns, ram cylinder with hoses, foot pedal and pedestal. */
const press: Build = (k, { w, h, d }) => {
  const [front, right, back, left] = sides(k, w, d), { bed, head } = pressLines(h), low = shadeOf(GREEN, 0.66);
  k.box(DARK, 0, 0.07, 0, w, 0.14, d, 0.02).box(low, 0, bed * 0.32, 0, w - 0.06, bed * 0.4, d - 0.06, 0.03).box(GREEN, 0, bed * 0.66, 0, w - 0.08, bed * 0.6, d - 0.08, 0.04).box(WORN, 0, bed + 0.02, 0, w, 0.09, d, 0.015);
  k.box(GREEN, 0, head + h * 0.1, 0, w - 0.02, h * 0.2, d - 0.1, 0.06).box(CREAM, 0, head + h * 0.15, 0, w - 0.01, 0.08, d - 0.09, 0.01);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const cx = x * (w / 2 - 0.22), cz = z * (d / 2 - 0.24);
    k.cyl(CHROME, cx, (bed + head) / 2, cz, 0.085, head - bed, { seg: 18 });
    for (const y of [bed + 0.11, head - 0.04]) k.cyl(DARK, cx, y, cz, 0.14, 0.12, { seg: 16 });
    k.cyl(STEEL, cx, head + h * 0.215, cz, 0.12, 0.08, { seg: 6 });
  }
  // Ram cylinder on the head. The ram itself moves, so it is drawn apart.
  k.cyl(DARK, 0, h * 1.0, 0, 0.3, h * 0.12, { seg: 22 }).cyl(STEEL, 0, h * 1.07, 0, 0.24, 0.06, { seg: 22 });
  // Bottom die, billet and scale.
  k.box(DARK, 0, bed + 0.12, 0, w * 0.5, 0.13, d * 0.5, 0.02).box(HEAT, 0, bed + 0.24, 0, w * 0.26, 0.13, d * 0.24, 0.03).box(EMBER, 0, bed + 0.192, 0, w * 0.34, 0.02, d * 0.32, 0);
  for (const s of [front, right, back, left]) s.hazard(0, bed + 0.02, 0.004, (s === front || s === back ? w : d) - 0.1, 0.085).box(SEAM, 0, bed * 0.5, -0.036, (s === front || s === back ? w : d) * 0.86, 0.014, 0.012, 0);
  front.panel(w * 0.2, bed * 0.55 + 0.08, -0.06).plate(-w * 0.24, bed * 0.72, -0.03).door(GREEN, -w * 0.24, bed * 0.36, w * 0.36, bed * 0.36);
  back.vent(shadeOf(GREEN, 0.8), -w * 0.2, bed * 0.55, -0.03, w * 0.4, bed * 0.5, 6).door(GREEN, w * 0.24, bed * 0.55, w * 0.34, bed * 0.62);
  for (const s of [front, back]) s.warn(-w * 0.34, head + h * 0.075, -0.045, 0.13).plate(w * 0.26, head + h * 0.07, -0.045, 0.44, 0.16).rivets(STEEL, -w * 0.44, w * 0.44, head + 0.03, -0.045, 8);
  for (const s of [left, right]) s.vent(shadeOf(GREEN, 0.8), 0, bed * 0.55, -0.03, d * 0.5, bed * 0.4, 5).gauge(0, head + h * 0.08, -0.005, 0.12, s === left ? 0.6 : -0.9);
  // Hoses from the ram down the back corner to the pump.
  for (const [i, x] of [-0.12, 0.02].entries()) k.pipe(RUBBER, [[x, h * 1.04, -0.22], [x - 0.3, h * 1.1, -d * 0.36], [-w * 0.36 + i * 0.1, h * 0.95, -d * 0.47], [-w * 0.42 + i * 0.1, h * 0.6, -d * 0.5], [-w * 0.4 + i * 0.1, bed * 0.8, -d * 0.48]], 0.036).cyl(CHROME, x, h * 1.04, -0.24, 0.05, 0.1, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  k.cyl(DARK, w * 0.36, h * 0.985, 0, 0.07, 0.05, { seg: 12 }).cyl({ ...YELLOW, glow: 2, surf: 'skin', color: 0xffb030 }, w * 0.36, h * 1.02, 0, 0.055, 0.08, { seg: 12 });
};

export const MACHINES: Record<string, Build> = { tank, generator, furnace, press };
