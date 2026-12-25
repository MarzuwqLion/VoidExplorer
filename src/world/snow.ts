import * as THREE from 'three';
import type { PhysicsWorld } from './physics';
import type { Prim } from './level';
import { SNOW, SNOW_ROOF } from '../data/tuning';
import { puffTexture } from './fxPools';

/** A flat piece above the ground: centre, half extents, yaw and underside height. */
export interface Overhead {
  x: number;
  z: number;
  hw: number;
  hd: number;
  rotY: number;
  y: number;
}
/** Roofs and decks large enough to keep snow off whatever is under them. */
export function snowRoofs(prims: readonly Prim[]): Overhead[] {
  return prims.flatMap((p) =>
    p.kind === 'box' && p.solid === false && (p.y ?? 0) >= SNOW_ROOF.minHeight && p.w * p.d >= SNOW_ROOF.minArea ? [{ x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2, rotY: p.rotY ?? 0, y: p.y ?? 0 }] : [],
  );
}

/**
 * Camera-following snowfall. Flakes under a roof are hidden: each 1 m cell around the player is probed once with an
 * upward ray from the walkable floor, and any flake below the first overhead surface in its cell is not drawn.
 */
export class Snow {
  readonly points: THREE.Points;
  private sim: Float32Array;
  private shown: Float32Array;
  private roofs = new Map<number, number>();
  private origin = new THREE.Vector3();
  /** Wind multiplier on the sideways drift; gusts raise it. */
  wind = 1;

  /**
   * @param overhead visual-only slabs (roofs without colliders) that also keep snow out, as centre, half extents,
   * yaw and underside height.
   */
  constructor(
    private physics: PhysicsWorld,
    private floorAt: (x: number, z: number) => number,
    private overhead: Overhead[] = [],
  ) {
    const n = SNOW.count;
    this.sim = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.sim.set([(Math.random() - 0.5) * SNOW.box, Math.random() * SNOW.height, (Math.random() - 0.5) * SNOW.box], i * 3);
    this.shown = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.shown, 3));
    const vary = new Float32Array(n);
    for (let i = 0; i < n; i++) vary[i] = SNOW.vary[0] + Math.random() ** 2 * (SNOW.vary[1] - SNOW.vary[0]);
    g.setAttribute('aVary', new THREE.BufferAttribute(vary, 1));
    // Soft round flakes of different sizes.
    const m = new THREE.PointsMaterial({ color: 0xe8f0ff, size: SNOW.size, map: puffTexture(), transparent: true, opacity: SNOW.opacity, depthWrite: false });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aVary;\nvoid main() {').replace('gl_PointSize = size;', 'gl_PointSize = size * aVary;');
    };
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  /** Height of the first surface above the floor in this cell, or -Infinity in the open. */
  roofAt(x: number, z: number): number {
    const cx = Math.floor(x), cz = Math.floor(z);
    const key = (cx + 4096) * 8192 + (cz + 4096);
    let r = this.roofs.get(key);
    if (r === undefined) {
      const fx = cx + 0.5, fz = cz + 0.5;
      const y0 = this.floorAt(fx, fz) + SNOW.probeLift;
      const hit = this.physics.ray({ x: fx, y: y0, z: fz }, { x: 0, y: 1, z: 0 }, SNOW.height);
      r = hit ? hit.point.y : Infinity;
      for (const o of this.overhead) {
        if (o.y < y0 || o.y >= r) continue;
        const c = Math.cos(o.rotY), s = Math.sin(o.rotY);
        const dx = fx - o.x, dz = fz - o.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) <= o.hw && Math.abs(lz) <= o.hd) r = o.y;
      }
      if (r === Infinity) r = -Infinity;
      this.roofs.set(key, r);
    }
    return r;
  }

  update(dt: number, centre: THREE.Vector3): void {
    this.origin.set(centre.x, centre.y - SNOW.below, centre.z);
    const s = this.sim, out = this.shown, half = SNOW.box / 2;
    for (let i = 0; i < s.length; i += 3) {
      let y = s[i + 1] - dt * SNOW.fall;
      if (y < 0) y += SNOW.height;
      let x = s[i] + dt * SNOW.drift * this.wind;
      if (x > half) x -= SNOW.box;
      s[i] = x;
      s[i + 1] = y;
      const wx = this.origin.x + x, wy = this.origin.y + y, wz = this.origin.z + s[i + 2];
      const hidden = wy < this.roofAt(wx, wz);
      out[i] = wx;
      out[i + 1] = hidden ? -9999 : wy;
      out[i + 2] = wz;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
