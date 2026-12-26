import { GEAR, MARKS } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Field } from '../sculpt/sdf';
import { armorBoots } from './armorBoots';
import { cloak, pouches } from './armorGear';
import { bellows, neckRing, suitRegion } from './armorShape';
import { SIDES, around, belt, fit, garment, wear, type Kit } from './bodyShape';
import { BEND, neckHole } from './collar';
import { hands } from './hand';
import { DAUBS } from './marks';
import { PAD, bolts, cut, plate, sling, type Finds } from './plates';
import { aerial, pick, rag, tank } from './scrapGear';
import { scrapArm, scrapLeg } from './scrapLimbs';
import { mantle } from './wraps';

/** How far the plates strapped over the suit stand off the body (m). */
const FACE = PAD + 0.011;

/** Claim jumpers: an old quilted pressure suit, patched, with whatever plates turned up strapped over it, and an air tank on the back. */
export function dressScrap(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build, d = 0.5 + 0.5 * w;
  const rust: Finish = { color: look.armor, surf: 'paint', rough: 0.62 }, hide: Finish = { color: GEAR.hide, surf: 'leather', rough: 0.72 }, found = [look.armor, ...(look.patches ?? [])];
  let piece = 0;
  // Every plate is another find.
  const p: Finds = { plate: rust, dark: { color: GEAR.black, surf: 'paint', rough: 0.6 }, steel: { color: GEAR.steel, surf: 'metal', rough: 0.55 }, next: () => ({ ...rust, color: found[piece++ % found.length] }) };
  const joints = k.far ? [] : bellows(k, PAD);
  // One slab over the chest, bent along the middle, with a second piece bolted on where it gave way.
  const front: Field = { solids: [...trunk.solids, ...make(0.045).box('chest', [0, 0.135, -0.03], [0.12 * w, 0.085, 0.088 * d], 0.045).box('chest', [0, 0.125, -0.084 * d], [0.03, 0.08, 0.03], 0.012, { rot: [0, Math.PI / 4, 0] }).solids] };
  const slab = look.light ? 0.7 : 0.94;
  plate(k, front, 'chest', around(0, slab, (u) => 0.012 + cut(Math.abs(u), 0.45, 0.072), (u) => 0.226 - cut(Math.abs(u), 0.55, 0.066)), [14, 9], FACE, p.next(), { stops: { u: [-0.55, -0.45, 0, 0.45, 0.55] } });
  const over = around(slab * 0.5, 0.25, 0.035, 0.128);
  plate(k, front, 'chest', over, [4, 4], FACE + 0.0055, p.next(), { bevel: 0.003 });
  if (!k.far) {
    bolts(k, front, 'chest', over, FACE + 0.0055, p.steel);
    b.paint(front, 'chest', around(-0.1, 0.21, 0.09, 0.19), DAUBS[look.mark ?? 0], FACE + 0.0013, { color: MARKS.chalk, surf: 'paint', rough: 0.9 });
  }
  plate(k, trunk, 'torso', around(0, 0.6, 0.075, (u) => 0.196 - cut(Math.abs(u), 0.6, 0.02)), [9, 3], FACE - 0.007, p.dark, { soft: BEND });
  // Straps over the shoulders carry the tank.
  const both: Field = { solids: [...front.solids, ...make(0.045).box('chest', [0, 0.135, 0.02], [0.12 * w, 0.085, 0.085 * d], 0.045).solids] };
  for (const m of SIDES) if (!k.far) fit(k, both, 'chest', sling(m * 0.094 * w, 0.0135, -0.27, 0.17), { n: [1, 22], height: PAD + 0.0045, bevel: 0.003, relief: (_, v) => (FACE - PAD) * Math.min(1, Math.max(0, 5.6 - Math.abs(v + 0.33) * 20)) }, hide, { soft: 0.03, reach: 1.2 });
  for (const m of SIDES) {
    scrapArm(k, m, p, hide, joints);
    scrapLeg(k, m, p, hide, joints);
  }
  // The suit goes on last, so that nothing is made where plates hide it.
  wear(k, garment(k, neckHole(suitRegion(k), w), PAD), 0.026, { color: look.suit, surf: 'quilt' }, joints, undefined, undefined, true);
  neckRing(k, p, PAD);
  belt(k, GEAR.hide, PAD + 0.007);
  if (!k.far) pouches(k);
  armorBoots(k, p);
  hands(k, { color: GEAR.glove, surf: 'leather', rough: 0.8 }, false);
  if (look.cloak !== undefined) cloak(k);
  else tank(k, p);
  if (!k.far) {
    pick(k);
    rag(k, { color: found[1] ?? look.suit, surf: 'cloth', rough: 0.92 });
  }
  if (look.antenna) aerial(k);
  if (look.cloth !== undefined) mantle(k, { color: look.cloth, surf: 'cloth', rough: 0.92 });
}
