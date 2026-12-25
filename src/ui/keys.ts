import { h } from './screens';
import { icon, type IconName } from './icons';

/** One key or button cap. */
export function keycap(label: string, parent: HTMLElement): HTMLElement {
  return h('span', 'key', label, parent);
}
/** Text with keys in square brackets, such as "[Shift] hold", drawn as caps, and icon names in curly ones. */
export function keyText(markup: string, parent: HTMLElement): HTMLElement {
  const el = h('span', 'keys', undefined, parent);
  for (const part of markup.split(/(\[[^\]]+\]|\{\w+\})/)) {
    if (part.startsWith('[')) keycap(part.slice(1, -1), el);
    else if (part.startsWith('{')) icon(part.slice(1, -1) as IconName, el);
    else if (part.trim()) h('span', '', part.trim(), el);
  }
  return el;
}
