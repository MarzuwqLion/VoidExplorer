import type { Finish } from '../sculpt/figure';
import type { Field } from '../sculpt/sdf';
import type { Gear } from './humanoid';
import { SIDES, around, facing, fit, garment, wear, type Kit } from './bodyShape';
import { neckHole, shoulderStart } from './collar';
import { scarf } from './wraps';
import { rbox, shade, tube } from './shapes';

/** How far the vest stands off the body (m). */
const VEST = 0.03;
/** A padded vest: over both shoulders beside the collar, with wide armholes and a deep round neck. */
export function vest(k: Kit): Field {
  const w = k.look.build, s = k.make(0).box('chest', [0, 0.1, 0], [0.19 * w, 0.27, 0.24], 0.004, { k: 0 }).box('torso', [0, 0.12, 0], [0.24 * w, 0.12, 0.24], 0.004, { k: 0 });
  for (const m of SIDES) s.ell('chest', [m * 0.236 * w, 0.215, 0], [0.09 * w, 0.17, 0.4], { cut: true, k: 0.004 });
  neckHole(s, w, 0.018).ell('chest', [0, 0.3, -0.16], [0.07, 0.125, 0.14], { cut: true, k: 0.02 });
  return garment(k, s, VEST);
}

/** Each person's own things. */
export function addGear(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build, d = 0.5 + 0.5 * w;
  const has = (g: Gear) => !!look.gear?.includes(g);
  const leather: Finish = { color: 0x5a3e28, surf: 'leather' }, metal: Finish = { color: 0x9aa0a6, surf: 'metal' }, gold: Finish = { color: 0xe0b850, surf: 'metal', rough: 0.25 };
  if (has('rank') && !k.far) for (const m of SIDES) for (let i = 0; i < 3; i++) fit(k, k.body, 'chest', (u, v) => ({ o: [m * (shoulderStart(w) + 0.0075 + i * 0.0145 * w) + u * 0.0032, 0.42, 0.004 + v * 0.013], d: [0, -1, 0] }), { n: [1, 1], height: 0.0265, bevel: 0.001 }, gold, { soft: 0.02 });
  if (has('coat')) {
    // Long coat skirts, open at the front.
    b.cloth('pelvis', (u, v) => {
      const a = 0.2 + u * (Math.PI * 2 - 0.4), f = Math.sin(a * 5) * 0.012 * v, y = 0.035 - v * 0.37, [sx, sz] = [Math.sin(a), -Math.cos(a)];
      // They hang from the belt over the hips, and swing a little wider than the legs.
      const p = b.probe(k.hips, 'pelvis', [sx * 0.34, y, sz * 0.34], [-sx, 0, -sz], 0.0145 + Math.min(1, v * 5) * 0.007), body = Math.hypot(p.x, p.z), fall = Math.hypot(sx * (0.146 * w + v * 0.075), sz * (0.108 * d + v * 0.078));
      const r = Math.max(body, fall) + Math.max(0, 0.014 - Math.abs(body - fall)) ** 2 / 0.056 + f * Math.min(1, v * 3) + 0.004 * v;
      return [sx * r, y, sz * r];
    }, k.far ? 14 : 34, k.far ? 3 : 8, 0.008, { color: look.suit, surf: 'cloth' }, { field: k.body, soft: 0.11 });
    if (!k.far) for (const m of SIDES) for (let i = 0; i < 3; i++) fit(k, trunk, 'chest', facing(m * 0.055 * w, 0.01 + i * 0.058, 0.0075, 0.0075), { n: [3, 3], height: 0.024, round: 1, bevel: 0.002 }, gold);
  }
  if (has('vest')) {
    wear(k, vest(k), 0.021, { color: look.armor, surf: 'cloth' }, [k.coat]);
    if (!k.far) for (const m of SIDES) {
      for (const y of [0.012, 0.1]) {
        fit(k, trunk, 'chest', facing(m * 0.07 * w, y, 0.034, 0.034), { n: [4, 4], height: 0.049, round: 0.12, bevel: 0.006 }, { color: shade(look.armor, 0.62), surf: 'cloth' });
        fit(k, trunk, 'chest', facing(m * 0.07 * w, y + 0.024, 0.036, 0.013), { n: [4, 1], height: 0.053, round: 0.1, bevel: 0.003 }, { color: shade(look.armor, 0.5), surf: 'cloth' });
      }
      fit(k, trunk, 'torso', around(m * 0.02, 0.012, 0.02, 0.4), { n: [1, 10], height: VEST + 0.003, bevel: 0.002 }, metal, { soft: 0.03 });
    }
  }
  if (has('toolbelt')) {
    fit(k, k.hips, 'pelvis', around(0, Math.PI, 0.018, 0.074), { n: [30, 2], height: 0.0215, loop: true, bevel: 0.0035 }, leather, { soft: 0.03 });
    for (const m of SIDES) {
      b.part(rbox(0.06, 0.08, 0.042, 0.01), 'pelvis', [m * 0.095 * w, 0.0, -0.13 * d], leather, [0, -m * 0.4, 0]);
      b.part(rbox(0.04, 0.085, 0.075, 0.012), 'pelvis', [m * 0.185 * w, 0.0, 0.02], leather);
      if (!k.far) b.part(rbox(0.063, 0.026, 0.046, 0.006), 'pelvis', [m * 0.095 * w, 0.034, -0.131 * d], { ...leather, color: 0x40291a }, [0, -m * 0.4, 0]);
    }
    b.part(tube(0.0075, 0.0075, 0.17, 10), 'pelvis', [-0.21 * w, -0.05, 0.06], metal);
    b.part(rbox(0.018, 0.026, 0.06, 0.005), 'pelvis', [-0.21 * w, 0.035, 0.06], metal);
    b.part(tube(0.011, 0.009, 0.09, 12), 'pelvis', [0.205 * w, 0.05, 0.03], { color: 0xc8742a, surf: 'paint' });
  }
  if (has('satchel')) {
    const h = has('vest') ? 0.036 : 0.0285;
    // One strap all the way round: over one shoulder, across the body and down to the bag on the other hip.
    const ux = -0.52, uy = 0.854, c = [0.03 * w, 0.04];
    fit(k, k.body, 'chest', (u, v) => {
      const a = u * Math.PI, e = Math.cos(a), f = Math.sin(a), n = v * 0.0145;
      const d: [number, number, number] = [ux * e, uy * e, -f];
      return { o: [c[0] + d[0] * 0.42 + uy * n, c[1] + d[1] * 0.42 - ux * n, d[2] * 0.42], d: [-d[0], -d[1], -d[2]] };
    }, { n: [38, 1], height: h, bevel: 0.003, loop: true }, leather, { soft: 0.03 });
    b.sculpt({ solids: make(0.01).box('pelvis', [0.205 * w, -0.06, 0.02], [0.034, 0.085, 0.1], 0.022).solids }, k.cell * 0.016, leather, { rigid: 'pelvis' });
    b.part(rbox(0.074, 0.062, 0.206, 0.016), 'pelvis', [0.209 * w, 0.0, 0.02], { ...leather, color: 0x40291a });
    b.part(rbox(0.01, 0.022, 0.022, 0.003), 'pelvis', [0.209 * w + 0.039, -0.03, 0.02], metal);
  }
  if (has('scarf')) scarf(k, { color: 0x7a4a38, surf: 'cloth' });
  if (has('datapad')) {
    b.part(rbox(0.012, 0.17, 0.12, 0.005), 'handL', [0.028, -0.07, -0.02], { color: 0x1a1d22, surf: 'paint' }, [0, 0, 0.1]);
    b.part(rbox(0.004, 0.146, 0.1, 0.001), 'handL', [0.0355, -0.07, -0.02], { color: 0x4fb8e8, surf: 'paint', rough: 0.2, glow: 0.9 }, [0, 0, 0.1]);
  }
}
