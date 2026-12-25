import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import type { Field, Vec3 } from '../sculpt/sdf';
import { LR, SIDES, above, around, belt, boots, dome, facing, fit, hands, wear, type Kit } from './bodyShape';
import { rbox, shade, tube } from './shapes';

/** Undersuit thickness; plates sit above it. */
const SUIT = 0.008;

/** Corps and raider armour: a dark undersuit with shaped plates that follow the body underneath. */
export function dressArmor(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build;
  const suit: Finish = { color: look.suit, surf: 'cloth', rough: 0.8 };
  const plate: Finish = { color: look.armor, surf: 'paint' }, dark: Finish = { color: shade(look.armor, 0.42), surf: 'paint', rough: 0.55 };
  // Raiders wear mismatched plates: each piece takes the next colour in turn.
  let piece = 0;
  const next = (): Finish => (look.patches && piece++ % 2 ? { ...plate, color: look.patches[(piece >> 1) % look.patches.length] } : plate);
  const lit: Finish = { color: look.trim, surf: 'paint', rough: 0.4, glow: look.stripe ? 1.6 : 0 };
  const all = make(0).box('pelvis', [0, 0, 0], [0.24, 0.2, 0.3], 0, { k: 0 }).box('chest', [0, 0.05, 0], [0.26, 0.27, 0.3], 0, { k: 0 });
  for (const m of SIDES) {
    all.cone('upperArm' + LR(m), [0, 0.02, 0], [0, -0.28, 0], 0.15, 0.12, { k: 0 }).cone('lowerArm' + LR(m), [0, 0, 0], [0, -0.17, 0], 0.12, 0.09, { k: 0 });
    all.cone('upperLeg' + LR(m), [0, 0, 0], [0, -0.42, 0], 0.17, 0.15, { k: 0 }).cone('lowerLeg' + LR(m), [0, 0, 0], [0, -0.28, 0], 0.13, 0.12, { k: 0 });
  }
  wear(k, all, SUIT, 0.026, suit);
  const h = SUIT + 0.016;
  // Cuirass: two breast plates with a raised rib toward the middle, back plate, flank and belly lames, collar pieces.
  for (const m of SIDES) {
    fit(k, trunk, 'chest', around(m * 0.5, 0.46, (u) => 0.03 - 0.028 * (1 - u * m) * 0.5, (u) => 0.235 - 0.05 * Math.max(0, u * m) ** 2), { n: [10, 9], height: h, round: 0.16, bevel: 0.007, relief: (u, v) => 0.008 * Math.max(0, 1 - ((u * m + 0.25) ** 2 + (v - 0.05) ** 2) * 1.1) }, m < 0 ? next() : plate);
    fit(k, trunk, 'chest', around(m * 1.4, 0.36, -0.03, 0.12), { n: [5, 6], height: h - 0.006, round: 0.15 }, dark);
    fit(k, trunk, 'chest', above(m * 0.088 * w, 0.006, 0.046 * w, 0.058), { n: [5, 6], height: h - 0.003, round: 0.2 }, dark);
    fit(k, trunk, 'chest', around(Math.PI - m * 0.44, 0.41, -0.02, 0.235), { n: [7, 9], height: h - 0.002, round: 0.16, bevel: 0.007 }, m < 0 ? plate : next());
    // Hip guards hang over the top of the thigh, so they are fitted to both.
    fit(k, { solids: [...trunk.solids, ...k.limb('Leg', m).solids] }, 'pelvis', around(m * 1.28, 0.5, (u) => -0.09 + Math.abs(u) * 0.03, 0.03), { n: [7, 6], height: h + 0.005, round: 0.16, bevel: 0.007 }, m < 0 ? plate : next());
  }
  for (let i = 0; i < 3; i++) fit(k, trunk, 'torso', around(0, 0.86 - i * 0.05, (u) => 0.165 - i * 0.063 - 0.02 * (1 - u * u), (u) => 0.222 - i * 0.063 - 0.02 * (1 - u * u)), { n: [12, 2], height: h - 0.004 - i * 0.002, round: 0.08 }, dark);
  // Behind: lames down the small of the back over a tail guard.
  for (let i = 0; i < 3; i++) fit(k, trunk, 'torso', around(Math.PI, 0.78 - i * 0.06, (u) => 0.155 - i * 0.06 - 0.014 * (1 - u * u), (u) => 0.212 - i * 0.06 - 0.014 * (1 - u * u)), { n: [11, 2], height: h - 0.004 - i * 0.002, round: 0.08, relief: (u) => 0.006 * Math.max(0, 1 - Math.abs(u) * 4) }, dark);
  fit(k, trunk, 'pelvis', around(Math.PI, 0.5, (u) => -0.05 - 0.035 * (1 - u * u), 0.022), { n: [9, 5], height: h - 0.002, round: 0.16, bevel: 0.006, relief: (u) => 0.007 * Math.max(0, 1 - Math.abs(u) * 3) }, dark);
  gorget(k, dark);
  for (const m of SIDES) limbPlates(k, m, h, dark, next, lit);
  belt(k, 0x2a2622, h - 0.001);
  if (!k.far) pouches(k);
  if (look.stripe) {
    // Amber light on the right breast and shoulder, then the life-support pack.
    fit(k, trunk, 'chest', facing(0.105 * w, 0.115, 0.0055, 0.06, 1, -0.12), { n: [1, 8], height: h + 0.0095, bevel: 0.0015 }, lit);
    fit(k, trunk, 'chest', facing(0.122 * w, 0.115, 0.0025, 0.05, 1, -0.12), { n: [1, 8], height: h + 0.0095, bevel: 0.001 }, lit);
    lifePack(k, plate, dark, lit);
    holster(k);
  }
  boots(k, { color: shade(look.armor, 0.3), surf: 'leather', rough: 0.55 }, true);
  hands(k, { color: shade(look.suit, 0.9), surf: 'leather', rough: 0.75 }, true);
  if (look.cloak !== undefined) cloak(k);
  if (look.antenna) {
    b.part(tube(0.004, 0.007, 1.05, 6), 'chest', [-0.13 * w, 0.68, 0.17], { color: 0x15171b, surf: 'metal' }, [0.05, 0, 0.05]);
    b.part(rbox(0.09, 0.15, 0.06, 0.012), 'chest', [-0.11 * w, 0.14, 0.19], { color: 0x3a3a34, surf: 'paint' });
  }
  if (look.cloth !== undefined) {
    const s = make(0.03).ell('upperArmR', [0.012, 0.0, 0], [0.084 * w, 0.095, 0.1]).cone('upperArmR', [0.03, -0.02, 0.03], [0.035, -0.2, 0.05], 0.05, 0.03, { flat: 0.5 });
    b.sculpt({ solids: s.solids }, k.cell * 0.016, { color: look.cloth, surf: 'cloth' }, { rigid: 'upperArmR' });
  }
}

