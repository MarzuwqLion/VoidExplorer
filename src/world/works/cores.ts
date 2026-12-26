import * as THREE from 'three';
import { CORE } from '../../data/works';
import { puffTexture } from '../fxPools';
import { dimInHaze } from '../haze';
import { kitMaterial } from '../models/registry';
import { relayCore } from '../models/works';
import { shaftMaterial, type ShaftUniforms } from './shaft';

/** wait: it stands in its nest but cannot be had yet. ready: it can be taken. gone: someone has it. */
export type CoreState = 'wait' | 'ready' | 'gone';

interface Core {
  view: THREE.Mesh;
  shaft: THREE.Mesh;
  spark: THREE.Sprite | null;
  u: ShaftUniforms;
  state: () => CoreState;
  home: THREE.Vector3;
  /** Seconds since a hand went out for it, below 0 if none has. */
  t: number;
  shine: number;
}

/** Relay cores standing in the nests: lit canisters under a shaft of light that beats once they can be taken, and that go into the hand that takes them. */
export class Cores {
  readonly group = new THREE.Group();
  readonly geometry = relayCore();
  readonly material = kitMaterial();
  private list: Core[] = [];
  private tex = puffTexture();
  private beam = new THREE.CylinderGeometry(CORE.shaft[2], CORE.shaft[1], CORE.shaft[0], 16, 1, true).translate(0, CORE.shaft[0] / 2, 0);
  private clock = 0;

  add(at: THREE.Vector3, state: () => CoreState): number {
    const view = new THREE.Mesh(this.geometry, this.material), i = this.list.length, shaft = new THREE.Mesh(this.beam, shaftMaterial(CORE.color, CORE.thin, i * 1.7)), u = (shaft.material as ReturnType<typeof shaftMaterial>).uniforms;
    view.castShadow = true;
    view.rotation.set(CORE.lean, i * 2.1 + 0.6, 0, 'YXZ');
    view.position.copy(at).y += CORE.lift;
    view.name = 'core' + (i + 1);
    shaft.position.copy(at).y += 0.1;
    let spark: THREE.Sprite | null = null;
    if (this.tex) {
      spark = new THREE.Sprite(dimInHaze(new THREE.SpriteMaterial({ map: this.tex, color: CORE.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
      spark.position.copy(view.position).add(new THREE.Vector3(0, 0.44, 0).applyEuler(view.rotation));
      spark.scale.setScalar(CORE.spark);
      this.group.add(spark);
    }
    this.group.add(view, shaft);
    this.list.push({ view, shaft, spark, u, state, home: view.position.clone(), t: -1, shine: 0 });
    return i;
  }
  /** A hand goes out for it. */
  take(i: number): void {
    const c = this.list[i];
    if (c && c.t < 0) c.t = 0;
  }
  /** Whether a core can still be seen. */
  shown(i: number): boolean {
    return !!this.list[i]?.view.visible;
  }

  /** hand: where the hand that takes them is. */
  update(dt: number, hand: THREE.Vector3): void {
    this.clock += dt;
    for (const c of this.list) {
      const s = c.state();
      if (c.view.visible && c.t >= 0) {
        c.t += dt;
        const k = Math.max(0, Math.min(1, (c.t - CORE.there) / CORE.take));
        c.view.position.lerpVectors(c.home, hand, k * k);
        c.view.scale.setScalar(1 - 0.8 * k);
        if (k >= 1) c.view.visible = false;
      } else if (s === 'gone') c.view.visible = false;
      // Dim while it cannot be had, beating once it can, and out as soon as a hand is on its way.
      const beat = 0.5 + 0.5 * Math.sin(this.clock * CORE.beat * Math.PI * 2 + c.home.x);
      const want = !c.view.visible || c.t >= 0 ? 0 : s === 'ready' ? CORE.strength[1] * (0.7 + 0.3 * beat) : CORE.strength[0];
      c.shine += (want - c.shine) * Math.min(1, dt * 5);
      c.u.uShine.value = c.shine;
      c.u.uTime.value += dt;
      c.shaft.visible = c.shine > 0.004;
      if (c.spark) {
        c.spark.visible = c.shaft.visible;
        c.spark.material.opacity = Math.min(1, c.shine * 1.6);
      }
    }
  }

  dispose(): void {
    for (const g of [this.geometry, this.beam]) g.dispose();
    this.material.dispose();
    for (const c of this.list) {
      (c.shaft.material as THREE.Material).dispose();
      c.spark?.material.dispose();
    }
    this.tex?.dispose();
  }
}
