import * as THREE from 'three';
import { CAP, STROKE, lettering } from '../../core/letterforms';
import { Rng } from '../../core/rng';
import { NAMES } from '../../data/names';
import { SHIP_LOOK } from '../../data/planets';
import { surface } from '../surfaces';
import { Kit } from './kit';
import { plumes } from './plume';
import { BARREL, Loft, Skins, type Plate, type Rib } from './shipHull';
import { AMBER, COLD, COPPER, DARK, HOT, SLATE, STEEL, WARM, bell, clutter, coils, decal, dish, intake, line, seat, windows } from './shipParts';

const WHITE = 0xd9dadb, RUST = 0xb55a24, GREY = 0x67717c, FRAME = 0x23292f, Q = Math.PI / 2, TAU = Math.PI * 2;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const MAIN: Rib[] = [
  { z: -61, w: 0.7, top: 0.6, bot: 0.6, y: -1.7 }, { z: -58, w: 1.9, top: 1.3, bot: 1.1, y: -1.6 }, { z: -48, w: 4.6, top: 2.6, bot: 2.1, y: -1.2 }, { z: -32, w: 8.2, top: 4.1, bot: 3.2, y: -0.7 }, { z: -10, w: 12.4, top: 5.5, bot: 4.3, y: -0.2 },
  { z: 14, w: 15.6, top: 6.4, bot: 5.2 }, { z: 34, w: 16.8, top: 6.8, bot: 5.6 }, { z: 48, w: 15.0, top: 6.4, bot: 5.2, y: 0.2 }, { z: 58, w: 11.4, top: 5.2, bot: 4.2, y: 0.5 },
];
const DECK: Rib[] = [
  { z: -17, w: 1.6, top: 0.4, bot: 2, y: 4.9 }, { z: -8, w: 4.2, top: 2.0, bot: 2, y: 5.6 }, { z: 8, w: 6.2, top: 4.2, bot: 2, y: 6.6 }, { z: 30, w: 6.4, top: 4.6, bot: 2, y: 7.0 }, { z: 46, w: 5.0, top: 3.0, bot: 2, y: 6.8 }, { z: 54, w: 3.4, top: 1.2, bot: 2, y: 6.2 },
];
const TOWER: Rib[] = [{ z: 6, w: 1.7, top: 0.5, bot: 1.4, y: 10.8 }, { z: 11, w: 3.8, top: 2.1, bot: 1.4, y: 11.6 }, { z: 20, w: 4.5, top: 2.7, bot: 1.4, y: 12.0 }, { z: 30, w: 3.4, top: 1.8, bot: 1.4, y: 11.8 }, { z: 36, w: 1.8, top: 0.6, bot: 1.4, y: 11.2 }];
const nacelle = (s: number): Rib[] => [
  { z: 7, w: 4.3, top: 4.3, bot: 4.3 }, { z: 12, w: 5.5, top: 5.4, bot: 5.4 }, { z: 24, w: 6.3, top: 6.1, bot: 6.0 }, { z: 40, w: 6.0, top: 5.8, bot: 5.7 }, { z: 51, w: 5.1, top: 5.0, bot: 4.9 }, { z: 56, w: 4.5, top: 4.5, bot: 4.4 },
].map((r) => ({ ...r, x: s * 26, y: -1 }));

/** Half-angle of the open waist above and below its middle, where the frame and its machinery show. */
const WAIST = [0.2, 0.13] as const;
/** Armour over the top and under the keel: from, to, colour. Uneven lengths, so the joints do not line up. */
const TOP: [number, number, number][] = [[-41.4, -22, WHITE], [-21.6, -1.2, WHITE], [-0.8, 19.6, WHITE], [20, 28, RUST], [28.4, 45, WHITE], [45.4, 56.4, WHITE]];
const KEEL: [number, number, number][] = [[-41.4, -28, GREY], [-27.6, -9, GREY], [-8.6, 12, GREY], [12.4, 21, GREY], [43, 56.4, GREY]];

