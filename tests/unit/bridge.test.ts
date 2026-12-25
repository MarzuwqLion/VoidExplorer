import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BRIDGE } from '../../src/data/layouts';
import { bowGeometry, bridgeShell } from '../../src/world/models/bridgeShell';
import { bridgePrims, bridgeScreens } from '../../src/world/bridgeLayout';
import { CLOUD_VEIL, PLANETS } from '../../src/data/planets';
import { SKIN_BAKE } from '../../src/world/planetPaint';
import { PLANET_KIND } from '../../src/world/planetShader';
import { buildPlanetMesh } from '../../src/world/planetMesh';
import type { BoxPrim } from '../../src/world/level';

const points = (g: THREE.BufferGeometry): THREE.Vector3[] => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i));

describe('bridge', () => {
  it('walls, frames and floor leave the walkable room clear', () => {
    const p = points(bridgeShell());
    expect(p.every((v) => Number.isFinite(v.x + v.y + v.z))).toBe(true);
    // Between ankle and head height the shell only occupies a thin band along the walls.
    const inside = p.filter((v) => v.y > 0.05 && v.y < 2 && Math.abs(v.x) < BRIDGE.halfX - 0.35 && Math.abs(v.z) < BRIDGE.halfZ - 0.35);
    expect(inside).toHaveLength(0);
  });
  it('the bow stays outside the glass and below eye level', () => {
    const p = points(bowGeometry());
    expect(Math.max(...p.map((v) => v.z))).toBeLessThan(BRIDGE.viewport.z);
    expect(Math.max(...p.map((v) => v.y))).toBeLessThan(1);
  });
  it('every screen sits on a station or a wall, facing the room', () => {
    const stations = bridgePrims().filter((p): p is BoxPrim => p.kind === 'box' && !!p.model);
    for (const s of bridgeScreens()) {
      const onStation = stations.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 0.6 && s.y > (b.y ?? 0) && s.y < (b.y ?? 0) + b.h + 0.2);
      const onWall = Math.abs(s.x) > BRIDGE.halfX - 0.3 || Math.abs(s.z) > BRIDGE.halfZ - 0.3;
      expect(onStation || onWall, s.kind).toBe(true);
      const n = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(s.pitch, s.yaw, 0, 'YXZ'));
      expect(n.y > 0.5 || n.x * -s.x + n.z * -s.z > 0, s.kind + ' faces in').toBe(true);
    }
  });
});

describe('planets', () => {
  it('every world has its own look, and only worlds with an atmosphere show air', () => {
    for (const p of PLANETS) {
      expect(PLANET_KIND[p.feature!], p.name).toBeDefined();
      const m = buildPlanetMesh(p, { renderer: null, as: 'map' });
      expect(!!m.getObjectByName('air'), p.name).toBe(!!p.air);
      expect(!!m.getObjectByName('rings'), p.name).toBe(!!p.rings);
    }
    // The painter has a branch for every kind of world.
    for (const k of Object.values(PLANET_KIND).filter((k) => k !== PLANET_KIND.glossy)) expect(SKIN_BAKE).toContain(`uKind == ${k}`);
    expect(PLANETS.filter((p) => CLOUD_VEIL[p.feature!]).every((p) => p.air)).toBe(true);
    const airless = PLANETS.filter((p) => p.atmosphere === 'None').map((p) => p.air);
    expect(airless.every((a) => !a)).toBe(true);
  });
});
