import * as THREE from 'three';
import { BEACON, CORE, GATE, VAULT } from '../../data/works';
import type { Finish } from '../meshBuilder';
import { Kit } from './kit';

type V3 = [number, number, number];
const DARK: Finish = { color: 0x23292a, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x9098a0, surf: 'metal' };
const HAZARD: Finish = { color: 0xe0962a, surf: 'paint', rough: 0.55 };
const lit = (color: number, glow: number): Finish => ({ color, surf: 'skin', rough: 0.2, glow });
const TURN: V3 = [Math.PI / 2, 0, 0];

/**
 * One leaf of a sliding gate, from the middle of the gate (x = 0) out to x = s * w / 2. It is the same seen from either side,
 * and thin enough to run inside the wall beside it.
 */
export function gateLeaf(k: Kit, w: number, h: number, d: number, s: 1 | -1 = 1, lamp: number = GATE.locked): void {
  const L = w / 2, x = (s * L) / 2, n = Math.max(1, Math.round(L));
  k.box({ color: 0x4a5258, surf: 'panel' }, x, h / 2, 0, L - 0.04, h, d * 0.5, 0.05).box(DARK, s * 0.035, h / 2, 0, 0.05, h - 0.08, d * 0.56, 0.015);
  for (const z of [-1, 1]) {
    const f = (z * d) / 2;
    k.box(HAZARD, x, h * 0.62, f * 0.56, L - 0.16, h * 0.24, 0.05, 0.02);
    for (let i = 0; i < n * 2; i++) k.box({ color: 0x1c1f22, surf: 'paint' }, s * (0.1 + ((i + 0.5) / (n * 2)) * (L - 0.2)), h * 0.62, f * 0.56 + z * 0.027, 0.13, h * 0.27, 0.012, 0.003, [0, 0, z * 0.6]);
    for (const y of [0.12, h * 0.4, h * 0.84, h - 0.1]) k.box(STEEL, x, y, f * 0.6, L - 0.08, 0.13, 0.09, 0.03);
    k.box(STEEL, x, h * 0.25, f * 0.58, 0.1, h * 0.28, 0.07, 0.02, [0, 0, s * z * 0.7]);
    k.box(DARK, s * (L - 0.1), h / 2, f * 0.58, 0.12, h - 0.1, 0.07, 0.02);
  }
  // Half of the lock: the two leaves make it whole.
  const half = (r: number, deep: number, f: Finish): void => void k.at(new THREE.CylinderGeometry(r, r, deep, 14, 1, false, s > 0 ? 0 : Math.PI, Math.PI), f, 0, h * 0.5, 0, ...TURN);
  half(0.36, d * 0.84, STEEL);
  half(0.14, d * 0.9, lit(lamp, 3));
  k.box(DARK, s * 0.012, h * 0.5, 0, 0.02, 0.7, d * 0.82, 0.004);
}

