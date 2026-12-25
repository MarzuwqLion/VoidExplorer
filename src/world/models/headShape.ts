import * as THREE from 'three';
import type { FaceWeights, FigureBuilder, Finish } from '../sculpt/figure';
import { Sculptor, evaluate, type Field, type Vec3 } from '../sculpt/sdf';
import type { HumanoidLook } from './humanoid';
import { EYEBALL, GUMS } from './figureMaterial';
import { rbox, tube, shade, mix } from './shapes';

/** Eye centre relative to the head joint; the eyelids turn about it. */
export const EYE: Vec3 = [0.0322, 0.1155, -0.0722];
/** Jaw hinge relative to the head joint. */
export const JAW_HINGE: Vec3 = [0, 0.085, 0.005];
/** Middle of the lips relative to the head joint. */
export const MOUTH: Vec3 = [0, 0.0493, -0.092];
const EYE_R = 0.0148;
const SIDES = [-1, 1] as const;
const ss = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const GUM = new THREE.Color(0x2c0e0d);
type Make = (k?: number) => Sculptor;

/** The bare head and neck as one blended form. */
function headField(make: Make, look: HumanoidLook): Field {
  const f = { jaw: 1, chin: 1, nose: 1, cheek: 1, soft: 0, ...look.face };
  const jw = f.jaw * (0.94 + (look.build - 1) * 0.35);
  const s = make(0.03);
  s.ell('head', [0, 0.143, 0.016], [0.0765, 0.088, 0.097]);
  s.ell('head', [0, 0.112, -0.03], [0.061, 0.082, 0.06]);
  s.ell('head', [0, 0.072, -0.03], [0.049 * jw, 0.05, 0.055], { k: 0.025 });
  for (const m of SIDES) {
    // Jaw line from the ear to the chin, cheekbone and brow ridge.
    s.cone('head', [m * 0.05 * jw, 0.064, -0.004], [m * 0.0175 * jw, 0.017, -0.068], 0.018, 0.0145, { k: 0.028 });
    s.ell('head', [m * 0.043, 0.0925, -0.06], [0.02, 0.0125 * f.cheek, 0.017], { k: 0.022 });
  }
  s.ell('head', [0, 0.0155, -0.0755], [0.0185 * jw, 0.0145 * f.chin, 0.014], { k: 0.02 });
    // Fill under the cheekbone; softer faces are fuller here and flatter over the brow.
  for (const m of SIDES) s.ell('head', [m * 0.038 * jw, 0.058, -0.052], [0.021, 0.026, 0.021], { k: 0.03 });
  s.cone('head', [-0.036, 0.1375, -0.079 + f.soft * 0.004], [0.036, 0.1375, -0.079 + f.soft * 0.004], 0.0095, 0.0095, { k: 0.02 });
  s.ell('head', [0, 0.0505, -0.0805], [0.026, 0.017, 0.0135], { k: 0.016 });
  for (const m of SIDES) s.ell('head', [m * EYE[0], EYE[1] + 0.0015, -0.0965], [0.0194, 0.0112, 0.0165], { k: 0.009, cut: true });
  s.cone('head', [0, 0.13, -0.0875], [0, 0.0885, -0.1105 - 0.004 * (f.nose - 1)], 0.0072, 0.0098 * f.nose, { k: 0.012 });
  for (const m of SIDES) {
    s.ell('head', [m * 0.0112 * f.nose, 0.0845, -0.0985], [0.0072, 0.0066, 0.0095], { k: 0.007 });
    // Ear: a tilted disc with a hollow.
    s.ell('head', [m * 0.0785, 0.108, 0.012], [0.0065, 0.0285, 0.0175], { k: 0.005, rot: [0.18, m * 0.35, 0] });
    s.ell('head', [m * 0.0855, 0.11, 0.009], [0.0045, 0.0165, 0.0095], { k: 0.005, cut: true, rot: [0.18, m * 0.35, 0] });
  }
  s.ell('head', [0, 0.0493, -0.1015], [0.0142, 0.0062, 0.03], { k: 0.003, cut: true });
  s.cone('neck', [0, -0.05, 0.02], [0, 0.105, 0.01], (0.056 - f.soft * 0.009) * (0.6 + 0.4 * look.build), (0.05 - f.soft * 0.008) * (0.7 + 0.3 * look.build), { k: 0.03 });
  s.cone('chest', [-0.07, 0.262, 0.01], [0.07, 0.262, 0.01], 0.045, 0.045, { k: 0.04 });
  return { solids: s.solids };
}

