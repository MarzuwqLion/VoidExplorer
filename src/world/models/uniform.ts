import type { Finish } from '../sculpt/figure';
import type { Field, Sculptor, Vec3 } from '../sculpt/sdf';
import { LR, SIDES, above, around, belt, boots, facing, fit, hands, legRegion, wear, type Kit } from './bodyShape';
import { shade } from './shapes';

/** How far the jacket stands off the body, and how far the panels sewn onto it do (m). */
const JACKET = 0.0135, PANEL = JACKET + 0.0035;

/** Trunk and sleeves, with the hem at `hem` below the hips and sleeves ending `sleeve` down the forearm. */
function jacketRegion(s: Sculptor, hem: number, sleeve: number, neck: number): Sculptor {
  s.box('pelvis', [0, 0.1 - hem / 2, 0], [0.24, 0.1 + hem / 2, 0.24], 0.01, { k: 0 });
  s.box('torso', [0, 0.13, 0], [0.24, 0.16, 0.24], 0.01, { k: 0 });
  // Ends level with the middle of the collar, which hides the edge.
  s.box('chest', [0, 0.082, 0], [0.28, 0.2, 0.24], 0.004, { k: 0 });
  for (const m of SIDES) {
    s.cone('upperArm' + LR(m), [0, 0.04, 0], [0, -0.28, 0], 0.13, 0.1, { k: 0 });
    s.box('lowerArm' + LR(m), [0, 0.04 - (sleeve + 0.04) / 2, 0], [0.1, (sleeve + 0.04) / 2, 0.1], 0.008, { k: 0 });
  }
  return opening(s, neck);
}
/** Cuts away what would show inside the collar. */
const opening = (s: Sculptor, neck: number): Sculptor => s.cone('chest', [0, 0.27, 0.014], [0, 0.45, 0.01], 0.074 * neck, 0.074 * neck, { cut: true, k: 0 });

/** Crew and civilian clothes: trousers, a two-tone jacket with a piped yoke, stand collar, boots and hands. */
export function dressUniform(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build;
  const has = (g: string): boolean => !!look.gear?.includes(g as never);
  const trousers: Finish = { color: shade(look.suit, 0.62), surf: 'cloth' }, jacket: Finish = { color: look.suit, surf: 'cloth' };
  const dark: Finish = { color: shade(look.suit, 0.6), surf: 'cloth' }, panel: Finish = { color: look.panel ?? shade(look.suit, 0.6), surf: 'cloth' };
  const trim: Finish = { color: look.trim, surf: 'cloth', rough: 0.6 };
  const sleeve = has('sleeves') ? 0.03 : 0.232, h = PANEL;
  const coat = wear(k, jacketRegion(make(0), 0.045, sleeve, 0.6 + 0.4 * w), JACKET, 0.0225, jacket);
  wear(k, legRegion(make(0)), 0.011, 0.026, trousers, { under: coat });
  // Hem, belt line and cuffs hide every cut edge under a clean band.
  fit(k, trunk, 'pelvis', around(0, Math.PI, -0.052, -0.022), { n: [30, 1], height: h, loop: true }, dark, { soft: 0.03 });
  for (const m of SIDES) {
    const arm = k.limb('Arm', m), L = LR(m);
    if (has('sleeves')) fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.05, -0.012, 0, 0.12), { n: [14, 2], height: h + 0.007, loop: true }, jacket);
    else {
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.238, -0.196, 0, 0.12), { n: [14, 1], height: h, loop: true }, panel);
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.194, -0.187, 0, 0.12), { n: [14, 1], height: h + 0.0005, loop: true, bevel: 0.0015 }, trim);
    }
  }
  collar(k, panel, trim, coat);
  if (!k.far) {
    yoke(k, panel, trim, !has('vest'), coat);
    for (const m of SIDES) {
      if (!has('vest')) fit(k, trunk, 'torso', around(m * 1.45, 0.42, (u) => -0.02 + u * m * 0.03, 0.27), { n: [5, 8], height: h, round: 0.12 }, dark, { soft: 0.03 });
      fit(k, k.limb('Leg', m), 'upperLeg' + LR(m), around((m * Math.PI) / 2, 0.075, -0.4, -0.05, 0, 0.12), { n: [1, 9], height: 0.0135, bevel: 0.002 }, trim, { soft: 0.02 });
      fit(k, k.limb('Arm', m), 'upperArm' + LR(m), around((m * Math.PI) / 2, 0.5, -0.135, -0.085, 0, 0.12), { n: [4, 3], height: h, round: 0.25, bevel: 0.0025 }, { color: m < 0 ? look.trim : 0x8a949e, surf: 'fabric' });
    }
    if (!has('vest')) {
      // Off-centre closure over the yoke, a pocket, name tape and the Corps pin.
      fit(k, k.body, 'chest', facing(0.024 * w, 0.115, 0.018, 0.158), { n: [2, 12], height: h + 0.0032, bevel: 0.002 }, dark, { soft: 0.02 });
      fit(k, k.body, 'chest', facing(0.003 * w, 0.115, 0.0026, 0.158), { n: [1, 16], height: h + 0.005, bevel: 0.0012 }, trim, { soft: 0.02 });
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.098, 0.032, 0.03), { n: [4, 4], height: h, round: 0.15, bevel: 0.0025 }, dark);
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.121, 0.033, 0.0095), { n: [4, 1], height: h + 0.003, round: 0.1, bevel: 0.002 }, jacket);
      fit(k, k.body, 'chest', facing(0.092 * w, 0.198, 0.027, 0.0065), { n: [4, 1], height: h + 0.0032, bevel: 0.0015 }, { color: 0xc9c4b6, surf: 'fabric' });
      fit(k, k.body, 'chest', facing(-0.088 * w, 0.198, 0.0095, 0.0095, 1, Math.PI / 4), { n: [2, 2], height: h + 0.0032, bevel: 0.0015 }, { color: 0xe0b850, surf: 'metal', rough: 0.3 });
    }
  }
  belt(k, 0x241f1a, JACKET + 0.0085);
  boots(k, { color: 0x1a1b1f, surf: 'leather' }, false);
  if (has('sleeves')) for (const m of SIDES) b.sculpt({ solids: make(0).box('lowerArm' + LR(m), [0, has('gloves') ? -0.108 : -0.13, 0], [0.09, has('gloves') ? 0.118 : 0.14, 0.09], 0.01, { k: 0 }).solids, over: { field: k.limb('Arm', m), offset: 0.0015, edge: 0.004 } }, k.cell * 0.017, { color: look.skin, surf: 'skin' });
  hands(k, has('gloves') ? { color: 0x2c2620, surf: 'leather' } : { color: look.skin, surf: 'skin' }, false);
}

