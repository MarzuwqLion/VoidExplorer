import * as THREE from 'three';
import { SIDES, LR, around, fit, type Kit, type Rays } from './bodyShape';
import { GEAR } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Field, Sculptor, Vec3 } from '../sculpt/sdf';
import { crease, cut, plate, type Paints } from './plates';
import { rbox, tube } from './shapes';

/** Outline of a right sole seen from above, heel first, the outer side positive (x, z in m). The ankle is at 0, the toes point to -z. */
const SOLE: readonly (readonly [number, number])[] = [
  [0, 0.086], [0.024, 0.081], [0.041, 0.063], [0.047, 0.034], [0.044, 0.002], [0.05, -0.036], [0.059, -0.074], [0.061, -0.108], [0.053, -0.141], [0.034, -0.166], [0.006, -0.175],
  [-0.022, -0.168], [-0.042, -0.145], [-0.051, -0.11], [-0.049, -0.074], [-0.042, -0.034], [-0.04, 0.002], [-0.044, 0.034], [-0.039, 0.063], [-0.024, 0.081],
];
/** Height of the floor and of the seam between the hard sole and the pale layer over it, and of that layer's top, from the ankle (m). */
const FLOOR = -0.04, SEAM = -0.0255, WELT = -0.016;

/** A slab with the outline of a sole between two heights, grown by `grow` (m). Its sides lean in by `lean` toward the floor. */
function slab(side: number, wide: number, from: number, to: number, grow: number, lean: number): THREE.BufferGeometry {
  const pts = SOLE.map(([x, z]) => {
    const l = Math.hypot(x, z + 0.045);
    return [side * wide * (x + (x / l) * grow), z + ((z + 0.045) / l) * grow] as const;
  });
  if (side > 0) pts.reverse();
  const pos: number[] = [], n = pts.length;
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => void pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  pts.forEach(([x, z], i) => {
    const [u, w] = pts[(i + 1) % n], s = 1 - lean;
    quad([x * s, from, z * s], [x, to, z], [u, to, w], [u * s, from, w * s]);
    // The rim on top; the boot covers the rest.
    quad([x, to, z], [x * 0.86, to + 0.0015, (z + 0.045) * 0.86 - 0.045], [u * 0.86, to + 0.0015, (w + 0.045) * 0.86 - 0.045], [u, to, w]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Rays at the instep from above and in front: u across the foot, v from the toes up to the ankle. */
const instep = (m: number): Rays => (u, v) => {
  const y = 0.012 + v * 0.026, z = -0.07 + v * 0.03;
  return { o: [m * 0.004 + u * 0.034, y + 0.12, z - 0.075], d: [0, -0.848, 0.53] };
};

/** The shaft of a boot, `grow` thicker all round (m). */
export const bootShaft = (k: Kit, m: number, grow = 0): Sculptor => {
  const d = 0.5 + 0.5 * k.look.build;
  return k.make(0.025).cone('lowerLeg' + LR(m), [0, -0.24, 0.012], [0, -0.4, 0.008], 0.055 * d + grow, 0.05 * d + grow);
};

/** Boots of a sealed suit: a shaft that runs up under the greaves, caps over toes and heel, a strap, and a thick sole in two layers. Those of the Corps have a guard over the instep and a hinge at the ankle too. */
export function armorBoots(k: Kit, p: Paints): void {
  const { b, make } = k, d = 0.5 + 0.5 * k.look.build;
  const { corps } = k.look, hide: Finish = corps ? { color: 0x24282d, surf: 'leather', rough: 0.62 } : { color: GEAR.boot, surf: 'leather', rough: 0.8 }, cap = corps ? p.dark : p.steel;
  for (const m of SIDES) {
    const F = 'foot' + LR(m), LL = 'lowerLeg' + LR(m), s = make(0.025);
    // The ankle joint is 0.04 m above the floor.
    s.solids.push(...bootShaft(k, m).solids);
    s.ell(F, [0, 0.0, 0.026], [0.043 * d, 0.045, 0.05], { k: 0.03 });
    s.cone(F, [0, 0.018, -0.01], [m * 0.006, -0.006, -0.115], 0.042 * d, 0.031 * d, { k: 0.03 });
    s.ell(F, [m * 0.006, -0.012, -0.1], [0.05 * d, 0.03, 0.066], { k: 0.025 });
    s.box(F, [0, 0.002, 0.036], [0.035 * d, 0.036, 0.034], 0.024, { k: 0.02 });
    const boot: Field = { solids: [...s.solids] };
    s.box(F, [0, -0.1, 0], [0.2, 0.08, 0.3], 0.001, { cut: true, k: 0.002 });
    b.sculpt({ solids: s.solids }, k.cell * 0.0185, hide, { soft: 0.02, shielded: true });
    b.part(slab(m, d, FLOOR, SEAM, 0.0015, 0.05), F, [0, 0, 0], { color: 0x101113, surf: 'leather', rough: 0.9 });
    b.part(slab(m, d, SEAM, WELT, -0.002, 0), F, [0, 0, 0], { color: 0x4a5058, surf: 'leather', rough: 0.8 });
    // Over the toes, from the front round both sides.
    const c: Vec3 = [m * 0.006, -0.022, -0.096];
    plate(k, boot, F, (u, v) => {
      const a = u * 1.6, e = 0.46 + v * 0.44, dir: Vec3 = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
      return { o: [c[0] + dir[0] * 0.15, c[1] + dir[1] * 0.15, c[2] + dir[2] * 0.15], d: [-dir[0], -dir[1], -dir[2]] };
    }, [9, 3], 0.004, cap, { bevel: 0.0025 });
    plate(k, boot, F, around(Math.PI, 1.25, -0.013, (u) => 0.036 - cut(Math.abs(u), 0.4, 0.03), 0.026, 0.13), [8, 3], 0.0045, cap, { bevel: 0.0025, stops: { u: [-0.4, 0.4] } });
    if (corps) plate(k, boot, F, (u, v) => instep(m)(u * (1 - 0.3 * Math.max(0, Math.abs(v) - 0.4)), v), [4, 5], 0.0065, p.plate, { bevel: 0.0035, relief: (u) => crease(u, 0.9, 0.004), stops: { u: [0] } });
    if (k.far) continue;
    fit(k, boot, LL, around(0, Math.PI, -0.346, -0.324, 0.01, 0.13), { n: [16, 1], height: 0.0055, loop: true, bevel: 0.002 }, { color: 0x15171a, surf: 'leather' });
    b.part(rbox(0.014, 0.027, 0.02, 0.003), LL, [m * 0.0585 * d, -0.335, 0.008], p.steel);
    if (!corps) continue;
    // The hinge of the ankle.
    b.part(tube(0.0155, 0.0185, 0.009, 14), F, [m * 0.049 * d, 0.008, 0.008], p.dark, [0, 0, (-m * Math.PI) / 2]);
    b.part(tube(0.008, 0.0095, 0.005, 10), F, [m * 0.0545 * d, 0.008, 0.008], p.steel, [0, 0, (-m * Math.PI) / 2]);
  }
}
