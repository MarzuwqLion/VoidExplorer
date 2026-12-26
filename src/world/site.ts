import * as THREE from 'three';
import { SITE, type SignPost, type SiteDress, type Strung, type Walkway } from '../data/camp';
import type { XZ } from '../data/layouts';
import { active } from '../core/quality';
import { Rng, hash2, valueNoise } from '../core/rng';
import type { Prim } from './level';
import type { Finish } from './meshBuilder';
import { boards } from './models/camp';
import { Kit } from './models/kit';
import { kitMaterial } from './models/registry';
import { shade } from './models/shapes';

type Ground = (x: number, z: number) => number;
type V3 = [number, number, number];
const RUBBER: Finish = { color: 0x1d1f22, surf: 'leather', rough: 0.8 };
const WIRE: Finish = { color: 0x23272a, surf: 'leather', rough: 0.7 };
const BULB: Finish = { color: 0xffcf8a, surf: 'skin', rough: 0.2, glow: 3.4 };
const WOOD: Finish = { color: 0x8a6a48, surf: 'wood' };
const STEEL: Finish = { color: 0x8a9298, surf: 'metal' };

/** Where each board of a walkway lies: its middle and the way it runs. */
export function walkBoards(w: Walkway): (XZ & { yaw: number })[] {
  const [, , d] = SITE.board, len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z), n = Math.max(1, Math.round(len / (d + SITE.gap))), yaw = Math.atan2(w.b.x - w.a.x, w.b.z - w.a.z), r = new Rng(Math.round(w.b.x * 7 + w.b.z * 3));
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, off = r.range(-SITE.stray, SITE.stray);
    return { x: w.a.x + (w.b.x - w.a.x) * t + Math.cos(yaw) * off, z: w.a.z + (w.b.z - w.a.z) * t - Math.sin(yaw) * off, yaw: yaw + r.range(-SITE.crooked, SITE.crooked) };
  });
}

/** A board on a signpost: middle, unit vector toward its place, size. */
export interface SignBoard {
  text: string;
  at: V3;
  dir: XZ;
  w: number;
  h: number;
  t: number;
}
export function signBoards(p: SignPost, ground: Ground): SignBoard[] {
  const B = SITE.sign, y = ground(p.x, p.z);
  return p.boards.map((b, i) => {
    const l = Math.hypot(b.to.x - p.x, b.to.z - p.z), dir = { x: (b.to.x - p.x) / l, z: (b.to.z - p.z) / l };
    return { text: b.text, at: [p.x + dir.x * B.out, y + B.top - i * B.step, p.z + dir.z * B.out], dir, w: B.size[0], h: B.size[1], t: B.size[2] };
  });
}

/** A cable's line over the ground, with the slack it was laid with. */
export function lay(pts: readonly XZ[], ground: Ground): V3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal'), n = Math.max(2, Math.ceil(c.getLength() / (active.q.id === 'low' ? SITE.cable.step * 2 : SITE.cable.step))), t = new THREE.Vector3();
  return c.getSpacedPoints(n).map((p, i) => {
    c.getTangentAt(i / n, t);
    const slack = (valueNoise((i / n) * (c.getLength() / SITE.cable.wave) + p.x * 0.01, pts[0].x, 5) - 0.5) * 2 * SITE.cable.slack * Math.sin((i / n) * Math.PI) ** 0.35, x = p.x - t.z * slack, z = p.z + t.x * slack;
    return [x, ground(x, z) + SITE.cable.r * 0.7, z];
  });
}

function strung(k: Kit, l: Strung, ground: Ground): void {
  const a = new THREE.Vector3(l.a[0], ground(l.a[0], l.a[2]) + l.a[1], l.a[2]), b = new THREE.Vector3(l.b[0], ground(l.b[0], l.b[2]) + l.b[1], l.b[2]), low = active.q.id === 'low';
  const at = (t: number): THREE.Vector3 => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - l.sag * 4 * t * (1 - t)), n = low ? 8 : 16, yaw = Math.atan2(a.z - b.z, b.x - a.x), F = SITE.flag, [fw, fl] = F.size;
  k.tube(Array.from({ length: n + 1 }, (_, i) => at(i / n)), Array.from({ length: n + 1 }, () => SITE.wire), low ? 3 : 4, WIRE);
  for (let i = 0; i < l.n; i++) {
    const p = at((i + 0.7) / (l.n + 0.4));
    if (l.kind === 'lamp') {
      k.at(new THREE.CylinderGeometry(0.018, 0.026, 0.06, low ? 4 : 6), WIRE, p.x, p.y - 0.035, p.z).at(low ? new THREE.OctahedronGeometry(SITE.bulb) : new THREE.IcosahedronGeometry(SITE.bulb, 1), BULB, p.x, p.y - 0.06 - SITE.bulb * 0.8, p.z);
      continue;
    }
    // A pennant: two triangles back to back, so both sides are lit as they should be.
    const g = new THREE.BufferGeometry(), v = [-fw / 2, 0, 0, fw / 2, 0, 0, 0, -fl, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v], 3));
    g.setIndex([0, 2, 1, 3, 4, 5]);
    g.computeVertexNormals();
    k.at(g, { color: F.colors[i % F.colors.length], surf: 'fabric', glow: 0.12 }, p.x, p.y, p.z, (hash2(i, Math.round(l.a[0]), 9) - 0.3) * F.flutter * 2, yaw, 0);
  }
}

