import './hud.css';
import { h } from './screens';
import { icon } from './icons';
import { keycap } from './keys';
import { display } from './lettering';
import { Compass, type CompassMarker } from './compass';
import { WEAPON_ORDER } from '../data/weapons';

const INF = '\u221e';

/** A radio call: a moving voice trace, who speaks, and the words. */
export function fillComms(el: HTMLElement, who: string, text: string): void {
  el.innerHTML = '';
  const w = h('div', 'who', undefined, el), v = h('span', 'wave', undefined, w);
  for (let i = 0; i < 4; i++) h('i', '', undefined, v);
  h('span', '', who, w);
  h('div', '', text, el);
}

/** HTML HUD for walking scenes. On the bridge only the objective and prompts show. */
export class Hud {
  readonly el: HTMLElement;
  private obj: HTMLElement;
  private comms: HTMLElement;
  private prompt: HTMLElement;
  private promptBar: HTMLElement;
  private sh: HTMLElement;
  private shGhost: HTMLElement;
  private shRow: HTMLElement;
  private shBar: HTMLElement;
  private shVal: HTMLElement;
  private hp: HTMLElement;
  private hpGhost: HTMLElement;
  private hpBar: HTMLElement;
  private hpVal: HTMLElement;
  private meta: HTMLElement;
  private pips: HTMLElement[] = [];
  private lastShield = -1;
  private lastBars = '';
  private wName: HTMLElement;
  private wIcon: HTMLElement;
  private wSig = '';
  private wAmmo: HTMLElement;
  private slots: HTMLElement[] = [];
  private compass: Compass;
  private boss: HTMLElement;
  private bossHp: HTMLElement;
  private bossArmor: HTMLElement;
  private bossArmorBar: HTMLElement;
  private bossName: HTMLElement;
  private xh: HTMLElement;
  private xhLines: HTMLElement[] = [];
  private blocked: HTMLElement;
  private hit: HTMLElement;
  private hint: HTMLElement;
  private vig: HTMLElement;
  private dmg: HTMLElement;
  private flash: HTMLElement;
  private death: HTMLElement;
  private banner: HTMLElement;
  private log: HTMLElement;
  private warn: HTMLElement;
  private warnText: HTMLElement;
  private objDist: HTMLElement | null = null;
  private commsT = 0;
  private hitT = 0;
  private bannerT = 0;
  objectiveText = '';
  commsText = '';
  promptText = '';

  constructor(parent: HTMLElement, mode: 'bridge' | 'planet') {
    this.el = h('div', 'layer hud ' + mode, undefined, parent);
    this.el.dataset.ui = 'hud';
    this.vig = h('div', 'hud-vig planet-only', undefined, this.el);
    this.obj = h('div', 'hud-obj quiet', undefined, this.el);
    this.comms = h('div', 'hud-comms planet-only', undefined, this.el);
    this.prompt = h('div', 'hud-prompt', undefined, this.el);
    this.prompt.dataset.act = 'interact';
    this.obj.dataset.act = 'objectives';
    this.promptBar = h('div', 'bar');
    const bars = h('div', 'hud-bars planet-only quiet', undefined, this.el);
    this.meta = h('div', 'meta', undefined, bars);
    this.meta.dataset.act = 'medkit';
    const row = (kind: 'shield' | 'health', cls: string): [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement] => {
      const r = h('div', 'row', undefined, bars);
      icon(kind, r);
      const bar = h('div', 'bar ' + cls, undefined, r);
      const ghost = h('div', 'ghost', undefined, bar);
      const fill = h('div', 'fill', undefined, bar);
      const val = h('span', 'val', '', r);
      return [r, bar, ghost, fill, val];
    };
    [this.shRow, this.shBar, this.shGhost, this.sh, this.shVal] = row('shield', 'sh');
    [, this.hpBar, this.hpGhost, this.hp, this.hpVal] = row('health', 'hp');
    const w = h('div', 'hud-wpn planet-only quiet', undefined, this.el);
    this.wName = h('div', 'name', '', w);
    const main = h('div', 'main', undefined, w);
    this.wIcon = h('div', '', undefined, main);
    this.wAmmo = h('div', 'ammo', '', main);
    const sl = h('div', 'slots', undefined, w);
    WEAPON_ORDER.forEach((id, i) => {
      const s = h('div', 'slot', String(i + 1), sl);
      s.dataset.act = 'weapon' + (i + 1);
      icon(id, s);
      this.slots.push(s);
    });
    this.compass = new Compass(this.el);
    this.boss = h('div', 'hud-boss planet-only quiet', undefined, this.el);
    this.bossName = h('div', '', '', this.boss);
    this.bossArmorBar = h('div', 'bar armor', undefined, this.boss);
    this.bossArmor = h('div', 'fill', undefined, this.bossArmorBar);
    this.bossHp = h('div', 'fill', undefined, h('div', 'bar', undefined, this.boss));
    this.xh = h('div', 'hud-xh planet-only quiet', undefined, this.el);
    h('i', 'dot', undefined, this.xh);
    for (let i = 0; i < 4; i++) this.xhLines.push(h('i', '', undefined, this.xh));
    this.blocked = h('div', 'blocked', undefined, this.xh);
    this.hit = h('div', 'hud-hit planet-only', undefined, this.el);
    for (let i = 0; i < 4; i++) {
      const l = h('i', '', undefined, this.hit);
      l.style.transform = 'translate(-50%,-50%) rotate(' + (45 + i * 90) + 'deg) translateX(0.7rem)';
    }
    this.hint = h('div', 'hud-hint planet-only', '', this.el);
    this.dmg = h('div', 'hud-dmg planet-only', undefined, this.el);
    this.flash = h('div', 'hud-flash', undefined, this.el);
    this.death = h('div', 'hud-death', undefined, this.el);
    this.banner = h('div', 'hud-banner', undefined, this.el);
    this.log = h('div', 'hud-log', undefined, this.el);
    this.log.dataset.act = 'objectives';
    this.warn = h('div', 'hud-warn', undefined, this.el);
    icon('warning', this.warn);
    this.warnText = h('span', '', '', this.warn);
  }