function armour(h: Skins, main: Loft, deck: Loft, tower: Loft, pods: [number, Loft][]): void {
  const full: [number, number] = [-Q, -Q + TAU], shell = (l: Loft, z0: number, z1: number, a0: number, a1: number, color: number, seed: number, o: Partial<Plate> = {}): void => void h.plate(l, z0, z1, a0, a1, { color, seed, thick: 0.9, bevel: 0.16, ...o });
  h.body(main, -60.4, 58, { color: FRAME, lift: -0.8 }).body(deck, -15, 53.4, { color: FRAME, lift: -0.5 }).body(tower, 7, 35, { color: FRAME, lift: -0.35 });
  // The bow is closed all round; aft of it two shells leave the waist open.
  shell(main, -60.8, -55, ...full, GREY, 1, { thick: 0.5 });
  shell(main, -54.7, -47.6, ...full, WHITE, 2);
  shell(main, -47.2, -41.8, ...full, RUST, 3);
  TOP.forEach(([a, b, c], i) => shell(main, a, b, WAIST[0], Math.PI - WAIST[0], c, 4 + i));
  KEEL.forEach(([a, b, c], i) => shell(main, a, b, Math.PI + WAIST[1], TAU - WAIST[1], c, 11 + i));
  // Second layer: shoulder armour, a spine ahead of the deck, plates beside the shuttle bay.
  for (const s of [0, 1]) {
    const m = (a: number, b: number): [number, number] => (s ? [Math.PI - b, Math.PI - a] : [a, b]);
    shell(main, -36, -25, ...m(0.34, 0.86), WHITE, 21, { lift: 0.42, thick: 0.5 });
    shell(main, -18.4, -5, ...m(0.36, 0.84), WHITE, 22, { lift: 0.45, thick: 0.5 });
    shell(main, 31, 43.4, ...m(0.34, 0.8), GREY, 24, { lift: 0.45, thick: 0.5 });
    shell(main, 21.4, 42.6, ...(s ? ([Math.PI + 0.13, Math.PI + 0.72] as const) : ([TAU - 0.72, TAU - 0.13] as const)), GREY, 25);
  }
  shell(main, -39, -23.4, Q - 0.2, Q + 0.2, GREY, 26, { lift: 0.4, thick: 0.5 });
  for (const [a, b, c] of [[-14.6, -1.4, GREY], [-1, 13, GREY], [13.4, 29, GREY], [29.4, 43, GREY], [43.4, 53, GREY]]) shell(deck, a, b, 0.12, Math.PI - 0.12, c, 31 + a, { thick: 0.6, bevel: 0.12 });
  for (const [a, b, c] of [[14.4, 27, WHITE], [27.3, 31, RUST], [31.3, 35, WHITE]]) shell(tower, a, b, 0.05, Math.PI - 0.05, c, 41 + a, { thick: 0.5, bevel: 0.12 });
  // The brow over the bridge windows.
  shell(tower, 6.6, 9.4, 0.1, Math.PI - 0.1, WHITE, 45, { thick: 0.4, bevel: 0.12 });
  for (const [s, l] of pods) {
    h.body(l, 9.5, 55.6, { color: FRAME, lift: -0.95 });
    shell(l, 7, 13.4, ...full, WHITE, 51, { bevel: 0.5, thick: 1.4 });
    shell(l, 13.8, 17.4, ...full, RUST, 52);
    for (let i = 0; i < 4; i++) shell(l, 17.8, 35.6, i * Q + 0.05 + Q / 2, (i + 1) * Q - 0.05 + Q / 2, WHITE, 53);
    for (let i = 0; i < 4; i++) shell(l, 42, 51.4, i * Q + 0.05, (i + 1) * Q - 0.05, i % 2 ? GREY : WHITE, 54);
    // Pylon and fins.
    h.vane([V(s * 9, 0.7, 13), V(s * 9, 0.7, 46), 3.4], [V(s * 21.4, -0.6, 22), V(s * 21.4, -0.6, 44), 2.2], V(0, 1, 0), { color: WHITE, seed: 61 });
    for (const v of [1, -1]) {
      const a = v > 0 ? Q - s * 0.42 : -Q + s * 0.42, d = V(Math.cos(a), Math.sin(a), 0), at = (r: number, z: number): THREE.Vector3 => V(s * 26, -1, z).addScaledVector(d, r), up = V(-Math.sin(a), Math.cos(a), 0);
      h.vane([at(5.4, 25), at(5.2, 45), 1.1], [at(12.6, 39.5), at(12.2, 48.5), 0.5], up, { color: WHITE, seed: 62 });
      h.vane([at(12.5, 39.4), at(12.1, 48.6), 0.62], [at(14, 42.4), at(13.7, 49), 0.4], up, { color: RUST, seed: 63 });
    }
  }
  // Soot round the engines, shade under the wings and where the superstructure meets the deck.
  h.shade((p) => (p.z > 46 ? 1 - 0.35 * Math.min(1, (p.z - 46) / 12) : 1));
}

