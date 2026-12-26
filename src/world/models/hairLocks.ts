import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { evaluate, gradient, type Field } from '../sculpt/sdf';
import { ss, type Make } from './faceField';
import { weave, type Lock } from './hairWeave';

/** Hair in locks over a soft mass, both following one surface. All in the head's own frame, face toward -z. */
type V = THREE.Vector3;
const vec = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** Cuts that are built from locks. */
export type Cut = 'crop' | 'tousled' | 'parted' | 'swept' | 'bob' | 'bun' | 'curly';

/** How a lock grows from its root: which way it is combed at each point, and how long it is; its width and thickness (m). */
interface Growth {
  dir: (p: V, s: number, n: V) => V;
  len: number;
  wide: number;
  thick: number;
  /** Share of its width left at the tip, turn over its length (rad), height above the others (m). */
  tip?: number;
  roll?: number;
  up?: number;
  /** How far past the hairline it may reach onto bare skin (m). */
  past?: number;
  /** From where on (0 to 1) it hangs free of the skull. */
  free?: number;
}
interface Detail {
  /** Points along a lock and strips across it. */
  n: number;
  across: number;
  /** Share of the locks that are kept, and how much wider that makes them. */
  share: number;
  wider: number;
}
/** By mesh size, larger for people further off. */
const detail = (cell: number): Detail => (cell > 2 ? { n: 3, across: 2, share: 0.4, wider: 1.5 } : cell > 1.3 ? { n: 4, across: 2, share: 0.75, wider: 1.15 } : { n: 6, across: cell > 1.05 ? 2 : 3, share: 1, wider: 1 });

/** Where the hair turns about at the back of the crown. */
const CROWN = vec(0.012, 0.232, 0.052);
/** How far the mass under the locks stays below them, how far below the others a lock starts, and how far one usually reaches past the hairline (m). */
const SINK = 0.0045, ROOT = 0.005, PAST = 0.004;
/** 0 on the sides and the nape, 1 on top. */
const topness = (p: V): number => ss(0.165, 0.212, p.y);
/** Away from the crown, with a slight turn to it. */
const whorl = (p: V, up: V, turn: number): V => {
  const d = p.clone().sub(CROWN);
  d.addScaledVector(up, -d.dot(up)).normalize();
  return d.addScaledVector(up.clone().cross(d), turn);
};

interface Style {
  /** Roots, and how far inside the hairline they keep (m). */
  n: number;
  edge: number;
  /** Height of the hair above the skull (m) by place and distance inside the hairline. */
  high: (p: V, inside: number) => number;
  comb: (p: V, r: Rng) => Growth | null;
}
const PART = 0.03, MIDDLE = -0.014;
const groove = (x: number, at: number, z: number): number => 1 - 0.55 * Math.exp(-(((x - at) / 0.0055) ** 2)) * ss(0.045, 0.015, z);

