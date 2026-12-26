import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import type { Field, Vec3 } from '../sculpt/sdf';
import { SIDES, around, facing, fit, type Kit } from './bodyShape';
import { MARKS } from '../../data/figures';
import { NAMES } from '../../data/names';
import { thighForm } from './armorLimbs';
import { BADGE, stencil } from './marks';
import { SUIT, plate, type CorpsPaints } from './plates';
import { rbox, tube } from './shapes';
import { hood } from './wraps';

/** Ammunition pouches on the belt. */
export function pouches(k: Kit): void {
  const { b } = k, w = k.look.build, z = -0.1 * (0.5 + 0.5 * w) - 0.012;
  for (const m of SIDES) {
    b.part(rbox(0.066, 0.075, 0.042, 0.012), 'pelvis', [m * 0.092 * w, 0.012, z], { color: 0x35302a, surf: 'cloth' }, [0, -m * 0.42, 0]);
    b.part(rbox(0.069, 0.024, 0.046, 0.008), 'pelvis', [m * 0.092 * w, 0.043, z - 0.001], { color: 0x26211c, surf: 'leather' }, [0, -m * 0.42, 0]);
  }
  b.part(rbox(0.048, 0.09, 0.1, 0.014), 'pelvis', [-0.202 * w, -0.004, 0.012], { color: 0x35302a, surf: 'cloth' });
}

/** Hard holster on the right thigh, held by two straps that run over the plates. */
export function holster(k: Kit): void {
  const w = k.look.build, form = thighForm(k, 1), hide: Finish = { color: 0x2c2620, surf: 'leather', rough: 0.6 };
  k.b.part(rbox(0.026, 0.17, 0.1, 0.01), 'upperLegR', [0.116 * w, -0.165, 0.004], { color: 0x23272d, surf: 'paint', rough: 0.6 });
  if (!k.far) for (const y of [-0.118, -0.232]) fit(k, form, 'upperLegR', around(0, Math.PI, y - 0.01, y + 0.01, 0, 0.16), { n: [24, 1], height: SUIT + 0.016, loop: true, bevel: 0.002 }, hide);
}

/** Middle of the life-support pack, half its size and how round its edges are (m). */
const PACK = { at: [0, 0.135, 0.15] as Vec3, half: [0.085, 0.113, 0.042] as Vec3, round: 0.014 };
/** Life-support pack: a boxy shell with a stencilled cover, a radiator, a column of light on one side only, and twin bottles piped to the collar. The view players see most. */
export function lifePack(k: Kit, p: CorpsPaints): void {
  const { b, make } = k, [hx, hy, hz] = PACK.half, [, cy, cz] = PACK.at;
  b.part(rbox(hx * 2, hy * 2, hz * 2, PACK.round), 'chest', PACK.at, p.dark);
  const shell: Field = { solids: make(0).box('chest', PACK.at, PACK.half, PACK.round).solids };
  // Cover, radiator and light column, seen from behind.
  plate(k, shell, 'chest', facing(0, cy + 0.059, 0.079, 0.047, -1), [6, 4], 0.007, p.plate, { stops: { u: [0.7] } });
  plate(k, shell, 'chest', facing(0.057, cy - 0.053, 0.0215, 0.053, -1), [2, 4], 0.006, p.plate);
  fit(k, shell, 'chest', facing(0.057, cy - 0.053, 0.0042, 0.037, -1), { n: [1, 3], height: 0.008, bevel: 0.0012 }, p.lit);
  const steel: Finish = { color: 0x5a636d, surf: 'metal' };
  for (let i = 0; i < (k.far ? 3 : 6); i++) b.part(new THREE.BoxGeometry(0.102, k.far ? 0.016 : 0.0065, 0.013), 'chest', [-0.024, cy - 0.096 + i * (k.far ? 0.036 : 0.0172), cz + hz + 0.001], steel, [0.35, 0, 0]);
  for (const m of SIDES) {
    b.part(new THREE.CapsuleGeometry(0.0255, 0.125, k.far ? 2 : 3, k.far ? 8 : 12), 'chest', [m * (hx + 0.0215), cy - 0.02, cz + 0.004], p.dark);
    if (k.far) continue;
    for (const y of [-0.075, 0.035]) b.part(tube(0.0278, 0.0278, 0.013, 12), 'chest', [m * (hx + 0.0215), cy + y, cz + 0.004], p.steel);
    b.part(tube(0.008, 0.011, 0.016, 8), 'chest', [m * (hx + 0.0215), cy + 0.074, cz + 0.004], p.steel);
    b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[m * (hx + 0.0215), cy + 0.08, cz + 0.004], [m * (hx + 0.014), cy + 0.125, cz - 0.012], [m * 0.066, 0.302, cz - 0.05]].map((q) => new THREE.Vector3(...(q as unknown as Vec3)))), 9, 0.0085, 7), 'chest', [0, 0, 0], { color: 0x1a1c20, surf: 'leather' });
  }
  if (k.far) return;
  // A grab handle on top.
  b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.036, cy + hy - 0.004, cz - 0.004], [-0.034, cy + hy + 0.017, cz - 0.004], [0.034, cy + hy + 0.017, cz - 0.004], [0.036, cy + hy - 0.004, cz - 0.004]].map((q) => new THREE.Vector3(...(q as unknown as Vec3))), false, 'catmullrom', 0.2), 10, 0.0055, 6), 'chest', [0, 0, 0], p.steel);
  const paint: Finish = { color: MARKS.pale, surf: 'paint', rough: 0.6 }, word = stencil(NAMES.corpsMark), number = stencil(MARKS.unit);
  const tall = 0.0125;
  b.paint(shell, 'chest', facing(-0.062 + tall * word.aspect, cy + 0.071, tall, tall, -1), word.strokes, 0.0078, paint);
  b.paint(shell, 'chest', facing(-0.062 + tall * 0.7 * number.aspect, cy + 0.041, tall * 0.7, tall * 0.7, -1), number.strokes, 0.0078, { ...paint, color: k.look.trim });
  b.paint(shell, 'chest', facing(0.05, cy + 0.06, 0.017, 0.021, -1), BADGE.wedge, 0.0078, paint);
  b.paint(shell, 'chest', facing(0.05, cy + 0.06, 0.017, 0.021, -1), BADGE.line, 0.0078, { ...paint, color: k.look.trim });
}

/** Long tarp cloak with folds and a hood, hanging from the shoulders. */
export function cloak(k: Kit): void {
  const w = k.look.build, fin: Finish = { color: k.look.cloak!, surf: 'cloth', rough: 0.92 };
  k.b.cloth('chest', (u, v) => {
    const a = (u - 0.5) * (3.0 - v * 0.7), c = u * 22;
    const R = 0.165 * w + v * 0.12 + (Math.sin(c * 1.9) * 0.014 + Math.sin(c * 0.8 + 1) * 0.02) * v, over = Math.max(0, 0.12 - v) * 0.6;
    return [Math.sin(a) * R * 1.15, 0.285 - v * 1.1 + Math.sin(c * 2.7) * 0.02 * v, 0.02 + Math.cos(a) * (R * 0.95 - over)];
  }, k.far ? 12 : 30, k.far ? 5 : 14, 0.006, fin, { field: k.body, soft: 0.09 });
  hood(k, fin);
}
