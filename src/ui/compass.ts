import { h } from './screens';
import { icon, type IconName } from './icons';

export type MarkerKind = 'obj' | 'alloy' | 'biomass' | 'isotopes' | 'enemy';
export interface CompassMarker {
  bearing: number;
  kind: MarkerKind;
  dist?: number;
}
/** Degrees shown across the strip. */
const SPAN = 120;
const NAMES: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

/** Heading strip. Its marks are made once and moved, so turning costs no layout. */
export class Compass {
  readonly el: HTMLElement;
  private ticks: [number, HTMLElement][] = [];
  private pool: Record<MarkerKind, { el: HTMLElement; text: HTMLElement; shown: string }[]> = { obj: [], alloy: [], biomass: [], isotopes: [], enemy: [] };
  private width = 0;
  private measured = -1;
  constructor(parent: HTMLElement) {
    this.el = h('div', 'hud-compass planet-only quiet', undefined, parent);
    for (let b = 0; b < 360; b += 15) {
      const n = NAMES[b];
      this.ticks.push([b, h('div', 'tick' + (!n ? ' small' : n.length === 1 ? ' main' : ''), n ?? '', this.el)]);
    }
  }
  /** Facing 0 is north (-Z); positive yaw turns left, to the west. */
  update(yawDeg: number, markers: CompassMarker[]): void {
    if (this.measured !== window.innerWidth) {
      this.measured = window.innerWidth;
      this.width = this.el.clientWidth || 500;
    }
    for (const [b, el] of this.ticks) this.place(el, b + yawDeg);
    const used: Record<MarkerKind, number> = { obj: 0, alloy: 0, biomass: 0, isotopes: 0, enemy: 0 };
    for (const m of markers) {
      const pool = this.pool[m.kind], i = used[m.kind]++;
      if (!pool[i]) {
        const el = h('div', 'mk ' + m.kind, undefined, this.el);
        icon(m.kind === 'obj' ? 'objective' : (m.kind as IconName), el);
        pool[i] = { el, text: h('span', '', '', el), shown: '' };
      }
      const text = m.dist === undefined ? '' : Math.round(m.dist) + ' m';
      if (pool[i].shown !== text) pool[i].text.textContent = pool[i].shown = text;
      this.place(pool[i].el, m.bearing + yawDeg);
    }
    for (const k of Object.keys(used) as MarkerKind[]) for (let i = used[k]; i < this.pool[k].length; i++) this.pool[k][i].el.style.display = 'none';
  }
  private place(el: HTMLElement, angle: number): void {
    const d = ((((angle + 180) % 360) + 360) % 360) - 180, on = Math.abs(d) < SPAN / 2;
    el.style.display = on ? '' : 'none';
    if (on) el.style.transform = 'translateX(' + ((0.5 + d / SPAN) * this.width).toFixed(1) + 'px)';
  }
}
