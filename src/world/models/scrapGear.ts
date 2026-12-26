import * as THREE from 'three';
import { GEAR, MARKS } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Vec3 } from '../sculpt/sdf';
import type { Kit } from './bodyShape';
import type { Finds } from './plates';
import { hose, rbox, tube } from './shapes';

/** Where the hose joins the mask, from the head joint (m). */
export const PORT: Vec3 = [0.058, 0.03, -0.102];
/** The big air tank and the spare bottle beside it: middle, radius and length of the straight part (m, from the chest joint). */
const TANK = { at: [-0.034, 0.115, 0.176] as Vec3, r: 0.062, long: 0.19 }, SPARE = { at: [0.075, 0.075, 0.155] as Vec3, r: 0.033, long: 0.17 };

/** Air for a day underground: a dented tank held by two steel bands, a spare bottle, and a hose round the neck to the mask. */
export function tank(k: Kit, p: Finds): void {
  const { b } = k, [x, y, z] = TANK.at, top = y + TANK.long / 2 + TANK.r;
  b.part(new THREE.CapsuleGeometry(TANK.r, TANK.long, k.far ? 2 : 4, k.far ? 8 : 16), 'chest', TANK.at, p.next());
  b.part(new THREE.CapsuleGeometry(SPARE.r, SPARE.long, k.far ? 1 : 3, k.far ? 6 : 12), 'chest', SPARE.at, p.next());
  if (k.far) return;
  for (const v of [-0.062, 0.07]) b.part(new THREE.CylinderGeometry(TANK.r + 0.0025, TANK.r + 0.0025, 0.016, 16, 1, true), 'chest', [x, y + v, z], p.steel);
  b.part(rbox(0.13, 0.018, 0.03, 0.005), 'chest', [0.02, y + 0.012, z - 0.026], p.dark);
  // Valve with a hand wheel, and the gauge beside it.
  b.part(tube(0.013, 0.018, 0.032, 10), 'chest', [x, top + 0.008, z], p.steel);
  b.part(new THREE.TorusGeometry(0.021, 0.0045, 5, 12), 'chest', [x, top + 0.024, z], { color: MARKS.valve, surf: 'paint' }, [Math.PI / 2, 0, 0]);
  b.part(tube(0.0145, 0.0145, 0.012, 14), 'chest', [x - 0.012, top - 0.006, z + 0.03], p.steel, [Math.PI / 2 - 0.3, 0, 0]);
  b.part(tube(0.0115, 0.0115, 0.002, 14), 'chest', [x - 0.012, top - 0.008, z + 0.0372], { color: MARKS.pale, surf: 'paint' }, [Math.PI / 2 - 0.3, 0, 0]);
  b.part(new THREE.BoxGeometry(0.0018, 0.0095, 0.0012), 'chest', [x - 0.0095, top - 0.0062, z + 0.0386], { color: GEAR.needle, surf: 'paint' }, [-0.3, 0, -0.7]);
  // The end at the mask turns with the head.
  const neck = 0.37, path: Vec3[] = [[x + 0.012, top + 0.004, z], [0.05, top + 0.034, z - 0.012], [0.135, neck - 0.02, 0.06], [0.138, neck - 0.03, -0.05], [PORT[0] + 0.03, neck + PORT[1] - 0.02, PORT[2] - 0.022], [PORT[0], neck + PORT[1], PORT[2]]];
  b.part(hose(path, 0.0125, 22), 'chest', [0, 0, 0], { color: GEAR.rubber, surf: 'rib' }, [0, 0, 0], undefined, { bone: 'head', share: (q) => THREE.MathUtils.smoothstep(-q.z, -0.1, 0.09) });
}

/** A rock pick hung from the belt on the left hip. */
export function pick(k: Kit): void {
  const { b } = k, x = -0.2 * k.look.build, steel: Finish = { color: GEAR.steel, surf: 'metal', rough: 0.45 };
  b.part(tube(0.0085, 0.0105, 0.27, 8), 'pelvis', [x - 0.014, -0.07, 0.07], { color: GEAR.handle, surf: 'wood' }, [0.14, 0, -0.1]);
  b.part(rbox(0.021, 0.028, 0.034, 0.004), 'pelvis', [x, 0.052, 0.087], steel, [0.14, 0, -0.1]);
  b.part(new THREE.ConeGeometry(0.0115, 0.1, 5), 'pelvis', [x, 0.047, 0.152], steel, [Math.PI / 2 + 0.2, 0, 0]);
  b.part(rbox(0.026, 0.026, 0.024, 0.004), 'pelvis', [x, 0.056, 0.058], steel, [0.14, 0, -0.1]);
}

/** A torn sheet tucked under the belt on the right hip: how far round it reaches from where (rad), how low it hangs and how far it stands off at its foot (m). */
const RAG = { from: 0.55, round: 1.5, long: 0.3, out: 0.05 } as const;
export function rag(k: Kit, fin: Finish): void {
  k.b.cloth('pelvis', (u, v) => {
    const a = RAG.from + u * RAG.round, s = Math.sin(a), c = Math.cos(a), torn = 0.5 + 0.5 * Math.sin(a * 19 + 2 * Math.sin(a * 7)), y = 0.03 - v * (RAG.long - 0.07 * torn * v - 0.05 * u);
    const q = k.b.probe(k.hips, 'pelvis', [s * 0.36, Math.max(-0.12, y), -c * 0.36], [-s, 0, c], 0.03), r = Math.hypot(q.x, q.z) + RAG.out * v * v + 0.007 * Math.sin(a * 11) * v;
    return [s * r, y, -c * r];
  }, 11, 6, 0.004, fin, { field: k.body, soft: 0.035 });
}

/** A tall whip aerial on a radio. */
export function aerial(k: Kit): void {
  k.b.part(tube(0.004, 0.007, 1.05, 6), 'chest', [-0.13 * k.look.build, 0.68, 0.17], { color: 0x15171b, surf: 'metal' }, [0.05, 0, 0.05]);
  k.b.part(rbox(0.09, 0.15, 0.06, 0.012), 'chest', [-0.11 * k.look.build, 0.14, 0.19], { color: 0x3a3a34, surf: 'paint' });
}
