import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng, valueNoise } from '../../core/rng';
import { shade } from './shapes';
import type { Finish } from '../meshBuilder';
import { Kit, facetLathe } from './kit';

type V = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z);
const { lerp, smoothstep } = THREE.MathUtils;
const OLD = new THREE.Color(0x3d271d), FRESH = new THREE.Color(0x85492a), STEEL: Finish = { color: 0x565b60, surf: 'metal', rough: 0.62, metal: 0.5 }, IRON: Finish = { color: 0x5e3a29, surf: 'metal', rough: 0.86, metal: 0.25 };
const paint = (color: number): Finish => ({ color, surf: 'metal', rough: 0.68, metal: 0.25 });
/** Pieces along or around something, fewer on simple devices. */
const cuts = (n: number): number => Math.max(4, Math.round(n * (0.4 + 0.6 * active.q.round)));

/** Rust, dark where it is old and orange where it is fresh. */
const rusty = (u: number, v: number, out: THREE.Color): THREE.Color => out.lerpColors(OLD, FRESH, smoothstep(valueNoise(u * 6 + 3, v * 6, 71), 0.25, 0.8));
/** A flat disc with a raised rim at the end of a drum or pipe: its middle, which way it faces along x, and its radius. */
function lid(k: Kit, f: Finish, x: number, y: number, way: 1 | -1, r: number, squash: number): void {
  k.at(facetLathe([[r, 0], [r * 0.93, 0], [r * 0.89, -0.016], [0, -0.016]], cuts(18)).rotateZ(-way * Math.PI / 2).scale(1, squash, 1), f, x, y, 0);
}

/**
 * A skin over a grid of nu by nv pieces. at gives each point, rust how far the paint there has gone (0 to 1). It is seen from the side
 * its normal points to (d/dv x d/du); with thick it has an inside too, which meets the outside at the border.
 */
function skin(k: Kit, f: Finish, nu: number, nv: number, at: (u: number, v: number, out: V) => V, rust: (u: number, v: number) => number, thick = 0): void {
  const e = 1e-3, p = v3(), a = v3(), b = v3(), du = v3(), dv = v3(), n = v3(), c = new THREE.Color(), old = new THREE.Color(), base = new THREE.Color(f.color), out: number[] = [], inside: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, rim = i === 0 || j === 0 || i === nu || j === nv;
      du.subVectors(at(Math.min(1, u + e), v, a), at(Math.max(0, u - e), v, b));
      dv.subVectors(at(u, Math.min(1, v + e), a), at(u, Math.max(0, v - e), b));
      n.crossVectors(dv, du).normalize();
      at(u, v, p);
      out.push(k.vertex(p, n, c.copy(base).lerp(rusty(u, v, old), rust(u, v)), f));
      if (thick) inside.push(k.vertex(p.addScaledVector(n, rim ? 0 : -thick), n.clone().negate(), c.multiplyScalar(0.55), f));
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const q = j * (nu + 1) + i, r = q + 1, s = q + nu + 1, t = s + 1;
      k.tri(out[q], out[s], out[r]);
      k.tri(out[r], out[s], out[t]);
      if (!thick) continue;
      k.tri(inside[q], inside[r], inside[s]);
      k.tri(inside[r], inside[t], inside[s]);
    }
}
/** Rust eats in from the edges, in patches. */
const eaten = (edge: number, reach: number, u: number, v: number, seed: number): number => 1 - smoothstep(edge + (valueNoise(u * 7, v * 7, seed) - 0.5) * reach, 0, reach);

