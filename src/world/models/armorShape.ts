import * as THREE from 'three';
import { COMBED, GEAR } from '../../data/figures';
import type { Finish } from '../sculpt/figure';
import type { Field, Sculptor } from '../sculpt/sdf';
import { holster, lifePack, pouches } from './armorGear';
import { armorBoots } from './armorBoots';
import { limbPlates } from './armorLimbs';
import { LR, SIDES, above, around, belt, facing, fit, garment, wear, type Kit } from './bodyShape';
import { BEND, MID, girth, neckHole, round, seam, shirt, shoulderStart } from './collar';
import { hands } from './hand';
import { SUIT, crease, cut, plate, type CorpsPaints, type Paints } from './plates';
import { shade } from './shapes';

/** How far plates of the trunk stand off the body (m). */
const FACE = SUIT + 0.013;
/** Bellows round elbows and knees: half their length, and how far they stand out over the suit (m). */
const BELLOWS = { elbow: 0.05, knee: 0.062, over: 0.0035 } as const;

/** The part of the body a sealed suit covers: all of it but hands, feet and head. */
export function suitRegion(k: Kit): Sculptor {
  const all = k.make(0).box('pelvis', [0, 0, 0], [0.24, 0.2, 0.3], 0, { k: 0 }).box('chest', [0, 0.07, 0], [0.26, 0.29, 0.3], 0, { k: 0 });
  for (const m of SIDES) {
    all.cone('upperArm' + LR(m), [0, 0.02, 0], [0, -0.28, 0], 0.15, 0.12, { k: 0 }).cone('lowerArm' + LR(m), [0, 0, 0], [0, -0.17, 0], 0.12, 0.09, { k: 0 });
    all.cone('upperLeg' + LR(m), [0, 0, 0], [0, -0.42, 0], 0.17, 0.15, { k: 0 }).cone('lowerLeg' + LR(m), [0, 0, 0], [0, -0.2, 0], 0.13, 0.12, { k: 0 });
  }
  return all;
}

/** Armour of the Corps: a woven suit with bellows at the joints, and hard plates over it. */
export function dressArmor(k: Kit): void {
  const { look } = k;
  const p: CorpsPaints = {
    plate: { color: look.armor, surf: 'paint' },
    dark: { color: shade(look.armor, 0.4), surf: 'paint', rough: 0.55 },
    lit: { color: look.trim, surf: 'paint', rough: 0.4, glow: 1.6 },
    steel: { color: 0x8f98a2, surf: 'metal', rough: 0.36 },
  };
  const joints = k.far ? [] : bellows(k, SUIT);
  trunkPlates(k, p);
  for (const m of SIDES) limbPlates(k, m, p);
  // The suit goes on last, so that nothing is made where plates hide it.
  wear(k, garment(k, neckHole(suitRegion(k), look.build), SUIT), 0.026, { color: look.suit, surf: 'comb' }, joints, undefined, undefined, true);
  neckRing(k, p, SUIT);
  belt(k, 0x2a2622, SUIT + 0.007);
  if (!k.far) pouches(k);
  lifePack(k, p);
  holster(k);
  armorBoots(k, p);
  hands(k, { color: shade(look.suit, 0.9), surf: 'leather', rough: 0.75 }, true);
}

/** Ribbed rubber round elbows and knees, where a suit of some thickness (m) has to fold. Returns the pieces, so that nothing is made under them. */
export function bellows(k: Kit, suit: number): Field[] {
  const fin: Finish = { color: 0x1a1d21, surf: 'rib' }, out: Field[] = [];
  for (const m of SIDES)
    for (const [joint, half] of [['elbow', BELLOWS.elbow], ['knee', BELLOWS.knee]] as const) {
      const bone = joint + LR(m), f = garment(k, k.make(0).box(bone, [0, 0, 0], [0.11, half, 0.11], 0, { k: 0 }), suit + BELLOWS.over);
      k.b.sculpt(f, k.cell * 0.026, fin, { frame: bone, face: (q) => [COMBED, q.y, 0] });
      out.push(f);
    }
  return out;
}