/** How the skin follows brow and jaw. Beside the mouth the pull fades in over a taller band, so the corners stretch instead of tearing. */
const jawPull = (p: THREE.Vector3): FaceWeights => [0, ss(0.128, 0.142, p.y) * ss(-0.05, -0.085, p.z) * 0.8, ss(0.054 + 0.012 * ss(0.012, 0.026, Math.abs(p.x)), 0.045 - 0.012 * ss(0.012, 0.026, Math.abs(p.x)), p.y) * ss(0.01, -0.03, p.z) * ss(-0.03, 0, p.y)];

/** Bare head: skin, eyes, lids, brows, mouth, hair and beard. */
export function sculptHead(b: FigureBuilder, make: Make, look: HumanoidLook, cell: number): void {
  const head = headField(make, look);
  const skin: Finish = { color: look.skin, surf: 'skin' };
  const warm = new THREE.Color(mix(look.skin, 0xb0453a, 0.35)), dark = new THREE.Color(shade(look.skin, 0.72)), stubble = new THREE.Color(mix(look.skin, look.hair, 0.42));
  const line = look.hairStyle === 'none' ? null : hairline(make), roots = new THREE.Color(mix(look.skin, look.hair, 0.8));
  const whiskers = look.beard === 'full' ? beardField(make) : null;
  // Coarser than this the mouth no longer closes behind the lips.
  b.sculpt(head, (cell > 2 ? cell : Math.min(cell, 1.15)) * 0.0078, skin, {
    frame: 'head',
    soft: 0.03,
    face: jawPull,
    paint: (p, _n, c, at) => {
      const ax = Math.abs(p.x);
      // Blood in the cheeks, nose and ears; shade in the sockets and under the jaw.
      c.lerp(warm, 0.26 * Math.max(ss(0.03, 0.012, Math.hypot(ax - 0.042, p.y - 0.085)), ss(0.02, 0.006, Math.hypot(ax, p.y - 0.09)) * 0.8, ss(0.07, 0.082, ax) * 0.8));
      c.lerp(dark, 0.4 * ss(0.02, 0.012, Math.hypot(ax - EYE[0], (p.y - EYE[1]) * 1.3)) * ss(-0.04, -0.06, p.z));
      c.lerp(dark, 0.5 * ss(0.012, -0.02, p.y));
      // Inside the mouth.
      if (ax < 0.023 && Math.abs(p.y - MOUTH[1]) < 0.0105) c.lerp(GUM, ss(-0.0925, -0.0885, p.z - ax * ax * 16));
      if (look.beard === 'stubble') c.lerp(stubble, ss(0.082, 0.06, p.y) * ss(0.02, -0.02, p.z) * ss(-0.02, 0.0, p.y) * 0.9);
      // Roots showing between the strands.
      if (line) c.lerp(roots, 0.92 * ss(0.01, -0.002, evaluate(line, at.x, at.y, at.z)));
      if (whiskers) c.lerp(roots, 0.92 * ss(0.007, -0.004, evaluate(whiskers, at.x, at.y, at.z)));
    },
  });
  mouth(b, make, look, cell);
  for (const m of SIDES) eye(b, look, m);
  const tilt = look.brow ?? 0.1, thick = (look.face?.brow ?? 1) * 0.8;
  for (const m of SIDES)
    b.fit(head, 'head', (u, v) => {
      // From the nose outward: rises to a soft arch, then thins and drops toward the temple.
      const t = (u + 1) / 2, y = 0.1385 + tilt * 0.012 * (1 - t) + Math.sin(t * 2.3) * 0.0062 - t * t * 0.0035, w = (0.0046 - 0.0042 * t * t) * thick * (1 - 0.35 * Math.max(0, 0.15 - t) / 0.15);
      // Turned to follow the brow round toward the temple.
      const a = t * 0.6;
      return { o: [m * (0.0135 + t * 0.0425 + Math.sin(a) * 0.125), y + v * w, -0.075 - Math.cos(a) * 0.125], d: [-m * Math.sin(a), 0, Math.cos(a)] };
    }, { nu: 14, nv: 2, height: 0.0016, bevel: 0.0014, relief: (_u, v) => 0.0012 * (1 - v * v) }, { color: shade(look.hair, 0.9), surf: 'hair', rough: 0.8 }, { face: [0, 1, 0], reach: 0.2 });
  hair(b, make, look, head, cell);
  if (look.gear?.includes('headset')) headset(b, look);
  if (look.gear?.includes('goggles')) goggles(b, head);
}

