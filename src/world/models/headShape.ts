import * as THREE from 'three';
import type { FigureBuilder, Finish } from '../sculpt/figure';
import { evaluate, type Field, type Vec3 } from '../sculpt/sdf';
import { SIDES, faceWeights, settle, ss, type Make } from './faceField';
import { brows, clipped, eyes, faceSkin, mouth } from './faceSkin';
import type { HumanoidLook } from './humanoid';
import { rbox, tube, shade, mix } from './shapes';

/** Bare head: skin, eyes, brows, mouth, hair and beard. */
export function sculptHead(b: FigureBuilder, make: Make, look: HumanoidLook, cell: number, trunk: Field): void {
  const grow = { line: look.hairStyle === 'none' ? null : hairline(make), whiskers: look.beard === 'full' ? beardField(make) : null, cropped: isCropped(look) };
  const face = faceSkin(b, make, look, cell, grow, trunk);
  eyes(b, look, cell);
  mouth(b, cell);
  brows(b, face, look, cell);
  const top = hair(b, make, look, face.skin, cell);
  if (look.gear?.includes('headset')) headset(b, look);
  if (look.gear?.includes('goggles')) goggles(b, top);
}

const isCropped = (look: HumanoidLook): boolean => look.hairStyle === 'crop' || look.hairStyle === 'shaved';

/** Where hair grows: everything behind a line that runs from the forehead past the temples to the nape. */
function hairline(make: Make): Field {
  const s = make(0.014);
  s.ell('head', [0, 0.176, 0.034], [0.1, 0.09, 0.122]).ell('head', [0, 0.125, 0.075], [0.095, 0.075, 0.07]);
  for (const m of SIDES) s.ell('head', [m * 0.086, 0.106, 0.004], [0.022, 0.036, 0.024], { cut: true, k: 0.006 });
  // High on the forehead, set back at the temples, in front of the ears only as short sideburns.
  s.ell('head', [0, 0.128, -0.1], [0.052, 0.062, 0.062], { cut: true, k: 0.012 });
  for (const m of SIDES) s.ell('head', [m * 0.05, 0.142, -0.07], [0.028, 0.05, 0.05], { cut: true, k: 0.012 });
  return { solids: s.solids };
}

/** How far in from the hairline hair reaches its full thickness (m). */
const TAPER = 0.034;

/** Hair and beard. Returns the form that things worn on the head rest on. */
function hair(b: FigureBuilder, make: Make, look: HumanoidLook, head: Field, cell: number): Field {
  const h = look.hairStyle, fin: Finish = { color: look.hair, surf: h === 'curly' ? 'coil' : 'hair' };
  const line = hairline(make);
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
    return -Math.max(edge, taper * 0.42);
  };
  // What lies inside the skull or under other hair is left out.
  let under = head;
  const put = (f: Field, c = 0.0085): void => void b.sculpt(f, cell * c, fin, { rigid: 'head', frame: 'head', paint: thin, under });
  const cap = (offset: number): void => {
    const f: Field = { solids: line.solids, over: { field: head, offset, edge: 0.006, taper: TAPER } };
    put(f);
    under = f;
  };
  if (h === 'shaved') cap(0.0025);
  if (h === 'crop') cap(0.0065);
  if (h === 'short' || h === 'swept') {
    cap(0.011);
    const s = make(0.012), lift = h === 'swept' ? 0.016 : 0.004;
    for (let i = 0; i < 8; i++) {
      // Locks combed from the hairline over the crown, each a little out of step.
      const x = -0.049 + i * 0.014, side = h === 'swept' ? 0.016 : 0.007, jig = Math.sin(i * 2.4) * 0.004, ax = Math.abs(x);
      const top: Vec3 = [x * 0.95 + side, 0.232 + lift + jig - ax * ax * 9, -0.012 + jig];
      s.cone('head', [x, 0.199 + lift * 0.7 + jig - ax * ax * 7, -0.071 + ax * 0.25], top, 0.0115, 0.0165);
      s.cone('head', top, [x * 0.8 + side * 0.6, 0.203 - ax * 0.2, 0.078], 0.0165, 0.013);
    }
    put({ solids: s.solids });
  }
  if (h === 'bun') {
    cap(0.009);
    const s = make(0.01).ell('head', [0, 0.196, 0.118], [0.037, 0.034, 0.034]).cone('head', [0, 0.196, 0.085], [0, 0.196, 0.11], 0.02, 0.024);
    put({ solids: s.solids });
    b.part(new THREE.TorusGeometry(0.024, 0.006, 8, 20), 'head', [0, 0.196, 0.094], { color: shade(look.trim, 0.6), surf: 'fabric' });
  }
  if (h === 'curly') {
    cap(0.014);
    const s = make(0.02);
    for (let i = 0; i < 40; i++) {
      // Coily hair stands off the skull in one soft, uneven mass.
      const y = 1 - (i + 0.5) / 29, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)), big = 0.026 + 0.005 * Math.sin(i * 5.1);
      const p: Vec3 = [Math.cos(a) * r * 0.076, 0.152 + y * 0.091, 0.02 + Math.sin(a) * r * 0.093];
      if ((p[2] < -0.04 && p[1] < 0.198) || (p[1] < 0.142 && p[2] < 0.03) || p[1] < 0.088) continue;
      s.ell('head', p, [big, big, big]);
    }
    put({ solids: s.solids });
  }
  if (look.beard === 'full') {
    const beard = beardField(make), roots = new THREE.Color(mix(look.skin, look.hair, 0.8));
    // Full at the chin and shorter up the cheeks, where it thins out into the sideburns.
    const paint = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3): number => {
      // Measured from the skin beneath, or the whole outside of the beard would count as its edge.
      const edge = Math.max(ss(-0.0065, -0.0005, evaluate(beard, at.x - n.x * 0.01, at.y - n.y * 0.01, at.z - n.z * 0.01)) * (1 - 0.8 * ss(-0.066, -0.08, p.z)), ss(0.095, 0.138, p.y) * 0.5);
      c.lerp(roots, edge * 0.4);
      return -edge;
    };
    const weigh = faceWeights(look);
    b.sculpt({ solids: beard.solids, over: { field: head, offset: 0.0095, edge: 0.009 } }, cell * 0.006, fin, { frame: 'head', soft: 0.03, rigid: 'head', paint, under: head, settle: settle(look), face: (p) => [0, 0, weigh(p)[2]] });
  }
  return under;
}

