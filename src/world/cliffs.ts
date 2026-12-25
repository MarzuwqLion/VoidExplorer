import * as THREE from 'three';
import { CLIFF } from '../data/ambience';
import { VINE } from '../data/flora';
import { hash2, valueNoise } from '../core/rng';
import type { Prim } from './level';
import type { TerrainDef } from './terrain';
import { touches } from './scree';

type Ground = (x: number, z: number) => number;

/** A place on a cliff: a point on its face, the level direction out of the rock, and the heights where the wall starts and ends. */
export interface CliffSpot {
  x: number;
  z: number;
  ux: number;
  uz: number;
  foot: number;
  rim: number;
  /** Column and row of the search, for repeatable chance. */
  i: number;
  j: number;
}

/** Walls tall and steep enough to dress, found by searching the land in steps. */
export function cliffSpots(ground: Ground, prims: readonly Prim[]): CliffSpot[] {
  const C = CLIFF, out: CliffSpot[] = [], n = Math.floor((C.extent * 2) / C.step), e = C.probe;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -C.extent + (i + hash2(i, j, 61)) * C.step, z = -C.extent + (j + hash2(i, j, 62)) * C.step;
      const gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
      if (g < C.steep) continue;
      const ux = -gx / g, uz = -gz / g, y = ground(x, z);
      // Walk out to the foot and in to the rim, for as long as the ground keeps falling or climbing.
      const reach = (way: number): number => {
        let h = y;
        for (let d = e; d < C.walk; d += e) {
          const to = ground(x + ux * d * way, z + uz * d * way);
          if ((h - to) * way < C.level * e) break;
          h = to;
        }
        return h;
      };
      const foot = reach(1), rim = reach(-1);
      if (rim - foot < C.rise || prims.some((p) => touches(p, x, z, C.clear))) continue;
      out.push({ x, z, ux, uz, foot, rim, i, j });
    }
  return out;
}

/** Where the wall reaches height y, on the line through a spot moved along the wall by `along` metres. Null if it never does. */
export function onWall(ground: Ground, s: CliffSpot, y: number, along = 0): { x: number; z: number } | null {
  const x = s.x + s.uz * along, z = s.z - s.ux * along;
  for (let d = CLIFF.walk; d > -CLIFF.walk; d -= 0.1) if (ground(x + s.ux * d, z + s.uz * d) >= y) return { x: x + s.ux * d, z: z + s.uz * d };
  return null;
}

/** A point along a ledge: on the wall, the way out of it, and how far the ledge stands out there. */
export interface LedgePoint {
  x: number;
  z: number;
  ux: number;
  uz: number;
  out: number;
}
/** A band of harder rock standing out of a wall at one height. */
export interface Ledge {
  y: number;
  seed: number;
  pts: LedgePoint[];
}

/**
 * Ledges that follow the walls. They are for show only and always above head height, so nobody walks into one. Each is
 * traced along the wall from its spot, both ways, until the wall ends, turns sharply, or the ground comes too near.
 */
