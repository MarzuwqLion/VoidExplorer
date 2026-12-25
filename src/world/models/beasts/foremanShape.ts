import { BEAST } from '../../../data/figures';
import type { Finish } from '../../meshBuilder';
import { Kit } from '../kit';
import type { BoneDef, SculptJob } from './beast';

const YEL: Finish = { color: 0xd99a1e, surf: 'paint', rough: 0.55, metal: 0.2 };
const BLK: Finish = { color: 0x17181a, surf: 'paint', rough: 0.6 };
const STEEL: Finish = { color: 0x7d838a, surf: 'metal', rough: 0.42 };
const DARK: Finish = { color: 0x2b2f34, surf: 'metal', rough: 0.55 };
const CHROME: Finish = { color: 0xc4cbd2, surf: 'metal', rough: 0.2, metal: 0.95 };
const RUST: Finish = { color: 0x7a4326, surf: 'metal', rough: 0.75, metal: 0.4 };
const RUBBER: Finish = { color: 0x1a1a1b, surf: 'leather', rough: 0.85 };
/** Lamps follow the first pulse, heat behind the lids the second. */
const LAMP: Finish = { color: 0xff3a20, surf: 'skin', glow: 3 }, HEAD: Finish = { color: 0xffe0a8, surf: 'skin', glow: 2.6 }, HEAT: Finish = { color: 0xff5a1a, surf: 'metal', rough: 0.5, glow: BEAST.weakGlow + 3 };

export const FOREMAN_RIG = { hip: 1.25, thigh: 0.62, shin: 0.55, torso: 0.15, seat: [0, 0.33, 0.12] } as const;
export const FOREMAN_BONES: BoneDef[] = [
  ['body', null, 0, 0, 0], ['pelvis', 'body', 0, FOREMAN_RIG.hip, 0], ['torso', 'pelvis', 0, FOREMAN_RIG.torso, 0],
  ...([['L', -1], ['R', 1]] as const).flatMap(([s, x]): BoneDef[] => [
    ['hip' + s, 'pelvis', x * 0.42, -0.05, 0], ['knee' + s, 'hip' + s, 0, -FOREMAN_RIG.thigh, 0], ['ankle' + s, 'knee' + s, 0, -FOREMAN_RIG.shin, 0],
    ['sink' + s, 'torso', x * 0.84, 1.0, 0.08], ['lid' + s, 'sink' + s, x * 0.23, 0.3, 0], ['sh' + s, 'torso', x * 0.82, 0.68, 0], ['el' + s, 'sh' + s, 0, -0.52, 0],
  ]),
  ['barrels', 'elR', 0, 0, -0.62], ['claw', 'elL', 0, 0, -0.52], ['pinU', 'claw', 0, 0.1, 0], ['pinD', 'claw', 0, -0.1, 0],
];

/** Diagonal hazard bars across a face pointing along -z. */
function hazard(k: Kit, x: number, y: number, z: number, w: number, h: number, n: number, rx = 0): void {
  for (let i = 0; i < n; i++) k.box(BLK, x + ((i + 0.5) / n - 0.5) * w, y, z, (w / n) * 0.42, h, 0.014, 0.003, [rx, 0, 0.55]);
}
/** Hydraulic ram between two points: fat sleeve, bright rod. */
function ram(k: Kit, a: [number, number, number], b: [number, number, number], r: number): void {
  const m = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  k.pipe(DARK, [a, m(0.58)], r).pipe(CHROME, [m(0.5), b], r * 0.55).ball(STEEL, ...a, r * 1.25).ball(STEEL, ...b, r * 1.1);
}

