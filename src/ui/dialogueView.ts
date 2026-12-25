import './dialogue.css';
import { h } from './screens';
import { icon } from './icons';
import { keycap } from './keys';
import type { Input } from '../core/input';
import type { DialogueRunner } from '../core/dialogueRunner';
import { speakerName, speakerRole } from '../data/names';
import { DIALOGUE } from '../data/tuning';

/** Bottom dialogue panel: speaker name, typed line, vertical choice list. */
export class DialogueView {
  el: HTMLElement;
  private who: HTMLElement;
  private line: HTMLElement;
  private list: HTMLElement;
  private cont: HTMLElement;
  private contKey = '';
  private shown = 0;
  private nodeId = '';
  private sel = 0;
  private buttons: HTMLButtonElement[] = [];
  onTick: (() => void) | null = null;
  constructor(
    parent: HTMLElement,
    readonly runner: DialogueRunner,
    private glyph: (a: 'confirm') => string,
  ) {
    this.el = h('div', 'dlg', undefined, parent);
    this.el.dataset.ui = 'dialogue';
    const body = h('div', 'body', undefined, this.el);
    this.who = h('div', 'who', '', body);
    this.line = h('div', 'line', '', body);
    this.list = h('div', 'choices', undefined, body);
    this.cont = h('div', 'cont', '', body);
    this.el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('choice')) return;
      this.confirm();
    });
    this.sync();
  }
  get typing(): boolean {
    return !!this.runner.node && this.shown < this.runner.node.text.length;
  }
  /** The commander's answers are on screen. */
  get choosing(): boolean {
    return this.buttons.length > 0;
  }
  private sync(): void {
    const n = this.runner.node;
    if (!n) return;
    if (n.id !== this.nodeId) {
      this.nodeId = n.id;
      this.shown = 0;
      this.who.textContent = speakerName(n.speaker);
      const role = speakerRole(n.speaker);
      if (role) h('small', '', role, this.who);
      this.sel = 0;
      this.list.innerHTML = '';
      this.buttons = [];
    }
    this.line.textContent = n.text.slice(0, Math.floor(this.shown));
    const choices = this.runner.choices();
    if (!this.typing && choices.length && !this.buttons.length) {
      choices.forEach((c, i) => {
        const b = h('button', 'choice' + (this.runner.visited(c) ? ' visited' : ''), c.label, this.list);
        b.addEventListener('click', () => this.pick(i));
        b.addEventListener('mouseenter', () => this.highlight(i));
        this.buttons.push(b);
      });
      this.highlight(0);
    }
    const key = this.typing || choices.length ? '' : this.glyph('confirm');
    if (key === this.contKey) return;
    this.contKey = key;
    this.cont.innerHTML = '';
    if (key) {
      keycap(key, this.cont);
      icon('next', this.cont);
    }
  }
  private highlight(i: number): void {
    this.sel = i;
    this.buttons.forEach((b, j) => b.classList.toggle('sel', j === i));
  }
  private pick(i: number): void {
    this.runner.choose(i);
    this.sync();
  }
  confirm(): void {
    if (this.typing) {
      this.shown = this.runner.node!.text.length;
    } else if (this.runner.choices().length) {
      this.pick(this.sel);
      return;
    } else this.runner.advance();
    this.sync();
  }
  /** Choose by label (bot and tests). */
  chooseLabel(label: string): boolean {
    const i = this.runner.choices().findIndex((c) => c.label === label);
    if (i < 0) return false;
    this.shown = this.runner.node!.text.length;
    this.pick(i);
    return true;
  }
  update(input: Input, dt: number): void {
    const n = this.runner.node;
    if (!n) return;
    if (this.typing) {
      const before = Math.floor(this.shown);
      this.shown = Math.min(n.text.length, this.shown + DIALOGUE.charsPerSecond * dt);
      if (Math.floor(this.shown) !== before && before % 3 === 0) this.onTick?.();
    }
    if (this.buttons.length) {
      if (input.pressed('menuUp')) this.highlight((this.sel + this.buttons.length - 1) % this.buttons.length);
      if (input.pressed('menuDown')) this.highlight((this.sel + 1) % this.buttons.length);
    }
    if (input.pressed('back') && this.buttons.length) {
      input.consume('back');
      const labels = this.runner.choices().map((c) => c.label);
      const i = labels.includes('Goodbye') ? labels.indexOf('Goodbye') : labels.indexOf('Back');
      if (i >= 0) {
        this.pick(i);
        return;
      }
    }
    if (input.pressed('confirm') || input.pressed('interact')) {
      input.consume('confirm');
      input.consume('interact');
      this.confirm();
    }
    this.sync();
  }
  destroy(): void {
    this.el.remove();
  }
}