const STYLES: Record<Exclude<Cut, 'bun' | 'curly'>, Style> = {
  // Clipped short, brushed forward on top.
  crop: {
    n: 190, edge: 0.01,
    high: (p, d) => (0.0055 + 0.0045 * topness(p)) * (0.4 + 0.6 * ss(0, 0.02, d)),
    comb: (p, r) => {
      const t = topness(p), lean = r.range(-0.4, 0.4);
      // Toward the sides the tufts sink into the clipped hair.
      return t < 0.1 ? null : { dir: (q, _s, up) => whorl(q, up, 0.25 + lean), len: r.range(0.024, 0.034), wide: 0.0125, thick: 0.0028, tip: 0.5, roll: r.range(-0.5, 0.5), up: r.range(0, 0.002) - 0.0052 * ss(0.75, 0.1, t) };
    },
  },
  // Out from the crown in a whorl, ending in an uneven fringe.
  tousled: {
    n: 150, edge: 0.005,
    high: (p, d) => Math.max(0.0055 + 0.0095 * topness(p) * ss(0, 0.02, d), p.z < 0 ? 0.0085 : 0),
    comb: (p, r) => {
      const t = topness(p), stray = r.range(-0.45, 0.45), front = ss(-0.01, -0.06, p.z) * t;
      // Beside the ear and at the temple it lies flat.
      if (t < 0.45 && p.z < -0.022 + 0.045 * ss(0.3, 0, t)) return null;
      return { dir: (q, _s, up) => whorl(q, up, 0.35 + stray).add(vec(0, -0.7 * (1 - t), 0.7 * (1 - t))), len: 0.036 + 0.028 * t + r.range(-0.005, 0.009) + front * 0.006, wide: 0.018 + 0.003 * t, thick: 0.005, tip: 0.25, roll: r.range(-0.5, 0.5), up: r.range(0, 0.004) * (0.4 + 0.6 * t), past: t > 0.7 ? 1 : PAST };
    },
  },
  // Combed over from a parting on one side.
  parted: {
    n: 190, edge: 0.003,
    high: (p, d) => {
      const t = topness(p), front = ss(0.01, -0.06, p.z) * ss(PART + 0.004, PART - 0.02, p.x);
      return (0.0055 + 0.0075 * t + 0.009 * t * front) * (0.3 + 0.7 * ss(0, 0.022, d)) * groove(p.x, PART, p.z);
    },
    comb: (p, r) => {
      const t = topness(p), over = p.x < PART, stray = r.range(-0.12, 0.12);
      return {
        dir: (q, _s, up) => {
          const side = ss(0.04, 0.072, Math.abs(q.x)), back = ss(0.015, 0.05, q.z);
          const d = over ? vec(-1 + side * 0.8, -side * 1.2, 0.42 + stray + side * 0.3) : vec(0.8 - side * 0.7, -0.5 - 0.6 * side, 0.6 + stray);
          return d.normalize().lerp(whorl(q, up, 0.25 + stray).add(vec(0, -0.25, 0)), back);
        },
        len: over ? 0.05 + 0.03 * t : 0.042, wide: 0.02 + 0.004 * t, thick: 0.0042, tip: 0.4, roll: r.range(-0.22, 0.22), up: r.range(0, 0.0022),
      };
    },
  },
  // Close at the sides, long on top and brushed up and back from the forehead.
  swept: {
    n: 200, edge: 0.002,
    high: (p, d) => {
      const t = topness(p), front = ss(0.03, -0.05, p.z) * (1 - 0.75 * ss(0.022, 0.056, Math.abs(p.x)));
      return (0.004 + (0.008 + 0.021 * front) * t) * (0.15 + 0.85 * ss(0, 0.012 + 0.012 * front, d) ** 0.8);
    },
    comb: (p, r) => {
      const t = topness(p), stray = r.range(-0.12, 0.12);
      return { dir: (q, _s, up) => vec(0.22 * t + stray + q.x * 1.5 * t, -0.45 * (1 - t), 1).lerp(whorl(q, up, 0.2 + stray).add(vec(0, -0.3, 0)), ss(0.03, 0.07, q.z)), len: 0.04 + 0.035 * t, wide: 0.0165 + 0.006 * t, thick: 0.0032 + 0.0018 * t, tip: 0.42, roll: r.range(-0.25, 0.25), up: r.range(0, 0.0015 + 0.001 * t) };
    },
  },
  // Straight down past the ears to the jaw, with a fringe.
  bob: {
    n: 230, edge: 0.002,
    // Out over the ears.
    high: (p, d) => Math.max((0.009 + 0.005 * topness(p)) * (0.45 + 0.55 * ss(0, 0.02, d)) * groove(p.x, MIDDLE, p.z), p.z < -0.03 ? 0.006 : 0) + 0.0135 * Math.exp(-(((p.z - 0.014) / 0.03) ** 2)) * ss(0.178, 0.138, p.y),
    comb: (p, r) => {
      const fringe = p.z < -0.034 && Math.abs(p.x - MIDDLE) < 0.047 && p.y > 0.19, side = p.x < MIDDLE ? -1 : 1, stray = r.range(-0.08, 0.08);
      if (fringe) return { dir: (q) => vec((q.x - MIDDLE) * 7 + 0.3 + stray, -0.4, -1), len: r.range(0.05, 0.062), wide: 0.019, thick: 0.0042, tip: 0.5, roll: r.range(-0.25, 0.25), up: r.range(0, 0.003), past: 1 };
      // Free of the skull they fall straight, and turn in under the jaw.
      const LOOSE = 0.128, len = Math.max(0.05, p.y - 0.048 + r.range(-0.005, 0.005) + Math.max(0, 0.07 - Math.hypot(p.x, Math.max(0, p.z) * 0.8)) * 1.15), hang = p.y > LOOSE ? Math.max(0.1, 1 - (LOOSE - 0.048) / len) : 0.12;
      return {
        dir: (q, s) => {
          if (s < hang) return vec(side * ss(0.074, 0.02, Math.abs(q.x)) * ss(0.075, 0.03, q.z) * 1.3, -1, 0.12 + stray + ss(0.01, 0.05, q.z) * 0.9 * ss(0.19, 0.225, q.y));
          const h = Math.hypot(q.x, q.z - 0.01) || 1, curl = 0.05 - 0.42 * ss(0.7, 1, s);
          return vec((q.x / h) * curl, -1, ((q.z - 0.01) / h) * curl + stray * 0.5);
        },
        len, free: hang, past: 1, wide: 0.021, thick: 0.005, tip: 0.55, roll: r.range(-0.2, 0.2), up: r.range(0, 0.005),
      };
    },
  },
};
/** Heights of the two cuts that are not combed: pulled back tight, and curls. */
const HIGH: Record<Cut, Style['high']> = {
  crop: STYLES.crop.high, tousled: STYLES.tousled.high, parted: STYLES.parted.high, swept: STYLES.swept.high, bob: STYLES.bob.high,
  bun: (_p, d) => 0.0025 + 0.0055 * ss(0, 0.03, d),
  curly: (_p, d) => 0.004 + 0.013 * ss(0, 0.036, d),
};
/** The most any cut stands off the skull, how high straps lie over the hair (more where it is loose), and the shortest a lock is cut (m). */
const TALLEST = 0.034, REST = 0.001, LOOSE_REST = 0.0075, SHORT = 0.018;

