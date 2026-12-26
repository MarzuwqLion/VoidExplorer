import * as THREE from 'three';
import { castLight, partOf } from '../sculpt/shadowMesh';
import type { WeaponId } from '../../data/names';
import { FigureBuilder, type Finish } from '../sculpt/figure';
import { figureShade } from '../figureLight';
import { surface } from '../surfaces';
import { rbox, shade, tube } from './shapes';

export type GunId = WeaponId | 'raiderRifle' | 'scatter' | 'longGun';
type Pt = readonly [z: number, y: number];

/** Side profile (forward is +z here) extruded across the gun with softened edges. */
function slab(pts: Pt[], half: number, bevel = 0.003): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: (half - bevel) * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 });
  return g.translate(0, 0, -(half - bevel)).rotateY(Math.PI / 2);
}

/** A weapon's geometry with its magazine in, without it, and the magazine by itself, still where it sits in the weapon. */
export interface Magazine {
  all: THREE.BufferGeometry;
  without: THREE.BufferGeometry;
  alone: THREE.BufferGeometry;
}

class GunKit {
  readonly b = new FigureBuilder([new THREE.Matrix4()], new Map([['gun', 0]]));
  private whole = 0;
  slab(pts: Pt[], half: number, f: Finish, x = 0, bevel?: number): this {
    this.b.part(slab(pts, half, bevel), 'gun', [x, 0, 0], f);
    return this;
  }
  /** Rounded box; z points forward. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, f: Finish, rx = 0, r = 0.004): this {
    this.b.part(rbox(w, h, d, r), 'gun', [x, y, -z], f, [rx, 0, 0]);
    return this;
  }
  /** Round barrel section between two forward positions. */
  barrel(r1: number, r2: number, z1: number, z2: number, y: number, f: Finish, x = 0, seg = 16): this {
    this.b.part(tube(r2, r1, z2 - z1, seg), 'gun', [x, y, -(z1 + z2) / 2], f, [-Math.PI / 2, 0, 0]);
    return this;
  }
  /** From here on it is the magazine, which comes out. Has to be the last part. */
  magazine(): this {
    this.whole = this.b.corners;
    return this;
  }
  build(name: string, marks: { muzzle: Pt; grip: Pt; fore: Pt }): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    const mesh = new THREE.Mesh(this.b.build(false), figureShade(surface('paint', { space: 'local', perVertex: true, vertexColors: true })));
    mesh.name = 'gun';
    mesh.castShadow = mesh.receiveShadow = true;
    castLight(mesh);
    g.add(mesh);
    const all = mesh.geometry, n = this.whole;
    if (n) g.userData.magazine = { all, without: partOf(all, 0, n), alone: partOf(all, n, all.drawRange.count - n) } satisfies Magazine;
    for (const [k, [z, y]] of Object.entries(marks)) {
      const o = new THREE.Object3D();
      o.name = k;
      o.position.set(0, y, -z);
      g.add(o);
    }
    return g;
  }
}

const glow = (color: number, strength = 2.6): Finish => ({ color, surf: 'paint', rough: 0.4, glow: strength });
const STEEL: Finish = { color: 0x8a9098, surf: 'metal', rough: 0.38 };
const GUNMETAL: Finish = { color: 0x3c4249, surf: 'metal', rough: 0.42, metal: 0.8 };
const GLASS: Finish = { color: 0x1b3a52, surf: 'skin', rough: 0.04, metal: 0.85, glow: 0.25 };
const GRIP: Finish = { color: 0x16181b, surf: 'leather', rough: 0.8 };
const AMBER = 0xffa53a;

