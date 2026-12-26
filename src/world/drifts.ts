import * as THREE from 'three';
import { SNOWDRESS as S } from '../data/ambience';
import { active } from '../core/quality';
import { valueNoise } from '../core/rng';
import { SURF, SURFACES, TERRAIN_BLEND, type SurfId } from '../data/surfaces';
import type { BoxPrim } from './level';
import { extendMaterial, surface } from './surfaces';

/** What the ground is like around an object. */
export interface DriftGround {
  height(x: number, z: number): number;
  /** Whether snow can lie at a spot: open ground with nothing over it. */
  open(x: number, z: number): boolean;
}
interface Foot { x: number; z: number; ox: number; oz: number }

/**
 * Snow that thins out as the ground's own snow does: where little is left, the stones of the surface beneath stand out of it. The
 * same textures are read at the same places as in terrainMaterial, so both show the same stones.
 */
export function driftMaterial(under: SurfId): THREE.MeshStandardMaterial {
  const m = surface('snow', { color: S.driftColor, space: 'world', vertexColors: true, transparent: true });
  return extendMaterial(m, 'drift:' + under, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
{
  float thin = diffuseColor.a + surfRead(vSurfP.zx / ${SURFACES.snow.size.toFixed(2)}, ${SURF.snow}.0).z * ${TERRAIN_BLEND.contrast.toFixed(2)};
  float bare = 1.0 - diffuseColor.a + surfRead(vSurfP.xz / ${SURFACES[under].size.toFixed(2)}, ${SURF[under]}.0).z * ${TERRAIN_BLEND.contrast.toFixed(2)};
  vec2 k = max(vec2(thin, bare) - max(thin, bare) + ${TERRAIN_BLEND.depth.toFixed(2)}, 0.0);
  diffuseColor.a = k.x / (k.x + k.y) * smoothstep(0.0, 0.06, diffuseColor.a);
}`);
  });
}

/** Points once round the foot of a w by d box, each with the way out from it. Corners fan out in `turns` steps. */
export function footline(w: number, d: number, step: number, turns: number): Foot[] {
  const a = w / 2, b = d / 2, out: Foot[] = [];
  const sides = [[-a, b, a, b, 0, 1], [a, b, a, -b, 1, 0], [a, -b, -a, -b, 0, -1], [-a, -b, -a, b, -1, 0]];
  sides.forEach(([x0, z0, x1, z1, ox, oz], k) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)), [, , , , nx, nz] = sides[(k + 1) % 4];
    for (let i = 0; i <= n; i++) out.push({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, ox, oz });
    for (let i = 1; i < turns; i++) {
      const t = (i / turns) * (Math.PI / 2);
      out.push({ x: x1, z: z1, ox: ox * Math.cos(t) + nx * Math.sin(t), oz: oz * Math.cos(t) + nz * Math.sin(t) });
    }
  });
  return out;
}

/**
 * Snow banked round the foot of one object in a single piece, so it never ends in a cut edge: scoured thin on the side the wind
 * comes from, deep in the shelter behind, and gone where something stands in the way or keeps the snow off. Null if none lies there.
 */
export function driftGeometry(p: BoxPrim, ground: DriftGround): THREE.BufferGeometry | null {
  // A wreck stands on its wheels, so snow blows in under it.
  const low = active.q.id === 'low', rows = low ? 4 : 6, under = p.model === 'rover' ? S.under : 0, foot = footline(p.w - under * 2, p.d - under * 2, low ? S.step[0] : S.step[1], low ? 2 : 4), n = foot.length;
  const c = Math.cos(p.rotY ?? 0), s = Math.sin(p.rotY ?? 0), size = Math.min(1, Math.max(S.least, Math.max(p.w, p.d) / 2)), top = Math.min(S.driftHeight, p.h * 0.32) * size;
  const span = Math.abs(p.w * c) + Math.abs(p.d * s);
  const at = foot.map((f) => ({ x: p.x + f.x * c + f.z * s, z: p.z - f.x * s + f.z * c, ox: f.ox * c + f.oz * s, oz: -f.ox * s + f.oz * c }));
  // A wall that runs into a cliff has no snow bank climbing the rock beside it.
  const rise = (x: number, z: number): number => Math.hypot(ground.height(x + 0.6, z) - ground.height(x - 0.6, z), ground.height(x, z + 0.6) - ground.height(x, z - 0.6)) / 1.2;
  // Probe about once a metre, then let the snow thin out toward anything in the way.
  const clear = new Float32Array(n);
  let last = 0;
  at.forEach((f, i) => {
    const q = at[last], again = i === 0 || Math.hypot(f.x - q.x, f.z - q.z) > S.probe || f.ox * q.ox + f.oz * q.oz < 0.9;
    if (again) last = i;
    clear[i] = again ? +ground.open(f.x + f.ox * S.reach, f.z + f.oz * S.reach) * (1 - THREE.MathUtils.smoothstep(rise(f.x, f.z), S.climb[0], S.climb[1])) : clear[last];
  });
  const room = clear.map((_, i) => (Math.min(clear[(i + n - 1) % n], clear[i], clear[(i + 1) % n]) + clear[(i + n - 2) % n] * clear[i] + clear[(i + 2) % n] * clear[i]) / 3);
  if (!room.some((v) => v > 0)) return null;
  const pos = new Float32Array(n * (rows + 1) * 3), col = new Float32Array(n * (rows + 1) * 4), idx: number[] = [];
  at.forEach((f, i) => {
    // How far to the lee a point lies decides the height, which has to be the same all round a corner; how far the bank reaches follows the way it faces.
    const wide = valueNoise(f.x * 0.42, f.z * 0.42, 12), tall = valueNoise(f.x * 0.55 + 40, f.z * 0.55, 31), lee = 0.5 + 0.5 * f.ox, shelter = 0.5 + (f.x - p.x) / span;
    const reach = S.driftDepth * size * (0.3 + wide * 0.95) * (0.5 + 0.8 * lee) * (0.25 + 0.75 * room[i]), lip = top * (0.35 + tall * 0.9) * (0.4 + 0.85 * shelter) * room[i];
    const x0 = f.x - f.ox * 0.04, z0 = f.z - f.oz * 0.04, y0 = ground.height(x0, z0), y1 = ground.height(x0 + f.ox * reach, z0 + f.oz * reach);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, k = i * (rows + 1) + j;
      pos.set([x0 + f.ox * reach * v, y0 + (y1 - y0) * v + lip * (1 - v) * (1 - v) * (1 + 0.5 * v) + 0.02 * (1 - v), z0 + f.oz * reach * v], k * 3);
      // The foot of the bank thins out over the ground.
      col.set([1, 1, 1, Math.min(1, room[i] * 1.6) * (1 - Math.pow(Math.max(0, (v - 0.35) / 0.65), 1.5))], k * 4);
    }
    const next = (i + 1) % n;
    if (room[i] <= 0 && room[next] <= 0) return;
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j, b = next * (rows + 1) + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
