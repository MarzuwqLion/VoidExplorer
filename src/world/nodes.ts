import * as THREE from 'three';
import { active } from '../core/quality';
import type { NodeDef } from '../data/layouts';
import { NAMES } from '../data/names';
import { BULB } from '../data/flora';
import { HARVEST } from '../data/tuning';
import { Rng } from '../core/rng';
import { dimInHaze } from './haze';
import { glow } from './materials';
import { archLeaf, podGeometry } from './flora/plants';
import { rockGeometry } from './flora/rocks';
import type { Finish } from './meshBuilder';
import { Kit } from './models/kit';
import { kitMaterial } from './models/registry';

export const NODE_COLORS = { alloy: 0x8fa8c8, biomass: 0xb8d65a, isotopes: 0xc48cff };

const glowing = (color: number, glow: number): Finish => ({ color, surf: 'skin', rough: 0.15, glow });

/** Visual for a resource node: metal-veined ore, a pod plant, or a crystal cluster. */
export function buildNodeView(n: NodeDef): THREE.Group {
  const g = new THREE.Group(), k = new Kit(), c = NODE_COLORS[n.type], r = new Rng(Math.round(n.x * 31 + n.z * 17) + 5000);
  const stone = (color: number, count: number, size: number): void => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r.range(-0.3, 0.3), d = i ? size * 0.75 : 0, s = size * (i ? r.range(0.55, 0.85) : 1.15);
      k.at(rockGeometry(r.int(1, 40), active.q.id === 'low' ? 2 : 4).scale(s * 1.2, s, s * 1.2), { color, surf: 'rock' }, Math.cos(a) * d, -0.04, Math.sin(a) * d, 0, r.range(0, 6), 0);
    }
  };
  /** Six-sided prism with a pointed tip, leaning outward. */
  const crystal = (f: Finish, x: number, z: number, h: number, w: number, lean: number): void => {
    const a = Math.atan2(z, x), body = new THREE.CylinderGeometry(w * 0.92, w, h, 6).toNonIndexed(), tip = new THREE.ConeGeometry(w * 0.92, h * 0.38, 6).translate(0, h * 0.69, 0).toNonIndexed();
    for (const geo of [body, tip]) {
      geo.computeVertexNormals();
      k.at(geo.translate(0, h / 2 - 0.05, 0).rotateY(r.range(0, 1)).rotateZ(-lean).rotateY(-a), f, x, 0, z);
    }
  };
  if (n.type === 'alloy') {
    stone(0x565c66, 5, 0.5);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = r.range(0.12, 0.5);
      crystal({ color: 0xc4d4ea, surf: 'metal', rough: 0.18, metal: 0.95, glow: i % 3 === 0 ? 0.7 : 0.12 }, Math.cos(a) * d, Math.sin(a) * d, r.range(0.34, 0.75) * (1.2 - d), r.range(0.05, 0.1), d * 0.9);
    }
  } else if (n.type === 'biomass') {
    const low = active.q.id === 'low', base = new THREE.Color(0x24604a), tip = new THREE.Color(0x8fce58);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 4 + r.range(-0.15, 0.15), inner = i > 7, L = inner ? r.range(0.4, 0.55) : r.range(0.65, 0.95);
      archLeaf(k, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), L, L * 0.28, inner ? 1.5 : 0.7, base, tip, low ? 3 : 6, true);
    }
    // Ripe pods hang from bent stems, the ripest from the tallest.
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + 0.4, h = i ? r.range(0.55, 0.95) : 1.15, o = i ? r.range(0.26, 0.4) : 0.16, x = Math.cos(a), z = Math.sin(a), s = i ? r.range(0.085, 0.115) : 0.13;
      k.pipe({ color: 0x3c7a4c, surf: 'leaf' }, [[0, 0, 0], [x * o * 0.2, h * 0.6, z * o * 0.2], [x * o * 0.65, h * 1.03, z * o * 0.65], [x * o, h * 0.94, z * o]], 0.022, { sides: low ? 4 : 6 });
      k.at(podGeometry(s, low ? 6 : 9), { color: i ? c : 0xf4e070, surf: 'leaf', rough: 0.45, glow: BULB.node }, x * o, h * 0.94 - s * 1.25, z * o);
      for (let j = 0; j < 6; j++) {
        const b = (j / 6) * Math.PI * 2, d = new THREE.Vector3(Math.cos(b) * 0.95, -0.55, Math.sin(b) * 0.95).normalize();
        k.leaf(new THREE.Vector3(x * o, h * 0.95, z * o), d, new THREE.Vector3(-Math.sin(b), 0, Math.cos(b)), s * 1.5, s * 0.8, new THREE.Vector3(d.x, 0.5, d.z).normalize(), tip, base, { color: 0xffffff, surf: 'leaf' }, 0);
      }
    }
  } else {
    stone(0x3e3a48, 4, 0.36);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, d = i ? r.range(0.14, 0.42) : 0;
      crystal(glowing(i % 3 === 1 ? 0xe6c8ff : c, i % 3 === 1 ? 1.5 : 0.9), Math.cos(a) * d, Math.sin(a) * d, i ? r.range(0.4, 0.85) : 1.1, i ? r.range(0.06, 0.11) : 0.14, d * 1.1);
    }
  }
  k.shade((p) => Math.min(1, 0.55 + p.y * 1.6));
  const m = new THREE.Mesh(k.build(), kitMaterial());
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  g.name = n.id;
  return g;
}

