import * as THREE from 'three';
import { active } from '../../core/quality';
import { Rng, valueNoise } from '../../core/rng';
import type { Finish } from '../meshBuilder';
import type { Kit } from './kit';
import type { ModelBox } from './outpost';
import { shade } from './shapes';

type Build = (k: Kit, b: ModelBox) => void;

const DARK: Finish = { color: 0x24282c, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x868f97, surf: 'metal' };
const RAIL: Finish = { color: 0xc8742a, surf: 'paint' };
const RUBBER: Finish = { color: 0x141517, surf: 'leather', rough: 0.9 };
const WARM: Finish = { color: 0xffc27a, surf: 'skin', glow: 2.2 };
const FLOOD: Finish = { color: 0xfff0d0, surf: 'skin', glow: 7 };
const RED: Finish = { color: 0xff4a30, surf: 'skin', glow: 3.5 };
const TEAL: Finish = { color: 0x5fe0d0, surf: 'skin', glow: 2.2 };
const BLACK: Finish = { color: 0x0a0b0d, surf: 'metal', rough: 0.8 };
const rngOf = (b: ModelBox): Rng => new Rng(Math.round(b.w * 97 + b.h * 31 + b.d * 13 + (b.color % 101)));

/** Freight container: corrugated sides, corner castings, end doors with lock bars. */
const container: Build = (k, { w, h, d, color }) => {
  const skin: Finish = { color, surf: 'paint', rough: 0.62, metal: 0.25 }, rib: Finish = { ...skin, color: shade(color, 0.84) }, frame: Finish = { ...skin, color: shade(color, 0.62) };
  k.box(skin, 0, h / 2, 0, w - 0.16, h - 0.12, d - 0.16, 0.02);
  const n = Math.round(w / 0.3);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(rib, ((i + 0.5) / n - 0.5) * (w - 0.42), h / 2, s * (d / 2 - 0.07), 0.13, h - 0.36, 0.08, 0.025);
  for (let i = 0; i < Math.round(w / 0.75); i++) k.box(rib, ((i + 0.5) / Math.round(w / 0.75) - 0.5) * (w - 0.4), h - 0.05, 0, 0.3, 0.05, d - 0.4, 0.02);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.box(frame, x * (w / 2 - 0.07), h / 2, z * (d / 2 - 0.07), 0.14, h, 0.14, 0.02);
    for (const y of [0.08, h - 0.08]) k.box(STEEL, x * (w / 2 - 0.09), y, z * (d / 2 - 0.08), 0.2, 0.17, 0.18, 0.02);
  }
  for (const y of [0.08, h - 0.08]) for (const s of [-1, 1]) k.box(frame, 0, y, s * (d / 2 - 0.06), w - 0.2, 0.15, 0.11, 0.02).box(frame, s * (w / 2 - 0.06), y, 0, 0.11, 0.15, d - 0.2, 0.02);
  // Doors.
  const x = w / 2 - 0.05;
  for (const s of [-1, 1]) {
    k.box(skin, x, h / 2, s * d * 0.235, 0.07, h - 0.34, d * 0.43, 0.02);
    for (const o of [0.12, 0.34]) k.pipe(STEEL, [[x + 0.05, 0.16, s * d * o], [x + 0.05, h - 0.16, s * d * o]], 0.02, { sides: 6 }).box(STEEL, x + 0.06, h * 0.42, s * d * (o + 0.03), 0.03, 0.05, 0.22, 0.008);
  }
  // White plates; paintwork.ts letters them.
  for (const s of [-1, 1]) k.box({ color: 0xd8d4c8, surf: 'paint' }, -w * 0.3, h * 0.68, s * (d / 2 - 0.028), 0.9, 0.3, 0.012, 0.003);
};