/** A plate torn off something: one clean edge with its strip of bolts, the others ragged, the far end curled up. */
function plate(k: Kit, color: number, w: number, d: number, curl: number, seed: number): void {
  const f = paint(color), N = (x: number, y: number, s: number): number => valueNoise(x, y, seed + s) - 0.5;
  const at = (u: number, v: number, out: V): V => {
    const c = smoothstep(u, 0.45, 1) ** 2, side = Math.abs(v - 0.5) * 2, torn = smoothstep(u, 0.15, 0.5);
    const x = (u - 0.5) * w - c * curl * 0.45 + N(v * 6, 1, 1) * 0.3 * w * smoothstep(u, 0.8, 1) * (0.6 + side * 0.6), z = (v - 0.5) * d * (1 - 0.25 * torn * side * (0.4 + N(u * 5, v > 0.5 ? 3 : 9, 2) * 1.6));
    return out.set(x, 0.012 + c * curl * (0.75 + 0.5 * v) + (N(u * 3, v * 2.6, 3) + 0.4) * 0.06 * (0.3 + torn) + (0.5 + (v - 0.5) * (u - 0.3)) * 0.05, z);
  };
  skin(k, f, cuts(10), cuts(8), at, (u, v) => Math.max(eaten(Math.min(1 - u, v, 1 - v), 0.3, u, v, seed), smoothstep(N(u * 4, v * 4, 6), 0.16, 0.3) * 0.9), 0.007);
  const x = -w * 0.44, y = at(0.06, 0.5, v3()).y;
  k.box({ ...STEEL, color: shade(color, 0.6) }, x, y + 0.012, 0, 0.06, 0.02, d * 0.96, 0.004);
  if (active.q.bevel < 0.05) for (let i = 0; i < 6; i++) k.cyl(STEEL, x, y + 0.028, d * 0.84 * (i / 5 - 0.5), 0.013, 0.014, { seg: 6, bevel: 0 });
}

/** A girder, bent where it gave way, with a torn end. */
function girder(k: Kit, seed: number): void {
  const w = 0.17, h = 0.19, t = 0.024, s = 0.022, a = w / 2, b = h / 2, L = 1.5, pts = v3(), n = v3(), dir = v3(), side = v3(), up = v3(), steps = cuts(9), c = new THREE.Color(), worn = new THREE.Color(), base = new THREE.Color(0x8f6238), r = new Rng(seed);
  // Its outline, across and up, counter-clockwise seen from behind.
  const I: [number, number][] = [[-a, -b], [a, -b], [a, t - b], [s / 2, t - b], [s / 2, b - t], [a, b - t], [a, b], [-a, b], [-a, b - t], [-s / 2, b - t], [-s / 2, t - b], [-a, t - b]];
  const line = (u: number, out: V): V => {
    const k = smoothstep(u, 0.5, 0.85);
    return out.set((u - 0.5) * L - 0.12 * k * u, b + 0.26 * k * (u - 0.45), 0.42 * k * (u - 0.5));
  };
  const jag = I.map(() => r.range(-0.09, 0.07)), ring: V[][] = [], turned: [V, V][] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    dir.subVectors(line(Math.min(1, u + 0.01), up), line(Math.max(0, u - 0.01), side)).normalize();
    side.crossVectors(dir, up.set(0, 1, 0)).normalize();
    up.crossVectors(side, dir);
    // The flanges twist as they give.
    const tw = 0.5 * smoothstep(u, 0.45, 0.9), cs = Math.cos(tw), sn = Math.sin(tw), S = side.clone().multiplyScalar(cs).addScaledVector(up, sn), U = up.clone().multiplyScalar(cs).addScaledVector(side, -sn);
    turned.push([S, U]);
    ring.push(I.map(([x, y], j) => line(u, v3()).addScaledVector(S, x).addScaledVector(U, y).addScaledVector(dir, i === steps ? jag[j] : 0)));
  }
  I.forEach(([x0, y0], j) => {
    const m = (j + 1) % I.length, [x1, y1] = I[m], ids: number[][] = [];
    ring.forEach((q, i) => {
      const [S, U] = turned[i], old = Math.min(1, 0.25 + valueNoise(i * 0.7, j, seed) * 0.7 + (i === steps ? 0.5 : 0));
      n.set(0, 0, 0).addScaledVector(S, y1 - y0).addScaledVector(U, x0 - x1).normalize();
      ids.push([j, m].map((e) => k.vertex(pts.copy(q[e]), n, c.copy(base).lerp(rusty(i * 0.17, j * 0.21, worn), old), IRON)));
    });
    for (let i = 0; i < steps; i++) {
      k.tri(ids[i][0], ids[i + 1][0], ids[i][1]);
      k.tri(ids[i][1], ids[i + 1][0], ids[i + 1][1]);
    }
  });
  // The sawn end: both flanges and the web between them.
  const [S, U] = turned[0], o = ring[0], face = n.crossVectors(S, U).negate(), id = (j: number): number => k.vertex(o[j], face, c.copy(base).multiplyScalar(0.7), IRON);
  for (const [p, q, r2, s2] of [[0, 1, 2, 11], [10, 3, 4, 9], [8, 5, 6, 7]]) {
    const [A, B, C, D] = [p, q, r2, s2].map(id);
    k.tri(A, C, B);
    k.tri(A, D, C);
  }
}