export function nodeLabel(n: NodeDef): string {
  return 'Harvest ' + NAMES.resources[n.type];
}
export const HARVEST_TIME = HARVEST.holdTime;

/** Scanner beam from the commander's hand to a node while harvesting. */
export class ScanBeam {
  readonly mesh: THREE.Mesh;
  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.08, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
      dimInHaze(new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    this.mesh.visible = false;
  }
  set(from: THREE.Vector3 | null, to?: THREE.Vector3): void {
    if (!from || !to) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.mesh.position.copy(from);
    this.mesh.lookAt(to);
    this.mesh.scale.set(1, 1, from.distanceTo(to));
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.random() * 0.3;
  }
}

/** Ammo crate: ribbed case with a stepped lid, straps and a status lamp (red locked, green unlocked). */
export function buildCrate(): THREE.Group {
  const g = new THREE.Group(), k = new Kit(), body: Finish = { color: 0x55624a, surf: 'panel', rough: 0.6, metal: 0.3 }, dark: Finish = { color: 0x23292a, surf: 'metal' }, amber: Finish = { color: 0xf2a541, surf: 'paint' };
  k.box(body, 0, 0.27, 0, 1.06, 0.46, 0.66, 0.04).box(dark, 0, 0.05, 0, 1.12, 0.1, 0.72, 0.03).box(dark, 0, 0.5, 0, 1.12, 0.05, 0.72, 0.02).box(body, 0, 0.58, 0, 1.06, 0.12, 0.66, 0.05).box({ ...body, color: 0x414c39 }, 0, 0.65, 0, 0.8, 0.05, 0.44, 0.02);
  for (const s of [-1, 1]) {
    k.box(dark, s * 0.36, 0.33, 0, 0.09, 0.66, 0.71, 0.02).box(amber, 0, 0.27, s * 0.335, 0.44, 0.18, 0.03, 0.01).pipe(dark, [[s * 0.54, 0.34, -0.14], [s * 0.6, 0.3, 0], [s * 0.54, 0.34, 0.14]], 0.018);
    for (let i = 0; i < 4; i++) k.box(dark, -0.12 + i * 0.08, 0.27, s * 0.352, 0.025, 0.11, 0.01, 0.003);
    for (const x of [-0.36, 0.36]) k.box({ color: 0x9aa2a6, surf: 'metal' }, x, 0.5, s * 0.365, 0.12, 0.1, 0.04, 0.012);
  }
  const m = new THREE.Mesh(k.build(), kitMaterial());
  m.castShadow = m.receiveShadow = true;
  const lamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.12, 4, 10).rotateZ(Math.PI / 2), glow(0xff3020, 2));
  lamp.position.set(0, 0.69, 0);
  lamp.name = 'lamp';
  g.add(m, lamp);
  return g;
}
export function setCrateUnlocked(g: THREE.Group, on: boolean): void {
  const l = g.getObjectByName('lamp') as THREE.Mesh | undefined;
  if (l) {
    const m = l.material as THREE.MeshStandardMaterial;
    m.color.set(on ? 0x40ff70 : 0xff3020);
    m.emissive.set(on ? 0x40ff70 : 0xff3020);
  }
}

/** The survey beacon once it is lit: a column of light and the lamp at its foot. */
export function buildBeacon(base: THREE.Vector3): { beam: THREE.Mesh; lamp: THREE.Mesh } {
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 300, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.set(base.x, base.y + 150, base.z);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), glow(0x9fe8ff, 4));
  lamp.position.copy(base).y += 0.5;
  return { beam, lamp };
}
