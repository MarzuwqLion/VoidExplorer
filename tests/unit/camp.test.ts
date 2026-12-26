import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAMP, CAMP_PAINT, SITE } from '../../src/data/camp';
import { AMARA, type XZ } from '../../src/data/layouts';
import { PAINT } from '../../src/data/markings';
import type { PlanetLevel } from '../../src/missions/types';
import type { NavGrid } from '../../src/ai/navgrid';
import { MeshBuilder } from '../../src/world/meshBuilder';
import type { BoxPrim, Prim } from '../../src/world/level';
import { HAB } from '../../src/world/models/outpost';
import { ARCH, CISTERN } from '../../src/world/models/camp';
import { layoutSheet } from '../../src/world/paintSheet';
import { paintGeometry, paintWords } from '../../src/world/paintwork';
import { initPhysics } from '../../src/world/physics';
import { amaraLevel } from '../../src/world/planets/amara';
import { buildSite, lay, signBoards, siteFootprints, walkBoards } from '../../src/world/site';
import { terrainArrays } from '../../src/world/terrain';
import { WalkWorld } from '../../src/world/walkWorld';

const S = AMARA.beacon, dist = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);
let level: PlanetLevel, ground: (x: number, z: number) => number, added: Set<Prim>;
/** How far a point is from the foot of a solid prim. */
function gap(p: Prim, q: XZ): number {
  if (p.kind === 'ramp' || p.solid === false) return Infinity;
  if (p.kind === 'cyl' || p.kind === 'tree') return dist(p, q) - p.r;
  const a = p.rotY ?? 0, c = Math.cos(a), s = Math.sin(a), dx = q.x - p.x, dz = q.z - p.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - p.d / 2));
}
const walkable = (prims: Prim[]): NavGrid => {
  const arrays = terrainArrays(level.terrain);
  return new WalkWorld({ prims, ground, navGround: level.navGround, bounds: { minX: -110, minZ: -110, maxX: 110, maxZ: 110 }, spawn: level.spawn, mode: 'field', addColliders: (ph) => ph.addTrimesh(arrays.verts, arrays.idx, { kind: 'terrain' }) }).nav;
};

beforeAll(async () => {
  await initPhysics();
  level = amaraLevel();
  ground = level.terrain.height;
  const models = new Set([...CAMP.pieces, ...CAMP.masts].map((p) => p.model));
  added = new Set(level.prims.filter((p) => ((p.kind === 'box' || p.kind === 'cyl') && p.model && models.has(p.model)) || p.draw === false));
});

