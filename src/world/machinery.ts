import * as THREE from 'three';
import { MACHINERY as M } from '../data/ambience';
import type { BoxPrim, Prim } from './level';
import { Kit } from './models/kit';
import { fanBlades, fanSpots, pressGap, pressRam } from './models/machines';
import { kitMaterial } from './models/registry';

/** How far the ram has come down, from 0 (open) to 1 (on the billet), at a share of its cycle. */
export function ramAt(k: number): number {
  const [fall, hit, lift, open] = M.press.beats, ease = (x: number): number => x * x * (3 - 2 * x);
  if (k < fall || k >= open) return 0;
  if (k < hit) return ((k - fall) / (hit - fall)) ** 2;
  return k < lift ? 1 : 1 - ease((k - lift) / (open - lift));
}

interface Press {
  ram: THREE.Mesh;
  y: number;
  gap: number;
  /** Where metal meets metal. */
  at: THREE.Vector3;
  t: number;
}

/** The parts of machines that move: radiator fans and press rams. Everything else about a machine is in its model. */
export class Machinery {
  readonly group = new THREE.Group();
  private fans: { mesh: THREE.Mesh; turn: number }[] = [];
  private presses: Press[] = [];

  /** onStrike hears every blow with a loudness from 0 to 1 by distance. */
  constructor(prims: readonly Prim[], private onStrike: (at: THREE.Vector3, loud: number) => void = () => undefined) {
    const all = prims.filter((p): p is BoxPrim => p.kind === 'box' && (p.model === 'generator' || p.model === 'press'));
    if (!all.length) return;
    const mat = kitMaterial();
    const put = (p: BoxPrim, g: THREE.BufferGeometry, at: THREE.Vector3, yaw: number): THREE.Mesh => {
      const m = new THREE.Mesh(g, mat), r = p.rotY ?? 0;
      m.position.copy(at).applyAxisAngle(THREE.Object3D.DEFAULT_UP, r).add(new THREE.Vector3(p.x, p.y ?? 0, p.z));
      m.rotation.order = 'YXZ';
      m.rotation.y = r + yaw;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    for (const p of all) {
      const k = new Kit();
      if (p.model === 'generator') {
        fanBlades(k, p);
        const g = k.build();
        for (const s of fanSpots(p)) this.fans.push({ mesh: put(p, g, new THREE.Vector3(...s.at), s.yaw), turn: M.fan });
      } else {
        pressRam(k, p);
        const ram = put(p, k.build(), new THREE.Vector3(), 0), { gap, top } = pressGap(p);
        ram.castShadow = true;
        this.presses.push({ ram, y: ram.position.y, gap, at: new THREE.Vector3(p.x, (p.y ?? 0) + top, p.z), t: 0 });
      }
    }
  }

  update(dt: number, player: THREE.Vector3): void {
    for (const f of this.fans) {
      f.mesh.visible = f.mesh.position.distanceTo(player) < M.reach;
      f.mesh.rotation.z = (f.mesh.rotation.z + f.turn * dt) % (Math.PI * 2);
    }
    for (const p of this.presses) {
      const before = p.t / M.press.period, d = p.at.distanceTo(player);
      p.t = (p.t + dt) % M.press.period;
      const now = p.t / M.press.period;
      p.ram.visible = d < M.reach;
      p.ram.position.y = p.y - p.gap * ramAt(now);
      if (before < M.press.beats[1] && now >= M.press.beats[1] && d < M.reach) this.onStrike(p.at, Math.max(0, 1 - d / M.press.heard) ** 2);
    }
  }
}