function torso(k: Kit, far: boolean): void {
  const Q = Math.PI / 2;
  k.cyl(DARK, 0, 0.0, 0, 0.34, 0.2, { seg: 24 }).cyl(STEEL, 0, 0.08, 0, 0.4, 0.06, { seg: 24 });
  // Cab tub: floor, knee shield, sills.
  k.box(YEL, 0, 0.18, 0, 1.06, 0.14, 0.92, 0.05).box(YEL, 0, 0.38, -0.47, 1.02, 0.36, 0.1, 0.04, [-0.16, 0, 0]);
  hazard(k, 0, 0.38, -0.527, 0.92, 0.36, 6, -0.16);
  for (const x of [-1, 1]) k.box(YEL, x * 0.5, 0.4, -0.05, 0.09, 0.34, 0.86, 0.035).box(DARK, x * 0.552, 0.38, -0.1, 0.02, 0.16, 0.5, 0.008).cyl(STEEL, x * 0.62, 0.68, 0, 0.2, 0.26, { rot: [0, 0, Q], seg: 24 }).cyl(DARK, x * 0.7, 0.68, 0, 0.24, 0.08, { rot: [0, 0, Q], seg: 24 });
  // Power pack: block, radiator, tanks and twin stacks.
  k.box(YEL, 0, 0.72, 0.52, 1.04, 0.98, 0.34, 0.06).box(DARK, 0, 0.72, 0.36, 0.86, 0.86, 0.06, 0.03).vent(DARK, 0, 0.86, 0.7, 0.7, 0.42, 0, 7).cyl(STEEL, 0, 0.42, 0.7, 0.19, 0.08, { rot: [Q, 0, 0], seg: 24 }).cyl(BLK, 0, 0.42, 0.735, 0.15, 0.04, { rot: [Q, 0, 0], seg: 24 });
  for (let i = 0; i < 3; i++) k.box(STEEL, 0, 0.42, 0.757, 0.3, 0.02, 0.014, 0.004, [0, 0, (i * Math.PI) / 3]);
  for (const x of [-1, 1]) {
    k.pipe(RUST, [[x * 0.34, 1.1, 0.56], [x * 0.34, 1.42, 0.56], [x * 0.36, 1.6, 0.6], [x * 0.38, 1.66, 0.7]], 0.055).cyl(DARK, x * 0.34, 1.26, 0.56, 0.085, 0.24).cyl(RUST, x * 0.6, 0.5, 0.5, 0.11, 0.6, { seg: 16 });
    // Roll cage around the operator.
    k.pipe(STEEL, [[x * 0.5, 0.56, -0.44], [x * 0.47, 0.95, -0.42], [x * 0.42, 1.2, -0.3], [x * 0.42, 1.24, 0.0], [x * 0.42, 1.2, 0.4]], 0.036).pipe(STEEL, [[x * 0.5, 0.56, 0.0], [x * 0.46, 1.0, 0.02], [x * 0.42, 1.24, 0.02]], 0.028);
  }
  k.pipe(STEEL, [[-0.5, 0.63, -0.45], [0, 0.63, -0.52], [0.5, 0.63, -0.45]], 0.03).pipe(STEEL, [[-0.43, 1.18, -0.33], [0, 1.18, -0.37], [0.43, 1.18, -0.33]], 0.034);
  k.box(YEL, 0, 1.28, 0.08, 0.92, 0.06, 0.66, 0.025).box(BLK, 0, 1.315, 0.08, 0.5, 0.02, 0.4, 0.008);
  hazard(k, 0, 1.28, -0.255, 0.84, 0.055, 7);
  // Light bar and beacon.
  k.box(DARK, 0, 1.38, -0.24, 0.76, 0.1, 0.12, 0.03);
  for (const x of [-0.27, -0.09, 0.09, 0.27]) k.cyl(DARK, x, 1.38, -0.31, 0.066, 0.06, { rot: [Q, 0, 0], seg: 14 }).cyl(HEAD, x, 1.38, -0.342, 0.052, 0.012, { rot: [Q, 0, 0], seg: 14 });
  k.cyl(DARK, 0.3, 1.33, 0.28, 0.07, 0.04).cyl(LAMP, 0.3, 1.41, 0.28, 0.055, 0.12, { top: 0.045 });
  // Seat and controls.
  k.box(RUBBER, 0, 0.3, 0.14, 0.44, 0.1, 0.42, 0.04).box(RUBBER, 0, 0.62, 0.32, 0.42, 0.6, 0.08, 0.04);
  for (const x of [-1, 1]) k.box(DARK, x * 0.33, 0.44, -0.12, 0.1, 0.24, 0.16, 0.02).pipe(STEEL, [[x * 0.33, 0.55, -0.14], [x * 0.31, 0.68, -0.16]], 0.014).ball(BLK, x * 0.31, 0.7, -0.165, 0.03).box(LAMP, x * 0.33, 0.565, -0.09, 0.05, 0.012, 0.04, 0.003);
  if (far) return;
  k.pipe(BLK, [[0.5, 0.3, 0.62], [0.72, 0.2, 0.5], [0.74, 0.38, 0.2]], 0.03).pipe(BLK, [[-0.5, 0.3, 0.62], [-0.72, 0.2, 0.5], [-0.74, 0.38, 0.2]], 0.03).pipe(BLK, [[-0.44, 0.26, 0.62], [-0.64, 0.12, 0.46], [-0.5, 0.0, 0.1]], 0.024);
  k.bolts(STEEL, -0.44, 0.44, 0.56, -0.5, 7, 0.016).bolts(STEEL, -0.46, 0.46, 1.14, 0.7, 6, 0.018);
}