/** Breast and back plates, flanks, lames over the belly and the small of the back, and guards that hang from the belt. */
function trunkPlates(k: Kit, p: CorpsPaints): void {
  const { make, trunk } = k, w = k.look.build, d = 0.5 + 0.5 * w;
  // Plates follow a boxier form than the body does.
  const front: Field = { solids: [...trunk.solids, ...make(0.04).box('chest', [0, 0.15, -0.032], [0.13 * w, 0.082, 0.086 * d], 0.05).solids] };
  const rear: Field = { solids: [...trunk.solids, ...make(0.04).box('chest', [0, 0.14, 0.022], [0.128 * w, 0.092, 0.083 * d], 0.05).solids] };
  for (const m of SIDES) {
    // out runs away from the breastbone or the spine, 1 at the arm.
    plate(k, front, 'chest', around(m * 0.53, 0.47, (u) => 0.034 + cut(u * m, 0.35, 0.05) + cut(-u * m, 0.6, 0.018), (u) => 0.24 - cut(u * m, 0.35, 0.07) - cut(-u * m, 0.6, 0.014)), [9, 7], FACE, p.plate, { stops: { u: [m * 0.35, -m * 0.6] } });
    plate(k, trunk, 'chest', around(m * 1.42, 0.35, -0.045, (u) => 0.1 - cut(-u * m, 0.2, 0.02)), [5, 6], FACE - 0.007, p.dark, { soft: BEND });
    plate(k, rear, 'chest', around(Math.PI - m * 0.64, 0.5, (u) => 0.012 + cut(-u * m, 0.35, 0.045), (u) => 0.24 - cut(-u * m, 0.35, 0.07)), [8, 6], FACE - 0.002, p.plate, { stops: { u: [-m * 0.35] } });
    // Over the shoulder, from the collar to under the shoulder cap.
    const from = shoulderStart(w) + 0.004, to = 0.196 * w;
    plate(k, trunk, 'chest', above((m * (from + to)) / 2, 0.008, (to - from) / 2, 0.05), [4, 6], FACE - 0.006, p.dark, { soft: BEND });
    // Hip guards hang over the top of the thigh, so they are fitted to both.
    plate(k, { solids: [...trunk.solids, ...k.limb('Leg', m).solids] }, 'pelvis', around(m * 1.3, 0.5, (u) => -0.088 + cut(Math.abs(u), 0.3, 0.035), 0.028), [6, 5], FACE + 0.003, p.plate, { stops: { u: [-0.3, 0.3] } });
  }
  plate(k, front, 'chest', facing(0, 0.13, 0.016, 0.084), [2, 6], FACE - 0.008, p.dark);
  // Lames overlap downward, each with a point in the middle.
  const point = (u: number): number => 0.02 * (1 - Math.abs(u));
  for (let i = 0; i < 3; i++) {
    plate(k, trunk, 'torso', around(0, 0.84 - i * 0.05, (u) => 0.163 - i * 0.063 - point(u), (u) => 0.222 - i * 0.063 - point(u) - cut(Math.abs(u), 0.75, 0.01)), [10, 2], FACE - 0.004 - i * 0.002, p.dark, { stops: { u: [0, -0.75, 0.75] }, relief: (u) => crease(u, 0.3, 0.005), soft: BEND });
    plate(k, trunk, 'torso', around(Math.PI, 0.76 - i * 0.06, (u) => 0.153 - i * 0.06 - point(u) * 0.7, (u) => 0.212 - i * 0.06 - point(u) * 0.7), [9, 2], FACE - 0.004 - i * 0.002, p.dark, { stops: { u: [0] }, relief: (u) => crease(u, 0.25, 0.006), soft: BEND });
  }
  plate(k, k.hips, 'pelvis', around(0, 0.4, (u) => -0.082 + 0.05 * Math.abs(u), 0.026), [6, 4], FACE - 0.004, p.dark, { stops: { u: [0] }, relief: (u) => crease(u, 0.4, 0.005) });
  plate(k, trunk, 'pelvis', around(Math.PI, 0.5, (u) => -0.09 + 0.045 * Math.abs(u), 0.026), [8, 5], FACE - 0.003, p.dark, { stops: { u: [0] }, relief: (u) => crease(u, 0.35, 0.006) });
  // Amber light on the right breast.
  for (const [x, wide, tall] of [[0.1, 0.005, 0.058], [0.116, 0.0022, 0.048]] as const) fit(k, front, 'chest', facing(x * w, 0.128, wide, tall, 1, -0.14), { n: [1, 7], height: FACE + 0.0025, bevel: 0.001 }, p.lit);
}

