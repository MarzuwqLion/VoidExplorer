import * as THREE from 'three';
import { PAINT } from '../data/markings';
import { Rng, valueNoise } from '../core/rng';
import { CAP, GAP, SPACE, lettering } from '../core/letterforms';

/** A piece on the sheet: its corner and size in layout units, and how long it is for a height of one. */
export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Art = 'hazard' | 'solid' | 'arrow' | 'rust0' | 'rust1' | 'rust2' | 'creep0' | 'creep1';
const ART: Record<Art, [number, number]> = { hazard: [256, 64], solid: [16, 16], arrow: [74, 62], rust0: [100, 220], rust1: [100, 220], rust2: [100, 220], creep0: [300, 100], creep1: [300, 100] };

export interface Sheet {
  cells: Map<string, Cell>;
  /** Height used (units), a power of two. */
  height: number;
}

/** Place every word and piece of art on the sheet, in rows. */
export function layoutSheet(texts: readonly string[]): Sheet {
  const cells = new Map<string, Cell>(), g = PAINT.gap, items: [string, number, number][] = (Object.entries(ART) as [Art, [number, number]][]).map(([k, [w, h]]) => ['#' + k, w, h]);
  for (const t of new Set(texts)) {
    const l = lettering(t);
    if (!l) throw new Error('No letterform for ' + t);
    items.push([t, Math.ceil(((l.width + PAINT.stroke) / CAP) * PAINT.letter), Math.ceil((1 + PAINT.stroke / CAP) * PAINT.letter)]);
  }
  items.sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  let x = g, y = g, row = 0;
  for (const [id, w, h] of items) {
    if (x + w + g > PAINT.units) {
      x = g;
      y += row + g * 2;
      row = 0;
    }
    cells.set(id, { x, y, w, h });
    x += w + g * 2;
    row = Math.max(row, h);
  }
  return { cells, height: 2 ** Math.ceil(Math.log2(y + row + g)) };
}

type G = CanvasRenderingContext2D;
/** Red is how much paint there is, green how light it is. */
const ink = (cover: number, light: number): string => `rgb(${Math.round(cover * 255)},${Math.round(cover * light * 255)},0)`;

const DRAW: Record<Art, (g: G, w: number, h: number, r: Rng) => void> = {
  solid: (g, w, h) => {
    g.fillStyle = ink(1, 1);
    g.fillRect(-4, -4, w + 8, h + 8);
  },
  // Two whole repeats, running past both ends so that neighbours match.
  hazard: (g, w, h) => {
    g.fillStyle = ink(1, 1);
    g.fillRect(-PAINT.gap, 0, w + PAINT.gap * 2, h);
    g.fillStyle = ink(1, 0);
    for (let i = -2; i < 5; i++) {
      const x = (i * w) / 4;
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + w / 8, h);
      g.lineTo(x + w / 8 + h, 0);
      g.lineTo(x + h, 0);
      g.fill();
    }
  },
  arrow: (g, w, h) => {
    g.fillStyle = ink(1, 1);
    g.beginPath();
    for (const [x, y] of [[0, 0.34], [0.46, 0.34], [0.46, 0.02], [1, 0.5], [0.46, 0.98], [0.46, 0.66], [0, 0.66]]) g.lineTo(x * w, y * h);
    g.fill();
    g.clearRect(w * 0.2, 0, w * 0.05, h);
  },
  rust0: rust, rust1: rust, rust2: rust, creep0: creep, creep1: creep,
};
/** Drips of different lengths under a stained edge. */
function rust(g: G, w: number, h: number, r: Rng): void {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i++) {
    const x = w * (0.5 + (r.next() + r.next() - 1) * 0.46), wide = r.range(1.5, 9), len = h * r.range(0.15, 1) ** 1.3, a = r.range(0.08, 0.34), f = g.createLinearGradient(0, 0, 0, len);
    f.addColorStop(0, ink(a, 0.6));
    f.addColorStop(0.35, ink(a * 0.8, 0.8));
    f.addColorStop(1, ink(0, 1));
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(x - wide / 2, 0);
    g.lineTo(x + wide / 2, 0);
    g.lineTo(x + wide * 0.2, len);
    g.lineTo(x - wide * 0.2, len);
    g.fill();
  }
}
/** Something that climbs a wall from the ground: dense at the foot, ragged on top. Fades at neither end, so pieces sit side by side. */
function creep(g: G, w: number, h: number, r: Rng): void {
  g.globalCompositeOperation = 'lighter';
  const P = PAINT.gap, seed = r.int(1, 900), wave = (u: number, n: number): number => {
    // Noise that meets itself at the ends.
    const k = u * n, a = valueNoise(k, seed, n), b = valueNoise(k - n, seed, n);
    return a * (1 - u) + b * u;
  };
  for (let x = -P; x < w + P; x++) {
    const u = (((x / w) % 1) + 1) % 1, up = h * Math.min(1, 0.12 + wave(u, 5) * 0.75 + wave(u, 23) * 0.22 + wave(u, 90) * 0.1);
    const f = g.createLinearGradient(0, h, 0, h - up), a = 0.8 + 0.2 * wave(u, 40);
    f.addColorStop(0, ink(a, 1));
    f.addColorStop(0.45, ink(a * 0.6, 1));
    f.addColorStop(1, ink(0, 1));
    g.fillStyle = f;
    g.fillRect(x, h - up, 1, up);
  }
}

function word(g: G, text: string): void {
  const l = lettering(text)!, k = PAINT.letter / CAP, half = PAINT.stroke / 2;
  g.scale(k, k);
  g.translate(half, half);
  g.lineWidth = PAINT.stroke;
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  g.strokeStyle = ink(1, 1);
  g.stroke(new Path2D(l.path));
  // Bridges, as in any stencil that has to hold its centres: one upright cut through the middle of each letter.
  let x = 0;
  for (const c of text) {
    if (c === ' ') {
      x += SPACE;
      continue;
    }
    const w = lettering(c)?.width ?? 0;
    if (w > 50) g.clearRect(x + w / 2 - PAINT.bridge / 2, -half, PAINT.bridge, CAP + PAINT.stroke);
    x += w + GAP;
  }
}

/** Draw the sheet. Browser only. */
export function drawSheet(sheet: Sheet, size: number, anisotropy: number): THREE.Texture {
  const c = document.createElement('canvas'), k = size / PAINT.units;
  c.width = size;
  c.height = sheet.height * k;
  // Opaque, so soft edges fade to no paint rather than to see-through.
  const g = c.getContext('2d', { alpha: false })!;
  let seed = 11;
  for (const [id, p] of sheet.cells) {
    g.save();
    g.scale(k, k);
    g.translate(p.x, p.y);
    // Nothing may spill onto its neighbours.
    g.beginPath();
    g.rect(-PAINT.gap, -PAINT.gap, p.w + PAINT.gap * 2, p.h + PAINT.gap * 2);
    g.clip();
    if (id[0] === '#') DRAW[id.slice(1) as Art](g, p.w, p.h, new Rng(seed++ * 97));
    else word(g, id);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
