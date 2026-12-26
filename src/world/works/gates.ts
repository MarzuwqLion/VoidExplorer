import * as THREE from 'three';
import { GATE } from '../../data/works';
import type { SoundId } from '../../data/sounds';
import type { BoxPrim } from '../level';
import { Kit } from '../models/kit';
import { kitMaterial } from '../models/registry';
import { gateLeaf } from '../models/works';

export type Hear = (id: SoundId, at: THREE.Vector3Like) => void;
export const smooth = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

interface Gate {
  mesh: THREE.InstancedMesh;
  free: THREE.BufferGeometry;
  at: THREE.Vector3;
  axis: THREE.Vector3;
  yaw: number;
  /** How far a leaf travels (m). */
  run: number;
  /** Seconds since it was opened, below 0 while it is shut. */
  t: number;
  puff: number;
}

/** Sliding gates: two leaves that part into their posts. Each gate is one draw call, and its leaves are cut off inside the posts. */
export class Gates {
  readonly group = new THREE.Group();
  private gates = new Map<string, Gate>();
  private m = new THREE.Matrix4();
  private turn = new THREE.Matrix4();

  constructor(prims: BoxPrim[]) {
    for (const p of prims) {
      // Leaves run along the longer side.
      const turned = p.d > p.w, w = turned ? p.d : p.w, d = turned ? p.w : p.d, yaw = (p.rotY ?? 0) + (turned ? Math.PI / 2 : 0);
      const leaf = (lamp: number): THREE.BufferGeometry => {
        const k = new Kit();
        gateLeaf(k, w, p.h, d, 1, lamp);
        return k.build();
      };
      const at = new THREE.Vector3(p.x, p.y ?? 0, p.z), axis = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), mat = kitMaterial();
      mat.clippingPlanes = [1, -1].map((s) => new THREE.Plane().setFromNormalAndCoplanarPoint(axis.clone().multiplyScalar(-s), at.clone().addScaledVector(axis, s * (w / 2 + GATE.cut))));
      mat.clipShadows = true;
      const mesh = new THREE.InstancedMesh(leaf(GATE.locked), mat, 2);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = p.id!;
      const g: Gate = { mesh, free: leaf(GATE.free), at, axis, yaw, run: w / 2 - GATE.keep, t: -1, puff: 0 };
      this.gates.set(p.id!, g);
      this.pose(g, 0);
      this.group.add(mesh);
    }
  }

  private pose(g: Gate, k: number): void {
    for (let i = 0; i < 2; i++) {
      this.turn.makeRotationY(g.yaw + i * Math.PI);
      g.mesh.setMatrixAt(i, this.m.makeTranslation(g.run * k, 0, 0).premultiply(this.turn).setPosition(g.at.x + (i ? -1 : 1) * g.axis.x * g.run * k, g.at.y, g.at.z + (i ? -1 : 1) * g.axis.z * g.run * k));
    }
    g.mesh.instanceMatrix.needsUpdate = true;
    g.mesh.computeBoundingSphere();
  }
  /** How far open a gate is, 0 to 1. */
  opened(id: string): number {
    const g = this.gates.get(id);
    return !g || g.t < 0 ? 0 : smooth((g.t - GATE.unlock) / GATE.time);
  }

  /** Open a gate. at once: it simply stands open, as when a level loads with it open. */
  open(id: string, atOnce: boolean, hear: Hear): void {
    const g = this.gates.get(id);
    if (!g || g.t >= 0) return;
    g.mesh.geometry.dispose();
    g.mesh.geometry = g.free;
    g.t = atOnce ? GATE.unlock + GATE.time : 0;
    if (atOnce) this.pose(g, 1);
    else hear('gate_unlock', g.at);
  }

  /** puff: dust at a point under a moving leaf. */
  update(dt: number, puff: (at: THREE.Vector3) => void, hear: Hear): void {
    const end = GATE.unlock + GATE.time;
    for (const g of this.gates.values()) {
      if (g.t < 0 || g.t >= end) continue;
      const was = g.t;
      g.t = Math.min(end, g.t + dt);
      if (was < GATE.unlock && g.t >= GATE.unlock) hear('gate_slide', g.at);
      if (g.t < GATE.unlock) continue;
      const k = smooth((g.t - GATE.unlock) / GATE.time);
      this.pose(g, k);
      g.puff -= dt;
      if (g.puff <= 0 && k < 0.97) {
        g.puff = GATE.puff;
        for (const s of [1, -1]) puff(g.at.clone().addScaledVector(g.axis, s * (g.run * k + 0.2 + Math.random() * 0.5)).setY(g.at.y + 0.06));
      }
      if (g.t >= end) hear('gate_stop', g.at);
    }
  }

  dispose(): void {
    for (const g of this.gates.values()) {
      g.mesh.geometry.dispose();
      if (g.t < 0) g.free.dispose();
      (g.mesh.material as THREE.Material).dispose();
    }
  }
}