/** Height of the locking ring's middle over the chest joint, how it tips toward the throat (rad), its half width and half depth for a person of build 1, its height and its thickness (m). */
const RING = { y: 0.327, tilt: 0.28, wide: 0.0875, deep: 0.0855, tall: 0.021, thick: 0.011 } as const;
/** The sealed neck of a suit of some thickness (m): rubber that rises from the shoulders to a steel ring the helmet locks onto. Without a helmet the neck of a shirt shows inside it. */
export function neckRing(k: Kit, p: Paints, suit: number): void {
  const { b, look } = k, g = girth(look.build), n = Math.round((k.far ? 14 : 26) / Math.sqrt(k.cell)), R = RING.wide * g, bend = { field: k.body, soft: BEND };
  const foot = seam(k, 0.012, suit - 0.003, n), tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), RING.tilt), at = new THREE.Vector3(0, RING.y, MID);
  /** A point of the ring's lower edge, straight above the foot. */
  const edge = (a: number): THREE.Vector3 => new THREE.Vector3(Math.sin(a) * (R - 0.003), -RING.tall * 0.3, -Math.cos(a) * (RING.deep * g - 0.003)).applyQuaternion(tilt).add(at);
  b.cloth('chest', (u, v) => {
    const a = u * Math.PI * 2, e = edge(a), sag = 0.006 * Math.sin(Math.min(1, Math.max(0, v)) * Math.PI), x = round(foot, u, (q) => q.p.x), y = round(foot, u, (q) => q.p.y), z = round(foot, u, (q) => q.p.z);
    return [x + (e.x - x) * v - Math.sin(a) * sag, y + (e.y - y) * v, z + (e.z - z) * v + Math.cos(a) * sag];
  }, n, 4, 0.004, { color: look.corps ? shade(look.armor, 0.26) : GEAR.rubber, surf: 'leather', rough: 0.6 }, { loop: true, ...bend });
  // Corners of the ring's section are doubled, so that they stay sharp.
  const t = RING.tall / 2, c = 0.003, i = RING.thick, line = [[0, -t], [0, t - c], [0, t - c], [-c, t], [-c, t], [c - i, t], [c - i, t], [-i, t - c], [-i, t - c], [-i, -t]].map(([x, y]) => new THREE.Vector2(R + x, y));
  const ring = new THREE.LatheGeometry(line, n);
  ring.scale(1, 1, RING.deep / RING.wide);
  b.part(ring, 'chest', [at.x, at.y, at.z], p.steel, [RING.tilt, 0, 0]);
  if (!k.far) for (const a of [0.55, -0.55, 2.3, -2.3]) {
    const q = new THREE.Vector3(Math.sin(a) * (R + 0.001), 0, -Math.cos(a) * (RING.deep * g + 0.001)).applyQuaternion(tilt).add(at);
    b.part(new THREE.BoxGeometry(0.022, 0.013, 0.007), 'chest', [q.x, q.y, q.z], p.dark, [RING.tilt, -a, 0]);
  }
  if (!look.helmet && !k.far) shirt(k, suit);
}
