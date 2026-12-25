import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildShip } from '../../src/world/models/ship';
import { onHull, type Rib } from '../../src/world/models/shipHull';
import { buildPlanetMesh } from '../../src/world/planetMesh';
import { OrbitLine, landingRing } from '../../src/scenes/mapMarkers';
import { MapSim } from '../../src/scenes/mapSim';
import { PLANETS } from '../../src/data/planets';
import { MAP_DUST, MAP_LOOK, TRAIL } from '../../src/data/systemMap';
import { DustDisc, dustProfile } from '../../src/world/dustDisc';

describe('the Sojourner', () => {
  const ship = buildShip(), hull = ship.getObjectByName('hull') as THREE.Mesh, g = hull.geometry;
  it('is about 120 m long, nose toward -z, finite, one hull mesh within budget', () => {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.z - b.min.z).toBeGreaterThan(115);
    expect(b.max.z - b.min.z).toBeLessThan(140);
    expect(Math.abs(b.max.x + b.min.x)).toBeLessThan(1);
    expect(Array.from(g.attributes.position.array).every(Number.isFinite)).toBe(true);
    expect(Array.from(g.attributes.normal.array).every(Number.isFinite)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(40000);
  });
  it('leaves its map trail from the two main engine bells', () => {
    const p = (ship.getObjectByName('engines') as THREE.Mesh).geometry.attributes.position, v = new THREE.Vector3();
    for (const n of TRAIL.nozzles) {
      let near = Infinity;
      for (let i = 0; i < p.count; i++) near = Math.min(near, v.fromBufferAttribute(p, i).distanceTo(new THREE.Vector3(...n)));
      expect(near).toBeLessThan(6);
    }
  });
  it('hull faces point outward', () => {
    const ribs: Rib[] = [{ z: 0, w: 2, top: 1, bot: 1 }, { z: 5, w: 3, top: 2, bot: 1 }];
    for (let s = 0; s < 8; s++) {
      const { p, n } = onHull(ribs, 0, s, 0.5, 0.5);
      expect(n.dot(new THREE.Vector3(p.x, p.y, 0))).toBeGreaterThan(0);
    }
  });
});

describe('map', () => {
  it('every orbit line passes through its planet, wherever it has got to', () => {
    const sim = new MapSim();
    for (const p of PLANETS) {
      const line = new OrbitLine(p).line, a = line.geometry.attributes.position, v = new THREE.Vector3();
      for (const t of [0, 500, 4000]) {
        const q = sim.planetPos(p, t), at = new THREE.Vector3(q.x, q.y, q.z);
        let near = Infinity;
        for (let i = 0; i < a.count; i++) near = Math.min(near, v.fromBufferAttribute(a, i).distanceTo(at));
        expect(near, p.id).toBeLessThan(p.orbit * 0.02);
      }
    }
  });
  it('orbit ribbons have two edges per step, a finite direction, and are widest at the planet', () => {
    for (const p of PLANETS) {
      const g = new OrbitLine(p).line.geometry, side = g.attributes.aSide, along = g.attributes.aAlong, v = new THREE.Vector3();
      for (let i = 0; i < side.count; i++) {
        expect(side.getX(i)).toBe(i % 2 ? 1 : -1);
        expect(v.fromBufferAttribute(along, i).length()).toBeCloseTo(1, 4);
      }
    }
    expect(MAP_LOOK.orbitWidth[1]).toBeGreaterThan(MAP_LOOK.orbitWidth[0]);
  });
  it('dust thins out along every flat orbit and ends softly at both rims', () => {
    const d = dustProfile(), D = MAP_DUST, at = (r: number): number => d[Math.round(((r - D.inner) / (D.outer - D.inner)) * (d.length - 1))];
    expect(d.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(d[0]).toBe(0);
    expect(d[d.length - 1]).toBe(0);
    const mean = d.reduce((a, b) => a + b) / d.length;
    for (const p of PLANETS) if (!p.inclination) expect(at(p.orbit), p.id).toBeLessThan(mean);
  });
  it('motes give way as the view pulls back, and the dust is drawn before the planets', () => {
    const dust = new DustDisc(), motes = dust.group.getObjectByName('motes') as THREE.Points, fade = (motes.material as THREE.ShaderMaterial).uniforms.uFade;
    dust.update(0.1, new THREE.Vector3(), 75, 720);
    expect(fade.value).toBe(1);
    dust.update(0.1, new THREE.Vector3(), 600, 720);
    expect(fade.value).toBe(0);
    expect(dust.group.getObjectByName('dust')!.renderOrder).toBeLessThan(0);
  });
  it('landing rings clear their planets', () => {
    for (const p of PLANETS.filter((x) => x.landing.viable)) {
      const pos = landingRing(p.size).geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) expect(Math.hypot(pos.getX(i), pos.getY(i))).toBeGreaterThan(p.size * 1.3);
    }
  });
  it('planets have air exactly where the data gives them some, and rings likewise', () => {
    for (const p of PLANETS) {
      const m = buildPlanetMesh(p, { renderer: null, as: 'map' });
      expect(!!m.getObjectByName('air'), p.id).toBe((p.air?.strength ?? 0) > 0);
      expect(!!m.getObjectByName('rings'), p.id).toBe(!!p.rings);
    }
  });
});
