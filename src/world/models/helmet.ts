import * as THREE from 'three';
import { COMBED, MARKS } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Field } from '../sculpt/sdf';
import { SIDES, around, facing, fit, type Kit } from './bodyShape';
import { MID, girth } from './collar';
import { BADGE, stencil } from './marks';
import { mask } from './mask';
import { arch, crease, crest, cut, plate } from './plates';
import { shade, tube } from './shapes';

const abs = Math.abs;
/** Middle of a helmet front to back, from which its plates are laid (m). */
const CZ = 0.01;

/** Sealed helmets: the Corps shell with a gold visor, or a claim jumper's patched one. */
export function helmet(k: Kit): void {
  neckSeal(k);
  if (k.look.corps) shell(k);
  else mask(k);
}

/** Ribbed rubber between the collar ring and the helmet: from the chest joint up to the head joint (m), and its radius at both ends for a person of build 1. */
const SEAL = { from: -0.052, to: 0.05, wide: [0.074, 0.067] } as const;
function neckSeal(k: Kit): void {
  const g = girth(k.look.build), rows = k.far ? 2 : 6, geo = new THREE.CylinderGeometry(SEAL.wide[1], SEAL.wide[0] * g, SEAL.to - SEAL.from, Math.round((k.far ? 12 : 22) / Math.sqrt(k.cell)), rows, true);
  geo.translate(0, (SEAL.from + SEAL.to) / 2, MID);
  // The foot stays with the neck, the top goes with the helmet.
  k.b.part(geo, 'neck', [0, 0.07, 0], { color: 0x1a1d21, surf: 'rib' }, [0, 0, 0], (q) => [COMBED, q.y, 0], { bone: 'head', share: (q) => Math.min(1, Math.max(0, (q.y - 0.07 - SEAL.from) / (SEAL.to - SEAL.from))) });
}