/** A fuel drum on its side, stove in. */
function drum(k: Kit, color: number, seed: number): void {
  const R = 0.29, L = 0.88, squash = 0.8, f = paint(color), at = (u: number, a: number, r: number, out: V): V => out.set((u - 0.5) * L, 0, 0).add(DRUM.set(0, Math.cos(a) * r * squash + R * squash - 0.02, Math.sin(a) * r));
  const radius = (u: number, a: number): number => {
    const hoop = [0.02, 0.34, 0.66, 0.98].reduce((s, h) => s + Math.exp(-(((u - h) / 0.022) ** 2)), 0), hit = Math.exp(-(((u - 0.52) / 0.2) ** 2) - (((a - 1.1) / 0.55) ** 2));
    // True again at the ends, where the lids are.
    return R + smoothstep(Math.min(u, 1 - u), 0, 0.05) * (hoop * 0.012 - hit * 0.13 + (valueNoise(u * 5, a * 1.6, seed) - 0.5) * 0.02);
  };
  skin(k, f, cuts(22), cuts(18), (u, v, out) => at(u, v * Math.PI * 2, radius(u, v * Math.PI * 2 - (v === 1 ? Math.PI * 2 : 0)), out), (u, v) => Math.max(eaten(Math.min(u, 1 - u), 0.22, u * 3, v * 5, seed), eaten(Math.abs(v - 0.5), 0.3, u * 2, v * 2, seed + 3) * 0.9));
  for (const way of [1, -1] as const) lid(k, { ...f, color: way > 0 ? 0x5b3a2b : shade(color, 0.75) }, way * L * 0.5, R * squash - 0.02, way, R + 0.001, squash);
  k.cyl(STEEL, -L / 2 + 0.006, R * squash + 0.1, 0.09, 0.034, 0.03, { rot: [0, 0, Math.PI / 2], seg: 8 });
}
const DRUM = v3();

/** A length of cable thrown down in loops. */
function cable(k: Kit, seed: number): void {
  const r = new Rng(seed), n = cuts(66), line: V[] = [], turns = 3.3, w = r.range(0, 6);
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * turns * Math.PI * 2 + w, rad = 0.33 + 0.055 * Math.sin(t * 9 + w) + 0.03 * Math.sin(a * 0.5);
    line.push(v3(Math.cos(a) * rad * 1.12, 0.03 + 0.075 * t * Math.abs(Math.sin(a * 0.73)), Math.sin(a) * rad));
  }
  const end = line[n], out = end.clone().sub(line[n - 1]).setY(0).normalize();
  for (let i = 1; i <= 6; i++) line.push(end.clone().addScaledVector(out, i * 0.11).add(v3(0, 0, Math.sin(i * 1.1) * 0.05)).setY(lerp(end.y, 0.028, Math.min(1, i / 2))));
  k.tube(line, line.map(() => 0.027), 6, { color: 0x24262a, surf: 'leather', rough: 0.7 }, { cap: true }).ball({ color: 0x24262a, surf: 'leather', rough: 0.7 }, line[0].x, line[0].y, line[0].z, 0.028);
  k.cyl({ color: 0xb8762e, surf: 'metal', rough: 0.6 }, line[n + 6].x, 0.036, line[n + 6].z, 0.036, 0.09, { rot: [Math.PI / 2, Math.atan2(out.x, out.z), 0], seg: 8 });
}

