import { CAP, STROKE, lettering } from '../core/letterforms';
import { h } from './screens';

const SVG = 'http://www.w3.org/2000/svg';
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