/** Concrete road barrier with a sloped foot, painted ends and lifting eyes. */
const barrier: Build = (k, { w, h, d, color }) => {
  const c: Finish = { color, surf: 'concrete' }, D = d / 2;
  k.prism(c, [[-D, 0], [D, 0], [D, 0.16], [D * 0.62, 0.42], [D * 0.42, h], [-D * 0.42, h], [-D * 0.62, 0.42], [-D, 0.16]], w, { bevel: 0.025 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) k.box(i % 2 ? { color: 0x1c1d1f, surf: 'paint' } : { color: 0xd08a2c, surf: 'paint' }, s * (w / 2 - 0.16 - i * 0.2), h * 0.74, 0, 0.2, h * 0.34, D * 1.06, 0.01);
    k.pipe(STEEL, [[s * w * 0.27, h - 0.02, -0.07], [s * w * 0.27, h + 0.1, 0], [s * w * 0.27, h - 0.02, 0.07]], 0.014, { sides: 6 });
    k.box({ color: 0xffa040, surf: 'skin', glow: 0.9 }, 0, h * 0.62, s * D * 0.56, 0.16, 0.08, 0.03, 0.01);
  }
  k.box({ ...c, color: shade(color, 0.72) }, 0, 0.02, 0, w * 0.96, 0.1, d * 0.98, 0.02);
};

/** How a wall is divided: panels of `step` metres between pilasters, and on each side a pipe, if any, and what hangs in each panel. */
export interface WallPlan {
  n: number;
  step: number;
  /** For the sides facing -z and +z: height of the pipe or null, and the fitting in each panel. */
  sides: { s: number; pipe: number | null; fit: ('vent' | 'lamp' | 'box' | null)[] }[];
}
export function wallPlan(b: ModelBox): WallPlan {
  const r = rngOf(b), n = Math.max(1, Math.round(b.w / 3.4)), step = b.w / n;
  const sides = [-1, 1].map((s) => {
    const has = r.chance(0.6), y = b.h * r.range(0.72, 0.84);
    const fit = Array.from({ length: n }, () => r.next()).map((k) => (step < 2 || k >= 0.55 ? null : k < 0.16 ? 'vent' : k < 0.4 ? 'lamp' : 'box'));
    return { s, pipe: has && b.w > 3 ? y : null, fit };
  });
  return { n, step, sides };
}
/** Perimeter or building wall: cast panels between pilasters, plinth, coping, conduit and the odd lamp or vent. */
const wall: Build = (k, { w, h, d, color }) => {
  const c: Finish = { color, surf: 'concrete' }, pil: Finish = { color: shade(color, 0.8), surf: 'concrete' }, { n, step, sides } = wallPlan({ w, h, d, color }), t = d / 2;
  k.box(c, 0, h / 2, 0, w, h - 0.05, d * 0.74, 0.02).box(pil, 0, 0.22, 0, w, 0.44, d, 0.04);
  k.box({ color: shade(color, 0.66), surf: 'panel' }, 0, h - 0.09, 0, w + 0.02, 0.18, d + 0.12, 0.04);
  for (let i = 0; i <= n; i++) k.box(pil, Math.max(-w / 2 + 0.17, Math.min(w / 2 - 0.17, -w / 2 + i * step)), h / 2, 0, 0.34, h - 0.1, d + 0.05, 0.04);
  for (const { s, pipe: y, fit } of sides) {
    k.box({ color: shade(color, 0.7), surf: 'concrete' }, 0, h * 0.52, s * t * 0.75, w - 0.1, 0.05, 0.03, 0.008);
    if (y !== null) {
      k.pipe(STEEL, [[-w / 2 + 0.1, y, s * (t + 0.05)], [w / 2 - 0.1, y, s * (t + 0.05)]], 0.045).pipe({ ...RAIL, color: 0x8a4a2a }, [[-w / 2 + 0.1, y - 0.14, s * (t + 0.03)], [w / 2 - 0.1, y - 0.14, s * (t + 0.03)]], 0.03);
      for (let i = 0; i < n; i++) k.box(DARK, -w / 2 + (i + 0.5) * step, y - 0.06, s * (t + 0.02), 0.07, 0.32, 0.12, 0.015);
    }
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * step;
      if (fit[i] === 'vent') k.vent({ color: 0x5c646a, surf: 'metal' }, x, h * 0.3, s * (t * 0.76 + 0.02), 0.9, 0.55, s > 0 ? 0 : Math.PI);
      else if (fit[i] === 'lamp') k.box(DARK, x, h * 0.66, s * (t * 0.75 + 0.05), 0.34, 0.18, 0.14, 0.03).box(WARM, x, h * 0.66 - 0.07, s * (t * 0.75 + 0.08), 0.24, 0.06, 0.12, 0.015);
      else if (fit[i] === 'box') k.box({ color: 0xa8763a, surf: 'paint' }, x, h * 0.42, s * (t * 0.75 + 0.03), 0.6, 0.8, 0.1, 0.025).box(DARK, x + 0.2, h * 0.42, s * (t * 0.75 + 0.085), 0.05, 0.16, 0.03, 0.01).box(RED, x - 0.18, h * 0.42 + 0.28, s * (t * 0.75 + 0.085), 0.04, 0.04, 0.02, 0.008);
    }
  }
};