/** Pistol-style grip with a trigger guard; tilts back like a hand does. */
function grip(k: GunKit, z: number, y: number, f = GRIP): void {
  k.slab([[z + 0.022, y], [z - 0.03, y], [z - 0.056, y - 0.105], [z - 0.05, y - 0.114], [z - 0.008, y - 0.114], [z + 0.004, y - 0.04]], 0.0155, f, 0, 0.005);
  k.slab([[z + 0.02, y + 0.002], [z + 0.075, y + 0.002], [z + 0.07, y - 0.03], [z + 0.06, y - 0.035], [z + 0.015, y - 0.035], [z + 0.015, y - 0.03], [z + 0.058, y - 0.029], [z + 0.066, y - 0.004], [z + 0.02, y - 0.004]], 0.0045, GUNMETAL, 0, 0.001);
  k.box(0.005, 0.02, 0.006, 0, y - 0.015, z + 0.036, STEEL, 0.3, 0.001);
}

/** Railed top with evenly spaced teeth. */
function rail(k: GunKit, z1: number, z2: number, y: number, w = 0.011): void {
  k.box(w * 2, 0.006, z2 - z1, 0, y, (z1 + z2) / 2, GUNMETAL, 0, 0.0015);
  for (let z = z1 + 0.008; z < z2 - 0.004; z += 0.015) k.box(w * 2.15, 0.005, 0.008, 0, y + 0.0045, z, GUNMETAL, 0, 0.001);
}