/** A weathered post with planks cut to points. */
function post(k: Kit, p: SignPost, ground: Ground): void {
  const y = ground(p.x, p.z), top = SITE.sign.top + 0.32;
  k.box(WOOD, p.x, y + top / 2 - 0.1, p.z, 0.13, top + 0.2, 0.13, 0.02).box({ ...STEEL, color: 0x2a8580 }, p.x, y + top + 0.01, p.z, 0.17, 0.05, 0.17, 0.015);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + 0.3;
    k.at(new THREE.DodecahedronGeometry(0.13, 0).scale(1, 0.7, 1), { color: 0x7a7468, surf: 'rock' }, p.x + Math.cos(a) * 0.2, y + 0.03, p.z + Math.sin(a) * 0.2, a, a * 2, 0);
  }
  signBoards(p, ground).forEach((b, i) => {
    const s = new THREE.Shape(), w = b.w / 2, h = b.h / 2;
    for (const [x, v] of [[-w, -h], [w - h, -h], [w, 0], [w - h, h], [-w, h], [-w + h * 0.5, 0]]) s.lineTo(x, v);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(s.getPoints().slice(1)), { depth: b.t, bevelEnabled: false }).translate(0, 0, -b.t / 2);
    // The plank's length lies along dir.
    k.at(g, { color: shade(SITE.sign.colors[i % SITE.sign.colors.length], 1), surf: 'paint' }, b.at[0], b.at[1], b.at[2], 0, Math.atan2(-b.dir.z, b.dir.x), 0);
    for (const s2 of [-1, 1]) k.box(STEEL, p.x + b.dir.x * 0.02 - b.dir.z * s2 * (b.t / 2 + 0.07), b.at[1], p.z + b.dir.z * 0.02 + b.dir.x * s2 * (b.t / 2 + 0.07), 0.035, 0.035, 0.035, 0.008);
  });
}

/** Cables, boards underfoot, strung lamps and pennants, and signposts. Two meshes: what is too thin or too flat to cast a shadow, and the rest. */
export function buildSite(d: SiteDress | undefined, ground: Ground): THREE.Object3D {
  const out = new THREE.Group();
  if (!d) return out;
  const flat = new Kit(), tall = new Kit(), [w, h, len] = SITE.board;
  for (const c of d.cables) {
    const line = lay(c, ground);
    flat.pipe(RUBBER, line, SITE.cable.r, { smooth: false, sides: active.q.id === 'low' ? 5 : 6 });
  }
  for (const l of d.strung) strung(flat, l, ground);
  for (const b of d.walks.flatMap(walkBoards)) {
    // Each board leans the way the ground does under it.
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw), y = (u: number, v: number): number => ground(b.x + c * u + s * v, b.z - s * u + c * v), e = len / 2, f = w / 2;
    const pitch = Math.atan2(y(0, -e) - y(0, e), len), roll = Math.atan2(y(f, 0) - y(-f, 0), w), mid = Math.max(y(0, 0), (y(0, e) + y(0, -e)) / 2);
    flat.within(new THREE.Matrix4().compose(new THREE.Vector3(b.x, mid + SITE.proud - h, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, b.yaw, roll, 'YXZ')), new THREE.Vector3(1, 1, 1)), () => boards(flat, { w, h, d: len, color: SITE.wood }));
  }
  for (const p of d.posts) post(tall, p, ground);
  const mat = kitMaterial();
  for (const [k, shadow] of [[flat, false], [tall, true]] as const) {
    if (!k.vertices) continue;
    const m = new THREE.Mesh(k.build(), mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    out.add(m);
  }
  out.name = 'site';
  return out;
}

/** Ground that cables, boards and posts cover, where nothing should grow. Not part of the level: nobody bumps into these. */
export function siteFootprints(d: SiteDress | undefined): Prim[] {
  if (!d) return [];
  const flat = { kind: 'box', h: 0.1, color: 0, solid: false, noNav: true, draw: false } as const, [w, , len] = SITE.board;
  return [
    ...d.walks.flatMap(walkBoards).map((b): Prim => ({ ...flat, x: b.x, z: b.z, w, d: len, rotY: b.yaw })),
    ...d.cables.flatMap((c) => c.slice(1).map((q, i): Prim => {
      const p = c[i];
      return { ...flat, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, w: SITE.cable.clear, d: Math.hypot(q.x - p.x, q.z - p.z), rotY: Math.atan2(q.x - p.x, q.z - p.z) };
    })),
    ...d.posts.map((p): Prim => ({ kind: 'cyl', x: p.x, z: p.z, r: 0.3, h: 2, color: 0, solid: false, noNav: true, draw: false })),
  ];
}