export function cliffLedges(ground: Ground, spots: readonly CliffSpot[], prims: readonly Prim[], density = 1): Ledge[] {
  const S = CLIFF.ledge, out: Ledge[] = [], e = CLIFF.probe;
  for (const s of spots)
    for (let k = 0; k < S.perSpot; k++) {
      const f = (n: number): number => hash2(s.i * 5 + k, s.j, 70 + n), low = s.foot + S.above, high = s.rim - S.below;
      if (high < low || f(0) > S.chance * density) continue;
      // More of them low down, where they are seen.
      const y = low + (high - low) * f(1) ** S.lowly, start = onWall(ground, s, y);
      if (!start || out.some((l) => Math.abs(l.y - y) < S.apart[1] && l.pts.some((p) => Math.hypot(p.x - start.x, p.z - start.z) < S.apart[0]))) continue;
      const half = (S.length[0] + f(2) * (S.length[1] - S.length[0])) / 2, stand = S.stand[0] + f(3) * (S.stand[1] - S.stand[0]);
      const trace = (way: number): LedgePoint[] => {
        const pts: LedgePoint[] = [];
        let x = start.x, z = start.z, ux = s.ux, uz = s.uz;
        for (let d = 0; d <= half; d += S.step) {
          const gx = ground(x + e, z) - ground(x - e, z), gz = ground(x, z + e) - ground(x, z - e), g = Math.hypot(gx, gz);
          if (g / (2 * e) < CLIFF.steep * 0.7 || (pts.length && (-gx * ux - gz * uz) / g < S.turn)) break;
          // Settle the way out gradually, so the ledge does not jerk from one facet of the ground to the next.
          ux += (-gx / g - ux) * 0.5;
          uz += (-gz / g - uz) * 0.5;
          const l = Math.hypot(ux, uz);
          [ux, uz] = [ux / l, uz / l];
          const under = Math.max(ground(x + ux * (stand + 0.6), z + uz * (stand + 0.6)), ground(x + ux * (stand + 1.6), z + uz * (stand + 1.6)));
          if (y - S.thick[1] - under < S.head || prims.some((p) => touches(p, x, z, CLIFF.clear))) break;
          if (Math.abs(ground(x, z) - y) > S.stray) break;
          pts.push({ x, z, ux, uz, out: 0 });
          // On along the wall, then back onto the line where it reaches height y.
          x += uz * S.step * way;
          z -= ux * S.step * way;
          for (let n = 0; n < 6; n++) {
            const miss = ground(x, z) - y, slope = Math.max(0.8, g / (2 * e));
            x += ux * Math.max(-0.4, Math.min(0.4, miss / slope));
            z += uz * Math.max(-0.4, Math.min(0.4, miss / slope));
          }
        }
        return pts;
      };
      const pts = [...trace(-1).slice(1).reverse(), ...trace(1)], seed = f(4) * 900;
      if (pts.length * S.step < S.length[0] * 0.6) continue;
      pts.forEach((p, i) => {
        // Broken into blocks that stand out by different amounts, thinning away at both ends.
        const at = i * S.step, end = Math.min(1, Math.min(i, pts.length - 1 - i) * (S.step / S.taper)), block = hash2(Math.floor((at + valueNoise(at * 0.3, seed, 5) * 3) / S.block), Math.floor(seed), 6);
        p.out = stand * (0.35 + 0.65 * block + 0.3 * (valueNoise(at * 0.9, seed, 7) - 0.5)) * Math.sqrt(end);
      });
      out.push({ y, seed, pts });
    }
  return out;
}

/** One mesh for all ledges, for the ground's own material: the land's colours, with whatever covers level ground lying on top. */
export function ledgeGeometry(ledges: readonly Ledge[], d: TerrainDef): THREE.BufferGeometry {
  const S = CLIFF.ledge, pos: number[] = [], idx: number[] = [], shade: number[] = [];
  for (const l of ledges) {
    // The outline at each point, from the wall above, over the lip, and back to the wall below.
    const outline = l.pts.map((p, i) => {
      const n = (k: number): number => valueNoise(i * S.step * 0.8 + k * 13, l.seed + k * 5, 8) - 0.5, t = (S.thick[0] + (S.thick[1] - S.thick[0]) * (0.5 + n(1))) * Math.min(1, 0.25 + p.out / S.stand[0]), top = l.y + n(2) * 0.35;
      const at = (o: number, y: number): [number, number, number] => [p.x + p.ux * o, y, p.z + p.uz * o];
      return [at(-S.sunk, top + 0.28), at(p.out * 0.75, top + 0.04 + n(3) * 0.1), at(p.out, top - 0.09), at(p.out * (0.9 + n(4) * 0.2), top - t * 0.5), at(p.out * 0.45, top - t * 0.82), at(-S.sunk, top - t * 1.25)];
    });
    // Each strip has its own points, so the lip stays a hard edge while the ledge runs on smoothly.
    for (let k = 0; k < 5; k++) {
      const base = pos.length / 3;
      outline.forEach((o, i) => {
        pos.push(...o[k], ...o[k + 1]);
        shade.push(S.shade[k], S.shade[k + 1]);
        if (!i) return;
        const a = base + i * 2 - 2;
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      });
    }
  }
  const g = new THREE.BufferGeometry(), n = pos.length / 3, col = new Float32Array(n * 3), mix = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], slope = Math.min(1, 1 - g.attributes.normal.getY(i)), c = d.color(x, z, y, slope), k = shade[i];
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
    mix.set(d.mix(x, z, y, slope), i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 3));
  return g;
}