/** A broken length of pipe: an elbow, a flange with its bolts, and a jagged hollow end. */
function pipework(k: Kit, seed: number): void {
  const R = 0.075, curve = new THREE.CatmullRomCurve3([v3(-0.52, 0.09, 0.16), v3(-0.5, 0.085, -0.02), v3(-0.34, 0.08, -0.12), v3(0.1, 0.075, -0.1), v3(0.6, 0.075, -0.02)], false, 'centripetal'), d = v3(), s = v3(), up = v3();
  const at = (u: number, v: number, out: V): V => {
    curve.getPoint(u, out);
    curve.getTangent(u, d);
    s.crossVectors(d, up.set(0, 1, 0)).normalize();
    up.crossVectors(s, d);
    const a = v * Math.PI * 2, jag = u > 0.999 ? 0.09 * (valueNoise((v % 1) * 9, 2, seed) - 0.6) : 0;
    return out.addScaledVector(s, Math.cos(a) * R).addScaledVector(up, Math.sin(a) * R).addScaledVector(d, jag);
  };
  skin(k, { ...STEEL, color: 0x6a7076 }, cuts(16), cuts(12), at, (u, v) => Math.max(eaten(1 - u, 0.35, u * 4, v * 3, seed), 0.75 * smoothstep(valueNoise(u * 9, v * 4, seed + 5), 0.45, 0.7)), 0.009);
  k.cyl(IRON, -0.523, 0.09, 0.17, R * 1.75, 0.035, { rot: [Math.PI / 2, 0.06, 0], seg: 18, bevel: 0.006 }).cyl({ color: 0x0c0d0e, surf: 'metal' }, -0.524, 0.09, 0.184, R * 0.85, 0.012, { rot: [Math.PI / 2, 0.06, 0], seg: 14, bevel: 0 });
  for (let i = 0; i < 6; i++) k.cyl(STEEL, -0.523 + Math.cos((i / 6) * Math.PI * 2) * R * 1.4, 0.09 + Math.sin((i / 6) * Math.PI * 2) * R * 1.4, 0.19, 0.014, 0.02, { rot: [Math.PI / 2, 0, 0], seg: 6, bevel: 0 });
}

/** A drive wheel off one of the diggers, one side sunk in. */
function sprocket(k: Kit, seed: number): void {
  const teeth = 14, R = 0.31, T = 0.075, tilt = new THREE.Matrix4().makeRotationZ(0.2).setPosition(0, 0.075, 0), r = new Rng(seed);
  k.within(tilt, () => {
    k.at(facetLathe([[0.07, -T / 2], [R, -T / 2], [R, T / 2], [R * 0.82, T / 2], [R * 0.76, T * 0.18], [R * 0.44, T * 0.18], [R * 0.38, T * 0.8], [0.075, T * 0.8], [0.07, -T / 2]], cuts(28)), IRON, 0, 0, 0);
    for (let i = 0; i < teeth; i++) if (r.next() > 0.12) k.at(new THREE.BoxGeometry(0.075, T * 0.9, 0.07), IRON, Math.cos((i / teeth) * Math.PI * 2) * (R + 0.024), 0, -Math.sin((i / teeth) * Math.PI * 2) * (R + 0.024), 0, (i / teeth) * Math.PI * 2, 0);
    for (let i = 0; i < 5; i++) k.cyl(STEEL, Math.cos((i / 5) * Math.PI * 2 + 0.3) * R * 0.6, T * 0.26, Math.sin((i / 5) * Math.PI * 2 + 0.3) * R * 0.6, 0.02, 0.03, { seg: 6, bevel: 0 });
  });
}

/** Everything that lies about on Korr, about a metre across, resting on y = 0. */
export const LITTER: Record<string, (k: Kit) => void> = {
  plate: (k) => plate(k, 0x4f6d73, 0.95, 0.6, 0.3, 3),
  panel: (k) => plate(k, 0xb0692f, 0.75, 0.72, 0.16, 11),
  girder: (k) => girder(k, 5),
  drum: (k) => drum(k, 0x3d5a78, 7),
  cable: (k) => cable(k, 9),
  pipe: (k) => pipework(k, 13),
  sprocket: (k) => sprocket(k, 17),
};
export function litterGeometry(kind: string): THREE.BufferGeometry {
  const k = new Kit();
  LITTER[kind](k);
  return k.build();
}