function fittings(k: Kit, main: Loft, deck: Loft, tower: Loft, pods: [number, Loft][]): void {
  const rng = new Rng(77);
  for (const right of [true, false]) {
    const m = (a: number): number => (right ? a : Math.PI - a), r = new Rng(41), s = right ? 1 : -1;
    // Waist: machinery between the shells, pipes, and an amber strip under the upper edge.
    clutter(k, main, -40, 11, m(0.02), 1.9, -0.55, r);
    clutter(k, main, 47, 56, m(0.02), 1.9, -0.55, r);
    line(k, main, -40, 56, m(-0.07), -0.35, 0.2, COPPER);
    line(k, main, -40, 56, m(0.165), -0.3, 0.12, AMBER);
    // Cabins: two rows through the shoulders, one high along the superstructure.
    for (const [a, b, q] of [[-20, -2, 0.27], [0.4, 19, 0.27], [0.4, 19, 0.36], [29, 44, 0.24]]) windows(k, main, a, b, m(q), r);
    for (const [a, b] of [[0, 12.4], [14, 28.4], [30, 42.4]]) windows(k, deck, a, b, m(0.5), r);
    // Gun blister and sensor pod on the shoulder.
    const g = main.at(-22, m(0.62), 0.2);
    k.ball(SLATE, g.x, g.y, g.z, 1.5, [1, 0.75, 1.7]);
    for (const x of [-0.42, 0.42]) k.cyl(STEEL, g.x + x, g.y + 0.35, g.z - 4.2, 0.17, 6, { rot: [Q, 0, 0], seg: 8 }).cyl(DARK, g.x + x, g.y + 0.35, g.z - 7.3, 0.26, 0.9, { rot: [Q, 0, 0], seg: 8 });
    // Radiators glow along the pylon.
    for (let i = 0; i < 7; i++) k.box(DARK, s * 17.4, 1.18, 25.5 + i * 2.5, 4.2, 0.5, 1.8, 0).box(HOT, s * 17.4, 1.46, 25.5 + i * 2.5, 3.6, 0.06, 0.34, 0);
    k.pipe(COPPER, [[s * 13.4, 2.2, 19], [s * 17, 1.7, 21.6], [s * 20.8, 1.9, 23.6]], 0.3).pipe(STEEL, [[s * 13.4, 2.2, 20.6], [s * 17, 1.6, 23], [s * 20.8, 1.9, 24.8]], 0.18);
    k.cyl(DARK, s * 6.2, -4.9, 6, 1.7, 0.9, { seg: 20 }).cyl(STEEL, s * 6.2, -5.5, 6, 1.1, 0.8, { seg: 20 });
  }
  // Bridge: a band of windows wraps the front of the tower between brow and roof.
  for (let i = 0; i < 11; i++) k.add(new THREE.BoxGeometry(0.86, 0.12, 3.3), WARM, seat(tower, 11.8, 0.42 + ((i + 0.5) / 11) * (Math.PI - 0.84), -0.12));
  for (let i = 0; i <= 11; i++) k.add(new THREE.BoxGeometry(0.16, 0.34, 4.6), DARK, seat(tower, 11.9, 0.42 + (i / 11) * (Math.PI - 0.84), -0.1));
  // Roof fittings, ducts along the spine, and the survey dish.
  clutter(k, deck, 38, 52, Q, 3.6, 0.1, rng);
  for (const x of [-1.9, 1.9]) k.pipe(COPPER, [[x, 11.6, 34], [x * 1.2, 11.5, 40], [x, 9.6, 48], [x * 0.8, 7.4, 54]], 0.32).cyl(STEEL, x * 1.5, 11.5, 40, 0.62, 7, { rot: [Q, 0, 0], seg: 14, bevel: 0.25 });
  k.cyl(SLATE, 0, 14.4, 24.5, 1.6, 1.4, { seg: 18, top: 1.2 }).cyl(DARK, 0, 15.6, 24.5, 0.8, 2, { seg: 14 });
  dish(k, 0, 18, 24.5, 5.2, -0.95, 0.9);
  for (const [x, z, h] of [[2.2, 30, 11], [-2.4, 31, 8], [1.4, 33, 6]]) k.cyl(STEEL, x, 13 + h / 2, z, 0.07, h, { seg: 6 }).ball(HOT, x, 13 + h, z, 0.2);
  // Bow: sensor collar, long probe and its lights.
  k.cyl(STEEL, 0, -1.7, -66, 0.2, 10, { rot: [Q, 0, 0], seg: 8 }).cyl(COPPER, 0, -1.7, -61.6, 0.55, 1.6, { rot: [Q, 0, 0], seg: 14 }).cyl(DARK, 0, -1.7, -64, 0.34, 0.7, { rot: [Q, 0, 0], seg: 12 }).ball(COLD, 0, -1.7, -71, 0.26);
  // Shuttle bay in the keel: lit mouth with guide lights.
  k.box(DARK, 0, -5.2, 32, 9.4, 0.9, 19, 0.2).box({ ...COLD, glow: 0.9 }, 0, -5.72, 32, 7.2, 0.08, 15.6, 0.02);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.box(AMBER, s * 4.1, -5.76, 25 + i * 2.35, 0.3, 0.14, 0.9, 0);
  for (const [s, l] of pods) {
    const x = s * 26;
    intake(k, x, -1, 7.4, 4.0);
    coils(k, l, 36, 41.6, x, -1, 5.3);
    for (let i = 0; i < 4; i++) line(k, l, 18, 51, i * Q + Q / 2, -0.4, 0.16, i % 2 ? COPPER : STEEL);
    for (let i = 0; i < 3; i++) k.cyl(i === 1 ? COPPER : SLATE, x, -1, 52.6 + i * 1.3, 4.75 - i * 0.25, 0.8, { rot: [Q, 0, 0], seg: 28, bevel: 0.18 });
    k.cyl(DARK, x, -1, 56.1, 3.6, 1.8, { rot: [Q, 0, 0], seg: 24, top: 2.5 });
    bell(k, x, -1, 56, 5.0, 6.6);
    for (const v of [1, -1]) {
      const a = v > 0 ? Q - s * 0.42 : -Q + s * 0.42;
      k.box(s > 0 ? COLD : AMBER, x + Math.cos(a) * 14.1, -1 + Math.sin(a) * 14.1, 46.4, 0.4, 0.4, 3.4, 0.1);
    }
  }
  // Stern: three smaller engines in a dark block.
  for (const [x, y, r] of [[0, 1.4, 2.5], [-6.4, 0, 1.9], [6.4, 0, 1.9]]) {
    k.cyl(SLATE, x, y, 58.2, r * 1.2, 1.4, { rot: [Q, 0, 0], seg: 22, bevel: 0.2 }).cyl(COPPER, x, y, 59, r * 0.95, 0.5, { rot: [Q, 0, 0], seg: 22, bevel: 0.1 });
    bell(k, x, y, 59, r, r * 1.25, false);
  }
}