describe('Landfall Station', () => {
  it('places everything it lists, on level ground, and nothing inside anything else', () => {
    const posts = CAMP.pieces.reduce((n, p) => n + (CAMP.posts[p.model]?.at.length ?? 0), 0);
    expect(added.size).toBe(CAMP.pieces.length + CAMP.masts.length + posts);
    const solid = level.prims.filter((p): p is BoxPrim => p.kind === 'box' && p.solid !== false && dist(p, S) < 30);
    for (const a of solid) for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
      const c = Math.cos(a.rotY ?? 0), s = Math.sin(a.rotY ?? 0), q = { x: a.x + u * a.w * c + v * a.d * s, z: a.z - u * a.w * s + v * a.d * c };
      for (const b of level.prims) if (b !== a) expect(gap(b, q), `${a.model} at ${a.x.toFixed(1)},${a.z.toFixed(1)} in ${b.kind === 'box' ? b.model : b.kind}`).toBeGreaterThan(0.05);
      if (added.has(a)) expect(Math.abs(ground(q.x, q.z) - ground(a.x, a.z)), a.model + ' on a slope').toBeLessThan(0.32);
    }
  });

  it('leaves room round everyone and everything the mission uses', () => {
    const need: [string, XZ][] = [...Object.entries(AMARA.npcs), ...AMARA.nodes.map((n): [string, XZ] => [n.id, n]), ['console', { x: S.x + 1.5, z: S.z }], ['crate', { x: -23, z: 49 }], ['fight', { x: -24, z: 50 }], ['checkpoint', { x: -26, z: 52 }], ['spawn', AMARA.spawn]];
    for (const [id, q] of need) for (const p of added) expect(gap(p, q), id).toBeGreaterThan(1.05);
  });

  it('keeps every way through open and as short as it was', () => {
    const now = walkable(level.prims.map((p) => ({ ...p }))), before = walkable(level.prims.filter((p) => !added.has(p)).map((p) => ({ ...p })));
    const length = (nav: NavGrid, a: XZ, b: XZ): number => {
      const g = nav.nearestWalkable(b.x, b.z, 3), path = g && nav.findPath(a, g, 400000);
      // The path leaves out where it starts.
      return path ? path.reduce((n, p, i) => n + dist(p, i ? path[i - 1] : a), 0) : Infinity;
    };
    const ways: [string, XZ, XZ][] = [...Object.entries(AMARA.npcs).map(([id, q]): [string, XZ, XZ] => [id, AMARA.spawn, q]), ['crate', AMARA.spawn, { x: -23, z: 49 }], ['grove', { x: -23, z: 51 }, AMARA.places.grove], ['return', AMARA.returnPath[3], { x: S.x + 2, z: S.z }]];
    for (const [id, a, b] of ways) {
      const l = length(now, a, b);
      expect(l, id).toBeLessThan(Infinity);
      expect(l, id).toBeLessThan(length(before, a, b) * 1.06 + 0.6);
    }
    // Every module can be walked up to.
    for (const w of CAMP.dress.walks) {
      const g = now.nearestWalkable(w.b.x, w.b.z, 1);
      expect(g && dist(g, w.b)).toBeLessThan(0.7);
    }
  });

  it('writes every name where it fits', () => {
    const job = level.paint!, sheet = layoutSheet(paintWords(level.prims, job)), wide = (t: string, h: number): number => (sheet.cells.get(t)!.w / sheet.cells.get(t)!.h) * h;
    expect(sheet.height).toBeLessThanOrEqual(PAINT.units);
    expect(level.prims.filter((p) => p.kind === 'box' && p.model === 'habitat').length).toBe(CAMP_PAINT.modules.length);
    for (const n of CAMP_PAINT.modules) expect(wide(n, CAMP_PAINT.size.roof)).toBeLessThan(HAB.board[0]);
    CAMP_PAINT.gate.forEach((t, i) => expect(wide(t, CAMP_PAINT.size.gate[i])).toBeLessThan(ARCH.board[0] - 0.2));
    expect(CAMP_PAINT.size.gate[0] + CAMP_PAINT.size.gate[1]).toBeLessThan(ARCH.board[1] - 0.15);
    expect(wide(CAMP_PAINT.tank, CAMP_PAINT.size.tank)).toBeLessThan(0.9);
    expect(CISTERN.plate[2](1.4)).toBeLessThan(0.7);
    for (const p of CAMP.dress.posts) for (const b of signBoards(p, ground)) {
      expect(wide(b.text, CAMP_PAINT.size.post)).toBeLessThan(b.w - b.h);
      // Each board points at its place, above people's heads.
      const to = p.boards.find((q) => q.text === b.text)!.to;
      expect(b.dir.x * (to.x - p.x) + b.dir.z * (to.z - p.z)).toBeCloseTo(dist(to, p), 3);
      expect(b.at[1] - ground(p.x, p.z)).toBeGreaterThan(1.8);
    }
    const g = paintGeometry(level.prims.map((p) => (p.kind === 'ramp' ? p : { ...p, y: p.y ?? ground(p.x, p.z) })), job, sheet, ground), pos = g.attributes.position;
    expect(g.index!.count / 3).toBeLessThan(300);
    for (let i = 0; i < pos.count; i++) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
  });

  it('lays boards and cables on the ground, clear of solid things, and hangs lamps above heads', () => {
    const solid = level.prims.filter((p) => p.solid !== false && p.kind !== 'ramp');
    for (const b of CAMP.dress.walks.flatMap(walkBoards)) for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), q = { x: b.x + u * SITE.board[0] * c + v * SITE.board[2] * s, z: b.z - u * SITE.board[0] * s + v * SITE.board[2] * c };
      for (const p of solid) expect(gap(p, q), `board at ${b.x.toFixed(1)},${b.z.toFixed(1)}`).toBeGreaterThan(0.05);
    }
    // A cable touches only the things it joins.
    for (const line of CAMP.dress.cables) {
      const others = solid.filter((p) => line.every((c) => gap(p, c) > 0.9));
      expect(others.length).toBeLessThan(solid.length);
      for (const [x, , z] of lay(line, ground)) for (const p of others) expect(gap(p, { x, z }), `cable at ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(SITE.cable.r);
    }
    const pos = (buildSite(CAMP.dress, ground).children[0] as THREE.Mesh).geometry.attributes.position;
    let low = 0, high = 0;
    for (let i = 0; i < pos.count; i++) {
      const up = pos.getY(i) - ground(pos.getX(i), pos.getZ(i));
      expect(up).toBeGreaterThan(-0.25);
      // Nothing between knee and head height.
      if (up < 0.35) low++;
      else {
        high++;
        expect(up).toBeGreaterThan(2);
      }
    }
    expect(low).toBeGreaterThan(500);
    expect(high).toBeGreaterThan(500);
    for (const f of siteFootprints(CAMP.dress)) expect(f.solid === false && f.noNav && f.draw === false).toBe(true);
    expect(siteFootprints(undefined)).toEqual([]);
    expect(buildSite(undefined, ground).children.length).toBe(0);
  });
});

describe('mesh frames', () => {
  it('move and turn what is drawn inside them, and nest', () => {
    const at = (draw: (m: MeshBuilder) => void): number[][] => {
      const m = new MeshBuilder();
      draw(m);
      const g = m.build(), p = g.attributes.position, n = g.attributes.normal;
      return [[p.getX(0), p.getY(0), p.getZ(0)], [n.getX(0), n.getY(0), n.getZ(0)]];
    };
    const f = { color: 0xffffff, surf: 'paint' } as const, dot = (m: MeshBuilder): void => void m.vertex(new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Color(1, 1, 1), f), turn = new THREE.Matrix4().makeRotationY(Math.PI / 2), up = new THREE.Matrix4().makeTranslation(0, 2, 0);
    const close = (a: number[][], b: number[][]): void => a.forEach((v, i) => v.forEach((x, j) => expect(x).toBeCloseTo(b[i][j], 5)));
    close(at(dot), [[1, 0, 0], [1, 0, 0]]);
    close(at((m) => m.within(turn, () => dot(m))), [[0, 0, -1], [0, 0, -1]]);
    close(at((m) => m.within(up, () => m.within(turn, () => dot(m)))), [[0, 2, -1], [0, 0, -1]]);
    close(at((m) => { m.within(up, () => undefined); dot(m); }), [[1, 0, 0], [1, 0, 0]]);
  });
});
