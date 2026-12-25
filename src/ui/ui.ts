import './style.css';
import type { Input } from '../core/input';
import { h, type Screen } from './screens';
import { icon, type IconName } from './icons';
import { display } from './lettering';

/** Root of the HTML overlay. Holds layers, the modal stack, fades, toasts and cards. */
export class UI {
  readonly root: HTMLElement;
  readonly hud: HTMLElement;
  readonly world: HTMLElement;
  readonly overlay: HTMLElement;
  readonly modal: HTMLElement;
  private fadeEl: HTMLElement;
  private toastEl: HTMLElement;
  private stack: Screen[] = [];
  private resumeEl: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.world = h('div', 'layer world', undefined, root);
    this.hud = h('div', 'layer hud', undefined, root);
    this.overlay = h('div', 'layer overlay', undefined, root);
    this.toastEl = h('div', 'toasts', undefined, root);
    this.modal = h('div', 'layer modal', undefined, root);
    this.fadeEl = h('div', 'fade', undefined, root);
  }

  push(s: Screen): void {
    this.top()?.el.classList.add('under');
    this.stack.push(s);
    this.root.classList.add('modal');
  }
  pop(): void {
    this.stack.pop()?.destroy();
    this.top()?.el.classList.remove('under');
    this.root.classList.toggle('modal', this.stack.length > 0);
  }
  popAll(): void {
    while (this.stack.length) this.pop();
  }
  top(): Screen | undefined {
    return this.stack[this.stack.length - 1];
  }
  /** True when a modal screen blocks the simulation. */
  blocking(): boolean {
    const t = this.top();
    return !!t && !t.passthrough;
  }
  update(input: Input, dt: number): void {
    this.top()?.update(input, dt);
  }

  /** Fade to or from black. With a place, a card names where the player is headed if loading takes a moment. */
  fade(on: boolean, seconds = 0.4, to?: { name: string; note: string }): Promise<void> {
    if (on) {
      this.fadeEl.replaceChildren();
      if (to) {
        const card = h('div', 'bound', undefined, this.fadeEl);
        display('div', to.name, card);
        h('div', 'note', to.note, card);
        h('div', 'sweep', undefined, card);
      }
    }
    this.fadeEl.style.transitionDuration = seconds + 's';
    this.fadeEl.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, seconds * 1000));
  }
  isFaded(): boolean {
    return this.fadeEl.classList.contains('on');
  }

  toast(text: string, mark?: IconName, seconds = 2.5): void {
    const t = h('div', 'toast', undefined, this.toastEl);
    if (mark) icon(mark, t, mark);
    h('span', '', text, t);
    setTimeout(() => t.remove(), seconds * 1000);
    while (this.toastEl.children.length > 5) this.toastEl.firstElementChild?.remove();
  }
  toasts(): string[] {
    return [...this.toastEl.children].map((c) => c.textContent ?? '');
  }

  showResume(onClick: () => void): void {
    if (this.resumeEl) return;
    this.resumeEl = h('div', 'resume interactive', 'Click to resume', this.modal);
    this.resumeEl.addEventListener('click', () => {
      this.hideResume();
      onClick();
    });
  }
  hideResume(): void {
    this.resumeEl?.remove();
    this.resumeEl = null;
  }
  resumeShowing(): boolean {
    return !!this.resumeEl;
  }
}
