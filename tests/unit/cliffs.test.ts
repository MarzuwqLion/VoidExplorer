import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CLIFF } from '../../src/data/ambience';
import { VINE } from '../../src/data/flora';
import { cliffLedges, cliffSpots, cliffVines, ledgeGeometry } from '../../src/world/cliffs';
import { vineGeometry } from '../../src/world/flora/plants';
import { amaraLevel } from '../../src/world/planets/amara';
import { korrLevel } from '../../src/world/planets/korr';
import { touches } from '../../src/world/scree';
import { drawnGround, terrainArrays } from '../../src/world/terrain';
import { initPhysics } from '../../src/world/physics';
import { WalkWorld } from '../../src/world/walkWorld';
import { flood } from './reach';

beforeAll(initPhysics);

/** Room (m) a person needs, with the jump of a tall one: nobody may bump into, or see through, a ledge that has no collision. */
const HEAD = 2.3;

describe.each([['amara', amaraLevel], ['korr', korrLevel]] as const)('cliffs of %s', (_, build) => {
  const level = build(), ground = drawnGround(level.terrain, terrainArrays(level.terrain)), spots = cliffSpots(ground, level.prims), ledges = cliffLedges(ground, spots, level.prims), vines = cliffVines(ground, spots, ledges);
  const geo = ledgeGeometry(ledges, level.terrain), pos = geo.attributes.position;

  it('have many ledges, and the same ones every time', () => {
    expect(ledges.length).toBeGreaterThan(60);
    expect(cliffLedges(ground, cliffSpots(ground, level.prims), level.prims)).toEqual(ledges);
    expect(cliffLedges(ground, spots, level.prims, 0.4).length).toBeLessThan(ledges.length);
  });

  it('keep every ledge above the heads of people who can get under it', () => {
    const arrays = terrainArrays(level.terrain), world = new WalkWorld({ prims: level.prims, ground: level.terrain.height, navGround: level.navGround, bounds: { minX: level.terrain.min, minZ: level.terrain.min, maxX: level.terrain.max, maxZ: level.terrain.max }, spawn: level.spawn, mode: 'field', addColliders: (ph) => ph.addTrimesh(arrays.verts, arrays.idx, { kind: 'terrain' }) });
    for (const id of world.level.gates.keys()) world.openGate(id);
    const nav = world.nav, seen = flood(nav, level.spawn);
    expect(seen.reduce((n, k) => n + k, 0)).toBeGreaterThan(4000);
    const low: string[] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = nav.cellOf(x, z);
      if (y > ground(x, z) && seen[k] && y - nav.height[k] < HEAD) low.push(`${x.toFixed(1)},${z.toFixed(1)} +${(y - nav.height[k]).toFixed(1)}`);
    }
    expect(low).toEqual([]);
  });

  it('grow ledges out of the rock, clear of everything built', () => {
    for (const l of ledges) {
      expect(l.pts.length * CLIFF.ledge.step).toBeGreaterThan(CLIFF.ledge.length[0] * 0.5);
      for (const p of l.pts) {
        expect(Math.abs(ground(p.x, p.z) - l.y)).toBeLessThan(CLIFF.ledge.stray);
        expect(level.prims.some((q) => touches(q, p.x, p.z, CLIFF.clear * 0.9))).toBe(false);
      }
    }
  });

  it('hang vines that end above the ground', () => {
    expect(vines.length).toBeGreaterThan(100);
    const p = new THREE.Vector3(), foot = new THREE.Vector3(), out = new THREE.Vector3();
    for (const v of vines) {
      expect(v.m.elements.every(Number.isFinite)).toBe(true);
      foot.set(0, -VINE.lengths[v.size], 0).applyMatrix4(v.m);
      out.setFromMatrixColumn(v.m, 2).setY(0).normalize();
      p.setFromMatrixPosition(v.m);
      expect(foot.y).toBeLessThan(p.y);
      // Half a metre out from the rock there is still air under its end.
      expect(foot.y).toBeGreaterThan(ground(foot.x + out.x * 0.5, foot.z + out.z * 0.5) - 0.1);
    }
  });
});

describe('vines', () => {
  it('are far lighter in the distance', () => {
    VINE.lengths.forEach((_, size) => {
      const tris = (far: boolean): number => vineGeometry(size, VINE.colors[0], far).index!.count / 3;
      expect(tris(false)).toBeLessThan(1600);
      expect(tris(true)).toBeLessThan(tris(false) * 0.5);
    });
  });
});
