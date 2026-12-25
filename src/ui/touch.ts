import './touch.css';
import { h } from './screens';
import { icon } from './icons';
import { TOUCH, TOUCH_BUTTONS, type TouchButton, type TouchMode } from '../data/touch';
import type { Action } from '../data/bindings';
import type { Input } from '../core/input';

interface Finger {
  kind: 'stick' | 'look' | 'button';
  /** Where it came down, and where it was last seen. */
  from: { x: number; y: number };
  x: number;
  y: number;
  act?: Action;
  el?: HTMLElement;
  look: boolean;
}

/**
 * Thumb controls. The left side of the screen is a stick that appears under the thumb, the right side turns the view,
 * and anything on screen marked data-act works as a button.
 */
export class TouchControls {
  private layer: HTMLElement;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private pads = {} as Record<TouchMode, HTMLElement>;
  private fingers = new Map<number, Finger>();
  private mode: TouchMode | null = null;
  private pinch = 0;
  /** Whether the latest touch went to the game's controls, not to a menu. */
  private took = false;
  constructor(
    private root: HTMLElement,
    private input: Input,
  ) {
    this.layer = h('div', 'layer touch');
    root.prepend(this.layer);
    this.stick = h('div', 'stick', undefined, this.layer);
    this.knob = h('i', '', undefined, this.stick);
    for (const m of Object.keys(TOUCH_BUTTONS) as TouchMode[]) {
      this.pads[m] = h('div', 'pad-' + m, undefined, this.layer);
      for (const b of TOUCH_BUTTONS[m]) this.button(b, this.pads[m]);
    }
    const turn = h('div', 'rotate', undefined, root);
    icon('phone', turn);
    h('div', '', 'Turn your phone sideways to play', turn);
    root.addEventListener('pointerdown', this.down);
    // A touch on the controls must not also click: the tap that opens the pause menu would land on the menu and close it.
    root.addEventListener('touchstart', (e) => this.took && e.cancelable && e.preventDefault(), { passive: false });
    window.addEventListener('pointermove', this.moved);
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    this.setMode(null);
  }
  private button(b: TouchButton, parent: HTMLElement): void {
    const el = h('div', 'tbtn ' + b.action, undefined, parent);
    el.dataset.act = b.action;
    if (b.toggle) el.dataset.toggle = '1';
    if (b.look) el.dataset.look = '1';
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', b.label);
    icon(b.icon, el);
  }

  /** Once per frame: which controls belong on screen now (null while a menu, a card or a conversation is up). */
  setMode(mode: TouchMode | null): void {
    const on = this.input.lastDevice === 'touch';
    this.root.classList.toggle('touching', on);
    const m = on ? mode : null;
    if (m === this.mode && this.layer.dataset.set) return;
    this.layer.dataset.set = '1';
    this.mode = m;
    this.letGo();
    this.layer.style.display = m ? '' : 'none';
    for (const k of Object.keys(this.pads) as TouchMode[]) this.pads[k].style.display = k === m ? '' : 'none';
  }
  private letGo(): void {
    this.fingers.clear();
    this.input.releaseTouch();
    this.stick.classList.remove('on', 'run');
    this.stick.style.left = this.stick.style.top = '';
    this.knob.style.transform = '';
    for (const e of this.root.querySelectorAll('[data-act].held')) e.classList.remove('held');
  }

  private down = (e: PointerEvent): void => {
    this.took = false;
    if (e.pointerType === 'mouse') return;
    this.input.lastDevice = 'touch';
    if (!this.mode) return;
    const t = this.input.touch, at = { x: e.clientX, y: e.clientY }, el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (el) {
      const act = el.dataset.act as Action;
      t.taps.add(act);
      if (el.dataset.toggle) {
        const on = !t.held.has(act);
        el.classList.toggle('held', on);
        if (on) t.held.add(act);
        else {
          t.held.delete(act);
          t.taps.delete(act);
        }
        this.fingers.set(e.pointerId, { kind: 'button', from: at, ...at, look: true });
      } else {
        t.held.add(act);
        el.classList.add('held');
        this.fingers.set(e.pointerId, { kind: 'button', from: at, ...at, act, el, look: !!el.dataset.look });
      }
    } else if (e.target === this.layer) {
      const left = at.x < window.innerWidth * TOUCH.stickSide && ![...this.fingers.values()].some((f) => f.kind === 'stick');
      this.fingers.set(e.pointerId, { kind: left ? 'stick' : 'look', from: at, ...at, look: !left });
      if (left) {
        this.stick.classList.add('on');
        this.stick.style.left = at.x + 'px';
        this.stick.style.top = at.y + 'px';
      }
      this.pinch = this.spread();
    } else return;
    this.took = true;
    e.preventDefault();
  };
  private moved = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const t = this.input.touch, dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    if (f.kind === 'stick') this.steer(f);
    else if (this.mode === 'map') this.zoom();
    else if (f.look) {
      t.look.x += dx;
      t.look.y += dy;
    }
  };
  private steer(f: Finger): void {
    const t = this.input.touch, x = (f.x - f.from.x) / TOUCH.radius, y = (f.y - f.from.y) / TOUCH.radius, d = Math.hypot(x, y), run: Action = this.mode === 'map' ? 'boost' : 'sprint';
    const k = d < TOUCH.dead ? 0 : (Math.min(1, d) - TOUCH.dead) / (1 - TOUCH.dead) / d;
    t.move = { x: x * k, y: -y * k };
    const fast = d > TOUCH.sprintAt;
    if (fast !== t.held.has(run)) {
      if (fast) {
        t.held.add(run);
        t.taps.add(run);
      } else t.held.delete(run);
      this.stick.classList.toggle('run', fast);
    }
    const s = Math.min(1, 1 / Math.max(d, 1e-3)) * TOUCH.radius;
    this.knob.style.transform = 'translate(' + (x * s).toFixed(1) + 'px,' + (y * s).toFixed(1) + 'px)';
  }
  private spread(): number {
    const l = [...this.fingers.values()].filter((f) => f.kind === 'look');
    return l.length === 2 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0;
  }
  private zoom(): void {
    const d = this.spread();
    if (!d || !this.pinch) return;
    const r = d / this.pinch;
    if (r > TOUCH.pinchStep || r < 1 / TOUCH.pinchStep) {
      this.input.touch.taps.add(r > 1 ? 'zoomIn' : 'zoomOut');
      this.pinch = d;
    }
  }
  private up = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    const t = this.input.touch;
    if (f.act) t.held.delete(f.act);
    f.el?.classList.remove('held');
    if (f.kind === 'stick') {
      t.move = { x: 0, y: 0 };
      t.held.delete('sprint');
      t.held.delete('boost');
      this.stick.classList.remove('on', 'run');
      this.stick.style.left = this.stick.style.top = '';
      this.knob.style.transform = '';
    }
    this.pinch = this.spread();
  };
}
