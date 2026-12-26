import * as THREE from 'three';
import type { FigureBuilder, Finish } from '../sculpt/figure';
import { evaluate, type Field } from '../sculpt/sdf';
import { SIDES, features, ss, type Make } from './faceField';
import { brows, clipped, eyes, faceSkin, mouth } from './faceSkin';
import { STUBBLE } from './figureMaterial';
import { hairLocks, hairMass, hairRest } from './hairLocks';
import { goggles, headset } from './headGear';
import type { HumanoidLook } from './humanoid';
import { shade, mix } from './shapes';
import { beard, beardField } from './whiskers';

/** Bare head: skin, eyes, brows, mouth, hair and beard. */
export function sculptHead(b: FigureBuilder, make: Make, look: HumanoidLook, cell: number, trunk: Field): void {
  const grow = { line: look.hairStyle === 'none' ? null : hairline(make, look), whiskers: look.beard === 'full' ? beardField(make) : null, cropped: isCropped(look) };
  const face = faceSkin(b, make, look, cell, grow, trunk);
  eyes(b, look, cell);
  mouth(b, face, look, cell);
  brows(b, face, look, cell);
  const top = hair(b, make, look, face.skin, cell);
  if (look.gear?.includes('headset')) headset(b, look, cell);
  if (look.gear?.includes('goggles')) goggles(b, top, cell);
}

const isCropped = (look: HumanoidLook): boolean => look.hairStyle === 'crop' || look.hairStyle === 'shaved';

/** Where hair grows: everything behind a line that runs from the forehead past the temples to the nape. */
function hairline(make: Make, look: HumanoidLook): Field {
  const s = make(0.014), back = features(look).temples;
  s.ell('head', [0, 0.176, 0.034], [0.1, 0.09, 0.122]).ell('head', [0, 0.125, 0.075], [0.095, 0.075, 0.07]);
  for (const m of SIDES) s.ell('head', [m * 0.086, 0.106, 0.004], [0.022, 0.036, 0.024], { cut: true, k: 0.006 });
  // High on the forehead, set back at the temples, in front of the ears only as short sideburns.
  s.ell('head', [0, 0.128, -0.1], [0.052, 0.062, 0.062], { cut: true, k: 0.012 });
  for (const m of SIDES) s.ell('head', [m * (0.044 + back * 0.006), 0.128 + back * 0.014, -0.07], [0.028, 0.05, 0.034 + back * 0.016], { cut: true, k: 0.012 });
  return { solids: s.solids };
}

/** Length of shaved hair (m). */
const SHAVED = 0.0025;
/** How far in from the hairline hair reaches its full thickness (m). */
const TAPER = 0.034;

/** Hair and beard. Returns the form that things worn on the head rest on. */
function hair(b: FigureBuilder, make: Make, look: HumanoidLook, head: Field, cell: number): Field {
  const h = look.hairStyle, fin: Finish = { color: look.hair, surf: h === 'curly' ? 'coil' : 'hair' };
  const line = hairline(make, look);
  // Near its edge hair thins into single strands. Hair that stands off the skull counts as if it lay on it.
  const mid = head.solids[0], on = (p: THREE.Vector3): number => {
    const x = p.x - mid.cx, y = p.y - mid.cy, z = p.z - mid.cz, k = Math.max(0, evaluate(head, p.x, p.y, p.z) - 0.004) / Math.hypot(x, y, z);
    return evaluate(line, p.x - x * k, p.y - y * k, p.z - z * k);
  };
  // Cropped styles also taper: low on the sides and nape the hair is shorter, and scalp shows through.
  const cropped = isCropped(look), scalp = new THREE.Color(mix(look.skin, look.hair, 0.5));
  const thin = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3): number => {
    const taper = cropped ? clipped(p) : 0;
    const edge = ss(-0.008, 0.0005, on(at));
    c.lerp(scalp, Math.max(taper * 0.3, edge * 0.2));
    return cropped ? STUBBLE - Math.max(edge, taper * 0.6) : -edge;
  };
  // What lies inside the skull or under other hair is left out.
  let under = head;
  const put = (f: Field, c: number): void => void b.sculpt(f, cell * c, fin, { rigid: 'head', frame: 'head', paint: thin, under });
  if (h === 'shaved') {
    put({ solids: line.solids, over: { field: head, offset: SHAVED, edge: 0.006, taper: TAPER } }, 0.0085);
    under = { solids: line.solids, over: { field: head, offset: SHAVED, edge: 0.006, taper: TAPER } };
  } else if (h !== 'none') {
    const { offset, less } = hairMass(h, make, line);
    // Locks cover most of the mass, unless it is cropped.
    put({ solids: line.solids, over: { field: head, offset, less, edge: 0.006, taper: 0.012 } }, cropped ? 0.0085 : 0.0102);
    b.part(hairLocks(h, make, line, cell, look.hair % 997), 'head', [0, 0, 0], fin);
    under = hairRest(h, make, line);
  }
  if (h === 'bun') b.part(new THREE.TorusGeometry(0.026, 0.005, 8, 20), 'head', [0, 0.197, 0.098], { color: shade(look.trim, 0.6), surf: 'fabric' }, [-0.32, 0, 0]);
  if (look.beard === 'full') beard(b, make, look, head, cell, fin);
  return under;
}