/** Rigid neck ring the helmet locks onto. */
function gorget(k: Kit, fin: Finish): void {
  const n = 0.5 + 0.5 * k.look.build;
  k.b.cloth('chest', (u, v) => {
    const a = u * Math.PI * 2, r = (0.112 - 0.03 * Math.sqrt(Math.max(0, v))) * n, front = 0.5 + 0.5 * Math.cos(a);
    return [Math.sin(a) * r, 0.258 - front * 0.02 + v * (0.09 - front * 0.036), 0.014 - Math.cos(a) * r * 0.98];
  }, k.far ? 12 : 28, 4, 0.01, fin, { loop: true });
}

function limbPlates(k: Kit, m: number, h: number, dark: Finish, next: () => Finish, lit: Finish): void {
  const { look, make } = k, w = look.build, L = LR(m), UA = 'upperArm' + L, LA = 'lowerArm' + L, UL = 'upperLeg' + L, LL = 'lowerLeg' + L;
  const arm = k.limb('Arm', m), leg = k.limb('Leg', m), out = (m * Math.PI) / 2;
  // Pauldron: overlapping lames over a round shoulder form.
  const cap: Field = { solids: make(0.01).ell(UA, [m * 0.006, -0.004, 0], [0.072 * w, 0.084, 0.087]).solids };
  if (!look.light || m < 0) {
    const c: Vec3 = [m * 0.006, -0.012, 0];
    fit(k, cap, UA, dome(c, out, 1.25, -0.32, 0.42), { n: [9, 4], height: 0.006, round: 0.18, bevel: 0.005 }, dark);
    fit(k, cap, UA, dome(c, out, 1.35, 0.5, 0.62), { n: [10, 7], height: 0.013, round: 0.22, bevel: 0.006, relief: (_u, v) => (v < -0.6 ? 0.004 : 0) }, next());
    if (look.stripe && m > 0) fit(k, cap, UA, dome(c, out, 1.0, 0.2, 0.05), { n: [10, 1], height: 0.016, bevel: 0.0015 }, lit);
  }
  fit(k, arm, UA, around(out, 1.1, -0.2, -0.105, 0, 0.12), { n: [7, 4], height: h - 0.007, round: 0.2 }, dark);
  if (look.light) {
    // Forearms wrapped in cloth strips.
    for (let i = 0; i < 7; i++) fit(k, arm, LA, around(0, Math.PI, (u) => -0.06 - i * 0.026 + Math.sin(u * Math.PI + i) * 0.007, (u) => -0.03 - i * 0.026 + Math.sin(u * Math.PI + i) * 0.007, 0, 0.12), { n: [12, 1], height: 0.012 + (i % 2) * 0.0025, loop: true, bevel: 0.003 }, { color: i % 2 ? 0x7a6a54 : 0x645642, surf: 'cloth' });
  } else {
    fit(k, arm, LA, around(out, 2.1, (u) => -0.205 + Math.abs(u) * 0.02, (u) => -0.05 - Math.abs(u) * 0.035, 0, 0.12), { n: [13, 6], height: h - 0.002, round: 0.12, bevel: 0.005 }, next());
    if (!k.far) fit(k, arm, LA, around(out, 0.5, -0.17, -0.085, 0, 0.12), { n: [3, 4], height: h + 0.005, round: 0.2 }, dark);
    if (look.stripe && !k.far) fit(k, arm, LA, around(out, 0.1, -0.155, -0.1, 0, 0.12), { n: [1, 3], height: h + 0.0065, bevel: 0.0012 }, lit);
    fit(k, arm, LA, dome([0, 0.002, 0.01], Math.PI, 0.9, 0, 0.75, 0.13), { n: [5, 5], height: h - 0.004, round: 0.4 }, dark);
  }
  // Thigh, knee cup, shin and calf.
  fit(k, leg, UL, around(m * 0.55, 1.0, (u) => -0.33 + Math.abs(u) * 0.035, (u) => -0.095 + u * m * 0.045, 0, 0.13), { n: [9, 8], height: h, round: 0.16, bevel: 0.006 }, next());
  fit(k, leg, UL, around(Math.PI - m * 0.12, 0.72, (u) => -0.3 + Math.abs(u) * 0.03, (u) => -0.135 - Math.abs(u) * 0.02, 0, 0.14), { n: [7, 6], height: h - 0.005, round: 0.22, bevel: 0.005, relief: (u) => 0.005 * Math.max(0, 1 - Math.abs(u) * 3) }, dark);
  if (!k.far) fit(k, leg, UL, around(m * 1.35, 0.16, -0.27, -0.15, 0, 0.13), { n: [2, 5], height: h + 0.005, round: 0.2 }, dark);
  fit(k, leg, LL, dome([0, 0.005, 0], 0, 0.85, 0, 0.72, 0.15), { n: [7, 6], height: h + 0.004, round: 0.35, bevel: 0.006, relief: (u, v) => 0.008 * Math.max(0, 1 - u * u * 2 - v * v) }, dark);
  fit(k, leg, LL, around(0, 1.35, (u) => -0.275 + Math.abs(u) * 0.02, (u) => -0.07 - Math.abs(u) * 0.03, 0, 0.13), { n: [10, 7], height: h - 0.001, round: 0.14, bevel: 0.006, relief: (u) => 0.007 * Math.max(0, 1 - Math.abs(u) * 2.5) }, next());
  fit(k, leg, LL, around(Math.PI, 1.15, -0.225, -0.06, 0.01, 0.14), { n: [7, 5], height: h - 0.006, round: 0.25 }, dark);
}

