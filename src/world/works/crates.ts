import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRATE } from '../../data/works';
import { glow } from '../materials';
import { kitMaterial } from '../models/registry';
import { crateBody, crateLid } from '../models/works';
import type { Hear } from './gates';

interface Crate {
  view: THREE.Group;
  lid: THREE.Mesh;
  lamp: THREE.MeshStandardMaterial;
  unlocked: boolean;
  /** How far open the lid is, 0 to 1. */
  open: number;
  want: number;
}

/** Supply crates: locked ones stay shut under a red lamp; unlocked ones open on their magazines and medkits when the commander comes near. */
export class Crates {
  readonly group = new THREE.Group();
  private list = new Map<string, Crate>();
  private body = crateBody();
  private top = crateLid();
  private lamps = mergeGeometries([-1, 1].map((s) => new THREE.CapsuleGeometry(0.02, 0.12, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.425, s * 0.338)));
  private mat = kitMaterial();

  add(id: string, at: THREE.Vector3): void {
    const view = new THREE.Group(), body = new THREE.Mesh(this.body, this.mat), lid = new THREE.Mesh(this.top, this.mat), lamp = glow(CRATE.locked, 2);
    body.castShadow = body.receiveShadow = lid.castShadow = lid.receiveShadow = true;
    lid.position.set(0, CRATE.hinge[0], CRATE.hinge[1]);
    lid.name = 'lid';
    view.add(body, lid, new THREE.Mesh(this.lamps, lamp));
    view.position.copy(at);
    view.name = 'crate-' + id;
    this.group.add(view);
    this.list.set(id, { view, lid, lamp, unlocked: false, open: 0, want: 0 });
  }
  unlock(id: string): void {
    const c = this.list.get(id);
    if (!c) return;
    c.unlocked = true;
    c.lamp.color.set(CRATE.free);
    c.lamp.emissive.set(CRATE.free);
  }
  unlocked(id: string): boolean {
    return !!this.list.get(id)?.unlocked;
  }
  /** How far open a crate's lid is, 0 to 1. */
  opened(id: string): number {
    return this.list.get(id)?.open ?? 0;
  }

  update(dt: number, p: THREE.Vector3, hear: Hear): void {
    for (const c of this.list.values()) {
      const want = c.unlocked && c.view.position.distanceTo(p) < CRATE.near ? 1 : 0;
      if (want !== c.want) hear('crate_latch', c.view.position);
      c.want = want;
      if (c.open === want) continue;
      c.open += (want - c.open) * Math.min(1, dt * CRATE.rate);
      if (Math.abs(want - c.open) < 0.002) c.open = want;
      // It tips back a little past where it comes to rest.
      c.lid.rotation.x = -CRATE.open * (c.open + 0.07 * Math.sin(c.open * Math.PI) * want);
    }
  }

  dispose(): void {
    for (const g of [this.body, this.top, this.lamps]) g.dispose();
    this.mat.dispose();
    for (const c of this.list.values()) c.lamp.dispose();
  }
}