/** Supply crate without its lid: open on top, with magazines and medkits in a lit tray. 1.06 by 0.66 m, rim at 0.5 m. */
export function crateBody(): THREE.BufferGeometry {
  const k = new Kit(), body: Finish = { color: 0x55624a, surf: 'panel', rough: 0.6, metal: 0.3 }, amber: Finish = { color: 0xf2a541, surf: 'paint' }, foam: Finish = { color: 0x191c1e, surf: 'fabric', rough: 0.95 };
  k.box(DARK, 0, 0.05, 0, 1.12, 0.1, 0.72, 0.03).box(foam, 0, 0.3, 0, 0.99, 0.2, 0.59, 0.01);
  for (const s of [-1, 1]) {
    k.box(body, 0, 0.27, s * 0.31, 1.06, 0.46, 0.04, 0.02).box(body, s * 0.51, 0.27, 0, 0.04, 0.46, 0.6, 0.02);
    k.box(DARK, 0, 0.5, s * 0.335, 1.12, 0.05, 0.05, 0.015).box(DARK, s * 0.535, 0.5, 0, 0.05, 0.05, 0.72, 0.015);
    k.box(amber, 0, 0.27, s * 0.335, 0.44, 0.18, 0.03, 0.01).pipe(DARK, [[s * 0.54, 0.34, -0.14], [s * 0.6, 0.3, 0], [s * 0.54, 0.34, 0.14]], 0.018);
    for (let i = 0; i < 4; i++) k.box(DARK, -0.12 + i * 0.08, 0.27, s * 0.352, 0.025, 0.11, 0.01, 0.003);
    for (const x of [-0.36, 0.36]) k.box(DARK, x, 0.27, s * 0.34, 0.09, 0.5, 0.03, 0.01).box({ color: 0x9aa2a6, surf: 'metal' }, x, 0.47, s * 0.365, 0.12, 0.06, 0.03, 0.01);
  }
  // Magazines stand in the foam on the left, medkits lie on the right, under a strip of light.
  const mag: Finish = { color: 0x2c3136, surf: 'metal', rough: 0.45 }, brass: Finish = { color: 0xd9a441, surf: 'metal', rough: 0.3, metal: 0.9 };
  for (let i = 0; i < 6; i++) for (const z of [-0.14, 0.02, 0.18]) {
    const x = -0.42 + i * 0.085;
    k.box(mag, x, 0.42, z, 0.05, 0.12, 0.12, 0.008, [0.12, 0, 0]).box(brass, x, 0.483, z + 0.008, 0.03, 0.012, 0.07, 0.003, [0.12, 0, 0]);
  }
  for (const [x, z, a] of [[0.25, -0.12, 0.08], [0.3, 0.14, -0.12]] as V3[]) {
    k.box({ color: 0xe4e8e6, surf: 'paint', rough: 0.5 }, x, 0.44, z, 0.3, 0.09, 0.2, 0.02, [0, a, 0]);
    for (const [w, d] of [[0.13, 0.04], [0.04, 0.13]]) k.box(lit(0x40ff70, 0.9), x, 0.487, z, w, 0.006, d, 0.001, [0, a, 0]);
  }
  k.box(lit(0xffe2b0, 2.2), 0, 0.455, -0.283, 0.78, 0.02, 0.015, 0.004);
  return k.build();
}

/** The crate's lid, hinged along x at the origin and reaching forward (+z) from there. */
export function crateLid(): THREE.BufferGeometry {
  const k = new Kit(), body: Finish = { color: 0x55624a, surf: 'panel', rough: 0.6, metal: 0.3 };
  k.box(body, 0, 0.065, 0.33, 1.06, 0.12, 0.66, 0.05).box({ ...body, color: 0x414c39 }, 0, 0.135, 0.33, 0.8, 0.05, 0.44, 0.02).box({ color: 0x191c1e, surf: 'fabric', rough: 0.95 }, 0, 0.006, 0.33, 0.96, 0.02, 0.56, 0.005);
  for (const x of [-0.36, 0.36]) k.box(DARK, x, 0.068, 0.33, 0.09, 0.135, 0.69, 0.02).box({ color: 0x9aa2a6, surf: 'metal' }, x, 0.03, 0.685, 0.12, 0.09, 0.03, 0.01);
  for (const x of [-0.3, 0.3]) k.cyl(STEEL, x, 0.01, 0, 0.025, 0.16, { rot: [0, 0, Math.PI / 2], seg: 8 });
  return k.build();
}