/** Where along the hull the name runs, and how far up the shoulder. */
const NAME_SPAN = [-0.2, 19.2] as const, NAME_AT = 0.74;

/** Where the engines burn: position, radius. The first two match the map's exhaust trails. */
const BURN: [number, number, number, number][] = [[-26, -1, 60, 4], [26, -1, 60, 4], [0, 1.4, 60.9, 1.95], [-6.4, 0, 60.4, 1.5], [6.4, 0, 60.4, 1.5]];

/** The name along both shoulders in the game's own letters: the class small, the name large with a planet in its O. */
function nameplate(main: Loft): THREE.Group {
  const g = new THREE.Group(), words = NAMES.ship.toUpperCase().split(' '), name = lettering(words.pop()!), kind = lettering(words.join(' '));
  if (typeof document === 'undefined' || !name) return g;
  const c = document.createElement('canvas'), [z0, z1] = NAME_SPAN, wide = (c.width = 1280), high = (c.height = 200), x = c.getContext('2d')!;
  /** Letters of one height with their foot on the line; returns the size of a letter unit. */
  const put = (l: NonNullable<typeof name>, left: number, tall: number, weight: number): number => {
    const u = tall / CAP;
    x.setTransform(u, 0, 0, u, left, high - 16 - tall);
    x.lineWidth = weight;
    x.stroke(new Path2D(l.path));
    return u;
  };
  x.strokeStyle = '#1d242c';
  const tall = (0.8 * wide * CAP) / name.width, left = 0.985 * wide - 0.8 * wide, u = put(name, left, tall, STROKE * 1.35);
  if (name.planet) {
    x.fillStyle = '#c4581c';
    x.beginPath();
    x.arc(name.planet[0], name.planet[1], 13, 0, TAU);
    x.fill();
  }
  if (kind) put(kind, u * STROKE, tall * 0.42, STROKE * 1.5);
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#c4581c';
  x.fillRect(0, high - 16 - tall, left - 40, tall * 0.16);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false });
  for (const a of [NAME_AT, Math.PI - NAME_AT]) g.add(new THREE.Mesh(decal(main, z0, z1, a, ((z1 - z0) * high) / wide, 0.08), mat));
  return g;
}

/** The Sojourner: survey frigate about 120 m long (1 unit = 1 m). Nose points -Z. Armour shells over a dark frame, engines out on pylons. */
export function buildShip(): THREE.Group {
  const g = new THREE.Group(), h = new Skins(), k = new Kit(), main = new Loft(MAIN), deck = new Loft(DECK), tower = new Loft(TOWER), pods = [-1, 1].map((s) => [s, new Loft(nacelle(s), BARREL, 26)] as [number, Loft]);
  g.name = 'sojourner';
  armour(h, main, deck, tower, pods);
  fittings(k, main, deck, tower, pods);
  const hull = new THREE.Mesh(h.build(), surface('hull', { space: 'uv', vertexColors: true })), parts = new THREE.Mesh(k.build(), surface('panel', { perVertex: true, vertexColors: true, scale: SHIP_LOOK.texture }));
  hull.name = 'hull';
  parts.name = 'fittings';
  for (const m of [hull, parts]) m.castShadow = m.receiveShadow = true;
  g.add(hull, parts, plumes(BURN), nameplate(main));
  return g;
}
/** Engine brightness, 0-1. */
export function setEngines(ship: THREE.Group, power: number): void {
  ((ship.getObjectByName('engines') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uPower.value = power;
}
