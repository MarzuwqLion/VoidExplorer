import * as THREE from 'three';
import type { Finish } from '../sculpt/figure';
import { evaluate, type Field, type Sculptor, type Vec3 } from '../sculpt/sdf';
import { LR, SIDES, above, around, belt, boots, facing, fit, garment, legRegion, wear, type Kit } from './bodyShape';
import { hands } from './hand';
import { BEND, collar, neckHole, shirt, shoulderStart } from './collar';
import { ss } from './faceField';
import { vest } from './gearShape';
import { shade } from './shapes';

/** How far the jacket stands off the body, and how far the panels sewn onto it do (m). */
const JACKET = 0.0135, PANEL = JACKET + 0.0035;

/** Trunk and sleeves, with the hem at `hem` below the hip joints and sleeves ending `sleeve` down the forearm. From afar it closes round the neck, which leaves no gap under a coarse collar. */
function jacketRegion(k: Kit, hem: number, sleeve: number): Sculptor {
  const s = k.make(0);
  s.box('pelvis', [0, 0.1 - hem / 2, 0], [0.24, 0.1 + hem / 2, 0.24], 0.01, { k: 0 });
  s.box('torso', [0, 0.13, 0], [0.24, 0.16, 0.24], 0.01, { k: 0 });
  // Up over the shoulders to the hole for the neck, whose edge lies under the collar.
  s.box('chest', [0, 0.122, 0], [0.28, 0.24, 0.24], 0.004, { k: 0 });
  for (const m of SIDES) {
    s.cone('upperArm' + LR(m), [0, 0.04, 0], [0, -0.28, 0], 0.13, 0.1, { k: 0 });
    s.box('lowerArm' + LR(m), [0, 0.04 - (sleeve + 0.04) / 2, 0], [0.1, (sleeve + 0.04) / 2, 0.1], 0.008, { k: 0 });
  }
  return k.far ? s : neckHole(s, k.look.build);
}

/** Crew and civilian clothes: trousers, a two-tone jacket with a piped yoke, stand collar, boots and hands. */
export function dressUniform(k: Kit): void {
  const { b, look, make, trunk } = k, w = look.build;
  const has = (g: string): boolean => !!look.gear?.includes(g as never);
  const trousers: Finish = { color: shade(look.suit, 0.62), surf: 'cloth' }, jacket: Finish = { color: look.suit, surf: 'cloth' };
  const dark: Finish = { color: shade(look.suit, 0.6), surf: 'cloth' }, panel: Finish = { color: look.panel ?? shade(look.suit, 0.6), surf: 'cloth' };
  const trim: Finish = { color: look.trim, surf: 'cloth', rough: 0.6 };
  const sleeve = has('sleeves') ? 0.03 : 0.232, h = PANEL;
  const coat = (k.coat = garment(k, jacketRegion(k, has('coat') ? -0.04 : 0.045, sleeve), JACKET)), yoke: Field = { solids: yokeRegion(k).solids }, top = k.far ? null : garment(k, neckHole(yokeRegion(k), w), PANEL);
  // From afar the yoke is only a change of colour.
  const two = new THREE.Color(panel.color), tint = (_p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3): void => void c.lerp(two, ss(0.012, -0.012, evaluate(yoke, at.x, at.y, at.z)));
  wear(k, coat, 0.0225, jacket, [top, has('vest') ? vest(k) : null], BEND, k.far ? tint : undefined);
  wear(k, garment(k, legRegion(make(0)), 0.011), 0.026, trousers, [coat]);
  // Hem, belt line and cuffs hide every cut edge under a clean band. A long coat ends in skirts instead (see gearShape).
  if (!has('coat')) fit(k, k.hips, 'pelvis', around(0, Math.PI, -0.052, -0.026), { n: [36, 1], height: h, loop: true }, { color: shade(look.suit, 0.8), surf: 'cloth' }, { soft: 0.03 });
  for (const m of SIDES) {
    const arm = k.limb('Arm', m), L = LR(m);
    if (has('sleeves')) fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.05, -0.012, 0, 0.12), { n: [14, 2], height: h + 0.007, loop: true }, jacket);
    else {
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.238, -0.196, 0, 0.12), { n: [14, 1], height: h, loop: true }, panel);
      fit(k, arm, 'lowerArm' + L, around(0, Math.PI, -0.194, -0.187, 0, 0.12), { n: [14, 1], height: h + 0.0005, loop: true, bevel: 0.0015 }, trim);
    }
  }
  if (!has('scarf')) collar(k, panel, trim, coat, PANEL);
  else if (!k.far) shirt(k, PANEL);
  if (!has('vest')) {
    if (!k.far) shoulderBoards(k);
    piping(k, trim);
    // Off-centre closure over the yoke.
    fit(k, k.body, 'chest', facing(0.024 * w, 0.1055, 0.018, 0.1485), { n: [2, 12], height: h + 0.0032, bevel: 0.002 }, dark, { soft: 0.02 });
    fit(k, k.body, 'chest', facing(0.003 * w, 0.1055, 0.0026, 0.1485), { n: [1, 16], height: h + 0.005, bevel: 0.0012 }, trim, { soft: 0.02 });
  }
  for (const m of SIDES) fit(k, k.limb('Leg', m), 'upperLeg' + LR(m), around((m * Math.PI) / 2, 0.075, -0.4, -0.05, 0, 0.12), { n: [1, 9], height: 0.0135, bevel: 0.002 }, trim, { soft: 0.02 });
  if (top) {
    wear(k, top, 0.019, panel, [coat, has('vest') ? vest(k) : null], BEND);
    for (const m of SIDES) {
      if (!has('vest')) fit(k, trunk, 'torso', around(m * 1.45, 0.42, (u) => -0.02 + u * m * 0.03, 0.27), { n: [5, 8], height: h, round: 0.12 }, dark, { soft: 0.03 });
      fit(k, k.limb('Arm', m), 'upperArm' + LR(m), around((m * Math.PI) / 2, 0.5, -0.135, -0.085, 0, 0.12), { n: [4, 3], height: h, round: 0.25, bevel: 0.0025 }, { color: m < 0 ? look.trim : 0x8a949e, surf: 'fabric' });
    }
    if (!has('vest')) {
      // A pocket, name tape and the Corps pin.
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.098, 0.032, 0.03), { n: [4, 4], height: h, round: 0.15, bevel: 0.0025 }, dark);
      fit(k, trunk, 'chest', facing(-0.082 * w, 0.121, 0.033, 0.0095), { n: [4, 1], height: h + 0.003, round: 0.1, bevel: 0.002 }, jacket);
      fit(k, k.body, 'chest', facing(0.092 * w, 0.198, 0.027, 0.0065), { n: [4, 1], height: h + 0.0032, bevel: 0.0015 }, { color: 0xc9c4b6, surf: 'fabric' });
      fit(k, k.body, 'chest', facing(-0.088 * w, 0.198, 0.0095, 0.0095, 1, Math.PI / 4), { n: [2, 2], height: h + 0.0032, bevel: 0.0015 }, { color: 0xe0b850, surf: 'metal', rough: 0.3 });
    }
  }
  if (!has('toolbelt')) belt(k, 0x241f1a, JACKET + (has('coat') ? 0.0085 : 0.005));
  boots(k, { color: 0x1a1b1f, surf: 'leather' }, false);
  if (has('sleeves')) for (const m of SIDES) b.sculpt({ solids: make(0).box('lowerArm' + LR(m), [0, has('gloves') ? -0.108 : -0.13, 0], [0.09, has('gloves') ? 0.118 : 0.14, 0.09], 0.01, { k: 0 }).solids, over: { field: k.limb('Arm', m), offset: 0.0015, edge: 0.004 } }, k.cell * 0.017, { color: look.skin, surf: 'skin' });
  hands(k, has('gloves') ? { color: 0x2c2620, surf: 'leather' } : { color: look.skin, surf: 'skin' }, false);
}