/** The ledges, cut into one mesh per square of land so that those out of view cost nothing. */
export function ledgeMesh(ledges: readonly Ledge[], d: TerrainDef, material: THREE.Material): THREE.Group {
  const g = new THREE.Group(), cells = new Map<string, Ledge[]>();
  for (const l of ledges) {
    const m = l.pts[l.pts.length >> 1], id = Math.floor(m.x / CLIFF.ledge.patch) + ':' + Math.floor(m.z / CLIFF.ledge.patch);
    cells.set(id, [...(cells.get(id) ?? []), l]);
  }
  for (const list of cells.values()) {
    const mesh = new THREE.Mesh(ledgeGeometry(list, d), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'ledges';
    g.add(mesh);
  }
  return g;
}

/** Where a curtain of vines hangs: its transform, and which length it is (index into VINE.lengths). */
export interface VineSpot {
  m: THREE.Matrix4;
  size: number;
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** Vines over the rims of the walls, following their slope, and over the lips of ledges. */
export function cliffVines(ground: Ground, spots: readonly CliffSpot[], ledges: readonly Ledge[], density = 1): VineSpot[] {
  const out: VineSpot[] = [];
  const hang = (at: THREE.Vector3, down: THREE.Vector3, ux: number, uz: number, longest: number, scale: number): void => {
    Y.copy(down).normalize().negate();
    // Take a shorter one while its end, or its middle, would be inside the rock or on the ground.
    const free = (len: number): boolean => at.y - Y.y * len > ground(at.x - Y.x * len + ux * VINE.stand, at.z - Y.z * len + uz * VINE.stand);
    let size = longest;
    while (size >= 0 && !(free(VINE.lengths[size] * scale) && free(VINE.lengths[size] * scale * 0.5))) size--;
    if (size < 0) return;
    X.crossVectors(Y, Z.set(ux, 0, uz)).normalize();
    Z.crossVectors(X, Y);
    out.push({ m: new THREE.Matrix4().makeBasis(X, Y, Z).scale(new THREE.Vector3(scale, scale, scale)).setPosition(at), size });
  };
  for (const s of spots) {
    const f = (n: number): number => hash2(s.i, s.j, 90 + n);
    if (f(0) > VINE.rim * density) continue;
    const along = (f(1) - 0.5) * CLIFF.step, top = onWall(ground, s, s.rim - VINE.lip, along), scale = VINE.scale[0] + f(2) * (VINE.scale[1] - VINE.scale[0]);
    // The longest that still ends above the ground.
    const room = (s.rim - s.foot - VINE.clear) / scale, size = VINE.lengths.reduce((best, l, k) => (l <= room ? k : best), -1) - (f(3) < 0.35 ? 1 : 0);
    if (!top || size < 0) continue;
    const low = onWall(ground, s, s.rim - VINE.lip - VINE.lengths[size] * 0.8, along);
    if (!low) continue;
    hang(new THREE.Vector3(top.x, s.rim - VINE.lip, top.z), new THREE.Vector3(low.x - top.x, -VINE.lengths[size] * 0.8, low.z - top.z), s.ux, s.uz, size, scale);
  }
  ledges.forEach((l, k) =>
    l.pts.forEach((p, i) => {
      if (i % VINE.every || p.out < 0.3 || hash2(k, i, 97) > VINE.ledge * density) return;
      const far = p.out * 0.8, scale = 0.75 + 0.35 * hash2(k, i, 98), x = p.x + p.ux * far, z = p.z + p.uz * far;
      // The longest there is room for above the ground, or the next one down.
      const room = (l.y - ground(x + p.ux, z + p.uz) - VINE.clear) / scale, size = VINE.lengths.reduce((best, len, n) => (len <= room ? n : best), 0) - (hash2(k, i, 99) < 0.6 ? 1 : 0);
      hang(new THREE.Vector3(x, l.y + 0.02, z), new THREE.Vector3(0, -1, 0), p.ux, p.uz, Math.max(0, size), scale);
    }),
  );
  return out;
}

/** Dress the cliffs of a planet: adds the ledges to the scene and returns where vines hang. */
export function dressCliffs(into: THREE.Object3D, ground: Ground, terrain: TerrainDef, material: THREE.Material, prims: readonly Prim[], density: number): VineSpot[] {
  const spots = cliffSpots(ground, prims), ledges = cliffLedges(ground, spots, prims, density);
  into.add(ledgeMesh(ledges, terrain, material));
  return cliffVines(ground, spots, ledges, density);
}
