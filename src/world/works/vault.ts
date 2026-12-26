import * as THREE from 'three';
import { VAULT } from '../../data/works';
import type { BoxPrim } from '../level';
import { Kit } from '../models/kit';
import { kitMaterial } from '../models/registry';
import { vaultDoor, vaultFrame, vaultSamples, vaultWheel, wheelAt } from '../models/works';
import { smooth, type Hear } from './gates';

const part = (draw: (k: Kit) => void, mat: THREE.Material): THREE.Mesh => {
  const k = new Kit();
  draw(k);
  const m = new THREE.Mesh(k.build(), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** The sample vault: its wheel spins, the door swings out on a lit cabinet, and the canisters inside are taken. */
export class Vault {
  readonly group = new THREE.Group();
  private door = new THREE.Group();
  private wheel: THREE.Mesh;
  private samples: THREE.Mesh;
  private mat = kitMaterial();
  private t = -1;
  private taken: (() => void) | null = null;
  readonly at: THREE.Vector3;

  constructor(p: BoxPrim) {
    this.at = new THREE.Vector3(p.x, p.y ?? 0, p.z);
    this.group.position.copy(this.at);
    this.group.rotation.y = p.rotY ?? 0;
    this.group.name = p.id!;
    this.samples = part((k) => vaultSamples(k, p.h, p.d), this.mat);
    this.wheel = part((k) => vaultWheel(k), this.mat);
    this.wheel.position.set(...wheelAt(p.h));
    this.door.position.set(VAULT.hinge[0], 0, p.d / 2 + VAULT.hinge[1]);
    this.door.add(part((k) => vaultDoor(k, p.h), this.mat), this.wheel);
    this.group.add(part((k) => vaultFrame(k, p.w, p.h, p.d), this.mat), this.samples, this.door);
  }
  /** How far the door has swung, 0 to 1. */
  get opened(): number {
    return this.t < 0 ? 0 : smooth((this.t - VAULT.spin) / VAULT.swing);
  }
  get emptied(): boolean {
    return !this.samples.visible;
  }

  /** Open it. taken is called when the hand has the samples. */
  open(taken: () => void, hear: Hear): void {
    if (this.t >= 0) return;
    this.t = 0;
    this.taken = taken;
    hear('vault_wheel', this.at);
  }

  /** True on the step a hand should go in for the samples. */
  update(dt: number, hear: Hear): boolean {
    if (this.t < 0 || (this.t > VAULT.take && this.t > VAULT.spin + VAULT.swing)) return false;
    const was = this.t, reach = VAULT.take - VAULT.before;
    this.t += dt;
    this.wheel.rotation.z = -VAULT.turns * smooth(this.t / VAULT.spin);
    if (was < VAULT.spin && this.t >= VAULT.spin) hear('vault_swing', this.at);
    this.door.rotation.y = VAULT.open * this.opened;
    if (this.t >= VAULT.take) this.finish();
    return was < reach && this.t >= reach;
  }
  /** Hand over whatever has not been handed over yet. */
  finish(): void {
    if (!this.taken) return;
    this.samples.visible = false;
    this.taken();
    this.taken = null;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.mat.dispose();
  }
}