function corps(id: WeaponId): THREE.Group {
  const k = new GunKit();
  const shell: Finish = { color: 0x59626c, surf: 'paint', metal: 0.4 }, dark: Finish = { color: 0x23272c, surf: 'paint', rough: 0.55 };
  if (id === 'pistol') {
    grip(k, 0, 0);
    k.slab([[-0.05, 0.004], [0.14, 0.004], [0.155, 0.016], [0.155, 0.03], [-0.06, 0.03]], 0.0135, dark);
    k.slab([[-0.066, 0.03], [0.162, 0.03], [0.168, 0.04], [0.158, 0.064], [-0.05, 0.064], [-0.066, 0.05]], 0.0165, shell, 0, 0.004);
    for (let i = 0; i < 5; i++) k.box(0.0345, 0.022, 0.003, 0, 0.047, -0.03 - i * 0.0065, dark, 0.15, 0.001);
    k.box(0.0345, 0.005, 0.07, 0, 0.044, 0.085, glow(AMBER));
    k.barrel(0.0085, 0.0085, 0.16, 0.176, 0.047, GUNMETAL).barrel(0.005, 0.005, 0.17, 0.1775, 0.047, glow(AMBER, 1.4));
    k.box(0.02, 0.008, 0.012, 0, 0.068, -0.045, dark, 0, 0.001).box(0.005, 0.008, 0.01, 0, 0.068, 0.15, glow(AMBER, 1.2), 0, 0.001);
    // The magazine fills the grip; only its foot shows.
    k.magazine().slab([[0.004, -0.016], [-0.022, -0.016], [-0.045, -0.114], [-0.017, -0.114]], 0.0095, dark, 0, 0.002).box(0.013, 0.004, 0.02, 0, -0.0145, -0.009, glow(AMBER, 2.2));
    k.slab([[-0.004, -0.113], [-0.053, -0.113], [-0.055, -0.121], [-0.049, -0.126], [-0.005, -0.126]], 0.0165, shell, 0, 0.003);
    return k.build(id, { muzzle: [0.185, 0.047], grip: [-0.022, -0.045], fore: [0.0, -0.075] });
  }
  if (id === 'smg') {
    grip(k, 0, 0);
    k.slab([[-0.09, 0], [0.13, 0], [0.16, 0.012], [0.16, 0.04], [-0.09, 0.04]], 0.019, dark, 0, 0.004);
    k.slab([[-0.11, 0.034], [0.27, 0.034], [0.285, 0.048], [0.275, 0.082], [0.02, 0.088], [-0.1, 0.082], [-0.11, 0.07]], 0.0235, shell, 0, 0.006);
    // Slanted side vents over a hot core.
    k.box(0.044, 0.014, 0.1, 0, 0.06, 0.2, glow(AMBER, 1.8));
    for (let i = 0; i < 6; i++) k.box(0.049, 0.026, 0.0085, 0, 0.06, 0.156 + i * 0.0175, shell, 0.5, 0.001);
    k.slab([[0.17, 0.034], [0.245, 0.034], [0.235, 0.0], [0.225, -0.058], [0.198, -0.058], [0.19, 0.0]], 0.014, GRIP, 0, 0.004);
    k.barrel(0.0125, 0.0125, 0.27, 0.33, 0.058, GUNMETAL).barrel(0.018, 0.016, 0.325, 0.37, 0.058, dark).barrel(0.009, 0.009, 0.368, 0.372, 0.058, glow(AMBER, 1.4));
    rail(k, -0.07, 0.24, 0.0915);
    k.box(0.036, 0.034, 0.05, 0, 0.117, 0.02, dark, 0, 0.005).box(0.026, 0.024, 0.003, 0, 0.12, 0.046, GLASS, 0, 0.001).box(0.026, 0.024, 0.003, 0, 0.12, -0.0055, GLASS, 0, 0.001);
    k.box(0.012, 0.012, 0.12, 0.012, 0.062, -0.16, STEEL).box(0.012, 0.012, 0.12, -0.012, 0.062, -0.16, STEEL).slab([[-0.21, 0.085], [-0.225, 0.08], [-0.225, -0.025], [-0.208, -0.03], [-0.2, 0.05]], 0.017, GRIP, 0, 0.004);
    k.magazine().slab([[0.076, 0.026], [0.117, 0.026], [0.118, 0.002], [0.126, -0.135], [0.088, -0.145], [0.075, 0.002]], 0.0135, dark, 0, 0.003).box(0.0285, 0.05, 0.006, 0, -0.06, 0.103, glow(AMBER, 1.2), -0.08);
    k.slab([[0.13, -0.133], [0.083, -0.146], [0.082, -0.156], [0.13, -0.143]], 0.0165, shell, 0, 0.003).box(0.015, 0.004, 0.03, 0, 0.0265, 0.0965, glow(AMBER, 2.2));
    return k.build(id, { muzzle: [0.38, 0.058], grip: [-0.022, -0.045], fore: [0.21, -0.012] });
  }
  grip(k, 0, 0);
  k.slab([[-0.12, 0.0], [0.17, 0.0], [0.2, 0.016], [0.2, 0.05], [-0.12, 0.05]], 0.0195, dark, 0, 0.004);
  k.slab([[-0.15, 0.036], [0.21, 0.036], [0.22, 0.05], [0.21, 0.09], [-0.13, 0.09], [-0.15, 0.078]], 0.0235, shell, 0, 0.005);
  // Long fluted handguard with an open spine that shows the charge.
  k.slab([[0.2, 0.024], [0.5, 0.03], [0.515, 0.044], [0.5, 0.082], [0.2, 0.088]], 0.021, shell, 0, 0.006);
  k.box(0.0435, 0.006, 0.24, 0, 0.062, 0.355, glow(AMBER));
  for (let i = 0; i < 5; i++) k.box(0.0455, 0.018, 0.01, 0, 0.062, 0.25 + i * 0.052, dark, 0, 0.002);
  k.barrel(0.0115, 0.0105, 0.5, 0.74, 0.058, GUNMETAL).barrel(0.0175, 0.0175, 0.735, 0.8, 0.058, dark).barrel(0.008, 0.008, 0.799, 0.8025, 0.058, glow(AMBER, 1.4));
  for (const z of [0.75, 0.768, 0.786]) k.box(0.037, 0.008, 0.007, 0, 0.058, z, STEEL, 0, 0.001);
  rail(k, -0.12, 0.2, 0.094);
  // Scope: tube, bells, turrets, mounts.
  k.barrel(0.0155, 0.0155, -0.06, 0.13, 0.136, dark).barrel(0.0155, 0.0245, 0.12, 0.165, 0.136, dark).barrel(0.0245, 0.0245, 0.165, 0.195, 0.136, dark).barrel(0.021, 0.0155, -0.1, -0.055, 0.136, dark);
  k.barrel(0.0205, 0.0205, 0.194, 0.1965, 0.136, GLASS).barrel(0.017, 0.017, -0.1025, -0.099, 0.136, GLASS);
  k.box(0.018, 0.02, 0.018, 0, 0.157, 0.035, GUNMETAL).box(0.02, 0.018, 0.018, 0.02, 0.136, 0.035, GUNMETAL);
  for (const z of [-0.03, 0.09]) k.box(0.026, 0.034, 0.016, 0, 0.112, z, GUNMETAL, 0, 0.002);
  // Skeleton stock with a cheek rest.
  k.slab([[-0.14, 0.082], [-0.275, 0.08], [-0.29, 0.07], [-0.303, -0.055], [-0.275, -0.06], [-0.265, 0.015], [-0.2, 0.042], [-0.14, 0.03]], 0.0155, shell, 0, 0.005);
  k.slab([[-0.17, 0.1], [-0.26, 0.1], [-0.27, 0.078], [-0.16, 0.078]], 0.0175, GRIP, 0, 0.004).slab([[-0.288, 0.082], [-0.308, 0.076], [-0.32, -0.06], [-0.3, -0.066]], 0.018, GRIP, 0, 0.004);
  k.box(0.0335, 0.006, 0.07, 0, 0.058, -0.195, glow(AMBER, 1.4));
  k.magazine().slab([[0.077, 0.03], [0.133, 0.03], [0.135, 0.002], [0.142, -0.088], [0.088, -0.094], [0.075, 0.002]], 0.0145, dark, 0, 0.004).box(0.0305, 0.034, 0.006, 0, -0.045, 0.118, glow(AMBER, 1.2), -0.08);
  k.slab([[0.147, -0.086], [0.083, -0.093], [0.082, -0.104], [0.147, -0.097]], 0.0178, shell, 0, 0.003).box(0.016, 0.004, 0.042, 0, 0.0305, 0.105, glow(AMBER, 2.2));
  return k.build(id, { muzzle: [0.81, 0.058], grip: [-0.022, -0.045], fore: [0.265, 0.02] });
}

