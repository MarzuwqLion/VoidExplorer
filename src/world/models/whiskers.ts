import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { FigureBuilder, Finish } from '../sculpt/figure';
import { evaluate, gradient, type Field } from '../sculpt/sdf';
import { SIDES, faceWeights, settle, ss, type Make } from './faceField';
import { STUBBLE } from './figureMaterial';
import { weave, type Lock } from './hairWeave';
import type { HumanoidLook } from './humanoid';
import { mix, shade } from './shapes';

type V = THREE.Vector3;
const vec = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** Round both lips, which are apart while the head is sculpted, no hair grows: middle and half size (m). Tips may hang over their edge by a little. */
const LIPS_BARE = [[0, 0.0445, -0.105], [0.0255, 0.0128, 0.03]] as const, OVER = 0.0022;

/** Where a full beard grows: chin and jaw, moustache, and up in front of the ears to meet the hair. */
export function beardField(make: Make): Field {
  const s = make(0.01);
  s.ell('head', [0, 0.026, -0.045], [0.07, 0.04, 0.062]);
  for (const m of SIDES) s.cone('head', [m * 0.068, 0.088, -0.012], [m * 0.056, 0.03, -0.03], 0.0125, 0.025).cone('head', [m * 0.0665, 0.134, -0.017], [m * 0.068, 0.088, -0.012], 0.0115, 0.0125);
  s.cone('head', [-0.03, 0.05, -0.088], [0, 0.0655, -0.1], 0.0075, 0.0085).cone('head', [0, 0.0655, -0.1], [0.03, 0.05, -0.088], 0.0085, 0.0075);
  s.ell('head', LIPS_BARE[0], LIPS_BARE[1], { cut: true, k: 0.004 });
  // Nothing grows on the walls of the mouth, seen when it opens.
  s.ell('head', [0, 0.0445, -0.0735], [0.0265, 0.0165, 0.0142], { cut: true, k: 0.001 });
  return { solids: s.solids };
}

/** The closest two roots may stand in the beard and in the moustache, how far inside the edge they keep, and how far off the skin one may end up (m). */
const APART = 0.0058, CLOSE = 0.0044, INSIDE = 0.001, OFF = 0.0005;
/** Whether a point of the face lies on the upper lip or beside the corners of the mouth, where the moustache is. */
const moustache = (p: V): boolean => p.y > 0.0535 && Math.abs(p.x) < 0.036 && p.z < -0.076;
/** Boxes the roots are looked for in, first the moustache, then all of it: how many points are tried, and least and most x, y and z (m). */
const BOXES = [{ tries: 260, span: [[-0.036, 0.036], [0.0535, 0.076], [-0.112, -0.078]] }, { tries: 2200, span: [[-0.086, 0.086], [-0.022, 0.138], [-0.118, 0.012]] }] as const;
/** How far the mass under the locks stands off the skin, how much more at the chin, over what distance it thins out toward its edge, and how far the locks rise above it (m). */
const MASS = 0.0058, FULL = 0.0085, THIN = 0.014, ABOVE = 0.0022;
/** 1 at the chin, down to 0 on the cheeks and above the mouth. */
const chinward = (p: V): number => ss(0.054, 0.018, Math.abs(p.x)) * ss(0.034, 0.002, p.y) * ss(-0.03, -0.062, p.z);
/** Above this the beard is trimmed close, without locks; and the shortest lock there is (m). */
const TRIMMED = 0.082, SHORT = 0.0115;
/** How much further out the tip of a lock lies than its root (m). */
const RISE = 0.0032;

interface Whisker { dir: V; len: number; free: number; wide: number }
/** Which way whiskers are combed at a point of the face, how long they grow and how wide (m), and from where on they hang free. */
function comb(p: V, r: Rng): Whisker {
  const side = Math.sign(p.x) || 1, ax = Math.abs(p.x), stray = r.range(-0.13, 0.13);
  // The moustache parts under the nose and sweeps past the corners of the mouth.
  if (moustache(p)) return { dir: vec(side * (1 - ss(0.018, 0.036, ax) * 0.75), -0.42 - 14 * ax + stray * 0.6, 0), len: r.range(0.015, 0.02), free: 2, wide: 0.0072 };
  // Under the lower lip, then the chin: straight down, and long enough to hang below it.
  const chin = ss(0.05, 0.02, ax) * ss(-0.03, -0.06, p.z), cheek = ss(0.04, 0.08, p.y);
  return { dir: vec(-side * 0.12 * chin + stray, -1, -0.5 * (1 - chin) + stray * 0.5), len: (0.028 + 0.008 * chin) * (1 - 0.3 * cheek) * r.range(0.8, 1.15), free: 0.62 - 0.12 * chin + cheek * 2, wide: 0.0098 };
}