/** The skull without face or ears, so locks run smoothly past them, and the hair's height over it. */
class Scalp {
  private g = new Float64Array(3);
  readonly skull: Field;
  readonly off: V;
  constructor(make: Make, private line: Field, private high: Style['high']) {
    const s = make(0.03).ell('head', [0, 0.143, 0.0135], [0.0765, 0.088, 0.0935]).ell('head', [0, 0.112, -0.03], [0.061, 0.082, 0.06]).cone('head', [0, 0.082, 0.05], [0, -0.03, 0.038], 0.034, 0.034);
    this.skull = { solids: s.solids };
    this.off = vec(s.solids[0].cx, s.solids[0].cy - 0.143, s.solids[0].cz - 0.0135);
  }
  /** Moves a point onto the skull and returns the way out of it there. */
  settle(p: V): V {
    let n = vec(0, 1, 0);
    for (let i = 0; i < 2; i++) {
      const d = gradient(this.skull, p.x + this.off.x, p.y + this.off.y, p.z + this.off.z, 0.002, this.g);
      n = vec(this.g[0], this.g[1], this.g[2]);
      p.addScaledVector(n, -d);
    }
    return n;
  }
  /** How far inside the hairline a point on the skull lies (m). */
  inside(p: V): number {
    return -evaluate(this.line, p.x + this.off.x, p.y + this.off.y, p.z + this.off.z);
  }
  height(p: V): number {
    return this.high(p, this.inside(p));
  }
  /** Roots spread evenly over the scalp, at least `edge` inside the hairline, lowest first so that upper locks lie over them. */
  roots(n: number, edge: number, r: Rng): { p: V; up: V }[] {
    const list: { p: V; up: V }[] = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 1.45, a = i * 2.39996 + r.range(-0.1, 0.1), q = Math.sqrt(Math.max(0, 1 - y * y));
      const p = vec(Math.cos(a) * q * 0.077, 0.143 + y * 0.088, 0.0135 + Math.sin(a) * q * 0.094), up = this.settle(p);
      if (this.inside(p) > edge) list.push({ p, up });
    }
    return list.sort((a, b) => a.p.y - b.p.y);
  }
  /** Follows the comb from a root: up from under the other locks, along the surface of the hair, and in a little at the tip. */
  grow(root: V, g: Growth, n: number, tone: number): Lock | null {
    const p = root.clone(), pts: V[] = [], out: V[] = [], step = g.len / n, way = vec(0, 0, 0);
    let up = this.settle(p), h = 0;
    for (let i = 0; i <= n; i++) {
      const s = i / n, loose = g.free !== undefined && s > g.free;
      if (!loose) {
        up = this.settle(p);
        h = this.height(p) + (g.up ?? 0);
      }
      // One that would lie on the ear or the cheek is cut shorter, or left out if little of it remains.
      if (!loose && i && this.inside(p) < -(g.past ?? PAST)) return g.len < SHORT ? null : this.grow(root, { ...g, len: g.len * 0.8 }, n, tone);
      pts.push(p.clone().addScaledVector(up, Math.max(0.0015, h - ROOT * ss(0.35, 0, s) - (g.free === undefined ? 0.0025 * ss(0.7, 1, s) : 0))));
      out.push(up.clone());
      const d = g.dir(p, s, up);
      if (!loose) d.addScaledVector(up, -d.dot(up));
      way.lerp(d.normalize(), i ? 0.8 : 1).normalize();
      p.addScaledVector(way, step);
    }
    return { pts, out, wide: g.wide, thick: g.thick, tip: g.tip ?? 0.35, tone, roll: g.roll ?? 0, under: g.free !== undefined || p.z < -0.075 };
  }
}