/** Raider guns: welded scrap, wood and tape. */
function raider(id: Exclude<GunId, WeaponId>): THREE.Group {
  const k = new GunKit();
  const rust: Finish = { color: 0x7a4a2e, surf: 'metal', rough: 0.72, metal: 0.45 }, worn: Finish = { color: 0x4a443e, surf: 'metal', rough: 0.6 }, wood: Finish = { color: 0x5a3820, surf: 'bark', rough: 0.7 }, tape: Finish = { color: 0x8a7a58, surf: 'cloth' };
  const stock = (len: number, f: Finish): void => void k.slab([[-0.08, 0.06], [-len, 0.045], [-len - 0.012, -0.06], [-len + 0.03, -0.065], [-0.08, 0.012]], 0.017, f, 0, 0.005).slab([[-len, 0.047], [-len - 0.02, 0.04], [-len - 0.03, -0.062], [-len - 0.01, -0.067]], 0.019, GRIP, 0, 0.003);
  if (id === 'scatter') {
    grip(k, 0, 0, wood);
    k.slab([[-0.09, 0], [0.12, 0], [0.13, 0.06], [0.1, 0.078], [-0.09, 0.07]], 0.028, rust, 0, 0.006);
    for (const x of [-0.0185, 0.0185]) k.barrel(0.0185, 0.0185, 0.1, 0.46, 0.05, worn, x).barrel(0.0145, 0.0145, 0.455, 0.462, 0.05, { ...GRIP, color: 0x050505 }, x).barrel(0.0205, 0.0205, 0.43, 0.455, 0.05, rust, x);
    k.slab([[0.13, 0.03], [0.32, 0.028], [0.31, -0.012], [0.15, -0.016]], 0.027, wood, 0, 0.008);
    for (const z of [0.17, 0.3, 0.38]) k.box(0.078, 0.046, 0.014, 0, 0.05, z, tape, 0, 0.006);
    k.box(0.02, 0.016, 0.03, 0, 0.082, -0.03, worn).barrel(0.012, 0.012, -0.02, 0.12, 0.09, rust);
    stock(0.24, wood);
    return k.build(id, { muzzle: [0.47, 0.05], grip: [-0.022, -0.045], fore: [0.2, -0.018] });
  }
  const long = id === 'longGun';
  grip(k, 0, 0, long ? wood : GRIP);
  k.slab([[-0.1, 0], [0.16, 0], [0.18, 0.02], [0.18, 0.075], [-0.1, 0.07]], 0.021, rust, 0, 0.004);
  k.box(0.0445, 0.03, 0.075, 0, 0.045, 0.02, worn, 0, 0.003).box(0.014, 0.014, 0.03, 0.028, 0.052, -0.03, STEEL);
  k.slab([[0.16, 0.012], [long ? 0.42 : 0.36, 0.02], [long ? 0.42 : 0.36, 0.062], [0.16, 0.07]], 0.02, long ? wood : worn, 0, 0.006);
  k.barrel(0.011, 0.011, 0.35, long ? 1.02 : 0.56, 0.046, worn).barrel(0.017, 0.017, long ? 0.95 : 0.52, long ? 1.05 : 0.585, 0.046, rust);
  k.slab([[0.06, 0.002], [0.115, 0.002], [0.15, -0.11], [0.1, -0.125]], 0.0145, worn, 0, 0.003);
  for (const z of long ? [0.24, 0.36, 0.6] : [0.22, 0.31]) k.box(0.048, 0.056, 0.016, 0, 0.042, z, tape, 0, 0.008);
  if (long) {
    for (const [z, r] of [[0.7, 0.024], [0.76, 0.024], [0.82, 0.024]] as const) k.barrel(r, r, z, z + 0.03, 0.046, { color: 0x9a4a2a, surf: 'metal', rough: 0.4 });
    k.barrel(0.018, 0.018, -0.04, 0.14, 0.11, worn).barrel(0.018, 0.027, 0.13, 0.19, 0.11, worn).barrel(0.023, 0.023, 0.189, 0.1915, 0.11, glow(0xff3a20, 2)).box(0.02, 0.03, 0.02, 0, 0.086, 0.05, rust);
  } else k.box(0.03, 0.024, 0.02, 0, 0.082, -0.05, worn).box(0.006, 0.026, 0.01, 0, 0.074, 0.5, worn);
  stock(long ? 0.33 : 0.27, long ? wood : { ...rust, color: shade(rust.color, 0.7) });
  return k.build(id, { muzzle: [long ? 1.06 : 0.595, 0.046], grip: [-0.022, -0.045], fore: [long ? 0.2 : 0.235, 0.014] });
}

