import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { active } from '../../src/core/quality';
import { RIVER_BANK, ROCK, STONES } from '../../src/data/flora';
import { HEAPS, SCRAP } from '../../src/data/litter';
import { QUALITY } from '../../src/data/quality';
import { createPlanet } from '../../src/missions/registry';
import { driftGeometry } from '../../src/world/drifts';
import { buildLevel, type BoxPrim, type CylPrim, type RockPrim } from '../../src/world/level';
import { LITTER, litterGeometry } from '../../src/world/models/litter';
import { initPhysics, PhysicsWorld } from '../../src/world/physics';
import { riverBank, riverX } from '../../src/world/planets/amaraProps';
import { buildScatter } from '../../src/world/scatter';
import { heapBank, heapPieces, heaps } from '../../src/world/scrap';
import { screeRocks, touches } from '../../src/world/scree';
import { drawnGround, steepest, terrainArrays } from '../../src/world/terrain';
import type { LodField, LodItem } from '../../src/world/flora/lodField';

const itemsOf = (f: LodField): LodItem[] => (f as unknown as { items: LodItem[] }).items;
const at = (i: LodItem): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(i.m);
const planets = (['amara', 'korr'] as const).map((id) => ({ id, level: createPlanet(id).level, fields: [] as LodField[] }));

beforeAll(async () => {
  await initPhysics();
  for (const p of planets) {
    const { terrain: T, prims } = p.level, a = terrainArrays(T), physics = new PhysicsWorld();
    buildLevel(prims, physics, T.height);
    physics.addTrimesh(a.verts, a.idx, { kind: 'terrain' });
    physics.step();
    p.fields = buildScatter(p.id, T, physics, prims, p.level.rockTop ?? null).fields;
  }
}, 60000);

describe('loose stones', () => {
  it.each(planets)('$id: hundreds of them, broken in several shapes, some large and most small', ({ fields }) => {
    const stones = fields.slice(0, STONES.shapes.length + STONES.chips.length).map(itemsOf), all = stones.flat(), width = (i: LodItem): number => new THREE.Vector3().setFromMatrixScale(i.m).x;
    expect(all.length).toBeGreaterThan(350);
    expect(all.length).toBeLessThan(1400);
    expect(stones.every((s) => s.length > 10)).toBe(true);
    expect(all.filter((i) => width(i) < STONES.big).length).toBeGreaterThan(all.length * 0.55);
    // Too small to be mistaken for something that stops people.
    expect(Math.max(...all.map(width))).toBeLessThan(0.65);
  });
  it.each(planets)('$id: every one lies on open ground that is not too steep, tilted with it', ({ level, fields }) => {
    const H = drawnGround(level.terrain), up = new THREE.Vector3(), solid = level.prims.filter((p): p is BoxPrim | CylPrim => p.solid !== false && (p.kind === 'box' || p.kind === 'cyl'));
    for (const i of fields.slice(0, STONES.shapes.length + STONES.chips.length).flatMap(itemsOf)) {
      const p = at(i), h = new THREE.Vector3().setFromMatrixScale(i.m).y, where = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      // A thin slab, such as a landing pad, may lie between.
      expect(p.y - H(p.x, p.z), where).toBeLessThan(0.17);
      expect(p.y - H(p.x, p.z), where).toBeGreaterThan(-0.02 - h * STONES.sunk);
      up.setFromMatrixColumn(i.m, 1).normalize();
      expect(up.y, where).toBeGreaterThan(0.6);
      expect(solid.some((q) => (q.y ?? 0) < p.y + 0.5 && (q.y ?? 0) + q.h > p.y + 0.3 && touches(q, p.x, p.z, -0.1)), where).toBe(false);
    }
  });
});