function pouches(k: Kit): void {
  const { b } = k, w = k.look.build, z = -0.1 * (0.5 + 0.5 * w) - 0.012;
  for (const m of SIDES) {
    b.part(rbox(0.066, 0.075, 0.042, 0.012), 'pelvis', [m * 0.092 * w, 0.012, z], { color: 0x35302a, surf: 'cloth' }, [0, -m * 0.42, 0]);
    b.part(rbox(0.069, 0.024, 0.046, 0.008), 'pelvis', [m * 0.092 * w, 0.043, z - 0.001], { color: 0x26211c, surf: 'leather' }, [0, -m * 0.42, 0]);
  }
  b.part(rbox(0.048, 0.09, 0.1, 0.014), 'pelvis', [-0.202 * w, -0.004, 0.012], { color: 0x35302a, surf: 'cloth' });
}

/** Hard holster on the right thigh, held by two straps. */
function holster(k: Kit): void {
  const w = k.look.build, leg = k.limb('Leg', 1), hide: Finish = { color: 0x2c2620, surf: 'leather', rough: 0.6 };
  k.b.part(rbox(0.026, 0.17, 0.1, 0.01), 'upperLegR', [0.112 * w, -0.165, 0.004], { color: 0x23272d, surf: 'paint', rough: 0.6 });
  if (!k.far) for (const y of [-0.13, -0.225]) fit(k, leg, 'upperLegR', around(0, Math.PI, y - 0.011, y + 0.011, 0, 0.15), { n: [24, 1], height: 0.027, loop: true, bevel: 0.002 }, hide);
}