/** The medkit's injector: it lies along z in a fist, its middle in the palm. */
export function buildInjector(color: number): THREE.Group {
  const k = new GunKit(), shell: Finish = { color: 0xd8dee2, surf: 'paint', rough: 0.35 }, dark: Finish = { color: 0x23272c, surf: 'paint', rough: 0.55 };
  k.barrel(0.0135, 0.0135, -0.062, -0.026, 0, shell).barrel(0.0118, 0.0118, -0.028, 0.034, 0, glow(color)).barrel(0.0135, 0.0135, 0.032, 0.058, 0, shell).barrel(0.0155, 0.0155, 0.05, 0.062, 0, dark).barrel(0.006, 0.0045, 0.06, 0.074, 0, STEEL).barrel(0.015, 0.012, -0.076, -0.06, 0, dark);
  for (const x of [-0.0128, 0.0128]) k.box(0.0035, 0.007, 0.064, x, 0, 0.003, dark, 0, 0.001);
  return k.build('injector', { muzzle: [0.07, 0], grip: [0, 0], fore: [0, 0] });
}

/** Weapon models in metres. Muzzle points -Z; children "muzzle", "grip" and "fore" mark the barrel tip and hand positions. */
export function buildWeapon(id: GunId): THREE.Group {
  return id === 'pistol' || id === 'smg' || id === 'rifle' ? corps(id) : raider(id);
}