/** The jacket's upper part in a second colour: over both shoulders, down to a shallow V in front and straight across the back. */
function yoke(k: Kit, panel: Finish, trim: Finish, open: boolean, coat: Field): void {
  const { body } = k, w = k.look.build, half = 0.165 * w;
  const vee = (u: number): number => 0.142 + 0.036 * Math.abs(u), back = (): number => 0.15;
  const drop = (dir: number, lo: (u: number) => number, hi: (u: number) => number) => (u: number, v: number): { o: Vec3; d: Vec3 } => ({ o: [u * half, lo(u) + (hi(u) - lo(u)) * (v + 1) * 0.5, -dir * 0.32], d: [0, 0, dir] });
  // One piece over the shoulders, cut along the lines the piping covers. A vest hides all but the top.
  const r = k.make(0).box('chest', [0, open ? 0.234 : 0.288, 0], [half, open ? 0.106 : 0.052, 0.24], 0.004, { k: 0 }), tilt = Math.atan(0.036 / half);
  if (open) for (const m of SIDES) r.box('chest', [m * half * 0.5 + m * Math.sin(tilt) * 0.1, 0.16 - Math.cos(tilt) * 0.1, -0.12], [half, 0.1, 0.12], 0.001, { cut: true, k: 0.001, rot: [0, 0, m * tilt] });
  wear(k, opening(r, 0.6 + 0.4 * w), PANEL, open ? 0.0125 : 0.018, panel, { edge: 0.003, soft: 0.02, under: coat });
  if (open) for (const [dir, line] of [[1, vee], [-1, back]] as const) {
    fit(k, body, 'chest', drop(dir, (u) => line(u) - 0.0045, (u) => line(u) + 0.0005), { n: [12, 1], height: PANEL + 0.0022, bevel: 0.0012 }, trim, { soft: 0.02 });
  }
  for (const m of SIDES) fit(k, body, 'chest', above(m * 0.1275 * w, 0.004, 0.0305 * w, 0.015), { n: [5, 2], height: PANEL + 0.005, bevel: 0.002 }, { color: k.look.trim, surf: 'cloth' }, { soft: 0.02 });
}

/** Stand collar: a crisp band open at the throat, piped along its top, over a soft base that settles onto the shoulders. */
function collar(k: Kit, fin: Finish, trim: Finish, coat: Field): void {
  const n = 0.6 + 0.4 * k.look.build, s = k.make(0.02), roll = 0.062 * n;
  // The base, hollowed for the neck. Its rim stays just below the band's.
  s.cone('chest', [0, 0.232, 0.009], [0, 0.332, 0.012], 0.093 * n, 0.079 * n, { k: 0 });
  s.cone('chest', [roll, 0.266, 0.016], [-roll, 0.266, 0.016], 0.034, 0.034, { k: 0.04 });
  s.box('chest', [0, 0.418, 0], [0.2, 0.1, 0.2], 0.002, { cut: true, k: 0.007, rot: [0.24, 0, 0] });
  if (!k.far) s.cone('chest', [0, 0.27, 0.012], [0, 0.42, 0.009], 0.0625 * n, 0.0665 * n, { cut: true, k: 0.006 });
  k.b.sculpt({ solids: s.solids }, k.far ? k.cell * 0.018 : 0.0085 * Math.sqrt(k.cell), { ...fin, color: shade(fin.color, 0.55) }, { soft: 0.03, under: coat });
  if (k.far) return;
  const ring: Field = { solids: k.make(0.02).cone('chest', [0, 0.22, 0.0165], [0, 0.35, 0.0105], 0.1 * n, 0.077 * n, { k: 0 }).solids };
  // u runs round the back from one side of the throat to the other.
  const rim = (u: number): number => 0.343 - 0.034 * u * u, foot = (u: number): number => 0.264 + 0.002 * u * u, open = 0.2;
  fit(k, ring, 'chest', around(Math.PI, Math.PI - open, foot, rim, 0.0135, 0.2), { n: [24, 3], height: 0.004, bevel: 0.0025 }, fin, { soft: 0.03 });
  fit(k, ring, 'chest', around(Math.PI, Math.PI - open, (u) => rim(u) - 0.0065, (u) => rim(u) - 0.0025, 0.0135, 0.2), { n: [24, 1], height: 0.0052, bevel: 0.0012 }, trim, { soft: 0.03 });
}