/** The Corps helmet. Seen from behind it carries one bar of light, low on the back. */
function shell(k: Kit): void {
  const { b, look, make } = k, H = 'head';
  const paint: Finish = { color: look.armor, surf: 'paint' }, dark: Finish = { color: shade(look.armor, 0.38), surf: 'paint', rough: 0.55 }, steel: Finish = { color: 0x8f98a2, surf: 'metal', rough: 0.36 }, lit: Finish = { color: look.trim, surf: 'paint', rough: 0.4, glow: 1.6 };
  // Skull, jaw and nape, with the sides planed flat.
  const s = make(0.03).ell(H, [0, 0.137, 0.012], [0.099, 0.109, 0.12]).box(H, [0, 0.064, -0.034], [0.064, 0.05, 0.074], 0.034).box(H, [0, 0.066, 0.058], [0.072, 0.056, 0.056], 0.034, { k: 0.04 });
  for (const m of SIDES) s.box(H, [m * 0.192, 0.12, 0], [0.1, 0.2, 0.2], 0.002, { cut: true, k: 0.012 });
  const form: Field = { solids: s.solids };
  b.sculpt(form, k.cell * 0.0145, dark, { rigid: H });
  // Visor: a wide band of gold glass with its corners cut.
  fit(k, form, H, around(0, 1.34, (u) => 0.089 + cut(abs(u), 0.55, 0.026), (u) => 0.158 - cut(abs(u), 0.55, 0.012), CZ, 0.22), { n: [20, 5], height: 0.0045, bevel: 0.002, stops: { u: [-0.55, 0.55] }, relief: (u) => 0.004 * (1 - u * u) }, { color: look.visor ?? 0xffa53a, surf: 'skin', rough: 0.13, metal: 1, glow: 0.05 });
  // Brow and crown.
  plate(k, form, H, around(0, 1.5, (u) => 0.163 - cut(abs(u), 0.55, 0.03), (u) => 0.2 - cut(abs(u), 0.55, 0.018), CZ, 0.22), [18, 3], 0.0125, paint, { stops: { u: [-0.55, 0.55, 0] }, sink: 0.008 });
  for (const m of SIDES) {
    // Crown: two halves that narrow toward the front and the back.
    plate(k, form, H, arch([0, 0.13, CZ], m, 0.96, (u) => 0.5 + cut(abs(u), 0.35, 0.4), 1.5, 0.24), [12, 6], 0.0078, paint, { stops: { u: [-0.35, 0.35] } });
    // Cheeks, run back under the ears.
    plate(k, form, H, around(m * 0.94, 0.56, (u) => 0.028 + cut(-u * m, 0.2, 0.012) + cut(u * m, 0.3, 0.018), (u) => 0.083 + cut(u * m, -0.4, 0.028), CZ, 0.22), [8, 4], 0.008, paint, { stops: { u: [m * 0.3, -m * 0.4] } });
    // Behind: two plates that meet over the spine of the crown.
    plate(k, form, H, around(Math.PI - m * 0.6, 0.52, 0.098, (u) => 0.18 - cut(-u * m, 0.1, 0.022), CZ, 0.22), [7, 5], 0.0072, paint, { stops: { u: [-m * 0.1] } });
  }
  // A rail over the crown.
  plate(k, form, H, crest([0, 0.13, CZ], 0.0125, 0.66, 2.5), [2, 14], 0.0098, dark, { bevel: 0.0035 });
  // Breathing guard over the chin.
  plate(k, form, H, around(0, 0.42, (u) => 0.02 + 0.012 * abs(u), (u) => 0.083 - cut(abs(u), 0.4, 0.016), CZ, 0.22), [6, 5], 0.0145, dark, { stops: { u: [-0.4, 0, 0.4] }, sink: 0.01, relief: (u) => crease(u, 1, 0.007), bevel: 0.0035 });
  // Low on the back: a bar of light over two lames that guard the nape.
  for (let i = 0; i < 2; i++) plate(k, form, H, around(Math.PI, 1.04 - i * 0.16, (u) => 0.047 - i * 0.034 + 0.014 * u * u, (u) => 0.084 - i * 0.034 + 0.01 * u * u, CZ, 0.22), [12, 2], 0.0105 - i * 0.003, dark, { bevel: 0.0035 });
  fit(k, form, H, around(Math.PI, 0.5, 0.0885, 0.0935, CZ, 0.22), { n: [8, 1], height: 0.0065, bevel: 0.0008 }, lit);
  for (const m of SIDES) {
    // Ear pods.
    b.part(tube(0.033, 0.038, 0.017, k.far ? 10 : 22), H, [m * 0.097, 0.118, 0.022], dark, [0, 0, (-m * Math.PI) / 2]);
    if (k.far) continue;
    b.part(tube(0.0225, 0.0245, 0.008, 18), H, [m * 0.1085, 0.118, 0.022], steel, [0, 0, (-m * Math.PI) / 2]);
    b.part(tube(0.0125, 0.0125, 0.003, 12), H, [m * 0.1135, 0.118, 0.022], m > 0 ? lit : dark, [0, 0, (-m * Math.PI) / 2]);
    // Filter slots on the breathing guard.
    for (let i = 0; i < 3; i++) fit(k, form, H, facing(m * 0.0205, 0.0375 + i * 0.0105, 0.0078, 0.0014, 1), { n: [1, 1], height: 0.02, bevel: 0.001 }, steel);
  }
  if (k.far) return;
  // Aerial on the left pod, and what is painted on the back.
  b.part(tube(0.0022, 0.0034, 0.075, 6), H, [-0.104, 0.166, 0.034], { color: 0x15171b, surf: 'metal' }, [0.22, 0, 0.05]);
  const mark: Finish = { color: MARKS.pale, surf: 'paint', rough: 0.6 }, number = stencil(MARKS.unit, 0.16);
  b.paint(form, H, (u, v) => around(Math.PI - 0.62, 0.115, 0.128, 0.156, CZ, 0.22)(-u, v), number.strokes, 0.0083, mark);
  b.paint(form, H, (u, v) => around(Math.PI + 0.62, 0.1, 0.124, 0.158, CZ, 0.22)(-u, v), [...BADGE.wedge, ...BADGE.line], 0.0083, mark);
}
