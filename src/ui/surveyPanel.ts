import './survey.css';
import { h } from './screens';
import { icon } from './icons';
import { keycap } from './keys';
import { display } from './lettering';
import type { PlanetDef } from '../data/planets';

export interface PanelData {
  id: string;
  name: string;
  className: string;
  rows: [string, string][];
  note: string;
  landing: { kind: 'ok' | 'no' | 'done' | 'none'; text: string };
}

export function planetPanelData(p: PlanetDef, complete: boolean): PanelData {
  let landing: PanelData['landing'];
  if (complete) landing = { kind: 'done', text: 'Mission complete' };
  else if (p.landing.viable) landing = { kind: 'ok', text: 'Landing: viable. Mission: ' + p.landing.missionName };
  else landing = { kind: 'no', text: 'Landing: not viable. ' + capital(p.landing.reason ?? '') + '.' };
  return {
    id: p.id,
    name: p.name,
    className: p.className,
    rows: [
      ['Radius', p.radiusKm],
      ['Gravity', p.gravity],
      ['Day length', p.day],
      ['Atmosphere', p.atmosphere],
      ['Mean temperature', p.temperature],
    ],
    note: p.note,
    landing,
  };
}
function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Slide-in survey panel with a rotating close-up canvas. */
export class SurveyPanel {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  current: PanelData | null = null;
  private landKey = 'E';
  constructor(parent: HTMLElement) {
    this.el = h('div', 'survey', undefined, parent);
    this.el.dataset.ui = 'survey';
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 320;
  }
  show(d: PanelData | null, landKey: string): void {
    if (!d) {
      this.el.classList.remove('on');
      this.current = null;
      return;
    }
    if (this.current?.id === d.id && this.current.landing.text === d.landing.text && this.landKey === landKey) return;
    this.current = d;
    this.landKey = landKey;
    this.el.innerHTML = '';
    this.el.appendChild(this.canvas);
    const b = h('div', 'in', undefined, this.el);
    display('div', d.name, b, { cls: 'nm' });
    h('div', 'cls', d.className, b);
    const t = h('table', '', undefined, b);
    for (const [k, v] of d.rows) {
      const tr = h('tr', '', undefined, t);
      h('td', '', k, tr);
      h('td', '', v, tr);
    }
    h('div', 'note', d.note, b);
    if (d.landing.kind !== 'none') {
      const l = h('div', 'land ' + d.landing.kind, undefined, this.el);
      h('span', '', d.landing.text, l);
      if (d.landing.kind === 'ok') {
        l.dataset.act = 'land';
        const go = h('span', 'go', undefined, l);
        keycap(landKey, go);
        h('span', '', 'Land', go);
      } else if (d.landing.kind === 'done') icon('check', l);
    }
    this.el.classList.add('on');
  }
  text(): string {
    return this.el.classList.contains('on') ? this.el.innerText : '';
  }
  destroy(): void {
    this.el.remove();
  }
}