/** Half the width of the yoke for build 1, and the line it ends on: in front at u (-1 to 1) of that, and behind (m). */
const YOKE = 0.165, vee = (u: number): number => 0.142 + 0.036 * Math.abs(u), back = (): number => 0.15;
/** The jacket's upper part in a second colour: over both shoulders, down to a shallow V in front and straight across the back. */
function yokeRegion(k: Kit): Sculptor {
  const w = k.look.build, half = YOKE * w, tilt = Math.atan(0.036 / half);
  // One piece over the shoulders, cut along the lines the piping covers.
  const r = k.make(0).box('chest', [0, 0.246, 0], [half, 0.118, 0.24], 0.004, { k: 0 });
  for (const m of SIDES) r.box('chest', [m * half * 0.5 + m * Math.sin(tilt) * 0.1, 0.16 - Math.cos(tilt) * 0.1, -0.12], [half, 0.1, 0.12], 0.001, { cut: true, k: 0.001, rot: [0, 0, m * tilt] });
  r.box('chest', [0, back() - 0.1, 0.12], [0.3, 0.1, 0.12], 0.001, { cut: true, k: 0.001 });
  return r;
}

/** Piping along the yoke's edge. */
function piping(k: Kit, trim: Finish): void {
  const half = YOKE * k.look.build;
  const drop = (dir: number, lo: (u: number) => number, hi: (u: number) => number) => (u: number, v: number): { o: Vec3; d: Vec3 } => ({ o: [u * half, lo(u) + (hi(u) - lo(u)) * (v + 1) * 0.5, -dir * 0.32], d: [0, 0, dir] });
  for (const [dir, line] of [[1, vee], [-1, back]] as const) {
    fit(k, k.body, 'chest', drop(dir, (u) => line(u) - 0.0032, (u) => line(u) + 0.0018), { n: [12, 1], height: PANEL + 0.0022, bevel: 0.0012 }, trim, { soft: 0.02 });
  }
}
/** Boards on the shoulders, from beside the collar out to the seam of the sleeve. */
function shoulderBoards(k: Kit): void {
  const { body } = k, w = k.look.build;
  const inner = shoulderStart(w), outer = 0.158 * w;
  for (const m of SIDES) fit(k, body, 'chest', above((m * (inner + outer)) / 2, 0.004, (outer - inner) / 2, 0.015), { n: [5, 2], height: PANEL + 0.005, bevel: 0.002 }, { color: k.look.trim, surf: 'cloth' }, { soft: 0.02 });
}
