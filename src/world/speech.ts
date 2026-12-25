import { SPEECH, VISEMES } from '../data/speech';

export interface Lips {
  /** Jaw drop, 0 to 1. */
  open: number;
  /** Lip width, -1 pursed to 1 spread. */
  wide: number;
  /** Brow lift, 0 to 1. */
  brow: number;
}

/** Turns a written line into mouth movement, letter by letter at speaking pace, with rests at commas and full stops. */
export class Speech {
  readonly lips: Lips = { open: 0, wide: 0, brow: 0 };
  private line = '';
  /** Time (in letters) at which each letter is reached. */
  private at: number[] = [];
  private pos = 0;
  private i = 0;

  /** Start a line. The same line again is ignored, so this can be called every frame. */
  say(line: string): void {
    if (line === this.line) return;
    this.line = line;
    this.pos = this.i = 0;
    let t = 0;
    this.at = [...line].map((c) => {
      const from = t;
      t += /[.!?]/.test(c) ? SPEECH.stop : /[,;:]/.test(c) ? SPEECH.comma : 1;
      return from;
    });
  }
  get speaking(): boolean {
    return this.i < this.line.length;
  }
  update(dt: number): Lips {
    let open = 0, wide = 0, brow = 0;
    if (this.speaking) {
      this.pos += dt * SPEECH.pace;
      while (this.i + 1 < this.at.length && this.at[this.i + 1] <= this.pos) this.i++;
      if (this.i === this.at.length - 1 && this.pos > this.at[this.i] + 1) this.i++;
      const v = VISEMES[(this.line[this.i] ?? '').toLowerCase()];
      if (v) [open, wide] = v;
      // The brows go up toward the end of a question or an exclamation.
      const end = this.line.slice(this.i).search(/[.!?]/);
      if (end >= 0 && end < 22 && this.line[this.i + end] !== '.') brow = SPEECH.lift;
    }
    const L = this.lips, k = Math.min(1, dt * SPEECH.follow);
    L.open += (open * SPEECH.open - L.open) * k;
    L.wide += (wide - L.wide) * k * 0.8;
    L.brow += (brow - L.brow) * k * 0.3;
    return L;
  }
}