/** The long machine hall under the gantry: buttresses, ducts, big shutters and lit windows up its face. */
const housing: Build = (k, { w, h, d, color }) => {
  const c: Finish = { color, surf: 'concrete' }, r = rngOf({ w, h, d, color }), n = Math.max(1, Math.round(w / 6)), step = w / n, f = d / 2;
  k.box(c, 0, h / 2, 0, w - 0.1, h, d - 0.4, 0.04).box({ color: shade(color, 0.7), surf: 'concrete' }, 0, 0.35, 0, w, 0.7, d, 0.06);
  k.box({ color: shade(color, 0.75), surf: 'panel' }, 0, h - 0.4, 0, w, 0.5, d - 0.1, 0.05).box(RAIL, 0, h - 0.7, 0, w, 0.09, d - 0.16, 0.015);
  for (let i = 0; i <= n; i++) {
    const x = Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, -w / 2 + i * step));
    k.box({ color: shade(color, 0.82), surf: 'concrete' }, x, h / 2 - 0.3, 0, 0.6, h - 0.7, d - 0.02, 0.06);
  }
  for (const s of w > d ? [1, -1] : [1]) for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * step, z = s * (f - 0.18), kind = i % 3, W = Math.min(step - 1.1, 4.4);
    if (kind === 0) {
      // Rolled shutter in a hazard frame.
      k.box(DARK, x, 1.75, z, W * 0.8, 3.1, 0.16, 0.04);
      for (let j = 0; j < 9; j++) k.box({ color: 0x5c6468, surf: 'metal' }, x, 0.45 + j * 0.31, z + s * 0.08, W * 0.72, 0.24, 0.07, 0.03);
      k.box(RAIL, x, 3.4, z + s * 0.06, W * 0.84, 0.22, 0.12, 0.03).box(RED, x, 3.75, z + s * 0.08, 0.3, 0.12, 0.12, 0.03);
    } else if (kind === 1) {
      k.vent({ color: 0x4e565c, surf: 'metal' }, x, 1.5, z + s * 0.03, W * 0.7, 1.3, s > 0 ? 0 : Math.PI, 7);
      k.pipe(STEEL, [[x + W * 0.42, 0.3, z + s * 0.12], [x + W * 0.42, h - 1.1, z + s * 0.12]], 0.13).pipe({ color: 0x9a5a34, surf: 'metal' }, [[x + W * 0.42 - 0.34, 0.3, z + s * 0.1], [x + W * 0.42 - 0.34, 2.9, z + s * 0.1], [x - W * 0.4, 2.9, z + s * 0.1], [x - W * 0.4, h - 1.0, z + s * 0.1]], 0.08, { smooth: false });
      for (const y of [1.2, 2.9, 4.8]) k.cyl(DARK, x + W * 0.42, y, z + s * 0.12, 0.17, 0.12);
    } else {
      k.box({ color: 0x46505a, surf: 'panel' }, x, 1.3, z + s * 0.03, 1.2, 2.3, 0.14, 0.05).box(DARK, x + 0.4, 1.25, z + s * 0.12, 0.05, 0.2, 0.05, 0.01).box(WARM, x, 2.62, z + s * 0.08, 0.7, 0.08, 0.12, 0.02);
      k.box(DARK, x - W * 0.34, 1.3, z + s * 0.05, 0.6, 0.9, 0.2, 0.03).box(TEAL, x - W * 0.34, 1.5, z + s * 0.16, 0.3, 0.16, 0.02, 0.005);
    }
    // Clerestory windows, some dark.
    for (const o of [-1, 0, 1]) {
      const lit = r.chance(0.62);
      k.box(DARK, x + o * W * 0.29, h * 0.68, z, W * 0.25, 0.85, 0.12, 0.04).box(lit ? { ...WARM, glow: 1.3 } : { color: 0x141c26, surf: 'skin', rough: 0.1 }, x + o * W * 0.29, h * 0.68, z + s * 0.05, W * 0.21, 0.68, 0.05, 0.02);
    }
  }
};