/** Pulled back tight from the hairline into a wound knot. */
function bun(k: Scalp, d: Detail, r: Rng): Lock[] {
  const knot = vec(0, 0.2, 0.108), list: Lock[] = [];
  for (const { p } of k.roots(230, 0.002, r)) {
    const near = k.inside(p) < 0.018, far = p.distanceTo(knot);
    // Rooted along the hairline, plus some between to fill the crown.
    if (far < 0.05 || (!near && !r.chance(0.3))) continue;
    const lock = k.grow(p, { dir: (q) => knot.clone().sub(q), len: far * 1.12, wide: 0.0145, thick: 0.003, tip: 0.6, roll: r.range(-0.2, 0.2), up: r.range(0, 0.0015) }, d.n + 2, r.range(0.86, 1.14));
    if (lock) list.push(lock);
  }
  // The knot: locks wound round each other from its foot to its middle.
  const axis = vec(0, 0.32, 0.95).normalize(), u = vec(1, 0, 0), v = axis.clone().cross(u);
  const wind = (from: number, turns: number, r0: number, r1: number, h0: number, h1: number, wide: number, tone: number): Lock => {
    const n = Math.max(6, d.n * 3), pts: V[] = [], out: V[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, a = from + s * turns * Math.PI * 2, rad = r0 + (r1 - r0) * s, way = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      pts.push(knot.clone().addScaledVector(way, rad).addScaledVector(axis, h0 + (h1 - h0) * s));
      out.push(way.addScaledVector(axis, 0.35 + 1.4 * s).normalize());
    }
    return { pts, out, wide, thick: wide * 0.4, tip: 0.5, tone, roll: 0, under: true };
  };
  // Its middle is closed by a short lock across it.
  list.push({ pts: [-1, -0.4, 0.3, 1].map((s) => knot.clone().addScaledVector(axis, 0.0215 + 0.003 * (1 - s * s)).addScaledVector(u, s * 0.013)), out: [axis, axis, axis, axis], wide: 0.022, thick: 0.004, tip: 0.8, tone: 0.8, roll: 0, under: false });
  for (let i = 0; i < 3; i++) list.push(wind(i * 2.09, 1.35, 0.03, 0.024, -0.008, 0.012, 0.024, 0.9 + i * 0.1), wind(i * 2.09 + 1, 1.2, 0.02, 0.003, 0.014, 0.022, 0.019, 1.08 - i * 0.08));
  return list;
}

