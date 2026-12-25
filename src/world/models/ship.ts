import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { NAMES } from '../../data/names';
import { SHIP_LOOK } from '../../data/planets';
import type { Finish } from '../meshBuilder';
import { spaceTime } from '../star';
import { surface } from '../surfaces';
import { Kit } from './kit';
import { onHull, platedHull, type Rib } from './shipHull';

const HULL: Finish = { color: 0xd3d6d8, surf: 'paint', rough: 0.5, metal: 0.15 };
const SLATE: Finish = { color: 0x55606c, surf: 'metal', rough: 0.5 };
const DARK: Finish = { color: 0x1d2229, surf: 'metal', rough: 0.6 };
const STEEL: Finish = { color: 0x8d959e, surf: 'metal', rough: 0.36 };
const RUST: Finish = { color: 0xb4632c, surf: 'paint', rough: 0.5 };
const COPPER: Finish = { color: 0xb0693a, surf: 'metal', rough: 0.35 };
const WARM: Finish = { color: 0xffd9a0, surf: 'skin', glow: 2.6 };
const AMBER: Finish = { color: 0xffa53a, surf: 'skin', glow: 3.2 };
const HOT: Finish = { color: 0xff5a20, surf: 'skin', glow: 1.7 };
const COLD: Finish = { color: 0x7fd0ff, surf: 'skin', glow: 2.4 };
const Q = Math.PI / 2;

const MAIN: Rib[] = [
  { z: -60, w: 1.6, top: 1.0, bot: 0.9, y: -1.2 }, { z: -50, w: 4.4, top: 2.4, bot: 1.9, y: -0.8 }, { z: -34, w: 8.2, top: 3.9, bot: 3.0, y: -0.4 }, { z: -14, w: 12.4, top: 5.2, bot: 4.2 },
  { z: 8, w: 16.2, top: 6.2, bot: 5.1 }, { z: 30, w: 18.4, top: 6.8, bot: 5.6 }, { z: 46, w: 17.2, top: 6.6, bot: 5.4 }, { z: 58, w: 13.4, top: 5.6, bot: 4.6 },
];
const DECK: Rib[] = [
  { z: -8, w: 3.6, top: 1.4, bot: 1.5, y: 6.0 }, { z: 2, w: 5.6, top: 3.6, bot: 2, y: 6.6 }, { z: 14, w: 6.6, top: 4.6, bot: 2, y: 7.0 }, { z: 36, w: 6.2, top: 4.2, bot: 2, y: 7.2 }, { z: 50, w: 4.6, top: 2.4, bot: 2, y: 6.8 },
];
const TOWER: Rib[] = [{ z: 13, w: 3.0, top: 1.6, bot: 1.2, y: 12.4 }, { z: 17, w: 4.4, top: 2.4, bot: 1.4, y: 12.6 }, { z: 27, w: 4.0, top: 2.2, bot: 1.4, y: 12.6 }, { z: 32, w: 2.8, top: 1.2, bot: 1.2, y: 12.2 }];
const nacelle = (s: number): Rib[] => [
  { z: 9, w: 3.0, top: 3.0, bot: 3.0 }, { z: 14, w: 5.0, top: 4.8, bot: 4.8 }, { z: 26, w: 6.0, top: 5.8, bot: 5.6 }, { z: 44, w: 5.8, top: 5.6, bot: 5.4 }, { z: 54, w: 4.6, top: 4.6, bot: 4.4 },
].map((r) => ({ ...r, x: s * 26, y: -1 }));

