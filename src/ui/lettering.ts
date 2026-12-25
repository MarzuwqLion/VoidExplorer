import { h } from './screens';

const SVG = 'http://www.w3.org/2000/svg';
/** Capital height, stroke width and gap between letters, in drawing units. */
const CAP = 100, STROKE = 11, GAP = 30, SPACE = 44;
/** The game's display letters: single strokes with cut corners. Path, then width. */
const LETTERS: Record<string, [string, number]> = {
  A: ['M0,100V22L22,0H42L64,22V100M0,62H64', 64],
  B: ['M0,0H48L60,12V38L48,50H0M48,50L64,64V86L50,100H0V0', 64],
  C: ['M64,0H14L0,14V86L14,100H64', 64],
  D: ['M0,0H46L64,18V82L46,100H0Z', 64],
  E: ['M60,0H0V100H60M0,50H48', 60],
  F: ['M60,0H0V100M0,50H46', 58],
  G: ['M64,0H14L0,14V86L14,100H64V54H38', 64],
  H: ['M0,0V100M64,0V100M0,50H64', 64],
  I: ['M0,0V100', 0],
  J: ['M58,0V86L44,100H14L0,86V72', 58],
  K: ['M0,0V100M62,0L14,50L62,100M0,50H14', 62],
  L: ['M0,0V100H56', 54],
  M: ['M0,100V0L38,52L76,0V100', 76],
  N: ['M0,100V0L64,100V0', 64],
  O: ['M14,0H50L64,14V86L50,100H14L0,86V14Z', 64],
  P: ['M0,100V0H50L64,14V44L50,58H0', 62],
  Q: ['M14,0H50L64,14V86L50,100H14L0,86V14ZM40,72L68,104', 66],
  R: ['M0,100V0H50L64,14V42L50,56H0M36,56L64,100', 64],
  S: ['M62,0H14L0,14V36L14,50H48L62,64V86L48,100H0', 62],
  T: ['M0,0H64M32,0V100', 64],
  U: ['M0,0V86L14,100H50L64,86V0', 64],
  V: ['M0,0L32,100L64,0', 64],
  W: ['M0,0L18,100L41,36L64,100L82,0', 82],
  X: ['M0,0L64,100M64,0L0,100', 64],
  Y: ['M0,0L32,48L64,0M32,48V100', 64],
  Z: ['M0,0H64L0,100H64', 64],
};

export interface Lettering {
  path: string;
  width: number;
  /** Centre of the first O, where the emblem's planet sits. */
  planet: [number, number] | null;
}

/** Outline for a line of display text, or null if it holds a character without a letterform. */
export function lettering(text: string): Lettering | null {
  let x = 0, path = '';
  let planet: Lettering['planet'] = null;
  for (const c of text.toUpperCase()) {
    if (c === ' ') {
      x += SPACE;
      continue;
    }
    const l = LETTERS[c];
    if (!l) return null;
    // Absolute path commands, moved along the line.
    path += l[0].replace(/([MLHV])([\d.]+)(?:,([\d.]+))?/g, (_, k: string, a: string, b?: string) => (k === 'V' ? k + a : k + (Number(a) + x) + (b === undefined ? '' : ',' + b)));
    if (c === 'O' && !planet) planet = [x + 32, 50];
    x += l[1] + GAP;
  }
  return path ? { path, width: x - GAP, planet } : null;
}

/** A heading in the display letters. The text itself stays in the page for screen readers and search. */
export function display(tag: 'h1' | 'h2' | 'div', text: string, parent: HTMLElement, opts: { cls?: string; planet?: boolean } = {}): HTMLElement {
  const el = h(tag, 'display' + (opts.cls ? ' ' + opts.cls : ''), undefined, parent), l = lettering(text);
  if (!l) {
    el.textContent = text;
    return el;
  }
  const pad = STROKE, svg = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  svg.setAttribute('viewBox', [-pad, -pad, l.width + pad * 2, CAP + pad * 2].join(' '));
  svg.setAttribute('aria-hidden', 'true');
  svg.style.aspectRatio = String((l.width + pad * 2) / (CAP + pad * 2));
  p.setAttribute('d', l.path);
  p.setAttribute('stroke-width', String(STROKE));
  svg.appendChild(p);
  if (opts.planet && l.planet) {
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('cx', String(l.planet[0]));
    dot.setAttribute('cy', String(l.planet[1]));
    dot.setAttribute('r', '11');
    svg.appendChild(dot);
  }
  el.appendChild(svg);
  h('span', 'sr', text, el);
  return el;
}