/** Grated walkway with beams beneath. */
const deck: Build = (k, { w, h, d, color }) => {
  k.box({ color: shade(color, 1.3), surf: 'deck' }, 0, h - 0.05, 0, w, 0.1, d, 0.015);
  for (const s of [-1, 1]) k.box({ color, surf: 'metal' }, 0, h / 2, s * (d / 2 - 0.05), w, h, 0.12, 0.02).box(RAIL, 0, h * 0.5, s * (d / 2 + 0.012), w, h * 0.42, 0.02, 0.004);
  for (let i = 0; i <= Math.round(w / 2); i++) k.box({ color, surf: 'metal' }, (i / Math.round(w / 2) - 0.5) * (w - 0.1), 0.1, 0, 0.1, 0.16, d - 0.1, 0.02);
};
/** Safety rail: posts, two bars and a toe board. */
const rail: Build = (k, { w, h }) => {
  const n = Math.max(1, Math.round(w / 1.6));
  for (let i = 0; i <= n; i++) k.pipe(RAIL, [[(i / n - 0.5) * (w - 0.08), 0, 0], [(i / n - 0.5) * (w - 0.08), h, 0]], 0.028, { sides: 6 });
  for (const y of [h - 0.03, h * 0.55]) k.pipe(RAIL, [[-w / 2, y, 0], [w / 2, y, 0]], 0.032, { sides: 6 });
  k.box({ ...RAIL, color: 0x8a4a22 }, 0, 0.08, 0, w, 0.16, 0.03, 0.008);
};

