import * as THREE from 'three';
import { ACID_LOOK as A, HAZARD_LOOK } from '../data/fx';
import type { Fx } from './fx';

const at = new THREE.Vector3();
/** A whole number of things for a share of one: 0.3 gives one about three times in ten. */
const some = (mean: number): number => Math.floor(mean) + (Math.random() < mean % 1 ? 1 : 0);

/** Acid lands: a crown of drops, a jet up the middle, vapour and a flash of green light. r: the pool's radius (m). */
export function acidSplash(fx: Fx, p: THREE.Vector3Like, r: number): void {
  const S = A.splash, c = HAZARD_LOOK.acid, y = p.y + 0.1;
  for (let i = 0; i < S.crown; i++) {
    const a = ((i + Math.random()) / S.crown) * Math.PI * 2, k = 0.6 + Math.random() * 0.8, x = Math.cos(a), z = Math.sin(a);
    fx.fling({ x: p.x + x * r * 0.25, y, z: p.z + z * r * 0.25 }, { x: x * S.out * k, y: S.up * (0.5 + Math.random() * 0.7), z: z * S.out * k }, c, S.life * (0.7 + Math.random() * 0.6), -12);
  }
  for (let i = 0; i < S.jet; i++) fx.fling({ x: p.x, y, z: p.z }, { x: (Math.random() - 0.5) * 1.2, y: S.up * (1 + Math.random() * 0.9), z: (Math.random() - 0.5) * 1.2 }, c, S.life, -12);
  fx.smoke.burst(at.set(p.x, p.y + 0.3, p.z), S.puffs, r * 1.6, A.fume.rise * 1.6, A.fume.life * 0.8, 0.5, A.fume.size[1] * 1.2, A.fume.alpha * 1.6, A.fume.color);
  fx.glow(p, c, S.power, S.time);
}

interface PoolLike {
  x: number;
  y: number;
  z: number;
  r: number;
  t: number;
}

/** Per drawn frame: fumes and hopping drops over each pool, and vapour behind each shot in flight. Both thin out as a pool dries. */
export class AcidFumes {
  private trail = 0;
  update(fx: Fx, dt: number, pools: readonly PoolLike[], lobs: readonly { pos: THREE.Vector3Like }[], poolTime: number): void {
    const F = A.fume, H = A.hop;
    this.trail += dt;
    if (this.trail >= A.trail) {
      this.trail %= A.trail;
      for (const l of lobs) fx.smoke.emit(l.pos, { x: 0, y: 0.2, z: 0 }, 0.55, 0.15, 0.65, F.alpha * 1.3, F.color);
    }
    for (const p of pools) {
      const left = Math.max(0, Math.min(1, (poolTime - p.t) * 1.5));
      const spot = (): { x: number; y: number; z: number } => {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * p.r * 0.8;
        return { x: p.x + Math.cos(a) * d, y: p.y + 0.12, z: p.z + Math.sin(a) * d };
      };
      for (let n = some(F.rate * dt * left); n > 0; n--) fx.smoke.emit(spot(), { x: (Math.random() - 0.5) * 0.5, y: F.rise * (0.7 + Math.random() * 0.6), z: (Math.random() - 0.5) * 0.5 }, F.life, F.size[0], F.size[1], F.alpha, F.color);
      for (let n = some(H.rate * dt * left); n > 0; n--) fx.fling(spot(), { x: (Math.random() - 0.5) * 0.8, y: H.speed * (0.5 + Math.random()), z: (Math.random() - 0.5) * 0.8 }, HAZARD_LOOK.acid, H.life);
    }
  }
}