/** Short springs all over the head, smaller toward the hairline. */
function curls(k: Scalp, d: Detail, r: Rng): Lock[] {
  return k.roots(180, 0.003, r).map(({ p, up }) => {
    const full = ss(0.003, 0.034, k.inside(p)), side = up.clone().cross(vec(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1))).normalize(), over = up.clone().cross(side), n = d.n + 2, from = r.range(0, 6.28), hand = r.chance(0.5) ? 1 : -1;
    const foot = Math.max(0.001, k.height(p) - 0.007), tall = 0.007 + 0.009 * full * r.range(0.8, 1.2), wide = 0.0045 + 0.0045 * full, turns = 0.9 + 0.45 * full, pts: V[] = [], out: V[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, a = from + hand * s * turns * Math.PI * 2, way = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
      pts.push(p.clone().addScaledVector(up, foot + tall * s ** 0.8).addScaledVector(way, wide * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, s * 0.8 + 0.2)))));
      out.push(way.addScaledVector(up, 0.4).normalize());
    }
    return { pts, out, wide: 0.0095 + 0.0035 * full, thick: 0.0048 + 0.0012 * full, tip: 0.4, tone: r.range(0.82, 1.2), roll: 0, under: true };
  });
}

/** The locks of a head of hair. line is where hair grows; cell the mesh size. */
export function hairLocks(cut: Cut, make: Make, line: Field, cell: number, seed: number): THREE.BufferGeometry {
  const k = new Scalp(make, line, HIGH[cut]), d = detail(cell), r = new Rng(seed);
  let locks: Lock[] = [];
  if (cut === 'bun') locks = bun(k, d, r);
  else if (cut === 'curly') locks = curls(k, d, r);
  else for (const { p } of k.roots(STYLES[cut].n, STYLES[cut].edge, r)) {
    const g = STYLES[cut].comb(p, r), lock = g && k.grow(p, g, d.n, r.range(0.84, 1.16));
    if (lock) locks.push(lock);
  }
  if (d.share < 1) locks = locks.filter((_, i) => (i * d.share) % 1 < d.share);
  return weave(locks, d.across, d.wider);
}

/** How the mass under the locks hugs the head: at most this far off it, and how much less at a point of the figure. */
export function hairMass(cut: Cut, make: Make, line: Field): { offset: number; less: (x: number, y: number, z: number) => number } {
  const k = new Scalp(make, line, HIGH[cut]);
  return { offset: TALLEST, less: shy(k, SINK) };
}
/** What straps lie on: the tops of the locks, and the bare forehead beside them, but not the ears. */
export function hairRest(cut: Cut, make: Make, line: Field): Field {
  const k = new Scalp(make, line, HIGH[cut]);
  return { solids: make(0).ell('head', [0, 0.16, 0.01], [0.15, 0.13, 0.17]).solids, over: { field: k.skull, offset: TALLEST, less: shy(k, cut === 'bob' ? -LOOSE_REST : -REST), edge: 0.006 } };
}
/** How far short of the tallest hair the hair at a point of the figure stays, less `sink`. */
function shy(k: Scalp, sink: number): (x: number, y: number, z: number) => number {
  const p = vec(0, 0, 0);
  return (x, y, z) => {
    p.set(x, y, z).sub(k.off);
    k.settle(p);
    return TALLEST - Math.max(0.0025, k.height(p) - sink);
  };
}
