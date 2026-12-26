import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCATTER, SNOWDRESS } from '../data/ambience';
import { Rng, valueNoise } from '../core/rng';
import type { TerrainDef } from './terrain';
import type { PhysicsWorld } from './physics';
import type { BoxPrim, Prim } from './level';
import { driftGeometry, driftMaterial } from './drifts';
import { snowRoofs } from './snow';
import { padGeometry, snowPads } from './snowcaps';
import { hallBays } from './models/hall';
import type { RockTop } from './flora/rocks';
import type { LodField } from './flora/lodField';
import { looseStones } from './stones';
import { heapBank, heaps, layScrap } from './scrap';
import { surface } from './surfaces';

function iceMaterial(): THREE.Material {
  const m = surface('ice', { color: SNOWDRESS.iceColor, space: 'world', rough: 0.1, transparent: true, opacity: 0.72 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -2;
  return m;
}

/**
 * What lies on the ground of a planet: loose stones, and on Korr scrap, snow drifts and ice. None of it has a collider.
 * The fields choose what to draw from the camera, so they need an update every frame.
 */
export function buildScatter(planet: 'amara' | 'korr', terrain: TerrainDef, physics: PhysicsWorld, prims: Prim[], top: RockTop | null): { group: THREE.Group; fields: LodField[] } {
  const group = new THREE.Group();
  const rng = new Rng(5151);
  const slopeAt = (x: number, z: number): number => {
    const dx = terrain.height(x + 0.5, z) - terrain.height(x - 0.5, z), dz = terrain.height(x, z + 0.5) - terrain.height(x, z - 0.5);
    return 1 - 1 / Math.sqrt(1 + dx * dx + dz * dz);
  };
  const floors = prims.filter((p): p is BoxPrim => p.kind === 'box' && p.model === 'floor');
  /** Ground y if this spot is open terrain (not under or on a prop), else null. */
  const open = (x: number, z: number, onSlab = 0.15): number | null => {
    const h = terrain.height(x, z);
    if (floors.some((f) => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2)) return null;
    const top = physics.ray({ x, y: h + 25, z }, { x: 0, y: -1, z: 0 }, 40)?.point.y ?? h;
    return top - h > onSlab ? null : top;
  };
  /** Something solid overhead (indoors or under a canopy). */
  const roofed = (x: number, y: number, z: number): boolean => !!physics.ray({ x, y: y + 0.3, z }, { x: 0, y: 1, z: 0 }, 40);
  const fields = looseStones(planet, terrain, open, prims, top, SCATTER.extent);

  if (planet === 'korr') {
    // Snow banked round everything that stands on the ground in the open.
    const drifts: THREE.BufferGeometry[] = [];
    const ground = { height: terrain.height, open: (x: number, z: number): boolean => { const y = open(x, z, 3); return y !== null && !roofed(x, y, z); } };
    for (const pr of prims) {
      if (pr.kind !== 'box' || pr.solid === false || pr.h < SNOWDRESS.minWall || (pr.walk && pr.model !== 'housing') || pr.id) continue;
      if (Math.abs((pr.y ?? 0) - terrain.height(pr.x, pr.z)) > 0.6) continue;
      // Kept clear in front of doors.
      const doors = pr.model === 'housing' ? hallBays(pr).filter((b) => b.canopy) : [];
      const g = driftGeometry(pr, doors.length ? { ...ground, open: (x, z) => ground.open(x, z) && !doors.some(({ canopy: c, right: r }) => Math.abs((x - c!.at[0]) * r.x + (z - c!.at[2]) * r.z) < c!.w / 2) } : ground);
      if (g) drifts.push(g);
    }
    // And settled on their tops.
    const roofs = snowRoofs(prims);
    for (const pad of snowPads(prims, terrain.height, (x, y, z) => roofed(x, y - 0.2, z))) drifts.push(padGeometry(pad, roofs));
    for (const h of heaps(prims)) drifts.push(heapBank(h, terrain.height));
    fields.push(...layScrap(terrain, open, prims));
    if (drifts.length) {
      const mesh = new THREE.Mesh(mergeGeometries(drifts), driftMaterial(terrain.layers[0]));
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    // Ice patches conformed to the ground in the open.
    const ice: THREE.BufferGeometry[] = [];
    for (let tries = 0; tries < 400 && ice.length < SNOWDRESS.icePatches; tries++) {
      const x = -80 + rng.next() * 170, z = -100 + rng.next() * 190;
      const gy = open(x, z);
      if (slopeAt(x, z) > 0.12 || gy === null || roofed(x, gy, z)) continue;
      const r = SNOWDRESS.iceRadius[0] + rng.next() * (SNOWDRESS.iceRadius[1] - SNOWDRESS.iceRadius[0]);
      const g = new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2), pa = g.attributes.position as THREE.BufferAttribute;
      let clear = true;
      for (let i = 0; i < pa.count; i++) {
        const a = Math.atan2(pa.getZ(i), pa.getX(i)), k = 0.62 + 0.75 * valueNoise(Math.cos(a) * 1.3 + x, Math.sin(a) * 1.3 + z, 23), vx = x + pa.getX(i) * k, vz = z + pa.getZ(i) * k;
        // A patch never climbs a wall or runs under a prop.
        clear &&= open(vx, vz) !== null;
        pa.setXYZ(i, vx, terrain.height(vx, vz) + 0.035, vz);
      }
      if (clear) ice.push(g);
    }
    if (ice.length) {
      const mesh = new THREE.Mesh(mergeGeometries(ice), iceMaterial());
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  group.traverse((o) => (o.castShadow = false));
  group.add(...fields.map((f) => f.group));
  return { group, fields };
}