function leg(k: Record<'hip' | 'knee' | 'ankle', Kit>, x: number): void {
  const Q = Math.PI / 2;
  // Thigh: twin side plates around a core, with a ram behind.
  k.hip.cyl(STEEL, 0, 0, 0, 0.2, 0.34, { rot: [0, 0, Q], seg: 22 }).cyl(DARK, x * 0.18, 0, 0, 0.14, 0.06, { rot: [0, 0, Q], seg: 18 }).box(DARK, 0, -0.31, 0, 0.16, 0.56, 0.24, 0.03);
  for (const s of [-1, 1]) k.hip.box(YEL, s * 0.125, -0.3, -0.01, 0.07, 0.5, 0.3, 0.035);
  ram(k.hip, [0, -0.1, 0.2], [0, -0.52, 0.17], 0.045);
  k.hip.box(BLK, x * 0.165, -0.3, -0.01, 0.012, 0.07, 0.3, 0.003, [0.5, 0, 0]).box(BLK, x * 0.165, -0.42, -0.01, 0.012, 0.07, 0.3, 0.003, [0.5, 0, 0]);
  // Shin: tapered armour over the piston housing.
  k.knee.cyl(STEEL, 0, 0, 0, 0.17, 0.38, { rot: [0, 0, Q], seg: 20 }).cyl(CHROME, 0, 0, 0, 0.07, 0.42, { rot: [0, 0, Q], seg: 14 });
  k.knee.prism(YEL, [[0.16, -0.06], [-0.2, -0.04], [-0.28, -0.18], [-0.22, -0.44], [-0.12, -0.5], [0.18, -0.5], [0.23, -0.3]], 0.36, { bevel: 0.04 }).box(DARK, 0, -0.49, 0.02, 0.26, 0.1, 0.24, 0.03);
  hazard(k.knee, 0, -0.32, -0.262, 0.32, 0.14, 3, -0.2);
  k.knee.box(YEL, 0, 0.02, -0.19, 0.3, 0.2, 0.08, 0.035, [0.15, 0, 0]);
  ram(k.knee, [0, -0.1, 0.25], [0, -0.48, 0.2], 0.04);
  // Foot: heel, toes and rubber cleats.
  k.ankle.cyl(STEEL, 0, 0.04, 0, 0.1, 0.36, { rot: [0, 0, Q], seg: 16 }).box(YEL, 0, 0.05, -0.05, 0.44, 0.13, 0.56, 0.045).box(DARK, 0, -0.02, 0.24, 0.42, 0.12, 0.18, 0.03);
  for (const s of [-1, 1]) k.ankle.box(DARK, s * 0.13, 0.02, -0.4, 0.22, 0.14, 0.24, 0.045, [0.12, 0, 0]).box(BLK, s * 0.13, 0.055, -0.27, 0.2, 0.075, 0.03, 0.008);
  for (let i = 0; i < 5; i++) k.ankle.box(RUBBER, 0, -0.055, 0.26 - i * 0.17, 0.46, 0.05, 0.09, 0.012);
}

function arm(sh: Kit, el: Kit, x: number): void {
  const Q = Math.PI / 2;
  sh.cyl(STEEL, 0, 0, 0, 0.17, 0.32, { rot: [0, 0, Q], seg: 20 }).box(YEL, x * 0.02, 0.1, 0, 0.36, 0.2, 0.44, 0.06).box(DARK, 0, -0.28, 0, 0.18, 0.44, 0.2, 0.03).box(YEL, x * 0.1, -0.26, -0.01, 0.1, 0.4, 0.32, 0.04);
  for (const y of [-0.17, -0.27, -0.37]) sh.box(BLK, x * 0.153, y, -0.01, 0.01, 0.045, 0.32, 0.003, [0.5, 0, 0]);
  ram(sh, [-x * 0.02, -0.05, 0.17], [-x * 0.02, -0.46, 0.15], 0.04);
  el.cyl(STEEL, 0, 0, 0, 0.15, 0.36, { rot: [0, 0, Q], seg: 20 }).cyl(CHROME, 0, 0, 0, 0.06, 0.4, { rot: [0, 0, Q], seg: 14 }).box(DARK, 0, 0, -0.24, 0.2, 0.2, 0.4, 0.03).box(YEL, 0, 0.1, -0.2, 0.32, 0.1, 0.44, 0.04).box(YEL, x * 0.14, 0, -0.2, 0.06, 0.24, 0.4, 0.03);
  ram(el, [-x * 0.12, -0.13, 0.0], [-x * 0.12, -0.13, -0.42], 0.03);
}

