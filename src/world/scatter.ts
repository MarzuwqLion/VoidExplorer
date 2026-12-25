import * as THREE from 'three';
import { active } from '../core/quality';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCATTER, SNOWDRESS } from '../data/ambience';
import { KORR } from '../data/layouts';
import { Rng, valueNoise } from '../core/rng';
import type { TerrainDef } from './terrain';
import type { PhysicsWorld } from './physics';
import type { BoxPrim, Prim } from './level';
import { rockGeometry } from './flora/rocks';
import { surface } from './surfaces';
import { Kit } from './models/kit';
import { kitMaterial } from './models/registry';
import { PEBBLE } from '../data/flora';

const UP = new THREE.Vector3(0, 1, 0);

/** Snow banked along a wall face: length runs on x, the bank slopes away along +z, with a wandering lip and feathered ends. */
function driftGeometry(length: number, height: number, seed: number): THREE.BufferGeometry {
  const nx = Math.max(4, Math.round(length / 0.28)), nz = 7, g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i), x = (u - 0.5) * length, n = valueNoise(x * 0.42 + seed, seed * 1.7, 12), e = Math.min(1, (Math.min(u, 1 - u) * length) / 1.1), end = e * (2 - e);
    const reach = SNOWDRESS.driftDepth * (0.45 + n) * end, lip = height * (0.25 + n * 1.1) * end;
    p.setXYZ(i, x, lip * (1 - v) * (1 - v) * (1 + 0.5 * v) + 0.02 * (1 - v), v * reach);
    // The foot of the bank thins out over the ground.
    col.set([1, 1, 1, 1 - Math.pow(Math.max(0, (v - 0.4) / 0.6), 1.5)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.computeVertexNormals();
  return g;
}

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
    // Snow banked along both long faces of everything that stands on the ground in the open.
    const drifts: THREE.BufferGeometry[] = [];
    prims.forEach((pr, i) => {
      if (pr.kind !== 'box' || pr.solid === false || pr.h < SNOWDRESS.minWall || pr.walk) return;
      const base = pr.y ?? 0;
      if (Math.abs(base - terrain.height(pr.x, pr.z)) > 0.6 || pr.id) return;
      const long = pr.w >= pr.d, L = long ? pr.w : pr.d, half = (long ? pr.d : pr.w) / 2, yaw = (pr.rotY ?? 0) + (long ? 0 : Math.PI / 2);
      for (const side of [0, Math.PI]) {
        const r = yaw + side, ox = Math.sin(r), oz = Math.cos(r);
        if (roofed(pr.x + ox * (half + 0.5), base, pr.z + oz * (half + 0.5)) || open(pr.x + ox * (half + 0.6), pr.z + oz * (half + 0.6), 3) === null) continue;
        const g = driftGeometry(L + 0.5, Math.min(SNOWDRESS.driftHeight, pr.h * 0.3), i * 3.1 + side);
        drifts.push(g.applyMatrix4(m4.compose(p.set(pr.x + ox * (half - 0.04), base, pr.z + oz * (half - 0.04)), q.setFromAxisAngle(UP, r), sc.setScalar(1))));
      }
    });
    if (drifts.length) {
      const merged = mergeGeometries(drifts);
      const mesh = new THREE.Mesh(merged, surface('snow', { color: SNOWDRESS.driftColor, space: 'world', vertexColors: true, transparent: true }));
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