/** Rows of lit cabin windows along one face of a hull. Small and many, so the ship reads as huge. */
function windows(k: Kit, ribs: Rib[], i: number, s: number, u: number, n: number, rng: Rng, lift: number): void {
  for (let j = 0; j < n; j++) {
    if (rng.next() < 0.28) continue;
    const { p, n: nn } = onHull(ribs, i, s, u, (j + 0.6) / (n + 0.2)), m = new THREE.Matrix4().lookAt(nn, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(p.addScaledVector(nn, lift));
    k.add(new THREE.BoxGeometry(0.75, 0.42, 0.12), rng.next() < 0.82 ? WARM : COLD, m);
  }
}
/** Rocket bell with a lit throat, opening toward +z. */
function bell(k: Kit, x: number, y: number, z: number, r: number, len: number): void {
  const pts = [[r * 0.46, 0], [r * 0.62, len * 0.2], [r * 0.86, len * 0.6], [r, len], [r * 0.93, len], [r * 0.78, len * 0.55], [r * 0.4, 0.05]].map(([a, b]) => new THREE.Vector2(a, b));
  k.at(new THREE.LatheGeometry(pts, 28), DARK, x, y, z, Q, 0, 0);
  for (const t of [0.25, 0.55, 0.85]) k.at(new THREE.TorusGeometry(r * (0.66 + t * 0.36), r * 0.035, 6, 28), STEEL, x, y, z + len * t);
}

function detail(k: Kit): void {
  const rng = new Rng(77);
  for (const s of [-1, 1]) {
    const face = s > 0 ? [0, 1] : [6, 5];
    for (const [i, n] of [[2, 14], [3, 17], [4, 17], [5, 11]] as const) windows(k, MAIN, i, face[0], s > 0 ? 0.72 : 0.28, n, rng, 0.27);
    for (const [i, n] of [[3, 12], [4, 13]] as const) windows(k, MAIN, i, face[0], s > 0 ? 0.42 : 0.58, n, rng, 0.27);
    windows(k, DECK, 2, face[0], 0.5, 16, rng, 0.24);
    windows(k, DECK, 1, face[0], 0.5, 7, rng, 0.24);
    // Amber running strips along the waist.
    for (let i = 1; i < 6; i++) {
      const a = onHull(MAIN, i, face[1], 0.5, 0.06), b = onHull(MAIN, i, face[1], 0.5, 0.94);
      k.tube([a.p.addScaledVector(a.n, 0.3), b.p.addScaledVector(b.n, 0.3)], [0.13, 0.13], 5, AMBER);
    }
    // Pylon: a swept wing carrying pipes and radiators to the nacelle.
    const wing = new THREE.Shape([[8, 16], [21.5, 24], [21.5, 46], [8, 44]].map(([x, z]) => new THREE.Vector2(x * s, z)));
    k.add(new THREE.ExtrudeGeometry(wing, { depth: 1.5, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 1 }).rotateX(Q), SLATE, new THREE.Matrix4().setPosition(0, 0.6, 0));
    for (let i = 0; i < 6; i++) k.box(DARK, s * 18.6, 1.12, 27 + i * 3.0, 3.0, 0.4, 2.2, 0.1).box(HOT, s * 18.6, 1.34, 27 + i * 3.0, 2.5, 0.06, 0.32, 0.02);
    k.pipe(COPPER, [[s * 13, 1.5, 22], [s * 17, 1.6, 23.6], [s * 21, 2.2, 25.4]], 0.32).pipe(STEEL, [[s * 13, 1.5, 24], [s * 17, 1.6, 25.4], [s * 21, 2.2, 27]], 0.2);
    // Nacelle: intake, ribbed collar, bell.
    const x = s * 26;
    k.cyl(DARK, x, -1, 8.6, 2.6, 1.6, { rot: [Q, 0, 0], seg: 24, bevel: 0.2 }).cyl(STEEL, x, -1, 7.6, 1.3, 1.8, { top: 0.3, rot: [-Q, 0, 0], seg: 20 }).at(new THREE.TorusGeometry(2.7, 0.24, 8, 28), COPPER, x, -1, 7.9);
    for (let i = 0; i < 10; i++) k.box(DARK, x + Math.cos((i / 10) * Math.PI * 2) * 1.9, -1 + Math.sin((i / 10) * Math.PI * 2) * 1.9, 7.7, 1.4, 0.12, 0.5, 0.03, [0, 0, (i / 10) * Math.PI * 2]);
    for (let i = 0; i < 3; i++) k.cyl(i === 1 ? COPPER : SLATE, x, -1, 53.6 + i * 1.1, 4.7 - i * 0.2, 0.7, { rot: [Q, 0, 0], seg: 28, bevel: 0.15 });
    bell(k, x, -1, 56.4, 5.0, 6.2);
    // Fins over and under each nacelle, with tip lights.
    for (const v of [-1, 1]) {
      const fin = new THREE.Shape([[24, 4.6], [40, 4.8], [48, 11.5], [42, 11.8]].map(([z, y]) => new THREE.Vector2(z, y)));
      k.add(new THREE.ExtrudeGeometry(fin, { depth: 0.5, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 1 }).translate(0, 0, -0.25).rotateY(-Q), HULL, new THREE.Matrix4().makeRotationZ(v > 0 ? -s * 0.42 : Math.PI + s * 0.42).setPosition(x, -1, 0));
      const tip = new THREE.Vector3(0, 12, 45).applyAxisAngle(new THREE.Vector3(0, 0, 1), v > 0 ? -s * 0.42 : Math.PI + s * 0.42);
      k.box(s > 0 ? COLD : AMBER, x + tip.x, -1 + tip.y, tip.z, 0.5, 0.5, 2.2, 0.1);
    }
    // Side sensor pods and gun blisters on the shoulders.
    k.ball(SLATE, s * 10.6, 3.4, -4, 1.5, [1, 0.8, 1.6]).cyl(STEEL, s * 11.4, 3.9, -7.6, 0.2, 5.4, { rot: [Q, 0, 0], seg: 10 }).cyl(STEEL, s * 10.7, 4.2, -7.6, 0.2, 5.4, { rot: [Q, 0, 0], seg: 10 });
    k.cyl(DARK, s * 6.4, -4.7, 20, 1.6, 0.8, { seg: 20 }).cyl(STEEL, s * 6.4, -5.3, 20, 1.1, 0.8, { seg: 20 });
  }
  // Bridge: raked window band across the tower with a warm light behind it.
  k.box(DARK, 0, 13.2, 13.6, 7.2, 1.5, 1.5, 0.2, [-0.5, 0, 0]);
  for (let i = 0; i < 7; i++) k.box(WARM, (i - 3) * 0.96, 13.25, 12.72, 0.8, 0.78, 0.12, 0.03, [-0.5, 0, 0]);
  // Deck machinery behind the bridge: ducts, tanks, hatches.
  for (let i = 0; i < 9; i++) k.box(i % 3 ? SLATE : DARK, (rng.next() - 0.5) * 4.4, 11.2 - i * 0.12, 33 + i * 1.7, 1.4 + rng.next() * 1.8, 0.8 + rng.next() * 0.9, 1.1, 0.12);
  for (const x of [-1.7, 1.7]) k.pipe(COPPER, [[x, 11.6, 30], [x * 1.2, 11.7, 38], [x, 9.6, 47], [x * 0.8, 7.6, 53]], 0.34).cyl(STEEL, x * 1.6, 11.3, 22, 0.7, 9, { rot: [Q, 0, 0], seg: 16, bevel: 0.3 });
  // Sensor mast: lattice, dish and aerials.
  for (const [x, z] of [[-0.8, 26], [0.8, 26], [0, 27.4]]) k.pipe(STEEL, [[x * 1.6, 14.4, z], [x * 0.5, 25, 26.4]], 0.16, { smooth: false });
  for (let i = 0; i < 5; i++) k.cyl(SLATE, 0, 16 + i * 2, 26.3, 1.15 - i * 0.14, 0.16, { seg: 10 });
  k.at(new THREE.LatheGeometry([[0.05, 0], [1.6, 0.28], [2.9, 0.95], [3.7, 1.95], [3.75, 2.05], [2.8, 0.85], [0.05, -0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 28), HULL, 0, 25.4, 25.4, -1.05, 0, 0);
  k.pipe(STEEL, [[0, 25.4, 25.4], [0, 27.0, 22.6]], 0.1).ball(AMBER, 0, 27.0, 22.5, 0.3).cyl(STEEL, 1.6, 21, 27.6, 0.07, 14, { seg: 6 }).cyl(STEEL, -1.8, 19.4, 28.4, 0.07, 11, { seg: 6 }).ball(HOT, 1.6, 28.1, 27.6, 0.22);
  // Bow: sensor cluster and long probe.
  k.cyl(STEEL, 0, -1.3, -64.5, 0.22, 9, { rot: [Q, 0, 0], seg: 10 }).cyl(COPPER, 0, -1.3, -61, 0.6, 1.6, { rot: [Q, 0, 0], seg: 16 }).ball(COLD, 0, -1.3, -69, 0.3);
  for (const s of [-1, 1]) k.box(WARM, s * 1.1, -1.0, -60.4, 0.7, 0.3, 0.3, 0.06);
  // Shuttle bay in the keel: lit mouth with guide lights.
  k.box(DARK, 0, -5.5, 32, 9, 0.8, 16, 0.2).box({ ...COLD, glow: 0.9 }, 0, -5.96, 32, 7.2, 0.08, 13.6, 0.02);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(AMBER, s * 4.1, -6.0, 26 + i * 2.4, 0.3, 0.14, 0.9, 0.04);
  // Stern: three smaller engines between the nacelles.
  for (const [x, y, r] of [[0, 1.2, 2.5], [-7, -0.4, 1.9], [7, -0.4, 1.9]]) {
    k.cyl(SLATE, x, y, 58.4, r * 1.05, 1, { rot: [Q, 0, 0], seg: 22, bevel: 0.15 });
    bell(k, x, y, 58.6, r, r * 1.2);
  }
}

/** Where the engines burn: position, radius. The first two match the map's exhaust trails. */
const BURN: [number, number, number, number][] = [[-26, -1, 59, 4.1], [26, -1, 59, 4.1], [0, 1.2, 59.8, 1.9], [-7, -0.4, 59.6, 1.45], [7, -0.4, 59.6, 1.45]];

function engines(): THREE.Mesh {
  const pos: number[] = [], info: number[] = [], idx: number[] = [];
  const push = (g: THREE.BufferGeometry, kind: number, len: number): void => {
    const b = pos.length / 3, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      info.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i), kind, len);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(b + g.index!.getX(i));
    g.dispose();
  };
  for (const [x, y, z, r] of BURN) {
    push(new THREE.CircleGeometry(r, 28).translate(x, y, z), 0, r);
    push(new THREE.CylinderGeometry(r * 0.12, r * 0.94, r * 9, 28, 6, true).rotateX(Q).translate(x, y, z + r * 4.5), 1, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: spaceTime, uPower: { value: 1 }, uHot: { value: new THREE.Color(SHIP_LOOK.burn) } },
    vertexShader: 'attribute vec4 aInfo; varying vec4 vI; void main() { vI = aInfo; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Kind 0 is the glowing throat, kind 1 the plume with standing shock rings along it.
    fragmentShader: `varying vec4 vI; uniform float uTime, uPower; uniform vec3 uHot;
void main() {
  float flick = 0.93 + 0.07 * sin(uTime * 41.0 + vI.w * 9.0); vec3 c;
  if (vI.z < 0.5) { float r = length(vI.xy - 0.5) * 2.0; c = mix(vec3(1.0), uHot, smoothstep(0.15, 0.95, r)) * (0.8 + 2.6 * exp(-r * r * 2.6)); }
  else { float t = 1.0 - vI.y, ring = 0.72 + 0.5 * pow(0.5 + 0.5 * cos(t * 34.0 - 1.2), 5.0) * (1.0 - t); c = mix(uHot, uHot * vec3(0.25, 0.5, 1.0), t) * pow(1.0 - t, 2.2) * ring * 1.5; }
  gl_FragColor = vec4(c * flick * uPower, 1.0);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  m.name = 'engines';
  return m;
}

/** The ship's name painted along both shoulders. */
function nameplate(): THREE.Group {
  const g = new THREE.Group();
  if (typeof document === 'undefined') return g;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.font = '600 92px Inter, "Segoe UI", Arial, sans-serif';
  x.textBaseline = 'middle';
  x.textAlign = 'center';
  x.fillStyle = '#2b333d';
  (x as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '14px';
  x.fillText(NAMES.ship, 512, 68, 1000);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false });
  for (const s of [-1, 1]) {
    const { p, n } = onHull(MAIN, 4, s > 0 ? 0 : 6, s > 0 ? 0.2 : 0.8, 0.5), m = new THREE.Mesh(new THREE.PlaneGeometry(17, 2.1), mat);
    m.position.copy(p.addScaledVector(n, 0.34));
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
    g.add(m);
  }
  return g;
}

/** The Sojourner: wedge-shaped survey frigate about 120 m long (1 unit = 1 m). Nose points -Z. */
export function buildShip(): THREE.Group {
  const g = new THREE.Group(), k = new Kit(), plates = { under: DARK, skin: HULL, accent: RUST, gap: 0.24, lift: 0.2, length: 9 };
  g.name = 'sojourner';
  platedHull(k, MAIN, { ...plates, bands: [1, 5], seed: 3 });
  platedHull(k, DECK, { ...plates, skin: SLATE, gap: 0.2, lift: 0.18, length: 6, seed: 8 });
  platedHull(k, TOWER, { ...plates, gap: 0.16, lift: 0.14, length: 5, bands: [2], seed: 12 });
  for (const s of [-1, 1]) platedHull(k, nacelle(s), { ...plates, gap: 0.22, lift: 0.18, length: 8, bands: [1], seed: 21 });
  detail(k);
  const hull = new THREE.Mesh(k.build(), surface('panel', { perVertex: true, vertexColors: true, scale: SHIP_LOOK.texture }));
  hull.name = 'hull';
  hull.castShadow = hull.receiveShadow = true;
  g.add(hull, engines(), nameplate());
  return g;
}
/** Engine brightness, 0-1. */
export function setEngines(ship: THREE.Group, power: number): void {
  ((ship.getObjectByName('engines') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uPower.value = power;
}