/** Ore conveyor: trough on legs, rollers, belt with ore, guard plates. */
const conveyor: Build = (k, { w, h, d }) => {
  const r = new Rng(Math.round(w * 41)), side: Finish = { color: 0x5a6066, surf: 'panel' };
  for (const s of [-1, 1]) {
    k.box(side, 0, h * 0.68, s * (d / 2 - 0.06), w, h * 0.5, 0.1, 0.03).box(RAIL, 0, h * 0.86, s * (d / 2), w, 0.09, 0.03, 0.008).box({ ...DARK, surf: 'panel' }, 0, h * 0.24, s * (d / 2 - 0.14), w - 0.3, h * 0.42, 0.05, 0.015);
    for (let i = 0; i <= Math.round(w / 2.2); i++) k.box(DARK, (i / Math.round(w / 2.2) - 0.5) * (w - 0.24), h * 0.42, s * (d / 2 - 0.05), 0.14, h * 0.84, 0.16, 0.02);
  }
  k.box(RUBBER, 0, h - 0.08, 0, w, 0.07, d - 0.28, 0.02);
  for (let i = 0; i < Math.round(w / 0.55); i++) k.cyl(STEEL, ((i + 0.5) / Math.round(w / 0.55) - 0.5) * w, h - 0.15, 0, 0.07, d - 0.2, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  for (let i = 0; i < w * 2.2; i++) {
    const s = r.range(0.08, 0.24);
    k.at(new THREE.IcosahedronGeometry(s, 1).scale(1.2, 0.8, 1), { color: r.chance(0.2) ? 0x9fb4cc : 0x4a3a34, surf: r.chance(0.2) ? 'metal' : 'rock' }, r.range(-0.48, 0.48) * w, h - 0.03 + s * 0.4, r.range(-0.3, 0.3) * d, r.range(0, 3), r.range(0, 3), 0);
  }
};
/** Hopper and motor at the head of the conveyor. */
const crusher: Build = (k, { w, h, d }) => {
  const c: Finish = { color: 0xb8622a, surf: 'panel', rough: 0.55 };
  k.box(DARK, 0, 0.16, 0, w, 0.32, d, 0.05).box(c, 0, h * 0.38, 0, w - 0.2, h * 0.44, d - 0.24, 0.07);
  k.at(new THREE.CylinderGeometry(w * 0.68, w * 0.42, h * 0.42, 4, 1, true).rotateY(Math.PI / 4), { ...c, color: 0x9a5024 }, 0, h * 0.8, 0).at(new THREE.CylinderGeometry(w * 0.64, w * 0.4, h * 0.4, 4, 1, true).scale(-1, 1, 1).rotateY(Math.PI / 4), BLACK, 0, h * 0.8, 0);
  k.cyl(STEEL, 0, h * 0.34, d / 2 - 0.02, 0.46, 0.18, { rot: [Math.PI / 2, 0, 0], seg: 24 }).cyl(DARK, 0, h * 0.34, d / 2 + 0.05, 0.16, 0.14, { rot: [Math.PI / 2, 0, 0] });
  k.vent(DARK, 0, h * 0.4, -d / 2 + 0.1, 1.1, 0.6, Math.PI).box(RED, w * 0.34, h * 0.62, d / 2 - 0.1, 0.14, 0.14, 0.08, 0.02).pipe(RUBBER, [[-w / 2 + 0.2, 0.3, d / 2 - 0.1], [-w / 2 - 0.02, 0.6, d / 2 - 0.02], [-w / 2 + 0.1, 1.1, d / 2 - 0.12]], 0.045);
};

/** Wrecked rover: burnt chassis on three wheels, bent roll cage and an open engine bay. */
const rover: Build = (k, { w, h, d }) => {
  const c: Finish = { color: 0x7d8488, surf: 'paint', rough: 0.75 }, burnt: Finish = { color: 0x23211f, surf: 'metal', rough: 0.9 };
  k.box(burnt, 0, h * 0.36, 0, w - 0.3, 0.3, d - 0.7, 0.05, [0, 0, 0.05]).box(c, -w * 0.28, h * 0.68, 0, w * 0.36, h * 0.52, d - 0.62, 0.1, [0, 0, 0.04]).box({ ...c, color: 0x9a5a2c }, -w * 0.28, h * 0.62, 0, w * 0.37, 0.12, d - 0.6, 0.02, [0, 0, 0.04]);
  k.box(c, w * 0.3, h * 0.6, 0, w * 0.34, h * 0.3, d - 0.7, 0.06, [0, 0, 0.05]).box(burnt, w * 0.3, h * 0.78, 0, w * 0.26, 0.05, d - 1.0, 0.01, [0, 0, 0.05]);
  for (const s of [-1, 1]) {
    k.pipe({ color: 0x4a4e52, surf: 'metal' }, [[-w * 0.08, h * 0.5, s * 0.72], [-w * 0.02, h * 1.35, s * 0.62], [w * 0.16, h * 1.3 - (s > 0 ? 0.3 : 0), s * 0.6], [w * 0.22, h * 0.6, s * 0.7]], 0.045);
    k.box(BLACK, -0.1, h * 0.72, s * 0.4, 0.5, 0.36, 0.5, 0.08);
  }
  k.pipe({ color: 0x4a4e52, surf: 'metal' }, [[-w * 0.02, h * 1.35, -0.62], [-w * 0.02, h * 1.33, 0.62]], 0.04);
  for (const [x, z] of [[-1.3, 1], [1.3, 1], [-1.3, -1]]) k.cyl(RUBBER, x, 0.44, z * (d / 2 - 0.08), 0.47, 0.32, { rot: [Math.PI / 2, 0, 0], seg: 22, bevel: 0.08 }).cyl(STEEL, x, 0.44, z * (d / 2 + 0.06), 0.24, 0.08, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  // The fourth wheel lies beside its bare axle.
  k.pipe(STEEL, [[1.3, 0.4, -0.5], [1.3, 0.3, -d / 2 + 0.1]], 0.06).cyl(RUBBER, 1.15, 0.17, -d / 2 + 0.2, 0.47, 0.32, { seg: 22, bevel: 0.08, rot: [0.08, 0, 0.05] });
  k.pipe(RUBBER, [[w * 0.3, h * 0.8, 0.2], [w * 0.4, h * 1.0, 0.35], [w * 0.5, h * 0.5, 0.5]], 0.03).box({ ...WARM, glow: 0.7 }, w * 0.47, h * 0.62, -0.5, 0.05, 0.12, 0.2, 0.02);
};

/** Stacked sandbags. */
const sandbags: Build = (k, { w, h, d, color }) => {
  const r = rngOf({ w, h, d, color }), rows = 5, bag = 0.46;
  for (let j = 0; j < rows; j++) {
    const depth = d * (1 - j * 0.13), n = Math.round((w - (j % 2) * 0.3) / bag);
    for (const z of depth > 0.62 ? [-1, 1] : [0]) for (let i = 0; i < n; i++)
      k.box({ color: shade(color, r.range(0.72, 1.05)), surf: 'cloth' }, ((i + 0.5) / n - 0.5) * (w - (j % 2) * 0.3) + r.range(-0.02, 0.02), (h / rows) * (j + 0.5), z * depth * 0.25, bag * 1.03, (h / rows) * 1.1, depth * (z ? 0.54 : 0.9), 0.12, [r.range(-0.05, 0.05), r.range(-0.1, 0.1), r.range(-0.05, 0.05)]);
  }
};
/** Plank platform. */
const planks: Build = (k, { w, h, d, color }) => {
  const r = rngOf({ w, h, d, color }), n = Math.round(d / 0.32);
  for (let i = 0; i < n; i++) k.box({ color: shade(color, r.range(0.75, 1.25)), surf: 'bark', rough: 0.85 }, r.range(-0.04, 0.04), h - 0.04, ((i + 0.5) / n - 0.5) * d, w - r.range(0, 0.12), 0.08, d / n - 0.02, 0.012);
  for (const x of [-0.42, 0, 0.42]) k.box({ color: shade(color, 0.8), surf: 'bark' }, x * w, h * 0.3, 0, 0.16, h * 0.7, d - 0.1, 0.02);
};
/** Tarpaulin sagging between four poles, with ropes and a torn edge. */
const tarp: Build = (k, { w, d, color }) => {
  const nx = 14, nz = 12, g = new THREE.PlaneGeometry(w + 0.5, d + 0.5, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (w / 2), v = p.getZ(i) / (d / 2), e = Math.max(Math.abs(u), Math.abs(v));
    p.setY(i, -0.34 * (1 - u * u) * (1 - v * v) + 0.05 - (e > 1 ? 0.2 * (0.6 + valueNoise(u * 6, v * 6, 3)) : 0) + 0.05 * valueNoise(u * 4 + 5, v * 4, 9));
  }
  g.computeVertexNormals();
  const under = g.clone().translate(0, -0.015, 0);
  under.setIndex(Array.from(under.index!.array as Uint16Array).reverse());
  under.computeVertexNormals();
  k.add(g, { color: shade(color, 1.25), surf: 'cloth' }).add(under, { color: shade(color, 0.8), surf: 'cloth' });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.pipe(STEEL, [[x * w * 0.5, 0.04, z * d * 0.5], [x * (w * 0.5 + 0.7), -1.3, z * (d * 0.5 + 0.6)]], 0.01, { sides: 5 });
};
const post: Build = (k, { w, h }) => void k.cyl({ color: 0x5a5f64, surf: 'metal' }, 0, h / 2, 0, w * 0.45, h, { seg: 10 }).cyl(DARK, 0, 0.05, 0, w * 1.2, 0.1, { seg: 10 }).ball(DARK, 0, h, 0, w * 0.6);
/**
 * Rock outcrop with a flat top the size of its box: beds jut out in steps, split by upright cracks, and the foot spreads
 * over the ground around it. Both reach down to the ground below. Long ones (ramps) only roughen, so they read as part of the hillside.
 */
const ledge: Build = (k, { w, h, d, color }) => {
  const crag = d < w * 1.4, H = Math.max(h, crag ? 3.3 : 2.6), fine = active.q.id === 'low' ? 2.5 : 4.5, cell = crag ? fine : 2;
  const g = new THREE.BoxGeometry(w, H, d, Math.ceil(w * cell), Math.ceil(H * (crag ? fine : 2.3)), Math.ceil(d * cell)), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + H / 2, z = p.getZ(i), low = 1 - y / H, n = valueNoise(x * 1.7 + 9 + z * 0.9, y * 1.7 + z * 1.3, 5);
    let out = 0.5 * w * ((n - 0.42) * 0.16 * Math.min(1, low * 4) + low * 0.16);
    if (crag) {
      const bed = y * 1.9 + valueNoise(x * 0.7, z * 0.7, 11) * 1.5, b = Math.floor(bed), jut = (q: number): number => valueNoise(x * 1.15 + q * 7.3, z * 1.15 - q * 3.1, 17) * 0.55;
      const crack = Math.pow(1 - Math.abs(valueNoise(x * 2.1 + 3, z * 2.1, 23) * 2 - 1), 6) * 0.22;
      out = (jut(b) + (jut(b + 1) - jut(b)) * Math.min(1, Math.max(0, (bed - b - 0.78) / 0.22)) - crack + (n - 0.5) * 0.12) * Math.min(1, low * 7) + 0.85 * low * low;
    }
    // Pushed straight out from the middle, so the top keeps its square and corners stay closed.
    const m = Math.max(Math.abs(x) / w, Math.abs(z) / d) * 2, len = Math.hypot(x, z) || 1, grow = Math.max(0, out) * m;
    p.setXYZ(i, x + (x / len) * grow, y + h - H, z + (z / len) * grow);
  }
  g.computeVertexNormals();
  k.add(g, { color, surf: 'rock' });
};
/** Settled snow on a flat top, thinning to a ragged lip. */
const snowcap: Build = (k, { w, h, d, color }) => {
  const g = new THREE.PlaneGeometry(w, d, 16, 16).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (w / 2), v = p.getZ(i) / (d / 2), n = valueNoise(u * 2.6 + 4, v * 2.6, 6), e = Math.max(Math.abs(u), Math.abs(v)), m = Math.min(1, (1 - e) * 4 + n * 0.5);
    p.setXYZ(i, p.getX(i) * (1 - n * 0.08 * e), h * (0.35 + 0.9 * m) + (n - 0.5) * 0.05 * m - (e > 0.99 ? 0.14 : 0), p.getZ(i) * (1 - n * 0.08 * e));
  }
  g.computeVertexNormals();
  k.add(g, { color, surf: 'snow' });
};