/** Backpack life-support unit: shell, twin canisters, vents and status lights. The view players see most. */
function lifePack(k: Kit, plate: Finish, dark: Finish, lit: Finish): void {
  const { b, make } = k;
  const s = make(0.012).box('chest', [0, 0.13, 0.155], [0.088, 0.115, 0.038], 0.024).box('chest', [0, 0.225, 0.148], [0.06, 0.035, 0.036], 0.018).box('chest', [0, 0.05, 0.178], [0.052, 0.045, 0.026], 0.014);
  b.sculpt({ solids: s.solids }, k.cell * 0.013, plate, { rigid: 'chest' });
  const shell: Field = { solids: s.solids };
  fit(k, shell, 'chest', facing(0, 0.158, 0.056, 0.036, -1), { n: [4, 3], height: 0.004, round: 0.12, bevel: 0.003 }, dark);
  for (const m of SIDES) {
    b.part(new THREE.CapsuleGeometry(0.026, 0.13, k.far ? 2 : 5, k.far ? 8 : 16), 'chest', [m * 0.106, 0.115, 0.158], dark);
    if (k.far) continue;
    for (const y of [0.055, 0.175]) b.part(tube(0.0285, 0.0285, 0.014, 18), 'chest', [m * 0.106, y, 0.158], { color: 0x8a9098, surf: 'metal' });
    b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[m * 0.106, 0.2, 0.158], [m * 0.1, 0.262, 0.13], [m * 0.055, 0.292, 0.088]].map((p) => new THREE.Vector3(...(p as unknown as Vec3)))), 12, 0.0085, 8), 'chest', [0, 0, 0], { color: 0x1a1c20, surf: 'leather' });
    fit(k, shell, 'chest', facing(m * 0.055, 0.222, 0.018, 0.003, -1), { n: [3, 1], height: 0.002, bevel: 0.001 }, lit);
  }
  if (!k.far) for (let i = 0; i < 4; i++) fit(k, shell, 'chest', facing(0, 0.138 + i * 0.0135, 0.046, 0.003, -1), { n: [2, 1], height: 0.0062, bevel: 0.0015 }, { color: 0x4a5058, surf: 'metal' });
  fit(k, shell, 'chest', facing(0, 0.055, 0.0035, 0.03, -1), { n: [1, 3], height: 0.003, bevel: 0.0012 }, lit);
}

