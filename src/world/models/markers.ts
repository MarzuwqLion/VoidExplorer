import * as THREE from 'three';
import { LAMP_MAP } from '../../data/lamps';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';

const CANE: Finish = { color: 0xb89a62, surf: 'wood', rough: 0.7 };
const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x868f97, surf: 'metal' };
const FLAG: Finish = { color: 0xe8662a, surf: 'cloth' };
const LANTERN: Finish = { color: 0xff9838, surf: 'skin', rough: 0.2, glow: 2.2 };
const CASE: Finish = { color: 0xd8dde2, surf: 'paint', rough: 0.45 };
const BAND: Finish = { color: 0xe8662a, surf: 'paint' };
const GLASS: Finish = { color: 0x10202c, surf: 'metal', rough: 0.08 };
const READY: Finish = { color: 0x5fe0d0, surf: 'skin', glow: 2.2 };
const BLUE: Finish = { color: 0x4f9cff, surf: 'skin', rough: 0.2, glow: 4 };

/**
 * Trail wand: a cane stuck in the snow with a pennant at its top and a lantern hung below it, as set out along a route so
 * that it can be followed in bad light. The pennant flies along +x, as the windsock does.
 */
export function trailWand(k: Kit, h: number): void {
  const lamp = h * LAMP_MAP.wand.at, lean = 0.05;
  // The cane, in two lengths so that it can lean a little off the upright.
  k.pipe(CANE, [[0, -0.1, 0], [lean * 0.4, h * 0.5, 0.01], [lean, h, 0.03]], 0.02, { sides: 6 });
  // A pennant, and the tape that binds it on.
  k.at(new THREE.ConeGeometry(0.11, 0.46, 4, 1).rotateZ(-Math.PI / 2).scale(1, 1, 0.07), FLAG, lean + 0.24, h - 0.14, 0.03, 0.12, 0, -0.16);
  k.cyl(DARK, lean, h - 0.14, 0.03, 0.022, 0.2, { seg: 6, bevel: 0 });
  // The lantern on its bracket: cap, glass, base and a wire handle.
  const x = lean * LAMP_MAP.wand.at + 0.085, z = 0.02;
  k.pipe(STEEL, [[x - 0.085, lamp + 0.2, z], [x - 0.02, lamp + 0.22, z], [x, lamp + 0.13, z]], 0.006, { sides: 4 });
  k.cyl(DARK, x, lamp + 0.125, z, 0.064, 0.036, { top: 0.036, seg: 8, bevel: 0 }).cyl(LANTERN, x, lamp, z, 0.048, 0.21, { seg: 8, bevel: 0 }).cyl(DARK, x, lamp - 0.12, z, 0.062, 0.036, { seg: 8, bevel: 0 });
  for (const a of [0.4, 2.5, 4.6]) k.pipe(DARK, [[x + Math.cos(a) * 0.055, lamp - 0.11, z + Math.sin(a) * 0.055], [x + Math.cos(a) * 0.055, lamp + 0.11, z + Math.sin(a) * 0.055]], 0.005, { sides: 3 });
}

/** Landing light: a stake with a shrouded blue lamp, one of a ring set round a pad. */
export function padLight(k: Kit, h: number): void {
  k.cyl(DARK, 0, h * 0.3, 0, 0.03, h * 0.6 + 0.2, { seg: 6, bevel: 0 }).cyl(DARK, 0, h * 0.62, 0, 0.1, 0.05, { seg: 10, bevel: 0.01 });
  k.cyl(BLUE, 0, h * 0.62 + 0.1, 0, 0.068, 0.15, { top: 0.05, seg: 10, bevel: 0 }).cyl(DARK, 0, h * 0.62 + 0.19, 0, 0.085, 0.03, { top: 0.06, seg: 10, bevel: 0 });
  // A guard of three bars over the glass.
  for (const a of [0, 2.1, 4.2]) k.pipe(STEEL, [[Math.cos(a) * 0.09, h * 0.62, Math.sin(a) * 0.09], [Math.cos(a) * 0.08, h * 0.62 + 0.2, Math.sin(a) * 0.08]], 0.006, { sides: 4 });
}

/** Survey instrument on a tripod: three splayed legs, a levelling head and a sighting scope left pointing along +x. */
export function surveyTripod(k: Kit, h: number): void {
  const top = h * 0.8, foot = h * 0.34;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, x = Math.cos(a), z = Math.sin(a);
    k.pipe(DARK, [[x * foot, -0.05, z * foot], [x * 0.05, top, z * 0.05]], 0.016, { sides: 6 });
    k.pipe(BAND, [[x * foot * 0.62, top * 0.36, z * foot * 0.62], [x * foot * 0.5, top * 0.48, z * foot * 0.5]], 0.02, { sides: 6 });
    // Spreader bars keep the legs from sliding apart.
    const b = a + (Math.PI * 2) / 3;
    k.pipe(STEEL, [[x * foot * 0.6, top * 0.38, z * foot * 0.6], [Math.cos(b) * foot * 0.6, top * 0.38, Math.sin(b) * foot * 0.6]], 0.006, { sides: 4 });
  }
  k.cyl(DARK, 0, top + 0.02, 0, 0.075, 0.05, { seg: 12, bevel: 0.01 }).cyl(STEEL, 0, top + 0.07, 0, 0.05, 0.05, { seg: 12, bevel: 0.01 });
  // The instrument: a yoke, a body with a screen at the back, and the scope.
  for (const s of [-1, 1]) k.box(CASE, 0, top + 0.19, s * 0.085, 0.07, 0.2, 0.025, 0.008);
  k.box(CASE, 0, top + 0.21, 0, 0.17, 0.13, 0.13, 0.02).box(GLASS, -0.087, top + 0.21, 0, 0.006, 0.08, 0.09, 0.002);
  k.cyl(DARK, 0.03, top + 0.22, 0, 0.034, 0.3, { seg: 12, rot: [0, 0, Math.PI / 2], bevel: 0.006 }).cyl(GLASS, 0.182, top + 0.22, 0, 0.028, 0.006, { seg: 12, rot: [0, 0, Math.PI / 2], bevel: 0 });
  k.box(BAND, 0, top + 0.3, 0, 0.1, 0.03, 0.05, 0.008).ball(READY, 0.05, top + 0.325, 0, 0.012);
}