/** Floodlight mast: footing, ladder, twin lamp head aimed down. */
export function floodMast(k: Kit, h: number): void {
  k.cyl({ color: 0x55585c, surf: 'concrete' }, 0, 0.18, 0, 0.42, 0.4, { seg: 12 }).cyl({ color: 0x4a4f55, surf: 'metal' }, 0, h / 2, 0, 0.12, h, { top: 0.08, seg: 12 }).box(RAIL, 0, 1.2, 0, 0.27, 0.3, 0.27, 0.03);
  k.box(DARK, 0, h + 0.05, 0, 1.7, 0.1, 0.14, 0.02).box(DARK, 0.14, 1.9, 0, 0.12, 0.4, 0.24, 0.03).box(TEAL, 0.21, 2.0, 0, 0.01, 0.06, 0.1, 0.003);
  for (const s of [-1, 1]) k.box({ color: 0x3a3f44, surf: 'metal' }, s * 0.52, h + 0.22, 0, 0.74, 0.34, 0.5, 0.05).box(FLOOD, s * 0.52, h + 0.045, 0.03, 0.62, 0.04, 0.4, 0.012).box({ color: 0x3a3f44, surf: 'metal' }, s * 0.52, h + 0.14, 0.3, 0.74, 0.05, 0.24, 0.01, [0.5, 0, 0]);
  for (let i = 0; i < Math.floor(h / 0.42) - 5; i++) k.box(STEEL, 0, 2.2 + i * 0.42, 0.17, 0.3, 0.025, 0.025, 0.005);
  for (const s of [-1, 1]) k.pipe(STEEL, [[s * 0.15, 2.1, 0.17], [s * 0.15, h - 0.4, 0.17]], 0.014, { sides: 5 });
}
/** Listening mast at the lookout. */
export function listeningMast(k: Kit, h: number): void {
  k.cyl({ color: 0x5a6066, surf: 'metal' }, 0, h / 2, 0, 0.13, h, { top: 0.05, seg: 12 }).cyl(DARK, 0, 0.12, 0, 0.35, 0.24, { seg: 12 }).ball(RED, 0, h + 0.05, 0, 0.07);
  k.at(new THREE.SphereGeometry(0.62, 22, 8, 0, Math.PI * 2, 0, 0.9).scale(1, 0.7, 1).translate(0, -0.4, 0), { color: 0xc2c8cc, surf: 'paint' }, 0, h * 0.84, 0.3, -1.25, 0, 0).pipe(STEEL, [[0, h * 0.84, 0.1], [0, h * 0.9, 0.72]], 0.02);
  for (const y of [0.55, 0.62, 0.69]) k.pipe(STEEL, [[-0.7, h * y, 0], [0.7, h * y, 0]], 0.014, { sides: 5 });
  for (let i = 0; i < 3; i++) k.pipe(RUBBER, [[0, h * 0.7, 0], [Math.cos(i * 2.1) * 2.1, 0.02, Math.sin(i * 2.1) * 2.1]], 0.012, { sides: 5 });
  k.box({ color: 0x3f5a50, surf: 'panel' }, 0.2, 1.1, 0.12, 0.42, 0.56, 0.24, 0.04).box(TEAL, 0.2, 1.22, 0.245, 0.28, 0.16, 0.01, 0.004);
}

