import { afterEach, describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildShip } from '../../src/world/models/ship';
import { Loft } from '../../src/world/models/shipHull';
import { active } from '../../src/core/quality';
import { QUALITY } from '../../src/data/quality';
import { buildPlanetMesh } from '../../src/world/planetMesh';
import { OrbitLine, landingRing } from '../../src/scenes/mapMarkers';
import { MapSim } from '../../src/scenes/mapSim';
import { PLANETS } from '../../src/data/planets';
import { MAP, MAP_DUST, MAP_LOOK, TRAIL } from '../../src/data/systemMap';
import { DustDisc, dustProfile } from '../../src/world/dustDisc';

describe('the Sojourner', () => {
  afterEach(() => void (active.q = QUALITY.medium));
  const parts = (ship: THREE.Object3D): THREE.BufferGeometry[] => ['hull', 'fittings'].map((n) => (ship.getObjectByName(n) as THREE.Mesh).geometry);
  it('is about 120 m long, nose toward -z, even on both sides, and finite', () => {
    const box = new THREE.Box3();
    for (const g of parts(buildShip())) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      for (const a of [g.attributes.position, g.attributes.normal]) expect(Array.from(a.array).every(Number.isFinite)).toBe(true);
    }
    expect(box.max.z - box.min.z).toBeGreaterThan(115);
    expect(box.max.z - box.min.z).toBeLessThan(140);
    expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(1);
    expect(-box.min.z).toBeGreaterThan(box.max.z);
  });
  it('is one hull and one mesh of fittings, light on phones', () => {
    const cost = (q: 'low' | 'high'): number => {
      active.q = QUALITY[q];
      return parts(buildShip()).reduce((t, g) => t + g.index!.count / 3, 0);
    };
    expect(cost('low')).toBeLessThan(22000);
    expect(cost('high')).toBeLessThan(48000);
  });
  it('shows the outside of every plate, wing and fin', () => {
    const [g] = parts(buildShip()), p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, t = new THREE.Triangle(), face = new THREE.Vector3(), v = new THREE.Vector3();
    let wrong = 0;
    for (let i = 0; i < g.index!.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => g.index!.getX(i + k));
      t.setFromAttributeAndIndices(p, a, b, c);
      if (t.getArea() > 1e-5 && t.getNormal(face).dot(v.fromBufferAttribute(n, a)) < 0) wrong++;
    }
    expect(wrong).toBe(0);
    // The starboard wing has a top that looks up and an underside that looks down.
    const wing = Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getX(i) > 17.4 && p.getX(i) < 19 && p.getZ(i) > 26 && p.getZ(i) < 40);
    for (const i of wing) expect(Math.sign(n.getY(i)) * (p.getY(i) + 0.05)).toBeGreaterThan(-0.35);
    for (const side of [1, -1]) expect(wing.some((i) => n.getY(i) * side > 0.8 && p.getY(i) * side > 0.5)).toBe(true);
  });
  it('curves pass through their cross-sections, and point outward', () => {
    const l = new Loft([{ z: 0, w: 2, top: 1, bot: 1 }, { z: 5, w: 3, top: 2, bot: 1 }, { z: 9, w: 3, top: 2, bot: 1.5 }]);
    expect(l.at(5, Math.PI / 2).y).toBeCloseTo(2, 1);
    expect(l.at(5, 0).x).toBeCloseTo(3, 0);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, q = l.at(4, a), n = l.normal(4, a);
      expect(n.x * q.x + n.y * q.y).toBeGreaterThan(0);
      expect(l.at(4, a, 0.5).distanceTo(q)).toBeCloseTo(0.5, 5);
      expect(l.at(8, a).length()).toBeLessThan(9.2);
    }
  });
  it('leaves its map trail from the two main engine bells', () => {
    const ship = buildShip(), p = (ship.getObjectByName('engines') as THREE.Mesh).geometry.attributes.position, v = new THREE.Vector3();
    for (const n of TRAIL.nozzles) {
      let near = Infinity;
      for (let i = 0; i < p.count; i++) near = Math.min(near, v.fromBufferAttribute(p, i).distanceTo(new THREE.Vector3(...n)));
      expect(near).toBeLessThan(6);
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
  it('dust is told where each planet in the plane is, so that it can lie in its shadow; a tilted orbit casts none', () => {
    const dust = new DustDisc(), mat = (dust.group.getObjectByName('dust') as THREE.Mesh).material as THREE.ShaderMaterial, bodies = mat.uniforms.uBody.value as THREE.Vector3[];
    const flat = PLANETS.filter((p) => !p.inclination), tilted = PLANETS.filter((p) => p.inclination);
    expect(tilted.length).toBeGreaterThan(0);
    expect(bodies.length).toBe(flat.length);
    // Nothing is in shadow until a planet has been placed: a radius of nought is skipped by the shader.
    expect(bodies.every((b) => b.z === 0)).toBe(true);
    flat.forEach((p, i) => dust.cast(p.id, 10 + i, -20 - i, p.size * 2));
    flat.forEach((p, i) => expect(bodies[i].toArray(), p.id).toEqual([10 + i, -20 - i, p.size * 2]));
    const before = bodies.map((b) => b.toArray());
    for (const p of tilted) dust.cast(p.id, 1, 2, 3);
    dust.cast('nowhere', 1, 2, 3);
    expect(bodies.map((b) => b.toArray())).toEqual(before);
    expect(mat.fragmentShader).toContain(`uBody[${flat.length}]`);
    const S = MAP_DUST.shadow;
    expect(S.dark).toBeGreaterThan(0.5);
    expect(S.dark).toBeLessThanOrEqual(1);
    expect(S.edge[0]).toBeGreaterThan(S.edge[1]);
    expect(S.taper).toBeLessThan(1);
  });
  it('close up the dust breaks into ringlets, which fade out before they are finer than a pixel; low quality draws fewer', () => {
    const F = MAP_DUST.fine, look = (q: keyof typeof QUALITY): Record<string, THREE.IUniform> => {
      active.q = QUALITY[q];
      return ((new DustDisc().group.getObjectByName('dust') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
    };
    const low = look('low'), mid = look('medium');
    active.q = QUALITY.medium;
    expect(low.uFineOct.value).toBeLessThan(mid.uFineOct.value);
    expect(low.uHairOct.value).toBe(0);
    expect(mid.uHairOct.value).toBeGreaterThan(0);
    expect(F.px[0]).toBeLessThan(F.px[1]);
    // A ringlet is about 1 / rings map units wide, and the thinnest that is still drawn should cover two pixels or more.
    expect(1 / F.rings).toBeGreaterThan(F.px[1] * 2);
    // At the starting zoom a pixel is about a tenth of a map unit, at the widest more than one: ringlets show only close up.
    const perPixel = (zoom: number): number => (2 * zoom * Math.tan((25 * Math.PI) / 180)) / 720;
    expect(perPixel(MAP.zoomStart)).toBeLessThan(F.px[0]);
    expect(perPixel(MAP.zoomMax)).toBeGreaterThan(F.px[1]);
    expect(F.floor).toBeLessThan(0.5);
    expect(F.dim).toBeLessThanOrEqual(1);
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
