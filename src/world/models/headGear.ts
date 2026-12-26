import * as THREE from 'three';
import type { FigureBuilder, Finish } from '../sculpt/figure';
import type { Field, Vec3 } from '../sculpt/sdf';
import { SIDES } from './faceField';
import { GLASS } from './figureMaterial';
import type { HumanoidLook } from './humanoid';
import { facetLathe } from './kit';
import { rbox } from './shapes';

type Outline = [r: number, y: number][];
/** Segments round something turned, by mesh size. */
const round = (cell: number): number => (cell > 2 ? 10 : cell > 1.3 ? 16 : 24);

/** Headphones with a ring of light on each cup, and a microphone on an arm. */
export function headset(b: FigureBuilder, look: HumanoidLook, cell: number): void {
  const n = round(cell), shell: Finish = { color: 0x24272d, surf: 'paint', rough: 0.42 }, soft: Finish = { color: 0x121316, surf: 'leather', rough: 0.75 }, light: Finish = { color: look.trim, surf: 'paint', glow: 1.1 };
  for (const m of SIDES) {
    const at: Vec3 = [m * 0.081, 0.112, 0.012], rot: Vec3 = [0, 0, (m * -Math.PI) / 2];
    const turned = (line: Outline, f: Finish): void => void b.part(facetLathe(line, n), 'head', at, f, rot);
    turned([[0.024, 0], [0.031, 0.002], [0.0335, 0.006], [0.0325, 0.0105]], soft);
    turned([[0.0345, 0.0105], [0.0352, 0.018], [0.0315, 0.0245], [0.0262, 0.0262]], shell);
    turned([[0.0262, 0.0262], [0.0252, 0.0252], [0.0225, 0.0252], [0.0215, 0.0262]], light);
    turned([[0.0215, 0.0262], [0.0185, 0.0275], [0.0001, 0.0282]], shell);
    // The fork that holds the cup.
    if (cell < 2) b.part(rbox(0.007, 0.036, 0.012, 0.003), 'head', [m * 0.0955, 0.15, 0.013], { color: 0x8a9098, surf: 'metal' }, [0, 0, m * 0.1]);
  }
  b.part(new THREE.TorusGeometry(0.128, 0.0052, cell > 2 ? 5 : 8, cell > 1.3 ? 18 : 30, Math.PI).scale(0.76, 1.1, 2), 'head', [0, 0.112, 0.014], shell);
  const arm = new THREE.CatmullRomCurve3([[0.099, 0.094, 0.004], [0.094, 0.071, -0.03], [0.074, 0.054, -0.072], [0.037, 0.0445, -0.1055]].map((p) => new THREE.Vector3(...(p as unknown as Vec3))));
  b.part(new THREE.TubeGeometry(arm, cell > 1.3 ? 8 : 16, 0.0024, 6), 'head', [0, 0, 0], shell);
  b.part(new THREE.CapsuleGeometry(0.0058, 0.008, 4, cell > 1.3 ? 8 : 12), 'head', [0.032, 0.0438, -0.1085], soft, [0, 0, Math.PI / 2 - 0.35]);
}

/** Work goggles pushed up on the forehead: padded cups with turned rims round domed glass, on a strap that lies on `top`. */
export function goggles(b: FigureBuilder, top: Field, cell: number): void {
  const n = round(cell), hide: Finish = { color: 0x1d1a18, surf: 'leather', rough: 0.7 }, body: Finish = { color: 0x3a342f, surf: 'metal', rough: 0.5 }, brass: Finish = { color: 0x9a7a48, surf: 'metal', rough: 0.36 };
  // Strap round the head over the hair: high at the brow, low at the nape.
  b.fit(top, 'head', (u, v) => {
    const a = u * Math.PI;
    return { o: [Math.sin(a) * 0.2, 0.163 + Math.cos(a) * 0.034 + v * 0.0095, 0.012 - Math.cos(a) * 0.2], d: [-Math.sin(a), 0, Math.cos(a)] };
  }, { nu: cell > 1.3 ? 26 : 40, nv: 1, height: 0.0045, loop: true, bevel: 0.002 }, hide);
  const tilt: Vec3 = [-Math.PI / 2 + 0.55, 0, 0];
  for (const m of SIDES) {
    const at: Vec3 = [m * 0.033, 0.202, -0.088], turned = (line: Outline, f: Finish): void => void b.part(facetLathe(line, n), 'head', at, f, tilt);
    turned([[0.0262, -0.0165], [0.0288, -0.012], [0.028, -0.006], [0.0246, -0.0045]], hide);
    turned([[0.0246, -0.0045], [0.0246, 0.0055]], body);
    turned([[0.0246, 0.0055], [0.0272, 0.0066], [0.0272, 0.0122], [0.0258, 0.014], [0.0222, 0.014], [0.0208, 0.0105]], brass);
    b.part(new THREE.SphereGeometry(0.0454, n, cell > 1.3 ? 2 : 4, 0, Math.PI * 2, 0, 0.476).translate(0, -0.0295, 0), 'head', at, { color: 0x2b6473, surf: 'paint', rough: 0.06, metal: 0.55 }, tilt, GLASS);
    if (cell > 2) continue;
    // Screws round the rim, and the buckle that holds the strap.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, p = new THREE.Vector3(Math.cos(a) * 0.024, 0.0142, Math.sin(a) * 0.024).applyEuler(new THREE.Euler(...tilt));
      b.part(new THREE.CylinderGeometry(0.0013, 0.0013, 0.001, 6), 'head', [at[0] + p.x, at[1] + p.y, at[2] + p.z], body, tilt);
    }
    b.part(rbox(0.012, 0.024, 0.0055, 0.002), 'head', [m * 0.0625, 0.1945, -0.0735], brass, [0.12, m * -0.85, 0]);
  }
  b.part(rbox(0.018, 0.0085, 0.008, 0.003), 'head', [0, 0.2025, -0.0935], hide, [0.5, 0, 0]);
}
