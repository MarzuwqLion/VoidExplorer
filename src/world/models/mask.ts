import * as THREE from 'three';
import { GEAR, MARKS } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Field, Vec3 } from '../sculpt/sdf';
import { SIDES, around, fit, type Kit } from './bodyShape';
import { DAUBS } from './marks';
import { arch, bolts, crest, plate } from './plates';
import { PORT } from './scrapGear';
import { rbox, shade, tube } from './shapes';

/** The porthole: height of its middle and where its rim ends in front, from the head joint, and its radius and that of the glass (m). */
const PANE = { y: 0.116, z: -0.115, rim: 0.082, glass: 0.0655 } as const;

/** The claim jumpers' helmet: a miner's, with a round porthole bolted into it, patched up with plates from others. Opaque glass, a filter, and a red lamp that gives them away. */
export function mask(k: Kit): void {
  const { b, look, make } = k, H = 'head', style = look.roundVisor ?? 1, found = look.patches ?? [look.armor];
  const paint: Finish = { color: look.armor, surf: 'paint', rough: 0.62 }, dark: Finish = { color: GEAR.black, surf: 'paint', rough: 0.6 }, steel: Finish = { color: GEAR.steel, surf: 'metal', rough: 0.5 }, hide: Finish = { color: GEAR.hide, surf: 'leather', rough: 0.72 };
  const s = make(0.025).ell(H, [0, 0.138, 0.016], [0.1, 0.112, 0.122]).ell(H, [0, 0.064, -0.026], [0.076, 0.058, 0.088], { k: 0.035 }), form: Field = { solids: [...s.solids] };
  s.ell(H, [0, PANE.y, -0.105], [0.066, 0.066, 0.045], { cut: true, k: 0.008 });
  b.sculpt({ solids: s.solids }, k.cell * 0.0155, paint, { rigid: H });
  // A short barrel round the glass, bolted all the way round.
  const line = [[PANE.glass - 0.002, 0.036], [PANE.glass, 0.004], [PANE.glass, 0.004], [PANE.glass + 0.002, 0], [PANE.glass + 0.002, 0], [PANE.rim - 0.003, 0], [PANE.rim - 0.003, 0], [PANE.rim, 0.004], [PANE.rim, 0.004], [PANE.rim + 0.002, 0.062]].map(([x, y]) => new THREE.Vector2(x, -y));
  b.part(new THREE.LatheGeometry(line.reverse(), k.far ? 12 : 26), H, [0, PANE.y, PANE.z], { color: GEAR.rust, surf: 'metal', rough: 0.6 }, [-Math.PI / 2, 0, 0]);
  b.part(new THREE.SphereGeometry(0.078, k.far ? 12 : 22, k.far ? 7 : 12).scale(1, 1, 0.72), H, [0, PANE.y, -0.053], { color: GEAR.glass, surf: 'skin', rough: 0.09, metal: 0.85 });
  // Breather box, a filter on one side and the hose on the other.
  b.part(rbox(0.074, 0.05, 0.052, 0.014), H, [0, 0.03, -0.1], dark);
  const lean = -Math.PI / 2 + 0.25;
  for (const m of look.cloak === undefined ? [-1] : SIDES) {
    // A can of filter with a ribbed middle and a pierced lid.
    const rot: Vec3 = [lean, 0, m * 0.5], axis = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...rot)), can = { color: m < 0 ? (found[1] ?? look.armor) : GEAR.black, surf: 'paint' } as const;
    const put = (g: THREE.BufferGeometry, up: number, f: Finish): void => void b.part(g, H, [m * 0.054 + axis.x * up, 0.028 + axis.y * up, -0.108 + axis.z * up], f, rot);
    put(tube(0.031, 0.032, 0.036, k.far ? 8 : 18), -0.006, can);
    if (k.far) continue;
    put(tube(0.0275, 0.0275, 0.012, 18), 0.016, steel);
    put(tube(0.0225, 0.0225, 0.002, 16), 0.0224, dark);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      put(new THREE.BoxGeometry(0.004, 0.0014, 0.011).translate(0, 0, 0.0125).rotateY(a), 0.0236, steel);
    }
  }
  if (look.cloak === undefined && !k.far) b.part(tube(0.017, 0.024, 0.03, 12), H, PORT, steel, [lean, 0, 0.5]);
  if (style === 3) {
    // A sight clamped over the glass.
    b.part(tube(0.019, 0.023, 0.052, 14), H, [0.022, 0.126, -0.14], dark, [Math.PI / 2, 0, 0]);
    b.part(tube(0.0155, 0.0155, 0.004, 14), H, [0.022, 0.126, -0.1665], { color: GEAR.glass, surf: 'skin', rough: 0.08, metal: 0.9 }, [Math.PI / 2, 0, 0]);
    b.part(rbox(0.014, 0.05, 0.012, 0.003), H, [0.03, 0.172, -0.124], steel, [0.1, 0, -0.25]);
  }
  // The red lamp that gives raiders away at range.
  b.part(rbox(0.026, 0.026, 0.05, 0.008), H, [0.098, 0.168, -0.035], dark);
  b.part(tube(0.0115, 0.0115, 0.012, 14), H, [0.098, 0.168, -0.064], { color: 0xff3a20, surf: 'paint', glow: 5 }, [Math.PI / 2, 0, 0]);
  // Behind: a strap, a flap over the neck, plates of other helmets and the weld where the shell was joined.
  fit(k, form, H, around(Math.PI, 2.3, 0.1, 0.124, 0, 0.22), { n: [22, 1], height: 0.0055, bevel: 0.002 }, hide);
  fit(k, form, H, around(Math.PI, 1.05, (u) => 0.0 + 0.035 * u * u, 0.088, 0, 0.22), { n: [11, 4], height: 0.008, bevel: 0.0035 }, dark);
  const crown = arch([0, 0.13, 0.016], -1, 0.72, 0.62, 1.42, 0.24), side = around(1.62, 0.36, 0.138, 0.196, 0.01, 0.22);
  plate(k, form, H, crown, [9, 5], 0.0085, { ...paint, color: found[0] });
  if (k.far) return;
  plate(k, form, H, side, [5, 4], 0.0085, { ...paint, color: found[1] ?? found[0] });
  bolts(k, form, H, crown, 0.0085, steel);
  bolts(k, form, H, side, 0.0085, steel);
  fit(k, form, H, crest([0, 0.13, 0.016], 0.004, 0.75, 2.6), { n: [1, 14], height: 0.0045, bevel: 0.003 }, { color: shade(look.armor, 0.55), surf: 'metal', rough: 0.7 });
  b.part(rbox(0.034, 0.03, 0.014, 0.005), H, [0, 0.112, 0.141], steel);
  b.paint(form, H, around(Math.PI + 0.56, 0.27, 0.129, 0.184, 0.01, 0.22), DAUBS[(look.mark ?? 0) % DAUBS.length], 0.0022, { color: MARKS.chalk, surf: 'paint', rough: 0.9 });
  const ring = (PANE.glass + PANE.rim) / 2;
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    b.part(tube(0.0048, 0.0052, 0.005, 6), H, [Math.sin(a) * ring, PANE.y + Math.cos(a) * ring, PANE.z - 0.0015], steel, [-Math.PI / 2, 0, 0]);
  }
  if (style === 2) for (const m of SIDES) b.part(tube(0.0042, 0.0042, 0.15, 6), H, [m * 0.024, PANE.y, PANE.z - 0.007], steel);
}