/** Loader rig: every moving part is its own kit, joined into one mesh over a skeleton. */
export function sculptForeman(j: SculptJob): void {
  const Q = Math.PI / 2, on = (bone: string, fn: (k: Kit) => void): void => {
    const k = new Kit();
    fn(k);
    j.b.merge(k.build(), bone);
  };
  on('pelvis', (k) => k.box(YEL, 0, 0.0, 0, 0.62, 0.28, 0.54, 0.06).box(DARK, 0, -0.14, 0, 0.3, 0.2, 0.4, 0.05).cyl(STEEL, 0, -0.05, 0, 0.12, 1.12, { rot: [0, 0, Q], seg: 18 }).box(BLK, 0, 0.0, -0.275, 0.4, 0.12, 0.02, 0.006));
  on('torso', (k) => torso(k, j.far));
  for (const [s, x] of [['L', -1], ['R', 1]] as const) {
    const k = { hip: new Kit(), knee: new Kit(), ankle: new Kit() }, sh = new Kit(), el = new Kit();
    leg(k, x);
    for (const n of ['hip', 'knee', 'ankle'] as const) j.b.merge(k[n].build(), n + s);
    arm(sh, el, x);
    j.b.merge(sh.build(), 'sh' + s);
    j.b.merge(el.build(), 'el' + s);
    on('sink' + s, (q) => {
      q.box(STEEL, 0, 0.1, 0, 0.46, 0.22, 0.56, 0.05).box(BLK, 0, 0.215, 0, 0.38, 0.05, 0.48, 0.01).box(YEL, x * 0.2, 0.18, 0, 0.07, 0.2, 0.56, 0.025);
      for (let i = 0; i < 6; i++) q.box(HEAT, 0, 0.235, -0.2 + i * 0.08, 0.35, 0.1, 0.03, 0.006);
      q.pipe(BLK, [[-x * 0.1, 0.05, 0.26], [-x * 0.22, 0.12, 0.42], [-x * 0.36, -0.05, 0.46]], 0.035);
    });
    on('lid' + s, (q) => {
      q.box(YEL, -x * 0.23, 0.02, 0, 0.48, 0.05, 0.58, 0.025).box(DARK, 0, 0, 0, 0.05, 0.06, 0.5, 0.015);
      for (let i = 0; i < 4; i++) q.box(BLK, -x * 0.23, 0.048, -0.21 + i * 0.14, 0.4, 0.012, 0.05, 0.003, [0, 0.5, 0]);
    });
  }
  // Rotary cannon.
  on('elR', (k) => k.cyl(DARK, 0, 0, -0.52, 0.2, 0.34, { rot: [Q, 0, 0], seg: 24 }).cyl(YEL, 0, 0, -0.4, 0.215, 0.08, { rot: [Q, 0, 0], seg: 24 }).cyl(STEEL, 0, 0, -0.68, 0.17, 0.05, { rot: [Q, 0, 0], seg: 24 }).pipe(RUST, [[0.05, 0.2, -0.46], [0.16, 0.42, -0.2], [0.08, 0.5, 0.2], [-0.16, 0.42, 0.5]], 0.075, { sides: 6 }).box(DARK, 0, 0.21, -0.5, 0.14, 0.1, 0.22, 0.02));
  on('barrels', (k) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.095, y = Math.sin(a) * 0.095;
      k.cyl(STEEL, x, y, -0.4, 0.034, 0.72, { rot: [Q, 0, 0], seg: 10 }).cyl(BLK, x, y, -0.762, 0.022, 0.006, { rot: [Q, 0, 0], seg: 10 });
    }
    for (const z of [-0.12, -0.42, -0.68]) k.cyl(DARK, 0, 0, z, 0.145, 0.05, { rot: [Q, 0, 0], seg: 20 });
  });
  // Loader claw: rotator and two hooked jaws.
  on('claw', (k) => k.cyl(STEEL, 0, 0, 0.02, 0.17, 0.12, { rot: [Q, 0, 0], seg: 22 }).cyl(DARK, 0, 0, -0.06, 0.14, 0.08, { rot: [Q, 0, 0], seg: 22 }).box(DARK, 0, 0, -0.1, 0.2, 0.3, 0.1, 0.03));
  for (const [b, d] of [['pinU', 1], ['pinD', -1]] as const)
    on(b, (k) => {
      for (const x of [-0.09, 0.09]) k.prism(YEL, ([[0.02, 0.05], [-0.2, 0.13], [-0.42, 0.1], [-0.52, -0.02], [-0.46, -0.05], [-0.38, 0.02], [-0.2, 0.04], [0.02, -0.05]] as [number, number][]).map(([z, y]): [number, number] => [z, y * d]), 0.06, { x, bevel: 0.012 });
      k.box(DARK, 0, 0.07 * d, -0.22, 0.24, 0.05, 0.12, 0.015).box(RUBBER, 0, -0.02 * d, -0.47, 0.26, 0.06, 0.08, 0.015).cyl(STEEL, 0, 0, 0, 0.06, 0.26, { rot: [0, 0, Q], seg: 14 });
    });
}
