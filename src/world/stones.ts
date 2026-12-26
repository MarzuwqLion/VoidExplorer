import * as THREE from 'three';
import { active } from '../core/quality';
import { Rng } from '../core/rng';
import { SCREE } from '../data/ambience';
import { STONES } from '../data/flora';
import type { Prim } from './level';
import type { TerrainDef } from './terrain';
import { boulderGeometry } from './flora/boulder';
import { LodField, type LodItem } from './flora/lodField';
import { rockMaterial, type RockTop } from './flora/rocks';

/** Height of open ground at a spot, or null where something stands or the land is not walkable. */
export type OpenGround = (x: number, z: number) => number | null;
const UP = new THREE.Vector3(0, 1, 0);

/** Which way the ground faces around a spot. */
export function groundNormal(terrain: TerrainDef, x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.4, H = terrain.height;
  return out.set(H(x - e, z) - H(x + e, z), e * 2, H(x, z - e) - H(x, z + e)).normalize();
}

/**
 * Loose stones on open ground: some alone, some in groups with chips around a bigger one, and chips broken off the big rocks.
 * They are for show only: small enough to walk over, without colliders.
 */
export function looseStones(planet: 'amara' | 'korr', terrain: TerrainDef, open: OpenGround, prims: readonly Prim[], top: RockTop | null, extent: number): LodField[] {
  const S = STONES, r = new Rng(planet === 'amara' ? 811 : 577), low = active.q.id === 'low', colors = SCREE.color[planet];
  const kinds = [...S.shapes.map((seed) => ({ seed, big: true })), ...S.chips.map((seed) => ({ seed, big: false }))], items = kinds.map((): LodItem[] => []);
  const n = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), p = new THREE.Vector3(), size = new THREE.Vector3();
  const lay = (x: number, z: number, w: number): boolean => {
    if (Math.max(Math.abs(x), Math.abs(z)) > extent) return false;
    groundNormal(terrain, x, z, n);
    if (n.y < S.level) return false;
    const y = open(x, z);
    if (y === null) return false;
    const big = w >= S.big, k = big ? r.int(0, S.shapes.length - 1) : S.shapes.length + r.int(0, S.chips.length - 1), h = w * r.range(S.flat[0], S.flat[1]);
    // It lies the way the ground slopes, and never quite level.
    n.lerp(UP, 0.25);
    n.x += r.spread() * S.tilt;
    n.z += r.spread() * S.tilt;
    q.setFromUnitVectors(UP, n.normalize()).multiply(turn.setFromAxisAngle(UP, r.next() * Math.PI * 2));
    size.set(w, h, w * r.range(0.7, 1.05));
    items[k].push({ m: new THREE.Matrix4().compose(p.set(x, y - h * S.sunk, z), q, size), r: w, y: h / 2, tint: new THREE.Color().setScalar(r.range(S.shade[0], S.shade[1])) });
    return true;
  };
  const chips = (x: number, z: number, from: number, to: number, count: number, most: number): void => {
    for (let i = 0; i < count; i++) {
      const a = r.next() * Math.PI * 2, d = from + (to - from) * r.next() ** 1.5;
      // The further out, the smaller.
      lay(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(S.size[0], most * r.range(0.3, 1) * (1 - (0.6 * (d - from)) / (to - from))));
    }
  };
  for (let i = 0; i < S.alone; i++) lay(r.spread() * extent, r.spread() * extent, S.size[0] + r.next() ** 3 * (S.size[1] - S.size[0]));
  for (let i = 0; i < S.groups; i++) {
    const x = r.spread() * extent, z = r.spread() * extent, w = S.size[1] * r.range(0.75, 1.15);
    if (lay(x, z, w)) chips(x, z, w * 0.6, S.around, r.int(S.count[0], S.count[1]), w * 0.55);
  }
  for (const b of prims) if (b.kind === 'rock' && b.w > S.sheds && r.next() < S.shed) chips(b.x, b.z, b.w * 0.5, b.w * 0.5 + S.around, r.int(1, 3), S.size[1] * 0.7);
  return kinds.flatMap(({ seed, big }, k) => {
    if (!items[k].length) return [];
    const geos = big && !low ? [boulderGeometry(seed, 1), boulderGeometry(seed, 2)] : [boulderGeometry(seed, 2)];
    return [new LodField(geos, rockMaterial(colors[k % colors.length], top), items[k], geos.length > 1 ? [S.near] : [], big ? S.view[0] : S.view[1], big)];
  });
}
