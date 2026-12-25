import type * as THREE from 'three';
import type { Finish } from '../meshBuilder';
import { Kit } from './kit';

const SHELL: Finish = { color: 0x5b6644, surf: 'paint', rough: 0.6 }, DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.5 }, STEEL: Finish = { color: 0x9aa1a8, surf: 'metal', rough: 0.35 }, LIT: Finish = { color: 0xffb040, surf: 'paint', rough: 0.4, glow: 2.6 };

/** Field ammunition box, 0.42 m long, standing on the ground with its base at y = 0. */
export function ammoCrate(): THREE.BufferGeometry {
  const k = new Kit();
  k.box(SHELL, 0, 0.12, 0, 0.42, 0.2, 0.24, 0.025).box(SHELL, 0, 0.245, 0, 0.44, 0.06, 0.26, 0.02).box(DARK, 0, 0.212, 0, 0.43, 0.012, 0.25, 0.004);
  for (const x of [-1, 1]) {
    k.box(DARK, x * 0.14, 0.13, 0, 0.035, 0.24, 0.262, 0.008).box(DARK, x * 0.18, 0.015, 0, 0.05, 0.03, 0.26, 0.008);
    k.pipe(STEEL, [[x * 0.215, 0.13, -0.06], [x * 0.245, 0.13, -0.05], [x * 0.245, 0.13, 0.05], [x * 0.215, 0.13, 0.06]], 0.009);
    for (const z of [-1, 1]) k.box(STEEL, x * 0.07, 0.215, z * 0.132, 0.04, 0.06, 0.014, 0.004);
  }
  for (const z of [-1, 1]) k.box(LIT, 0, 0.12, z * 0.122, 0.17, 0.028, 0.008, 0.003);
  k.box(LIT, 0, 0.277, 0, 0.1, 0.006, 0.1, 0.002).box(STEEL, 0, 0.276, 0, 0.13, 0.006, 0.13, 0.002);
  return k.build();
}
