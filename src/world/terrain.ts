import * as THREE from 'three';
import { outerLand } from './outerLand';
import { TERRAIN_PATCHES, TERRAIN_SHADE } from '../data/ambience';
import { COVER } from '../data/flora';
import { active } from '../core/quality';
import { valueNoise } from '../core/rng';
import { terrainMaterial } from './terrainMaterial';
import type { BedLook, SurfId } from '../data/surfaces';

export interface TerrainDef {
  min: number;
  max: number;
  /** Metres per vertex. */
  step: number;
  height: (x: number, z: number) => number;
  color: (x: number, z: number, h: number, slope: number) => THREE.Color;
  /** The three ground surfaces and how much of each shows at a point. The third also covers steep faces. */
  layers: [SurfId, SurfId, SurfId];
  mix: (x: number, z: number, h: number, slope: number) => [number, number, number];
  /** Grass grows on the first layer. */
  grass?: boolean;
  /** Typical colours of the rock and the first layer, so the border between them is as crisp in colour as in texture. */
  border?: { rock: THREE.Color; soil: THREE.Color };
  /** Rock walls painted in formations of different colours, with growth on their ledges. */
  beds?: BedLook;
  /** Colour of the snow that settles on ledges and gentle faces. */
  snow?: number;
  /** Extra visual ring beyond the playable area (m). */
  skirt?: number;
  /** Height of the land beyond the square, given what `height` says there and the distance from the square. */
  outer?: (x: number, z: number, near: number, far: number) => number;
}

/** Sample a height function into a grid. Returns trimesh arrays for physics. */
export function terrainArrays(d: TerrainDef): { verts: Float32Array; idx: Uint32Array; n: number } {
  const n = Math.round((d.max - d.min) / d.step) + 1;
  const verts = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = d.min + i * d.step, z = d.min + j * d.step;
      verts.set([x, d.height(x, z), z], (j * n + i) * 3);
    }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, e = c + 1;
      idx.set([a, c, b, b, c, e], k);
      k += 6;
    }
  return { verts, idx, n };
}

/** Height of the ground as it is drawn: flat triangles between grid points, which cut below the true height on ridges. Heights already sampled can be handed in, which is far quicker. */
export function drawnGround(d: TerrainDef, a?: { verts: Float32Array; n: number }): (x: number, z: number) => number {
  const at = (i: number, j: number): number => (a && i >= 0 && j >= 0 && i < a.n && j < a.n ? a.verts[(j * a.n + i) * 3 + 1] : d.height(d.min + i * d.step, d.min + j * d.step));
  return (x, z) => {
    const u = (x - d.min) / d.step, v = (z - d.min) / d.step, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, b = at(i + 1, j), c = at(i, j + 1);
    if (s + t < 1) return at(i, j) * (1 - s - t) + b * s + c * t;
    return at(i + 1, j + 1) * (s + t - 1) + c * (1 - s) + b * (1 - t);
  };
}

/** Visual terrain mesh with vertex colors, plus coarser land out to the horizon. */
export function buildTerrainMesh(d: TerrainDef, arrays = terrainArrays(d)): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arrays.verts, 3));
  geo.setIndex(new THREE.BufferAttribute(arrays.idx, 1));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  if (d.skirt) edgeNormals(d, nor, arrays.n);
  const col = new Float32Array(arrays.verts.length), mix = new Float32Array(arrays.verts.length);
  const n = arrays.n, T = TERRAIN_SHADE;
  for (let i = 0; i < arrays.verts.length / 3; i++) {
    const x = arrays.verts[i * 3], y = arrays.verts[i * 3 + 1], z = arrays.verts[i * 3 + 2];
    const slope = 1 - nor.getY(i);
    const c = d.color(x, z, y, slope);
    mix.set(d.mix(x, z, y, slope), i * 3);
    // Creases darken and crests lighten (curvature from the grid neighbours); fine noise breaks up flat colour.
    const gi = i % n, gj = Math.floor(i / n);
    const h = (a: number, b: number) => arrays.verts[(Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))) * 3 + 1];
    const lap = (h(gi - 2, gj) + h(gi + 2, gj) + h(gi, gj - 2) + h(gi, gj + 2)) / 4 - y;
    const k = 1 - Math.min(T.crease, Math.max(0, lap) * T.crease) + Math.min(T.ridge, Math.max(0, -lap) * T.ridge) + (valueNoise(x * T.variationScale, z * T.variationScale, 17) - 0.5) * T.variation;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMix', new THREE.BufferAttribute(mix, 3));
  if (d.snow !== undefined) geo.setAttribute('aSteep', new THREE.BufferAttribute(steepest(arrays), 1));
  const m = terrainMaterial(d.layers, d.grass ? active.q.grassRange * (1 + COVER.ahead) : 0, d.snow, d.border, d.beds);
  for (const p of patches(geo, n)) {
    const mesh = new THREE.Mesh(p, m);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    g.add(mesh);
  }
  if (d.skirt) {
    for (const side of outerLand(d, d.skirt, geo)) {
      const mesh = new THREE.Mesh(side, m);
      mesh.receiveShadow = true;
      mesh.name = 'outer';
      g.add(mesh);
    }
  }
  return g;
}

/** For every point of the ground, how steep the steepest face at it is: 0 is level, 1 upright. */
export function steepest({ verts, idx }: { verts: Float32Array; idx: Uint32Array }): Float32Array {
  const out = new Float32Array(verts.length / 3);
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2], vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = 1 - Math.abs(ny) / Math.hypot(nx, ny, nz);
    for (const i of [idx[k], idx[k + 1], idx[k + 2]]) out[i] = Math.max(out[i], s);
  }
  return out;
}

/** Points on the map's edge only have faces on one side. Judge them by the ground on both, since land goes on out there. */
function edgeNormals(d: TerrainDef, nor: THREE.BufferAttribute, n: number): void {
  const e = d.step, v = new THREE.Vector3();
  const set = (i: number, j: number): void => {
    const x = d.min + i * e, z = d.min + j * e;
    v.set(d.height(x - e, z) - d.height(x + e, z), 2 * e, d.height(x, z - e) - d.height(x, z + e)).normalize();
    nor.setXYZ(j * n + i, v.x, v.y, v.z);
  };
  for (let k = 0; k < n; k++) for (const [i, j] of [[k, 0], [k, n - 1], [0, k], [n - 1, k]]) set(i, j);
}

/** The ground cut into squares over one shared set of points, so squares out of view cost nothing. */
function patches(geo: THREE.BufferGeometry, n: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], cells = n - 1, P = TERRAIN_PATCHES, all = geo.index!.array, box = new THREE.Box3(), v = new THREE.Vector3(), pos = geo.attributes.position as THREE.BufferAttribute;
  const cut = (k: number): number => Math.round((k * cells) / P);
  for (let pj = 0; pj < P; pj++)
    for (let pi = 0; pi < P; pi++) {
      const w = cut(pi + 1) - cut(pi), part = new Uint32Array(w * (cut(pj + 1) - cut(pj)) * 6);
      let k = 0;
      box.makeEmpty();
      for (let j = cut(pj); j < cut(pj + 1); j++, k += w * 6) {
        const from = (j * cells + cut(pi)) * 6, row = all.slice(from, from + w * 6);
        part.set(row, k);
        for (const i of row) box.expandByPoint(v.fromBufferAttribute(pos, i));
      }
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
      g.setIndex(new THREE.BufferAttribute(part, 1));
      g.boundingBox = box.clone();
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      out.push(g);
    }
  return out;
}