describe('scrap on Korr', () => {
  const korr = planets[1];
  it('every piece faces outward, is whole, rests on the ground and costs phones less', () => {
    const cost = { low: 0, high: 0 }, v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), m = new THREE.Vector3();
    for (const q of ['low', 'high'] as const) {
      active.q = QUALITY[q];
      for (const kind of Object.keys(LITTER)) {
        const g = litterGeometry(kind), p = g.attributes.position, nor = g.attributes.normal, i = g.index!;
        let wrong = 0, low = 9, high = -9;
        for (let t = 0; t < i.count; t += 3) {
          const k = [0, 1, 2].map((e) => i.getX(t + e));
          k.forEach((e, j) => v[j].fromBufferAttribute(p, e));
          n.crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0]));
          m.set(0, 0, 0);
          for (const e of k) m.add(new THREE.Vector3().fromBufferAttribute(nor, e));
          if (n.length() > 1e-7 && n.dot(m) < 0) wrong++;
        }
        for (let e = 0; e < p.count; e++) {
          low = Math.min(low, p.getY(e));
          high = Math.max(high, p.getY(e));
          expect(Number.isFinite(p.getX(e) + p.getY(e) + p.getZ(e)), kind).toBe(true);
          expect(new THREE.Vector3().fromBufferAttribute(nor, e).length(), kind + ' has a point without a direction').toBeGreaterThan(0.5);
        }
        expect(wrong / (i.count / 3), kind + ' has faces turned inward').toBeLessThan(0.02);
        expect(low, kind).toBeGreaterThan(-0.05);
        expect(low, kind).toBeLessThan(0.06);
        expect(high, kind).toBeLessThan(0.6);
        cost[q] += i.count / 3;
      }
    }
    active.q = QUALITY.medium;
    expect(cost.high).toBeLessThan(9000);
    expect(cost.low).toBeLessThan(cost.high * 0.6);
  });
  it('lies in heaps against walls and singly beside things, out of doors and nowhere twice', () => {
    const fields = korr.fields.slice(STONES.shapes.length + STONES.chips.length), all = fields.flatMap(itemsOf), piles = heaps(korr.level.prims);
    expect(fields.length).toBe(Object.keys(LITTER).length);
    expect(piles.length).toBeGreaterThanOrEqual(10);
    expect(all.length).toBe(piles.reduce((s, _, i) => s + HEAPS[i % HEAPS.length].length, 0) + SCRAP.loose);
    const single = all.filter((i) => !piles.some((p) => touches(p, at(i).x, at(i).z, 1.6)));
    expect(single.length).toBeGreaterThan(SCRAP.loose * 0.8);
    for (const i of single) {
      const p = at(i);
      expect(Math.abs(p.y - korr.level.terrain.height(p.x, p.z)), `${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(0.25);
      expect(korr.level.prims.some((q) => q.kind === 'box' && (q.model === 'floor' || q.model === 'roof') && touches(q, p.x, p.z, 0)), 'indoors').toBe(false);
    }
  });
  it('heaps keep clear of each other and of doors, lie on the ground and are mostly inside the box that stops people', () => {
    const { prims, terrain: T } = korr.level, piles = heaps(prims);
    piles.forEach((p, i) => {
      const y = T.height(p.x, p.z), where = `${p.x},${p.z}`;
      expect(p.draw).toBe(false);
      expect(piles.every((q) => q === p || Math.hypot(q.x - p.x, q.z - p.z) > 6), where).toBe(true);
      // The walls behind them are what they lean on; nothing else may run through them.
      expect(prims.some((q) => q !== p && q.kind !== 'ramp' && q.solid !== false && q.kind !== 'rock' && touches(q, p.x, p.z, 0.2)), where).toBe(false);
      expect(prims.filter((q) => q.kind === 'ramp' || (q.kind === 'box' && q.model === 'gate')).some((q) => touches(q, p.x, p.z, 1.2)), where + ' blocks a way').toBe(false);
      for (const { kind, m } of heapPieces(p, y, i)) {
        const b = new THREE.Box3().setFromBufferAttribute(litterGeometry(kind).attributes.position as THREE.BufferAttribute).applyMatrix4(m);
        expect(b.min.y, where + ' ' + kind).toBeLessThan(y + 0.42);
        expect(b.max.y, where + ' ' + kind).toBeLessThan(y + 1.35);
        expect(Math.hypot((b.min.x + b.max.x) / 2 - p.x, (b.min.z + b.max.z) / 2 - p.z), where + ' ' + kind).toBeLessThan(1.6);
      }
      const g = heapBank(p, T.height), q = g.attributes.position, c = g.attributes.color, n = g.attributes.normal;
      for (let k = 0; k < q.count; k++) {
        expect(q.getY(k)).toBeGreaterThan(T.height(q.getX(k), q.getZ(k)) - 1e-3);
        expect(n.getY(k)).toBeGreaterThan(0.3);
        if (Math.hypot(q.getX(k) - p.x, q.getZ(k) - p.z) > 2) expect(c.getW(k)).toBeLessThan(0.6);
      }
    });
  });
});

describe('edges in the land', () => {
  it('nobody gets past the rocks along the river, and no two stretches of them are alike', () => {
    const all = riverBank(), line = all.filter((p) => p.solid !== false), step = 0.1, body = 0.33, w = 100, z0 = RIVER_BANK.from + 1.5, n = Math.floor((RIVER_BANK.to - 1 - z0) / step);
    expect(riverBank()).toEqual(all);
    // Walk everywhere a body fits, from the meadow side, over a strip that follows the river.
    const taken = (i: number, j: number): boolean => {
      const z = z0 + j * step, x = riverX(z) + 9 - i * step;
      return line.some((p) => {
        const c = Math.cos(p.rotY!), s = Math.sin(p.rotY!), dx = x - p.x, dz = z - p.z;
        return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p.w * 0.45), Math.max(0, Math.abs(dx * s + dz * c) - p.d * 0.45)) < body;
      });
    };
    const seen = new Uint8Array(w * n), todo = Array.from({ length: n }, (_, j) => [0, j]);
    let furthest = 0;
    while (todo.length) {
      const [i, j] = todo.pop()!;
      if (i < 0 || j < 0 || i >= w || j >= n || seen[j * w + i] || taken(i, j)) continue;
      seen[j * w + i] = 1;
      furthest = Math.max(furthest, i);
      todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    expect(9 - furthest * step).toBeGreaterThan(2);
    // Sizes and gaps differ from one to the next: the old row had one width and one step.
    const widths = line.map((p) => p.w), steps = line.slice(1).map((p, i) => p.z - line[i].z), spread = (a: number[]): number => (Math.max(...a) - Math.min(...a)) / (a.reduce((x, y) => x + y) / a.length);
    expect(spread(widths)).toBeGreaterThan(0.9);
    expect(spread(steps)).toBeGreaterThan(0.6);
  });
  it('snow drifts give out where a wall runs into a cliff', () => {
    const height = (x: number): number => Math.max(0, x - 4) * 3, g = driftGeometry({ kind: 'box', x: 0, z: 0, w: 16, h: 4, d: 0.6, y: 0, color: 0 }, { height, open: () => true })!, p = g.attributes.position, c = g.attributes.color;
    let most = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) > 5.5) expect(c.getW(i)).toBe(0);
      if (p.getX(i) < 2) most = Math.max(most, c.getW(i));
    }
    expect(most).toBeGreaterThan(0.9);
  });
  it('the ground knows where a steep face begins', () => {
    // Level ground that turns into a wall between x = 3 and x = 4.
    const s = steepest(terrainArrays({ min: 0, max: 6, step: 1, height: (x: number) => Math.max(0, x - 3) * 4 } as unknown as Parameters<typeof terrainArrays>[0])), of = (x: number): number => s[3 * 7 + x];
    expect(of(1)).toBe(0);
    expect(of(2)).toBe(0);
    expect(of(3)).toBeGreaterThan(0.7);
    expect(of(5)).toBeGreaterThan(0.7);
  });
  it.each(planets)('$id: fallen rock shows its foot, and only what nobody leans on is tipped far', ({ id, level }) => {
    const H = level.terrain.height;
    for (const p of screeRocks(id, level.terrain, level.prims) as RockPrim[]) {
      if (level.prims.some((q) => q.kind !== 'rock' && q.kind !== 'tree' && q.model === 'ledge' && touches(q, p.x, p.z, 1.6))) continue;
      expect(H(p.x, p.z) - (p.y! + p.h * 0.12), `${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(p.h * 0.55);
    }
    expect(ROCK.lean[0]).toBeLessThan(ROCK.lean[1]);
    expect(ROCK.lean[1]).toBeLessThan(ROCK.lean[2]);
  });
});