/** Long tarp cloak with folds and a hood, hanging from the shoulders. */
function cloak(k: Kit): void {
  const w = k.look.build, fin: Finish = { color: k.look.cloak!, surf: 'cloth', rough: 0.92 };
  k.b.cloth('chest', (u, v) => {
    const a = (u - 0.5) * (3.0 - v * 0.7), c = u * 22;
    const R = 0.165 * w + v * 0.12 + (Math.sin(c * 1.9) * 0.014 + Math.sin(c * 0.8 + 1) * 0.02) * v, over = Math.max(0, 0.12 - v) * 0.6;
    return [Math.sin(a) * R * 1.15, 0.285 - v * 1.1 + Math.sin(c * 2.7) * 0.02 * v, 0.02 + Math.cos(a) * (R * 0.95 - over)];
  }, k.far ? 12 : 30, k.far ? 5 : 14, 0.006, fin, { field: k.body, soft: 0.09 });
  const hood = k.make(0.02).ell('head', [0, 0.12, 0.03], [0.132, 0.148, 0.148]).cone('neck', [0, 0.0, 0.04], [0, -0.06, 0.05], 0.1, 0.12, { k: 0.05 }).ell('head', [0, 0.095, -0.07], [0.108, 0.14, 0.15], { cut: true, k: 0.02 });
  k.b.sculpt({ solids: hood.solids }, k.cell * 0.016, fin, { soft: 0.05 });
}

