import * as THREE from 'three';
import { active } from '../core/quality';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCATTER, SNOWDRESS } from '../data/ambience';
import { KORR } from '../data/layouts';
import { Rng, valueNoise } from '../core/rng';
import type { TerrainDef } from './terrain';
import type { PhysicsWorld } from './physics';
import type { BoxPrim, Prim } from './level';
import { driftGeometry, driftMaterial } from './drifts';
import { snowRoofs } from './snow';
import { padGeometry, snowPads } from './snowcaps';
import { hallBays } from './models/hall';
import { rockGeometry } from './flora/rocks';
import { surface } from './surfaces';
import { Kit } from './models/kit';
import { kitMaterial } from './models/registry';
import { PEBBLE } from '../data/flora';


function iceMaterial(): THREE.Material {
  const m = surface('ice', { color: SNOWDRESS.iceColor, space: 'world', rough: 0.1, transparent: true, opacity: 0.72 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -2;
  return m;
}

/** Bent plate, a length of pipe with its flange, and a bit of beam. */
function scrapGeometry(kind: number): THREE.BufferGeometry {
  const k = new Kit(), rust = { color: 0x7a4a30, surf: 'metal' as const, rough: 0.8 }, grey = { color: 0x5a6066, surf: 'panel' as const };
  if (kind === 0) k.box(grey, 0, 0.03, 0, 0.7, 0.03, 0.44, 0.01).box(grey, 0.42, 0.09, 0, 0.22, 0.03, 0.44, 0.01, [0, 0, 0.6]);
  else if (kind === 1) k.pipe(rust, [[-0.44, 0.045, 0], [0.4, 0.045, 0.02]], 0.05).pipe(grey, [[0.37, 0.045, 0.02], [0.42, 0.045, 0.021]], 0.092).pipe(grey, [[-0.12, 0.045, 0.008], [-0.04, 0.045, 0.01]], 0.062);
  else k.box(rust, 0, 0.09, 0, 0.8, 0.02, 0.16, 0.005).box(rust, 0, 0.01, 0, 0.8, 0.02, 0.16, 0.005).box(rust, 0, 0.05, 0, 0.8, 0.08, 0.02, 0.005);
  return k.build();
}

/**
 * Ground scatter for a planet: loose stones, scrap debris (Korr), snow drifts and ice (Korr).
 * Everything is instanced or merged; no shadows, no colliders.
 */
export function buildScatter(planet: 'amara' | 'korr', terrain: TerrainDef, physics: PhysicsWorld, prims: Prim[]): THREE.Group {
  const group = new THREE.Group();
  const S = SCATTER[planet];
  const rng = new Rng(planet === 'amara' ? 4242 : 5151);
  const E = SCATTER.extent;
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
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();

  if (S.pebbles) {
    const mesh = new THREE.InstancedMesh(rockGeometry(3, active.q.id === 'low' ? PEBBLE.lowDetail : PEBBLE.detail).scale(1.9, 1.1, 1.9), surface('rock', { space: 'world', vertexColors: true }), S.pebbles);
    let n = 0;
    for (let tries = 0; tries < S.pebbles * 6 && n < S.pebbles; tries++) {
      const x = (rng.next() * 2 - 1) * E, z = (rng.next() * 2 - 1) * E;
      if (slopeAt(x, z) > PEBBLE.slope) continue;
      const y = open(x, z);
      if (y === null) continue;
      const s = PEBBLE.size[0] + Math.pow(rng.next(), 3) * (PEBBLE.size[1] - PEBBLE.size[0]);
      q.setFromEuler(new THREE.Euler(rng.next() * 0.5, rng.next() * 6.28, rng.next() * 0.5));
      mesh.setMatrixAt(n, m4.compose(p.set(x, y - s * 0.15, z), q, sc.set(s * (0.8 + rng.next() * 0.6), s, s * (0.8 + rng.next() * 0.6))));
      mesh.setColorAt(n, col.set(S.pebbleColor).multiplyScalar(0.75 + rng.next() * 0.5));
      n++;
    }
    mesh.count = n;
    group.add(mesh);
  }

  if (S.debris) {
    const areas = [KORR.yard, { x0: KORR.dock.x0, x1: KORR.dock.x1, z0: KORR.dock.z0, z1: KORR.dock.z1 }];
    const kinds = [0, 1, 2].map((i) => new THREE.InstancedMesh(scrapGeometry(i), kitMaterial(), Math.ceil(S.debris / 3))), used = [0, 0, 0];
    for (let tries = 0, n = 0; tries < S.debris * 8 && n < S.debris; tries++) {
      const a = areas[n % areas.length], x = a.x0 + rng.next() * (a.x1 - a.x0), z = a.z0 + rng.next() * (a.z1 - a.z0), y = open(x, z, 0.6);
      if (y === null) continue;
      q.setFromEuler(new THREE.Euler((rng.next() - 0.5) * 0.3, rng.next() * 6.28, (rng.next() - 0.5) * 0.3));
      const w = SCATTER.debrisSize[0] + rng.next() * (SCATTER.debrisSize[1] - SCATTER.debrisSize[0]), k = n % 3;
      kinds[k].setMatrixAt(used[k], m4.compose(p.set(x, y - 0.01, z), q, sc.setScalar(w)));
      kinds[k].setColorAt(used[k]++, col.setScalar(0.6 + rng.next() * 0.6));
      n++;
    }
    kinds.forEach((m, i) => (m.count = used[i]));
    group.add(...kinds);
  }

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
  return group;
}