  /** While people talk, the combat read-outs clear off the picture. */
  setTalking(on: boolean): void {
    this.el.classList.toggle('talking', on);
  }

  private objBase = '';
  /** Sets the objective line. Returns true when the objective itself changed (not just its distance). */
  setObjective(text: string, dist?: number): boolean {
    let fresh = false;
    if (text !== this.objBase) {
      fresh = this.objBase !== '' && text !== '';
      this.objBase = text;
      if (fresh) {
        this.obj.classList.remove('new');
        void this.obj.offsetWidth;
        this.obj.classList.add('new');
      }
    }
    const far = dist !== undefined && dist > 3 ? Math.round(dist) + ' m' : '';
    const full = text + (far ? '  ' + far : '');
    if (full === this.objectiveText) return fresh;
    this.objectiveText = full;
    if (this.obj.dataset.text !== text) {
      this.obj.dataset.text = text;
      this.obj.innerHTML = '';
      this.objDist = null;
      if (!text) return fresh;
      icon('objective', this.obj);
      const t = h('div', '', undefined, this.obj);
      h('div', '', text, t);
      this.objDist = h('div', 'dist', '', t);
    }
    if (this.objDist) this.objDist.textContent = far;
    return fresh;
  }
  setPrompt(text: string | null, key = 'E', hold = 0): void {
    this.promptText = text ?? '';
    if (!text) {
      this.prompt.style.display = 'none';
      return;
    }
    this.prompt.style.display = 'flex';
    const sig = key + '|' + text;
    if (this.prompt.dataset.sig !== sig) {
      this.prompt.dataset.sig = sig;
      this.prompt.innerHTML = '';
      this.prompt.appendChild(this.promptBar);
      keycap(key, this.prompt);
      h('span', '', text, this.prompt);
    }
    this.promptBar.style.width = Math.round(hold * 100) + '%';
  }
  showComms(who: string, text: string, seconds = 6): void {
    this.commsText = who + ': ' + text;
    fillComms(this.comms, who, text);
    this.comms.classList.add('on');
    this.commsT = seconds;
  }
  setBars(shield: number, shieldMax: number, health: number, healthMax: number, medkits: number, medkitMax: number): void {
    const sig = [Math.ceil(shield), shieldMax, Math.ceil(health), healthMax, medkits, medkitMax].join('|');
    if (sig === this.lastBars) return;
    this.lastBars = sig;
    const sk = Math.max(0, shield / shieldMax), hk = Math.max(0, health / healthMax);
    this.sh.style.transform = 'scaleX(' + sk + ')';
    this.shGhost.style.transform = 'scaleX(' + sk + ')';
    this.hp.style.transform = 'scaleX(' + hk + ')';
    this.hpGhost.style.transform = 'scaleX(' + hk + ')';
    this.shBar.style.setProperty('--seg', 2500 / shieldMax + '%');
    this.hpBar.style.setProperty('--seg', 2500 / healthMax + '%');
    this.shRow.classList.toggle('out', shield <= 0);
    this.hpBar.classList.toggle('low', health <= 25);
    this.shVal.textContent = String(Math.ceil(shield));
    this.hpVal.textContent = String(Math.ceil(health));
    // Shield break: the row flashes once when the shield is knocked out.
    if (this.lastShield > 0 && shield <= 0) {
      this.shRow.classList.remove('broken');
      void this.shRow.offsetWidth;
      this.shRow.classList.add('broken');
    }
    this.lastShield = shield;
    while (this.pips.length < medkitMax) {
      const p = h('span', 'pip', undefined, this.meta);
      icon('medkit', p);
      this.pips.push(p);
    }
    while (this.pips.length > medkitMax) this.pips.pop()!.remove();
    this.pips.forEach((p, i) => p.classList.toggle('on', i < medkits));
    this.meta.title = 'Medkits ' + medkits + '/' + medkitMax;
  }
  setWeapon(name: string, mag: number, reserve: number | null, active: number, magSize = 0): void {
    const sig = [name, mag, reserve, active, magSize].join('|');
    if (sig === this.wSig) return;
    this.wSig = sig;
    if (this.wName.textContent !== name) {
      this.wName.textContent = name;
      this.wIcon.innerHTML = '';
      icon(WEAPON_ORDER[active], this.wIcon);
    }
    this.wAmmo.classList.toggle('low', magSize > 0 && mag > 0 && mag <= Math.ceil(magSize * 0.25));
    this.wAmmo.classList.toggle('empty', magSize > 0 && mag === 0);
    this.wAmmo.innerHTML = String(mag) + ' <small>/ ' + (reserve === null ? INF : reserve) + '</small>';
    this.slots.forEach((s, i) => s.classList.toggle('on', i === active));
  }
  /** Crosshair gap in pixels. */
  setCrosshair(gapPx: number, visible: boolean, blocked: boolean): void {
    this.xh.style.display = visible ? 'block' : 'none';
    const g = Math.max(3, gapPx);
    const L = 9;
    const set = (el: HTMLElement, x: number, y: number, w: number, hh: number) => {
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.width = w + 'px';
      el.style.height = hh + 'px';
    };
    set(this.xhLines[0], -1, -g - L, 2, L);
    set(this.xhLines[1], -1, g, 2, L);
    set(this.xhLines[2], -g - L, -1, L, 2);
    set(this.xhLines[3], g, -1, L, 2);
    this.blocked.style.display = blocked ? 'block' : 'none';
  }
  hitMarker(kind: 'hit' | 'kill' | 'head'): void {
    this.hit.className = 'hud-hit planet-only ' + kind;
    this.hit.dataset.kind = kind;
    this.hit.style.opacity = '1';
    this.hitT = kind === 'hit' ? 0.12 : 0.3;
  }
  lastHitKind(): string {
    return this.hit.dataset.kind ?? '';
  }
  setHint(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }
  setCompass(yawDeg: number, markers: CompassMarker[]): void {
    this.compass.update(yawDeg, markers);
  }
  setBoss(name: string | null, hp = 1, armor: number | null = null): void {
    this.boss.style.display = name ? 'block' : 'none';
    if (!name) return;
    if (this.boss.dataset.name !== name) {
      this.boss.dataset.name = name;
      this.bossName.innerHTML = '';
      display('div', name, this.bossName);
    }
    this.bossHp.style.transform = 'scaleX(' + Math.max(0, hp) + ')';
    this.bossArmorBar.style.display = armor === null ? 'none' : 'block';
    if (armor !== null) this.bossArmor.style.transform = 'scaleX(' + Math.max(0, armor) + ')';
  }
  /** Angle in degrees relative to view direction, 0 = in front, positive = right. */
  damageFrom(angle: number): void {
    const t = document.createElement('template');
    t.innerHTML = '<svg viewBox="-100 -100 200 200"><path d="M-32 -88A94 94 0 0 1 32 -88"/></svg>';
    const i = t.content.firstElementChild as SVGElement;
    i.style.transform = 'rotate(' + angle + 'deg)';
    this.dmg.appendChild(i);
    i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' });
    setTimeout(() => i.remove(), 950);
  }
  setLowHealth(on: boolean): void {
    this.vig.classList.toggle('on', on);
  }
  flashColor(color: string): void {
    this.flash.style.transition = 'none';
    this.flash.style.background = 'radial-gradient(ellipse at center, transparent 50%, ' + color + ')';
    this.flash.style.opacity = '0.8';
    requestAnimationFrame(() => {
      this.flash.style.transition = 'opacity 0.35s';
      this.flash.style.opacity = '0';
    });
  }
  setDeath(on: boolean): void {
    this.death.style.opacity = on ? '1' : '0';
  }
  showBanner(title: string, sub = '', seconds = 3.5): void {
    this.banner.innerHTML = '';
    display('div', title, this.banner);
    if (sub) h('div', 'where', sub, this.banner);
    this.banner.style.opacity = '1';
    this.bannerT = seconds;
  }
  setLog(open: boolean, title: string, items: { text: string; done: boolean }[]): void {
    this.log.style.display = open ? 'block' : 'none';
    if (!open) return;
    this.log.innerHTML = '';
    h('h3', '', title, this.log);
    const ul = h('ul', '', undefined, this.log);
    for (const it of items) {
      const li = h('li', it.done ? 'done' : '', undefined, ul);
      icon(it.done ? 'check' : 'next', li);
      h('span', '', it.text, li);
    }
  }
  setWarning(text: string | null): void {
    this.warn.style.display = text ? 'flex' : 'none';
    if (text && this.warnText.textContent !== text) this.warnText.textContent = text;
  }
  update(dt: number): void {
    if (this.commsT > 0 && (this.commsT -= dt) <= 0) this.comms.classList.remove('on');
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) this.hit.style.opacity = '0';
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner.style.opacity = '0';
  }
  destroy(): void {
    this.el.remove();
  }
}