/** Sealed helmets: the Corps shell with a glass band, or the raiders' round-lens mask. */
export function helmet(k: Kit): void {
  const { b, look, make } = k;
  const plate: Finish = { color: look.armor, surf: 'paint' }, dark: Finish = { color: shade(look.armor, 0.38), surf: 'paint', rough: 0.55 }, bare: Finish = { color: 0x8a9098, surf: 'metal' };
  b.sculpt({ solids: make(0.02).cone('neck', [0, -0.04, 0.014], [0, 0.09, 0.01], 0.066, 0.068).solids }, k.cell * 0.017, { color: look.suit, surf: 'cloth' }, { soft: 0.04 });
  const s = make(0.025).ell('head', [0, 0.138, 0.016], [0.1, 0.112, 0.124]).ell('head', [0, 0.066, -0.028], [0.074, 0.06, 0.09], { k: 0.035 });
  if (look.roundVisor !== undefined) {
    s.ell('head', [0, 0.115, -0.105], [0.066, 0.066, 0.045], { cut: true, k: 0.008 });
    b.sculpt({ solids: s.solids }, k.cell * 0.014, plate, { rigid: 'head' });
    b.part(new THREE.SphereGeometry(0.078, k.far ? 14 : 26, k.far ? 8 : 16).scale(1, 1, 0.72), 'head', [0, 0.115, -0.058], { color: 0x10181c, surf: 'skin', rough: 0.07, metal: 0.75 });
    b.part(new THREE.TorusGeometry(0.067, 0.009, 8, k.far ? 14 : 28), 'head', [0, 0.115, -0.098], { color: 0x6a5a4a, surf: 'metal' });
    b.part(rbox(0.072, 0.05, 0.05, 0.016), 'head', [0, 0.035, -0.105], dark);
    for (const m of SIDES) {
      b.part(tube(0.027, 0.03, 0.042, 18), 'head', [m * 0.05, 0.03, -0.112], { color: 0x24262a, surf: 'metal' }, [-Math.PI / 2 + 0.25, 0, m * 0.5]);
      if (!k.far) b.part(tube(0.019, 0.019, 0.006, 16), 'head', [m * 0.0605, 0.034, -0.132], bare, [-Math.PI / 2 + 0.25, 0, m * 0.5]);
      if (!k.far) for (let i = 0; i < 3; i++) b.part(new THREE.SphereGeometry(0.0045, 8, 6), 'head', [m * 0.094, 0.16 - i * 0.035, -0.02 + i * 0.012], bare);
    }
    // Behind: the mask strap, a welded ridge and a flap over the neck.
    const shell: Field = { solids: s.solids };
    fit(k, shell, 'head', around(Math.PI, 2.05, 0.102, 0.128, 0, 0.22), { n: [22, 1], height: 0.005, bevel: 0.002 }, { color: 0x2a221c, surf: 'leather' });
    fit(k, shell, 'head', dome([0, 0.13, 0.016], Math.PI, 0.13, 0.86, 0.72, 0.24), { n: [2, 12], height: 0.008, bevel: 0.003 }, dark);
    fit(k, shell, 'head', around(Math.PI, 0.95, (u) => 0.03 + 0.02 * u * u, 0.092, 0, 0.22), { n: [12, 4], height: 0.007, round: 0.12, bevel: 0.004 }, dark);
    if (!k.far) b.part(rbox(0.034, 0.03, 0.014, 0.005), 'head', [0, 0.115, 0.142], bare);
    // The red lamp that gives raiders away at range.
    b.part(rbox(0.026, 0.026, 0.05, 0.008), 'head', [0.098, 0.165, -0.035], dark);
    b.part(tube(0.0115, 0.0115, 0.012, 14), 'head', [0.098, 0.165, -0.064], { color: 0xff3a20, surf: 'paint', glow: 5 }, [Math.PI / 2, 0, 0]);
    return;
  }
  // A deeper back than front, running down over the nape.
  s.ell('head', [0, 0.092, 0.058], [0.082, 0.078, 0.078], { k: 0.04 });
  const shell: Field = { solids: s.solids };
  b.sculpt(shell, k.cell * 0.0135, plate, { rigid: 'head' });
  // Visor: a wraparound band of dark glass with a lit lower rim, framed by brow, jaw and crown plates.
  fit(k, shell, 'head', around(0, 1.42, (u) => 0.098 + 0.012 * u * u, (u) => 0.162 - 0.01 * u * u, 0.0, 0.2), { n: [22, 5], height: 0.002, round: 0.1, bevel: 0.002 }, { color: 0x3a1c06, surf: 'skin', rough: 0.05, metal: 0.9, glow: 0.35 });
  fit(k, shell, 'head', around(0, 1.44, (u) => 0.0925 + 0.012 * u * u, (u) => 0.0965 + 0.012 * u * u, 0.0, 0.2), { n: [22, 1], height: 0.0035, bevel: 0.001 }, { color: look.visor ?? 0xffa53a, surf: 'paint', glow: 2.6 });
  fit(k, shell, 'head', around(0, 1.5, (u) => 0.168 - 0.01 * u * u, (u) => 0.196 - 0.008 * u * u, 0.0, 0.2), { n: [18, 2], height: 0.0075, round: 0.1, bevel: 0.004 }, plate);
  fit(k, shell, 'head', around(0, 0.75, (u) => 0.03 + 0.02 * u * u, 0.084, -0.01, 0.2), { n: [10, 4], height: 0.007, round: 0.2, bevel: 0.004, relief: (u) => 0.006 * Math.max(0, 1 - Math.abs(u) * 2) }, dark);
  fit(k, shell, 'head', dome([0, 0.13, 0.016], 0, 0.12, 0.72 + 0.9, 1.05, 0.24), { n: [2, 14], height: 0.0065, bevel: 0.003 }, dark);
  // From behind: nape lames, a seam across the back and two amber position lights.
  for (let i = 0; i < 2; i++) fit(k, shell, 'head', around(Math.PI, 1.0 - i * 0.12, (u) => 0.066 - i * 0.03 + 0.014 * u * u, (u) => 0.098 - i * 0.03 + 0.014 * u * u, 0.01, 0.22), { n: [14, 2], height: 0.009 - i * 0.003, round: 0.12, bevel: 0.004 }, dark);
  for (const m of SIDES) {
    fit(k, shell, 'head', around(Math.PI - m * 0.5, 0.42, 0.113, (u) => 0.196 - 0.02 * Math.max(0, u * m), 0.01, 0.22), { n: [8, 5], height: 0.005, round: 0.18, bevel: 0.003 }, plate);
    fit(k, shell, 'head', around(Math.PI - m * 0.3, 0.035, 0.125, 0.168, 0.01, 0.22), { n: [1, 3], height: 0.0075, bevel: 0.0012 }, { color: look.trim, surf: 'paint', glow: 1.8 });
  }
  for (const m of SIDES) {
    b.part(tube(0.034, 0.04, 0.02, k.far ? 12 : 26), 'head', [m * 0.1, 0.12, 0.024], dark, [0, 0, (-m * Math.PI) / 2]);
    if (k.far) continue;
    b.part(tube(0.021, 0.023, 0.009, 22), 'head', [m * 0.111, 0.12, 0.024], bare, [0, 0, (-m * Math.PI) / 2]);
    fit(k, shell, 'head', around(m * 0.62, 0.16, 0.05, 0.062, -0.01, 0.2), { n: [3, 1], height: 0.0085, bevel: 0.0015 }, bare);
  }
}
