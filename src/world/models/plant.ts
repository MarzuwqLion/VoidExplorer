import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { MACHINES } from './machines';
import { shade } from './shapes';
import { vaultShut } from './works';

type Build = (k: Kit, b: ModelBox) => void;

const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const SCREEN: Finish = { color: 0x66e6d4, surf: 'skin', glow: 1.8 };
const STRIP: Finish = { color: 0xbfe4ff, surf: 'skin', glow: 3 };

/** Roof section with deep trusses, purlins and strip lights beneath. */
const roof: Build = (k, { w, h, d, color }) => {
  k.box({ color: shade(color, 1.1), surf: 'panel' }, 0, h / 2, 0, w, h, d, 0.03);
  const n = Math.round(w / 5);
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (w - 0.5), steel: Finish = { color: 0x59616a, surf: 'metal' }, m = Math.max(2, Math.round(d / 1.2));
    k.box(steel, x, -0.08, 0, 0.16, 0.12, d, 0.02).box(steel, x, -0.68, 0, 0.14, 0.1, d - 0.2, 0.02);
    for (let j = 0; j < m; j++) {
      const z0 = (j / m - 0.5) * (d - 0.3), z1 = ((j + 1) / m - 0.5) * (d - 0.3), up = j % 2 === 0;
      k.pipe(steel, [[x, up ? -0.1 : -0.66, z0], [x, up ? -0.66 : -0.1, z1]], 0.035, { smooth: false, sides: 6 });
    }
  }
  for (const s of d > 3 ? [-0.25, 0.25] : [0]) k.box(DARK, 0, -0.26, s * d, w - 3.4, 0.09, 0.34, 0.02).box(STRIP, 0, -0.315, s * d, w - 3.6, 0.03, 0.2, 0.008);
  k.pipe({ color: 0x8a5a3a, surf: 'metal' }, [[-w / 2 + 0.4, -0.5, d * 0.38], [w / 2 - 0.4, -0.5, d * 0.38]], 0.1);
};
/** Poured floor with joints, a painted walkway and drains. */
const floor: Build = (k, { w, h, d, color }) => {
  k.box({ color, surf: 'concrete', rough: 0.5 }, 0, h / 2, 0, w, h, d, 0.01);
  const nx = Math.round(w / 5), nz = Math.round(d / 5), line: Finish = { color: shade(color, 0.6), surf: 'concrete' };
  for (let i = 1; i < nx; i++) k.box(line, (i / nx - 0.5) * w, h + 0.001, 0, 0.04, 0.004, d, 0);
  for (let i = 1; i < nz; i++) k.box(line, 0, h + 0.001, (i / nz - 0.5) * d, w, 0.004, 0.04, 0);
  if (w > 8) for (const z of [-0.12, 0.12]) k.box({ color: 0xc88a30, surf: 'paint' }, 0, h + 0.003, z * d, w * 0.94, 0.006, 0.12, 0);
};
/** Desk with a terminal, papers and a lamp. */
const desk: Build = (k, { w, h, d }) => {
  k.box({ color: 0x6a5240, surf: 'bark' }, 0, h - 0.04, 0, w, 0.07, d, 0.015).box({ color: 0x4a5258, surf: 'panel' }, -w * 0.32, h * 0.46, 0, w * 0.3, h * 0.88, d - 0.1, 0.02);
  for (const z of [-1, 1]) k.box(DARK, w * 0.44, h * 0.46, z * (d / 2 - 0.08), 0.06, h * 0.9, 0.06, 0.01);
  k.box(DARK, 0.1, h + 0.2, -d * 0.2, 0.56, 0.36, 0.05, 0.02, [-0.12, 0, 0]).box(SCREEN, 0.1, h + 0.205, -d * 0.2 + 0.03, 0.5, 0.29, 0.01, 0.003, [-0.12, 0, 0]).box(DARK, 0.1, h + 0.02, d * 0.12, 0.46, 0.025, 0.16, 0.008);
  k.box({ color: 0xd8d2c0, surf: 'paint' }, -w * 0.3, h + 0.005, d * 0.05, 0.22, 0.012, 0.3, 0, [0, 0.3, 0]).pipe(DARK, [[w * 0.4, h, -d * 0.3], [w * 0.42, h + 0.4, -d * 0.3], [w * 0.28, h + 0.5, -d * 0.1]], 0.014).ball({ color: 0xffd9a0, surf: 'skin', glow: 3 }, w * 0.27, h + 0.47, -d * 0.08, 0.045);
};
/** Vault door: thick round plug with a wheel, in a heavy frame. */
const vault: Build = (k, { w, h, d }) => vaultShut(k, w, h, d);

export const PLANT: Record<string, Build> = { ...MACHINES, roof, floor, desk, vault };