/** A relay core: a lit rod in a cage between two caps, with a grip on top. It stands on the origin, 0.46 m tall. */
export function relayCore(): THREE.BufferGeometry {
  const k = new Kit(), cap: Finish = { color: 0x2f373b, surf: 'metal', rough: 0.5 };
  for (const y of [0.045, 0.385]) k.cyl(cap, 0, y, 0, 0.125, 0.09, { seg: 16, bevel: 0.02 }).cyl(HAZARD, 0, y, 0, 0.129, 0.025, { seg: 16, bevel: 0.004 });
  k.cyl(lit(CORE.color, CORE.glow), 0, 0.215, 0, 0.086, 0.27, { seg: 14, bevel: 0.01 }).cyl(STEEL, 0, 0.215, 0, 0.1, 0.03, { seg: 14, bevel: 0.006 }).cyl(lit(CORE.color, CORE.glow), 0, 0.432, 0, 0.075, 0.012, { seg: 14, bevel: 0.002 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    k.box(STEEL, Math.cos(a) * 0.108, 0.215, Math.sin(a) * 0.108, 0.022, 0.27, 0.022, 0.005, [0, -a, 0]);
  }
  k.pipe(STEEL, [[-0.07, 0.42, 0], [-0.06, 0.47, 0], [0.06, 0.47, 0], [0.07, 0.42, 0]], 0.012, { sides: 6 });
  return k.build();
}

/** Where socket i of the beacon's rack is, in the rack's own space. */
export const socketAt = (i: number): V3 => [0, 0.07, (i - 1) * BEACON.gap];

/** Three sockets for the relay cores on a plate, cabled to the mast (-x). */
export function coreRack(): THREE.BufferGeometry {
  const k = new Kit();
  k.box(DARK, 0, 0.03, 0, 0.36, 0.06, BEACON.gap * 2 + 0.38, 0.015);
  for (let i = 0; i < 3; i++) {
    const [x, , z] = socketAt(i);
    k.cyl(STEEL, x, 0.08, z, 0.165, 0.1, { seg: 18, bevel: 0.015 }).cyl({ color: 0x0c0f12, surf: 'metal' }, x, 0.128, z, 0.135, 0.012, { seg: 18 }).box(lit(0xffb040, 1.6), x + 0.15, 0.072, z, 0.02, 0.03, 0.07, 0.004);
    k.pipe({ color: 0x1b1d1f, surf: 'leather', rough: 0.8 }, [[x - 0.14, 0.06, z], [x - 0.3, 0.03, z * 0.6], [x - 0.5, 0.02, z * 0.2]], 0.016, { sides: 5 });
  }
  return k.build();
}

/** The vault's surround: a plate with a round opening over a lit cabinet with two shelves. Its front is at z = d / 2. */
export function vaultFrame(k: Kit, w: number, h: number, d: number): void {
  const wall: Finish = { color: 0x5c646c, surf: 'panel' }, inner: Finish = { color: 0x8a84a4, surf: 'metal', rough: 0.6, glow: 0.3 }, cy = h / 2, face = d / 2, thick = 0.14, r = VAULT.hole;
  const plate = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
  plate.holes.push(new THREE.Path().absarc(0, cy, r, 0, Math.PI * 2, true));
  k.at(new THREE.ExtrudeGeometry(plate, { depth: thick, bevelEnabled: false, curveSegments: 14 }), wall, 0, 0, face - thick);
  // The cabinet behind it.
  const deep = d - thick, zc = -face + deep / 2, half = r + 0.12;
  k.box({ ...inner, color: 0x6a6484 }, 0, cy, -face + 0.012, half * 2, half * 2, 0.024, 0.004);
  for (const s of [-1, 1]) {
    k.box(inner, s * half, cy, zc, 0.03, half * 2, deep, 0.006).box(inner, 0, cy + s * half, zc, half * 2, 0.03, deep, 0.006);
    k.box(wall, s * (half + (w / 2 - half) / 2), cy, zc, w / 2 - half, h, deep, 0.02).box(wall, 0, cy + s * (half + (cy - half) / 2), zc, half * 2, cy - half, deep, 0.02);
  }
  for (const y of SHELVES) k.box(STEEL, 0, cy + y, zc - 0.02, half * 2 - 0.06, 0.03, deep - 0.08, 0.006);
  k.box(lit(0xe6d4ff, 2.4), 0, cy + half - 0.05, zc, half * 1.5, 0.025, 0.04, 0.006);
  // Rim, hinge pin with its brackets, and a lamp.
  k.at(new THREE.TorusGeometry(r + 0.03, 0.03, 8, 40), STEEL, 0, cy, face);
  const [hx, hz] = VAULT.hinge;
  k.cyl(STEEL, hx, cy, face + hz, 0.026, 1.3, { seg: 8 });
  for (const s of [-1, 1]) k.box(DARK, hx + 0.02, cy + s * 0.62, face + hz * 0.5, 0.16, 0.08, hz + 0.1, 0.015);
  k.box(lit(0xff4a30, 3), -w * 0.4, h * 0.9, face + 0.01, 0.12, 0.08, 0.04, 0.015);
}
/** Height of the vault's shelves from the middle of the door (m). */
const SHELVES = [-0.42, 0.08];

/** Sample canisters on the vault's two shelves, in the frame's space. */
export function vaultSamples(k: Kit, h: number, d: number): void {
  const cy = h / 2, z = -d / 2 + (d - 0.14) / 2 - 0.02, cap: Finish = { color: 0x30363c, surf: 'metal', rough: 0.45 };
  SHELVES.forEach((s, row) => {
    const y = cy + s + 0.015;
    for (const x of row ? [-0.3, 0.02, 0.34] : [-0.38, -0.1, 0.2, 0.46]) k.cyl(cap, x, y + 0.03, z, 0.07, 0.06, { seg: 12 }).cyl(lit(VAULT.color, 1.9), x, y + 0.16, z, 0.052, 0.2, { seg: 12 }).cyl(cap, x, y + 0.285, z, 0.07, 0.05, { seg: 12 }).cyl(STEEL, x, y + 0.32, z, 0.025, 0.03, { seg: 8 });
  });
}

/** The round door, in the space of its hinge: the hinge is the y axis and the door reaches to -x. */
export function vaultDoor(k: Kit, h: number): void {
  const R = VAULT.plug, x = -VAULT.hinge[0], y = h / 2;
  const H = VAULT.hole - 0.02, plug: Finish = { color: 0x7d868e, surf: 'metal', rough: 0.45 };
  k.cyl({ color: 0x8c959d, surf: 'metal', rough: 0.35 }, x, y, 0.05, R, 0.14, { rot: TURN, seg: 40 }).cyl(plug, x, y, -0.07, H, 0.1, { rot: TURN, seg: 40 });
  // The inside of the door: the bolt work, with bars running out from a hub to lugs at the rim.
  k.cyl(DARK, x, y, -0.125, H * 0.8, 0.02, { rot: TURN, seg: 40 }).cyl(STEEL, x, y, -0.15, H * 0.26, 0.04, { rot: TURN, seg: 20 }).cyl(HAZARD, x, y, -0.175, H * 0.1, 0.02, { rot: TURN, seg: 12 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.26, c = Math.cos(a), s = Math.sin(a);
    k.box(STEEL, x + c * H * 0.52, y + s * H * 0.52, -0.145, H * 0.56, 0.05, 0.03, 0.008, [0, 0, a]).box(plug, x + c * H * 0.86, y + s * H * 0.86, -0.135, 0.13, 0.12, 0.05, 0.012, [0, 0, a]);
  }
  k.cyl(DARK, x, y, 0.13, R * 0.78, 0.04, { rot: TURN, seg: 40 }).cyl(STEEL, x, y, 0.15, R * 0.66, 0.03, { rot: TURN, seg: 40 });
  for (let i = 0; i < 12; i++) k.cyl(STEEL, x + Math.cos((i / 12) * 6.283) * R * 0.88, y + Math.sin((i / 12) * 6.283) * R * 0.88, 0.125, 0.05, 0.03, { rot: TURN, seg: 8 });
  for (const s of [-1, 1]) k.box(DARK, x * 0.5, y + s * 0.42, 0.13, -x + 0.12, 0.1, 0.05, 0.015).cyl(DARK, 0, y + s * 0.42, 0, 0.05, 0.16, { seg: 10 });
  k.cyl(STEEL, x, y, 0.17, 0.07, 0.06, { rot: TURN, seg: 12 });
}
/** Where the wheel sits on the door, in the hinge's space. */
export const wheelAt = (h: number): V3 => [-VAULT.hinge[0], h / 2, 0.185];

/** The door's wheel, turning about z on the origin. */
export function vaultWheel(k: Kit): void {
  const paint: Finish = { color: 0xb8622a, surf: 'paint', rough: 0.55 }, r = VAULT.plug * 0.34;
  k.at(new THREE.TorusGeometry(r, 0.028, 8, 28), paint, 0, 0, 0);
  for (let i = 0; i < 3; i++) k.box(paint, 0, 0, 0, r * 2, 0.045, 0.04, 0.01, [0, 0, (i * Math.PI) / 3]);
  k.cyl(paint, 0, 0, 0, 0.06, 0.05, { rot: TURN, seg: 10 });
}

/** The whole vault, shut. */
export function vaultShut(k: Kit, w: number, h: number, d: number): void {
  vaultFrame(k, w, h, d);
  k.within(new THREE.Matrix4().makeTranslation(VAULT.hinge[0], 0, d / 2 + VAULT.hinge[1]), () => {
    vaultDoor(k, h);
    k.within(new THREE.Matrix4().makeTranslation(...wheelAt(h)), () => vaultWheel(k));
  });
}
