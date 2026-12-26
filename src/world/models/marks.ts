import { lettering } from '../../core/letterforms';
import type { Stroke } from '../sculpt/decal';

/** The Corps badge: the wedge of a ship over a line of horizon, which is painted in a second colour. */
export const BADGE: { wedge: Stroke[]; line: Stroke[] } = {
  wedge: [{ path: [[0, 1], [0.66, -0.36], [0.34, -0.58], [-0.34, -0.58], [-0.66, -0.36], [0, 1]], wide: 0.2 }, { path: [[0, 0.42], [0, -0.5]], wide: 0.16 }],
  line: [{ path: [[-0.72, -0.9], [0.72, -0.9]], wide: 0.2 }],
};
/** What raiders daub on their plates: a barred circle, crossed picks and a tally. */
export const DAUBS: readonly Stroke[][] = [
  [{ path: [[-0.75, -0.8], [0.7, 0.85]], wide: 0.3 }, { path: [[-0.7, 0.8], [0.78, -0.72]], wide: 0.26 }],
  [{ path: [[0.1, 0.9], [-0.7, 0.4], [-0.75, -0.45], [0.05, -0.9], [0.78, -0.35], [0.7, 0.5], [0.1, 0.9]], wide: 0.24 }, { path: [[-0.95, -0.2], [0.95, 0.12]], wide: 0.24 }],
  [{ path: [[-0.8, 0.8], [-0.76, -0.7]], wide: 0.2 }, { path: [[-0.3, 0.9], [-0.24, -0.8]], wide: 0.2 }, { path: [[0.22, 0.76], [0.26, -0.84]], wide: 0.2 }, { path: [[0.74, 0.86], [0.7, -0.7]], wide: 0.2 }, { path: [[-1, -0.3], [1, 0.24]], wide: 0.2 }],
];

/** A stencilled word in the game's display letters: 1 up and down from its middle, and `aspect` to each side. wide: stroke width as a share of the letters' height. */
export function stencil(text: string, wide = 0.15): { strokes: Stroke[]; aspect: number } {
  const l = lettering(text);
  if (!l) throw new Error('No letterform for ' + text);
  const strokes: Stroke[] = [], aspect = l.width / 100;
  let path: [number, number][] = [], x = 0, y = 0;
  const put = (): void => void path.push([x / 50 - aspect, 1 - y / 50]);
  const end = (): void => {
    if (path.length > 1) strokes.push({ path, wide: wide * 2 });
    path = [];
  };
  for (const [, c, a, b] of l.path.matchAll(/([MLHVZ])([-\d.]*),?([-\d.]*)/g)) {
    if (c === 'M') end();
    if (c === 'Z') path.push([...path[0]]);
    else {
      if (c !== 'V') x = Number(a);
      if (c === 'V') y = Number(a);
      else if (c !== 'H') y = Number(b);
      put();
    }
  }
  end();
  return { strokes, aspect };
}