/** Where a full beard grows: chin and jaw, moustache, and up in front of the ears to meet the hair. */
function beardField(make: Make): Field {
  const s = make(0.01);
  s.ell('head', [0, 0.026, -0.045], [0.07, 0.04, 0.062]);
  for (const m of SIDES) s.cone('head', [m * 0.068, 0.088, -0.012], [m * 0.056, 0.03, -0.03], 0.0125, 0.025).cone('head', [m * 0.0665, 0.134, -0.017], [m * 0.068, 0.088, -0.012], 0.0115, 0.0125);
  s.cone('head', [-0.03, 0.05, -0.088], [0, 0.0655, -0.1], 0.0075, 0.0085).cone('head', [0, 0.0655, -0.1], [0.03, 0.05, -0.088], 0.0085, 0.0075);
  s.ell('head', [0, 0.0495, -0.105], [0.0225, 0.0085, 0.03], { cut: true, k: 0.004 });
  return { solids: s.solids };
}

function headset(b: FigureBuilder, look: HumanoidLook): void {
  const dark: Finish = { color: 0x16181c, surf: 'paint', rough: 0.5 };
  for (const m of SIDES) {
    b.part(tube(0.03, 0.033, 0.024, 24), 'head', [m * 0.092, 0.112, 0.012], dark, [0, 0, (m * -Math.PI) / 2]);
    b.part(tube(0.02, 0.022, 0.008, 20), 'head', [m * 0.106, 0.112, 0.012], { color: look.trim, surf: 'paint', glow: 0.8 }, [0, 0, (m * -Math.PI) / 2]);
  }
  b.part(new THREE.TorusGeometry(0.128, 0.0075, 8, 28, Math.PI).scale(0.76, 1.1, 1), 'head', [0, 0.112, 0.014], dark);
  b.part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, 0.098, 0), new THREE.Vector3(0.082, 0.062, -0.055), new THREE.Vector3(0.034, 0.045, -0.106)]), 12, 0.0034, 6), 'head', [0, 0, 0], dark);
  b.part(new THREE.SphereGeometry(0.0085, 10, 8), 'head', [0.031, 0.045, -0.107], dark);
}

function goggles(b: FigureBuilder, head: Field): void {
  const dark: Finish = { color: 0x1d1a18, surf: 'leather', rough: 0.7 };
  // Strap round the head over the hair: high at the brow, low at the nape.
  b.fit(head, 'head', (u, v) => {
    const a = u * Math.PI;
    return { o: [Math.sin(a) * 0.2, 0.163 + Math.cos(a) * 0.034 + v * 0.0095, 0.012 - Math.cos(a) * 0.2], d: [-Math.sin(a), 0, Math.cos(a)] };
  }, { nu: 40, nv: 1, height: 0.0055, loop: true, bevel: 0.002 }, dark);
  for (const m of SIDES) {
    b.part(tube(0.024, 0.028, 0.026, 22), 'head', [m * 0.033, 0.202, -0.088], { color: 0x4a4138, surf: 'metal' }, [-Math.PI / 2 + 0.55, 0, 0]);
    b.part(new THREE.SphereGeometry(0.0215, 18, 8, 0, Math.PI * 2, 0, 1).scale(1, 0.6, 1), 'head', [m * 0.033, 0.202, -0.09], { color: 0x3a6a78, surf: 'skin', rough: 0.05, metal: 0.6 }, [-Math.PI / 2 + 0.55, 0, 0]);
  }
  b.part(rbox(0.02, 0.008, 0.012, 0.003), 'head', [0, 0.2, -0.094], dark);
}