/** Open stairs from the origin: run along -z, rise along y. */
export function stairs(k: Kit, width: number, run: number, rise: number): void {
  const n = Math.round(rise / 0.24), slope = Math.atan2(rise, run), len = Math.hypot(run, rise);
  for (let i = 0; i < n; i++) k.box({ color: 0x565d63, surf: 'deck' }, 0, ((i + 0.6) / n) * rise - 0.05, -((i + 0.5) / n) * run, width - 0.12, 0.07, run / n + 0.05, 0.012).box(RAIL, 0, ((i + 0.6) / n) * rise - 0.035, -(i / n) * run - 0.03, width - 0.16, 0.06, 0.04, 0.008);
  for (const s of [-1, 1]) {
    k.box({ color: 0x3a4046, surf: 'metal' }, s * (width / 2 - 0.03), rise / 2 - 0.12, -run / 2, 0.08, 0.36, len, 0.02, [slope, 0, 0]);
    k.pipe(RAIL, [[s * (width / 2 - 0.03), 1.0, -0.1], [s * (width / 2 - 0.03), rise + 1.0, -run]], 0.034, { smooth: false, sides: 6 });
    for (let i = 0; i <= Math.round(run / 1.8); i++) {
      const t = i / Math.round(run / 1.8);
      k.pipe(RAIL, [[s * (width / 2 - 0.03), t * rise, -t * run], [s * (width / 2 - 0.03), t * rise + 1.0, -t * run]], 0.026, { sides: 6 });
    }
  }
}

export const MINE: Record<string, Build> = { container, barrier, wall, housing, deck, rail, conveyor, crusher, rover, sandbags, planks, tarp, post, ledge, snowcap };