/** Roots spread over the bearded skin, and the lock that grows from each. All in the head's own frame. */
function locks(make: Make, head: Field, area: Field, n: number, share: number, seed: number): Lock[] {
  const r = new Rng(seed), at = make(0).ell('head', [0, 0, 0], [1, 1, 1]).solids[0], g = new Float64Array(3), roots: V[] = [], list: Lock[] = [];
  /** Moves a point onto the skin and returns the way out of it there. */
  const onSkin = (p: V, times: number): V => {
    for (let i = 0; i < times; i++) {
      const d = gradient(head, p.x + at.cx, p.y + at.cy, p.z + at.cz, 0.0015, g);
      p.set(p.x - g[0] * d, p.y - g[1] * d, p.z - g[2] * d);
    }
    return vec(g[0], g[1], g[2]);
  };
  const read = (f: Field, p: V): number => evaluate(f, p.x + at.cx, p.y + at.cy, p.z + at.cz), inside = (p: V): number => -read(area, p);
  for (const { tries, span } of BOXES) for (let i = 0; i < tries; i++) {
    // Evenly scattered whatever the number (steps from the plastic number).
    const [x, y, z] = [0.8191725, 0.6710436, 0.5497005].map((k, j) => span[j][0] + ((0.5 + i * k) % 1) * (span[j][1] - span[j][0])), p = vec(x, y, z);
    if (inside(p) < -0.012) continue;
    onSkin(p, 3);
    const apart = moustache(p) ? CLOSE : APART;
    if (p.y < TRIMMED && inside(p) > INSIDE && Math.abs(read(head, p)) < OFF && roots.every((q) => q.distanceTo(p) > apart)) roots.push(p);
  }
  const lips: Field = { solids: make(0).ell('head', LIPS_BARE[0], [LIPS_BARE[1][0] - OVER, LIPS_BARE[1][1] - OVER, LIPS_BARE[1][2]]).solids };
  const grow = (root: V, c: Whisker, tone: number, roll: number): Lock | null => {
    const p = root.clone(), pts: V[] = [], out: V[] = [], step = c.len / n, way = vec(0, 0, 0), hang = vec(root.x * 1.2, -1, -0.12);
    let up = vec(0, 0, -1), high = 0;
    for (let j = 0; j <= n; j++) {
      const s = j / n, loose = s > c.free;
      if (!loose) {
        up = onSkin(p, 1);
        high = (MASS + FULL * chinward(p) + ABOVE) * ss(-0.004, THIN, inside(p));
      }
      // One that would hang over the lips is cut shorter, or left out if little of it remains.
      if (read(lips, p) < 0) return c.len < SHORT ? null : grow(root, { ...c, len: c.len * 0.8 }, tone, roll);
      // Up through the mass, then rising a little on, so that each tip lies over the roots of the locks below it.
      pts.push(p.clone().addScaledVector(up, high * (0.45 + 0.55 * ss(0, 0.45, s)) + RISE * s));
      out.push(up.clone());
      const d = loose ? hang.clone() : c.dir.clone().addScaledVector(up, -c.dir.dot(up));
      way.lerp(d.normalize(), j ? 0.7 : 1).normalize();
      p.addScaledVector(way, step);
    }
    return { pts, out, wide: c.wide / Math.sqrt(share), thick: 0.0013, tip: 0.55, tone, roll, under: c.free < 0.6, root: 0.8, fray: 0.5 };
  };
  roots.forEach((root, i) => {
    if ((i * share) % 1 >= share) return;
    const lock = grow(root, comb(root, r), r.range(0.84, 1.04), r.range(-0.2, 0.2));
    if (lock) list.push(lock);
  });
  return list;
}

/** A full beard: short locks over a soft mass, moving with the jaw and the lips. head is the skin with the mouth ajar. */
export function beard(b: FigureBuilder, make: Make, look: HumanoidLook, head: Field, cell: number, fin: Finish): void {
  const area = beardField(make), roots = new THREE.Color(mix(look.skin, look.hair, 0.8)), far = cell > 2, weigh = faceWeights(look), shut = settle(look);
  // Full at the chin and shorter up the cheeks, where it thins out into the sideburns.
  const paint = (p: V, n: V, c: THREE.Color, at: V): number => {
    // Measured from the skin beneath, or the whole outside of the beard would count as its edge.
    const edge = Math.max(ss(-0.01, -0.0005, evaluate(area, at.x - n.x * 0.006, at.y - n.y * 0.006, at.z - n.z * 0.006)) * (1 - 0.8 * ss(-0.066, -0.08, p.z)), ss(0.095, 0.138, p.y) * 0.5);
    c.lerp(roots, edge * 0.4);
    return STUBBLE - edge;
  };
  const mid = make(0).ell('head', [0, 0, 0], [1, 1, 1]).solids[0], q = vec(0, 0, 0), less = (x: number, y: number, z: number): number => FULL * (1 - chinward(q.set(x - mid.cx, y - mid.cy, z - mid.cz)));
  b.sculpt({ solids: area.solids, over: far ? { field: head, offset: 0.0095, edge: 0.009 } : { field: head, offset: MASS + FULL, less, edge: 0.004, taper: THIN } }, cell * (far ? 0.006 : 0.0075), far ? fin : { ...fin, color: shade(look.hair, 0.86) }, { frame: 'head', soft: 0.03, rigid: 'head', paint, under: head, settle: shut, face: (p) => [0, 0, weigh(p)[2]] });
  if (far) return;
  const g = weave(locks(make, head, area, cell > 1.05 ? 3 : 4, cell > 1.3 ? 0.7 : cell > 1.05 ? 0.85 : 1, look.hair % 991), 2, 1), pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute, p = vec(0, 0, 0), n = vec(0, 0, 0), jaw: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    // Tips that hang below the chin go with it, not with the neck behind them.
    const w = weigh(q.set(p.x, Math.max(p.y, 0), p.z));
    shut(p, n, w);
    pos.setXYZ(i, p.x, p.y, p.z);
    nor.setXYZ(i, n.x, n.y, n.z);
    jaw.push(Math.max(w[2], 0.001));
  }
  g.setAttribute('jaw', new THREE.Float32BufferAttribute(jaw, 1));
  b.part(g, 'head', [0, 0, 0], fin);
}
