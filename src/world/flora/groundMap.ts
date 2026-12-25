import * as THREE from 'three';
import type { Prim } from '../level';
import type { TerrainDef } from '../terrain';

/** The terrain as textures, so the graphics chip can place grass by itself: height, colour, and where plants may grow. */
export interface GroundMap {
  height: THREE.DataTexture;
  color: THREE.DataTexture;
  grow: THREE.DataTexture;
  min: number;
  size: number;
  /** Vertices along one side of the height grid. */
  n: number;
}
/** Growth cells per metre. */
const RES = 2;

function tex(data: Uint16Array | Uint8Array, n: number, format: THREE.PixelFormat, type: THREE.TextureDataType): THREE.DataTexture {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n, format, type);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Read the visible terrain mesh, then clear a footprint under every prop that touches the ground. */
export function buildGroundMap(def: TerrainDef, geo: THREE.BufferGeometry, prims: Prim[], maxSlope: number): GroundMap {
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, mix = geo.attributes.aMix;
  const n = Math.round((def.max - def.min) / def.step) + 1, size = def.max - def.min, half = THREE.DataUtils.toHalfFloat;
  const h = new Uint16Array(n * n), c = new Uint16Array(n * n * 4), soil = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    h[i] = half(pos.getY(i));
    c.set([half(col.getX(i)), half(col.getY(i)), half(col.getZ(i)), half(1)], i * 4);
    const slope = 1 - nor.getY(i);
    soil[i] = Math.min(1, Math.max(0, (mix.getX(i) - 0.35) / 0.4)) * Math.min(1, Math.max(0, (maxSlope - slope) / 0.08));
  }
  const m = Math.round(size * RES) + 1, g = new Uint8Array(m * m);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const x = Math.min(n - 1.001, i / RES / def.step), z = Math.min(n - 1.001, j / RES / def.step), a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, k = b * n + a;
      g[j * m + i] = 255 * ((soil[k] * (1 - u) + soil[k + 1] * u) * (1 - v) + (soil[k + n] * (1 - u) + soil[k + n + 1] * u) * v);
    }
  for (const p of prims) {
    if (p.kind === 'ramp') continue;
    const y = p.y ?? def.height(p.x, p.z);
    if (y - def.height(p.x, p.z) > 0.7) continue;
    const round = p.kind === 'cyl' || p.kind === 'tree', hw = round ? p.r : p.w / 2, hd = round ? p.r : p.d / 2, a = round ? 0 : (p.rotY ?? 0), cos = Math.cos(a), sin = Math.sin(a);
    const pad = p.kind === 'rock' ? -0.25 : 0.12, R = Math.hypot(hw, hd) + 0.5;
    for (let j = Math.max(0, Math.floor((p.z - R - def.min) * RES)); j <= Math.min(m - 1, Math.ceil((p.z + R - def.min) * RES)); j++)
      for (let i = Math.max(0, Math.floor((p.x - R - def.min) * RES)); i <= Math.min(m - 1, Math.ceil((p.x + R - def.min) * RES)); i++) {
        const dx = def.min + i / RES - p.x, dz = def.min + j / RES - p.z, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        if (round ? Math.hypot(lx, lz) < hw + pad : Math.abs(lx) < hw + pad && Math.abs(lz) < hd + pad) g[j * m + i] = 0;
      }
  }
  return { height: tex(h, n, THREE.RedFormat, THREE.HalfFloatType), color: tex(c, n, THREE.RGBAFormat, THREE.HalfFloatType), grow: tex(g, m, THREE.RedFormat, THREE.UnsignedByteType), min: def.min, size, n };
}

/** How well plants grow at a point, 0 to 1. */
export function growAt(map: GroundMap, x: number, z: number): number {
  const d = map.grow.image as { data: Uint8Array; width: number }, i = Math.round((x - map.min) * RES), j = Math.round((z - map.min) * RES);
  return i < 0 || j < 0 || i >= d.width || j >= d.width ? 0 : d.data[j * d.width + i] / 255;
}
export function disposeGroundMap(m: GroundMap): void {
  m.height.dispose();
  m.color.dispose();
  m.grow.dispose();
}
