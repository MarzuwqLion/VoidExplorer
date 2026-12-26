import * as THREE from 'three';
import { active } from '../core/quality';
import { MESA_EDGE, OUTER_LAND as O, type MESAS } from '../data/ambience';
import type { TerrainDef } from './terrain';

/** How high the mesas stand where the noise is n: every tier is a cliff, a ledge, and a second cliff. */
export function mesaHeight(n: number, m: (typeof MESAS)[keyof typeof MESAS]): number {
  const ss = (a: number, b: number): number => {
    const t = Math.max(0, Math.min(1, (n - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return m.tiers.reduce((sum, [at, h]) => sum + (ss(at, at + m.cliff) * m.split + ss(at + m.bench, at + m.bench + m.cliff) * (1 - m.split)) * h, 0);
}

/**
 * How far the land beyond has taken over from the ground at the border, 0 to 1, `far` metres out. High ground does not ramp
 * down, which would turn every corner of the square into a cone: it runs on a little and breaks off in a cliff. n: noise, 0 to 1.
 */
export function edgeBlend(near: number, land: number, far: number, n: number): number {
  const E = MESA_EDGE, ss = (a: number, b: number, v: number): number => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const tall = ss(E.drop[0], E.drop[1], near - land), at = E.out[0] + (E.out[1] - E.out[0]) * n;
  const a = E.ramp[0] + (at - E.cliff / 2 - E.ramp[0]) * tall, b = E.ramp[1] + (at + E.cliff / 2 - E.ramp[1]) * tall;
  return ss(a, b, far);
}

/**
 * The land from the edge of the playable square to the horizon, one geometry per side. Next to the square it carries the
 * real ground on for a while, in rows that share every point of the square's edge; past the last row a coarse grid takes over.
 */
export function outerLand(d: TerrainDef, reach: number, inside: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const along = active.q.id === 'low' ? O.alongLow : O.along, last = O.rows[O.rows.length - 1], known = new Map<string, number>(), clampTo = (v: number): number => Math.max(d.min, Math.min(d.max, v));
  const lift = (x: number, z: number): number => {
    const key = x + ',' + z, had = known.get(key);
    if (had !== undefined) return had;
    const far = Math.hypot(x - clampTo(x), z - clampTo(z)), near = d.height(x, z), y = far === 0 ? near : d.outer ? d.outer(x, z, near, far) : near + Math.max(0, far - 4) * 0.15;
    known.set(key, y);
    return y;
  };
  /** Height on the line between the coarse grid's points, along whichever side of the last row this is. */
  const onCoarse = (x: number, z: number): number => {
    const alongX = z === d.min - last || z === d.max + last, v = alongX ? x : z, a = Math.floor((v - d.min) / O.step) * O.step + d.min, t = (v - a) / O.step, at = (w: number): number => (alongX ? lift(w, z) : lift(x, w));
    return t === 0 ? lift(x, z) : at(a) * (1 - t) + at(a + O.step) * t;
  };
  const pos: number[] = [], nor: number[] = [], col: number[] = [], mix: number[] = [], idx: [number[], number[], number[], number[]] = [[], [], [], []], ids = new Map<string, number>();
  const cells = Math.round((d.max - d.min) / d.step), P = inside.attributes.position, copy = [[inside.attributes.normal, nor], [inside.attributes.color, col], [inside.attributes.aMix, mix]] as const;
  const point = (x: number, z: number, e: number): number => {
    const key = x + ',' + z, had = ids.get(key);
    if (had !== undefined) return had;
    const id = ids.size;
    ids.set(key, id);
    if (x >= d.min && x <= d.max && z >= d.min && z <= d.max) {
      // A point of the square's edge: the same in every way.
      const i = Math.round((z - d.min) / d.step) * (cells + 1) + Math.round((x - d.min) / d.step);
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      for (const [from, to] of copy) to.push(from.getX(i), from.getY(i), from.getZ(i));
      return id;
    }
    const rim = Math.max(clampTo(x) === x ? 0 : Math.abs(x - clampTo(x)), clampTo(z) === z ? 0 : Math.abs(z - clampTo(z))) === last, y = rim ? onCoarse(x, z) : lift(x, z), s = rim ? O.step : e;
    const nx = (lift(x - s, z) - lift(x + s, z)) / (2 * s), nz = (lift(x, z - s) - lift(x, z + s)) / (2 * s), l = Math.hypot(nx, 1, nz), slope = 1 - 1 / l, c = d.color(x, z, y, slope);
    pos.push(x, y, z);
    nor.push(nx / l, 1 / l, nz / l);
    col.push(c.r, c.g, c.b);
    mix.push(...d.mix(x, z, y, slope));
    return id;
  };
  const mid = (d.min + d.max) / 2, side = (x: number, z: number): number[] => idx[Math.abs(x - mid) > Math.abs(z - mid) ? (x > mid ? 0 : 1) : z > mid ? 2 : 3];
  /** Lay a grid, leaving out everything within the square from lo to hi. */
  const grid = (at: number[], lo: number, hi: number, e: number): void => {
    for (let j = 0; j + 1 < at.length; j++)
      for (let i = 0; i + 1 < at.length; i++) {
        const x0 = at[i], x1 = at[i + 1], z0 = at[j], z1 = at[j + 1];
        if (x0 >= lo && x1 <= hi && z0 >= lo && z1 <= hi) continue;
        const out = side((x0 + x1) / 2, (z0 + z1) / 2), ring = [[x0, z0]];
        // Walk round the cell, stopping at every point of the finer ground where it borders on it.
        const walk = (xa: number, za: number, xb: number, zb: number): void => {
          const edge = (xa === xb && (xa === d.min || xa === d.max) && za >= d.min && za <= d.max && zb >= d.min && zb <= d.max) || (za === zb && (za === d.min || za === d.max) && xa >= d.min && xa <= d.max && xb >= d.min && xb <= d.max);
          const n = edge ? Math.round((Math.abs(xb - xa) + Math.abs(zb - za)) / d.step) : 1;
          for (let k = 1; k <= n; k++) ring.push([xa + ((xb - xa) * k) / n, za + ((zb - za) * k) / n]);
        };
        walk(x0, z0, x0, z1);
        walk(x0, z1, x1, z1);
        walk(x1, z1, x1, z0);
        walk(x1, z0, x0, z0);
        ring.pop();
        const p = ring.map(([x, z]) => point(x, z, e));
        if (p.length === 4) {
          // Cut along the diagonal that bends least, so ridges do not turn into saw teeth.
          const y = p.map((q) => pos[q * 3 + 1]);
          if (Math.abs(y[0] - y[2]) < Math.abs(y[1] - y[3])) out.push(p[0], p[1], p[2], p[0], p[2], p[3]);
          else out.push(p[0], p[1], p[3], p[1], p[2], p[3]);
          continue;
        }
        // One side has extra points: fan out from the corner of the cell that is not on it.
        const c = ring.findIndex(([x, z]) => x !== clampTo(x) || z !== clampTo(z)), k0 = p.length;
        for (let k = 1; k + 1 < k0; k++) out.push(p[c], p[(c + k) % k0], p[(c + k + 1) % k0]);
      }
  };
  const inner: number[] = [];
  for (let v = d.min; v <= d.max; v += along) inner.push(v);
  grid([...O.rows.map((r) => d.min - r).reverse(), ...inner, ...O.rows.map((r) => d.max + r)], d.min, d.max, O.along);
  const far: number[] = [];
  for (let v = d.min - reach; v <= d.max + reach; v += O.step) far.push(v);
  grid(far, d.min - last, d.max + last, O.step);
  const attrs = { position: pos, normal: nor, color: col, aMix: mix }, shared = Object.entries(attrs).map(([name, a]) => [name, new THREE.Float32BufferAttribute(a, 3)] as const);
  return idx.map((list) => {
    const g = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const [name, a] of shared) g.setAttribute(name, a);
    g.setIndex(list);
    for (const i of list) box.expandByPoint(v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}
