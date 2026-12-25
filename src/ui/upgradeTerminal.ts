import './terminal.css';
import type { Game } from '../core/game';
import { h, type Screen } from './screens';
import { icon, type IconName } from './icons';
import { display } from './lettering';
import type { Input } from '../core/input';
import { UPGRADES, UPGRADE_ORDER, UPGRADE_PITCH } from '../data/upgrades';
import { NAMES, type ResourceId, type UpgradeId } from '../data/names';

/** Picture for each upgrade. */
const PICTURE: Record<UpgradeId, IconName> = { shield: 'shield', mags: 'mags', medic: 'medkit' };

/** Upgrade terminal panel: three one-time upgrades, costs and resources on hand. */
export class UpgradeTerminal implements Screen {
  el: HTMLElement;
  private sel = 0;
  private rows: HTMLElement[] = [];
  constructor(private game: Game) {
    this.el = h('div', 'screen wide shop', undefined, game.ui.modal);
    this.el.dataset.screen = 'terminal';
    this.render();
  }
  private render(): void {
    const s = this.game.state;
    this.el.innerHTML = '';
    const t = h('div', 'term interactive', undefined, this.el), top = h('div', 'top', undefined, t), head = h('div', '', undefined, top);
    display('h2', 'Upgrades', head);
    const say = h('div', 'say', undefined, head);
    h('b', '', NAMES.crew.quartermaster.short + ' ', say);
    say.append(UPGRADE_PITCH);
    const stock = h('div', 'stock', undefined, top);
    for (const r of Object.keys(NAMES.resources) as ResourceId[]) {
      const sp = h('span', r, undefined, stock);
      icon(r, sp);
      h('b', '', String(s.data.resources[r]), sp);
      h('small', '', NAMES.resources[r], sp);
    }
    const offers = h('div', 'offers', undefined, t);
    this.rows = UPGRADE_ORDER.map((id, i) => {
      const u = UPGRADES[id], has = s.hasUpgrade(id);
      const o = h('div', 'offer' + (i === this.sel ? ' sel' : '') + (has ? ' has' : ''), undefined, offers);
      o.dataset.upgrade = id;
      icon(PICTURE[id], o);
      h('div', 'nm', NAMES.upgrades[id], o);
      h('div', 'eff', u.effect, o);
      if (has) {
        const got = h('div', 'owned', undefined, o);
        icon('check', got);
        h('span', '', 'Installed', got);
      } else {
        const cost = h('div', 'cost', undefined, o);
        for (const r of Object.keys(u.cost) as ResourceId[]) {
          const c = h('span', r + (s.data.resources[r] < u.cost[r]! ? ' short' : ''), undefined, cost);
          icon(r, c);
          h('span', '', s.data.resources[r] + ' / ' + u.cost[r], c);
        }
        const b = h('button', '', s.canAfford(id) ? 'Install' : 'Not enough materials', o);
        b.disabled = !s.canAfford(id);
        b.addEventListener('click', () => this.buy(i));
      }
      o.addEventListener('mouseenter', () => this.select(i));
      return o;
    });
    const cb = h('button', 'item', 'Close', h('div', 'menu close', undefined, t));
    cb.addEventListener('click', () => this.close());
  }
  private select(i: number): void {
    this.sel = i;
    this.rows.forEach((r, j) => r.classList.toggle('sel', j === i));
  }
  buy(i: number): boolean {
    const id = UPGRADE_ORDER[i];
    if (this.game.state.buy(id)) {
      this.game.audio.play('ui_confirm');
      this.game.ui.toast(NAMES.upgrades[id] + ' installed', 'check');
      this.render();
      return true;
    }
    this.game.audio.play('ui_back');
    return false;
  }
  private close(): void {
    this.game.audio.play('ui_back');
    this.game.ui.pop();
  }
  update(input: Input): void {
    const n = UPGRADE_ORDER.length;
    if (input.pressed('menuUp') || input.pressed('menuLeft')) this.select((this.sel + n - 1) % n);
    if (input.pressed('menuDown') || input.pressed('menuRight')) this.select((this.sel + 1) % n);
    if (input.pressed('confirm')) {
      input.consume('confirm');
      this.buy(this.sel);
    }
    if (input.pressed('back')) {
      input.consume('back');
      this.close();
    }
  }
  destroy(): void {
    this.el.remove();
  }
}

export function openUpgradeTerminal(game: Game): void {
  if (game.ui.top()) return;
  game.audio.play('ui_open');
  game.ui.push(new UpgradeTerminal(game));
}