function mouth(b: FigureBuilder, make: Make, look: HumanoidLook, cell: number): void {
  const soft = look.face?.soft ?? 0, full = 1 + soft * 0.3, lip: Finish = { color: mix(shade(look.skin, 0.8), 0x8e3f38, 0.14 + 0.24 * new THREE.Color(look.skin).r ** 0.5 + soft * 0.08), surf: 'skin', rough: 0.5 };
  const up = make(0.004), low = make(0.004);
  up.ell('head', [0, 0.0535, -0.095], [0.0075, 0.0036, 0.0048]);
  for (const m of SIDES) {
    up.cone('head', [m * 0.006, 0.0545, -0.0947], [m * 0.0268, 0.0506, -0.0835], 0.004 * full, 0.0022);
    low.cone('head', [m * 0.004, 0.0452, -0.094], [m * 0.0252, 0.049, -0.0838], 0.0056 * full, 0.0022);
  }
  // Both lips follow the jaw halfway at the corners, where they join.
  const corner = (p: THREE.Vector3): number => ss(0.011, 0.0245, Math.abs(p.x)) * 0.5;
  b.sculpt({ solids: up.solids }, cell * 0.0036, lip, { frame: 'head', rigid: 'head', face: (p) => [0, 0, corner(p)] });
  b.sculpt({ solids: low.solids }, cell * 0.0036, lip, { frame: 'head', rigid: 'head', face: (p) => [0, 0, 1 - corner(p)] });
  // Too far off to look into, a closed mouth is enough.
  if (cell > 2) return;
  const tooth: Finish = { color: 0xddd5c6, surf: 'skin', rough: 0.22 };
  b.part(teeth(0.0565, 0.0478), 'head', [0, 0, 0], tooth, [0, 0, 0], [GUMS, 0, 0]);
  b.part(teeth(0.0405, 0.0462), 'head', [0, 0, 0.0014], tooth, [0, 0, 0], [GUMS, 0, 1]);
  b.part(new THREE.SphereGeometry(1, 10, 5).scale(0.0125, 0.0046, 0.0135), 'head', [0, 0.0452, -0.0765], { color: 0x9a4644, surf: 'skin', rough: 0.35 }, [0.12, 0, 0], [GUMS, 0, 0.85]);
}

