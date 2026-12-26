import * as THREE from 'three';
import { active } from '../core/quality';
import { buildEnemyVisual, type EnemyVisual } from '../world/models/enemyModels';
import type { Director } from './director';
import type { Enemy } from './enemy';
import { AI, MARKSMAN } from '../data/enemies';
import { GAIT } from '../data/gait';
import type { GroundFn } from '../world/fx';
import { HazardViews } from './hazardViews';
import { h } from '../ui/screens';
import { hostile } from '../world/figureLight';
import type { GroundAt } from '../world/models/gait';
import type { Landed } from '../world/models/limp';
import type { Solid } from '../world/models/ragdoll';

/** Visuals for enemies, projectiles, hazards and pickups, synced from the director each frame. */
export class EnemyViews {
  readonly group = new THREE.Group();
  private views = new Map<number, EnemyVisual>();
  private hazards: HazardViews;
  private at = new THREE.Vector3();
  private labels = new Map<number, HTMLElement>();
  /** Hit flash per enemy: the non-glowing materials it brightens, the flash level and the last flinch seen. */
  private flashes = new Map<number, { mats: THREE.MeshStandardMaterial[]; k: number; flinch: number; foe: number }>();

  private readonly footing: GroundAt | undefined;
  /** A body met the ground. */
  onLanded: ((l: Landed, who: Enemy) => void) | null = null;

  constructor(
    private dir: Director,
    private labelLayer: HTMLElement | null,
    ground?: GroundFn,
    private readonly solid?: Solid,
  ) {
    this.hazards = new HazardViews(dir, ground);
    this.footing = ground && ((x, z, y) => ground(x, y + GAIT.probe, z));
    this.group.add(this.hazards.group);
  }

  update(dt: number, alpha: number, showLabels: boolean, camera: THREE.Camera): void {
    this.hazards.begin(dt);
    const seen = new Set<number>();
    for (const e of this.dir.enemies) {
      if (e.removed && e.deadT > AI.fadeAfter + 1) continue;
      seen.add(e.uid);
      let v = this.views.get(e.uid);
      if (!v) {
        v = buildEnemyVisual(e.type);
        v.root.traverse((o) => (o as THREE.Mesh).isMesh && (o.castShadow = true));
        this.views.set(e.uid, v);
        this.group.add(v.root);
        const mats = new Set<THREE.MeshStandardMaterial>();
        v.root.traverse((o) => {
          const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (mm?.isMeshStandardMaterial && mm.emissive && mm.emissive.getHex() === 0) mats.add(mm);
        });
        this.flashes.set(e.uid, { mats: [...mats], k: 0, flinch: 0, foe: 0 });
      }
      const fl = this.flashes.get(e.uid);
      if (fl) {
        if (e.alive && e.flinch > fl.flinch + 0.3) fl.k = 1;
        fl.flinch = e.flinch;
        // The outline glow comes up as an enemy appears and drains from the dead.
        const foe = THREE.MathUtils.clamp(fl.foe + (e.alive ? dt : -dt) * AI.foeFade, 0, 1);
        if (foe !== fl.foe) for (const m of fl.mats) hostile(m, (fl.foe = foe));
        if (fl.k > 0) {
          fl.k = Math.max(0, fl.k - dt * AI.hitFlashDecay);
          const c = fl.k * AI.hitFlash;
          for (const m of fl.mats) m.emissive.setRGB(c, c * 0.92, c * 0.85);
        }
      }
      v.root.position.lerpVectors(e.prevPos, e.pos, alpha);
      // The distant mesh is lighter but still animates.
      v.setFar(e.alive && camera.position.distanceTo(v.root.position) > active.q.figureNear);
      let dy = e.yaw - e.prevYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.root.rotation.y = e.prevYaw + dy * alpha;
      v.update(dt, {
        state: e.alive ? (e.flinch > 0.6 && e.anim !== 'attack' ? 'flinch' : e.anim) : 'dead',
        stateT: e.alive ? e.stateT : e.deadT,
        speed: e.speedNow,
        dist: e.dist,
        flinch: e.flinch,
        hitFrom: e.lastHitFrom ?? undefined,
        glow: e.glow,
        crouch: e.crouch,
        aimPitch: e.aimPitch,
        weakOpen: e.weakOpen,
        deadT: e.deadT,
        ground: this.footing,
        blow: e.blow,
        solid: this.solid,
      });
      const down = v.landed?.();
      if (down) this.onLanded?.(down, e);
      if (!e.alive && e.deadT > AI.fadeAfter) v.setOpacity(Math.max(0, 1 - (e.deadT - AI.fadeAfter)));
      if (e.laser) this.hazards.laser(v.muzzle(this.at), e.laser, Math.min(1, e.stateT / MARKSMAN.charge));
    }
    for (const [uid, v] of this.views) {
      if (seen.has(uid)) continue;
      this.group.remove(v.root);
      v.root.traverse((o) => {
        const mm = o as THREE.SkinnedMesh;
        if (!mm.geometry?.userData.shared) mm.geometry?.dispose();
        mm.skeleton?.dispose();
        (mm.material as THREE.Material | undefined)?.dispose?.();
      });
      this.views.delete(uid);
      this.flashes.delete(uid);
    }
    this.hazards.end();
    this.syncLabels(showLabels, camera);
  }

  private syncLabels(show: boolean, camera: THREE.Camera): void {
    if (!this.labelLayer) return;
    const w = window.innerWidth, hh = window.innerHeight;
    const v = new THREE.Vector3();
    const alive = new Set<number>();
    if (show) {
      for (const e of this.dir.enemies) {
        if (!e.alive) continue;
        alive.add(e.uid);
        let l = this.labels.get(e.uid);
        if (!l) {
          l = h('div', 'map-label', '', this.labelLayer);
          l.style.color = '#ffb090';
          this.labels.set(e.uid, l);
        }
        v.set(e.pos.x, e.pos.y + e.def.height + 0.4, e.pos.z).project(camera);
        const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
        l.style.display = on ? 'block' : 'none';
        l.style.left = ((v.x + 1) / 2) * w + 'px';
        l.style.top = ((1 - v.y) / 2) * hh + 'px';
        l.textContent = e.type + ' ' + e.state + (e.token ? ' *' : '') + ' ' + Math.ceil(e.v.health + e.v.armor);
      }
    }
    for (const [uid, l] of this.labels) if (!alive.has(uid)) {
      l.remove();
      this.labels.delete(uid);
    }
  }
  dispose(): void {
    for (const l of this.labels.values()) l.remove();
    this.labels.clear();
  }
}