/** One row of teeth round the front of the jaw, from the gum to the biting edge (heights in m). */
function teeth(gum: number, edge: number): THREE.BufferGeometry {
  const count = 10, per = 3, n = count * per, pos: number[] = [], idx: number[] = [], up = Math.sign(edge - gum);
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2.1, q = Math.abs(Math.sin((i / per) * Math.PI)) ** 0.45, r = 0.0185 - 0.0011 * (1 - q), x = Math.sin(a), z = -Math.cos(a);
    // Down the front, over the edge, and a little way back.
    for (const [y, k] of [[gum, r], [edge - up * 0.0012, r + 0.0003], [edge - up * 0.0009 * (1 - q), r - 0.0006], [edge - up * 0.001, r - 0.0028]]) pos.push(x * k * 1.02, y, -0.0705 + z * k);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const p = i * 4 + k, t = p + 4;
    if (up < 0) idx.push(p, p + 1, t, t, p + 1, t + 1);
    else idx.push(p, t, p + 1, t, t + 1, p + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Eyeball with crisp iris and pupil rings, a moving upper lid with a lash line, and a lower lid. */
function eye(b: FigureBuilder, look: HumanoidLook, m: number): void {
  const at: Vec3 = [m * EYE[0], EYE[1], EYE[2]];
  const iris = new THREE.Color(look.eye ?? 0x3a2414);
  const rings: [number, THREE.Color][] = [
    [0, new THREE.Color(0x050505)], [0.2, new THREE.Color(0x050505)], [0.2, iris.clone().multiplyScalar(1.7)], [0.42, iris.clone()], [0.5, iris.clone().multiplyScalar(0.35)],
    [0.53, new THREE.Color(0xb9b0a6)], [0.9, new THREE.Color(0xb2a69a)], [1.5, new THREE.Color(0xa07a70)],
  ];
  const seg = 18, pos: number[] = [], col: number[] = [], idx: number[] = [];
  rings.forEach(([a, c], r) => {
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      // The cornea bulges a little so it catches a highlight.
      const R = EYE_R * (1 + 0.05 * Math.max(0, 1 - a / 0.55));
      pos.push(Math.sin(a) * Math.cos(t) * R, Math.sin(a) * Math.sin(t) * R, -Math.cos(a) * R);
      col.push(c.r, c.g, c.b);
    }
    if (r) for (let i = 0; i < seg; i++) {
      const p = (r - 1) * seg, q = r * seg, j = (i + 1) % seg;
      idx.push(p + i, q + j, q + i, p + i, p + j, q + j);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v) => v / EYE_R), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  b.part(g, 'head', at, { color: 0xffffff, surf: 'skin', rough: 0.09 }, [-0.02, -m * 0.03, 0], [EYEBALL, 0, 0]);
  const lid = (theta: number, rot: number, lash: number, w: FaceWeights | undefined): void => {
    const d = new THREE.SphereGeometry(EYE_R * 1.13, 18, 8, 0, Math.PI * 2, 0, theta);
    const n = d.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const edge = Math.floor(i / 19) === 8 ? lash : 1;
      c.fill(edge, i * 3, i * 3 + 3);
    }
    d.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (!w) {
      // The lower lid is skin stretched from the cheek, so it takes the light the cheek does, not that of a ball's underside.
      const out = new THREE.Vector3(0, 0.35, -1).applyAxisAngle(new THREE.Vector3(1, 0, 0), -rot), nor = d.attributes.normal, v = new THREE.Vector3();
      for (let i = 0; i < n; i++) nor.setXYZ(i, ...v.fromBufferAttribute(nor, i).lerp(out, 0.7).normalize().toArray());
    }
    b.part(d, 'head', at, { color: shade(look.skin, 0.94), surf: 'skin' }, [rot, 0, m * -0.06], w);
  };
  lid(1.5, 0.255, 0.1, [1, 0, 0]);
  lid(1.42, Math.PI - 0.185, 0.7, undefined);
}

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

function hair(b: FigureBuilder, make: Make, look: HumanoidLook, head: Field, cell: number): void {
  const fin: Finish = { color: look.hair, surf: 'hair' };
  const h = look.hairStyle;
  const line = hairline(make);
  // Near its edge hair thins into single strands. Hair piled higher than the skull counts as if it lay on it.
  // Cropped styles also taper: low on the sides and nape the hair is shorter, and scalp shows through.
  const cropped = h === 'crop' || h === 'shaved', scalp = new THREE.Color(mix(look.skin, look.hair, 0.42));
  const thin = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3): number => {
    const taper = cropped ? ss(0.168, 0.085, p.y) * ss(-0.05, -0.02, p.z) : 0;
    const edge = ss(-0.008, 0.0005, evaluate(line, at.x, at.y - Math.max(0, p.y - 0.2), at.z));
    c.lerp(scalp, Math.max(taper * 0.72, edge * 0.35));
    return -Math.max(edge, taper * 0.42);
  };
  const put = (f: Field, c = 0.0085): void => void b.sculpt(f, cell * c, fin, { rigid: 'head', frame: 'head', paint: thin });
  const cap = (offset: number): void => put({ solids: line.solids, over: { field: head, offset, edge: Math.max(0.007, offset * 1.5) } });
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
    cap(0.016);
    const s = make(0.009);
    for (let i = 0; i < 64; i++) {
      // Even spread of tight curls over the top and back of the skull.
      const y = 1 - (i + 0.5) / 46, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y));
      const p: Vec3 = [Math.cos(a) * r * 0.087, 0.147 + y * 0.099, 0.022 + Math.sin(a) * r * 0.108];
      if ((p[2] < -0.045 && p[1] < 0.186) || (p[1] < 0.13 && p[2] < 0.03) || p[1] < 0.07) continue;
      s.ell('head', p, [0.0195, 0.0195, 0.0195]);
    }
    put({ solids: s.solids });
  }
  if (look.beard === 'full') {
    const beard = beardField(make), roots = new THREE.Color(mix(look.skin, look.hair, 0.8));
    // Full at the chin and shorter up the cheeks, where it thins out into the sideburns.
    const paint = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, at: THREE.Vector3): number => {
      // Measured from the skin beneath, or the whole outside of the beard would count as its edge.
      const edge = Math.max(ss(-0.0065, -0.0005, evaluate(beard, at.x - n.x * 0.01, at.y - n.y * 0.01, at.z - n.z * 0.01)) * (1 - 0.75 * ss(-0.075, -0.088, p.z)), ss(0.095, 0.138, p.y) * 0.5);
      c.lerp(roots, edge * 0.4);
      return -edge;
    };
    b.sculpt({ solids: beard.solids, over: { field: head, offset: 0.0095, edge: 0.009 } }, cell * 0.006, fin, { frame: 'head', soft: 0.03, rigid: 'head', paint, face: (p) => [0, 0, jawPull(p)[2]] });
  }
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
  }, { nu: 30, nv: 1, height: 0.0165, loop: true, bevel: 0.002 }, dark);
  for (const m of SIDES) {
    b.part(tube(0.024, 0.028, 0.026, 22), 'head', [m * 0.033, 0.202, -0.088], { color: 0x4a4138, surf: 'metal' }, [-Math.PI / 2 + 0.55, 0, 0]);
    b.part(new THREE.SphereGeometry(0.0215, 18, 8, 0, Math.PI * 2, 0, 1).scale(1, 0.6, 1), 'head', [m * 0.033, 0.202, -0.09], { color: 0x3a6a78, surf: 'skin', rough: 0.05, metal: 0.6 }, [-Math.PI / 2 + 0.55, 0, 0]);
  }
  b.part(rbox(0.02, 0.008, 0.012, 0.003), 'head', [0, 0.2, -0.094], dark);
}
