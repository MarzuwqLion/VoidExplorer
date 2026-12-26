import { Game } from './core/game';
import { TitleScene } from './scenes/title';
import { installDebugApi } from './debug/api';
import { DebugPanel } from './debug/panel';
import { registerScenes } from './scenes/registry';
import { BOOT_STEPS, NAMES } from './data/names';
import { display } from './ui/lettering';

document.title = NAMES.game;
const boot = document.getElementById('boot');
const bootName = boot?.querySelector('.name');
if (bootName) display('div', NAMES.game, bootName as HTMLElement, { planet: true });

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const game = new Game(canvas, ui);
const bootStep = boot?.querySelector('.step');
let doing = '';
game.onBoot = (step) => {
  doing = step;
  if (bootStep) bootStep.textContent = step;
};

/** Put a plain explanation over the page in place of an empty or frozen screen. */
function explain(text: string): void {
  const card = document.getElementById('boot') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'boot' }));
  card.classList.remove('done');
  card.innerHTML = '';
  const msg = document.createElement('div');
  msg.className = 'msg';
  msg.textContent = text;
  card.appendChild(msg);
}
// A driver that hangs or is restarted takes the picture with it; say so, with the step it happened in.
canvas.addEventListener('webglcontextlost', () => explain(BOOT_STEPS.lost(doing)));
game.register('title', (g) => new TitleScene(g));
registerScenes(game);

const params = new URLSearchParams(location.search);
const debugOn = import.meta.env.DEV || params.get('debug') === '1';
if (debugOn) {
  installDebugApi(game);
  const panel = new DebugPanel(game);
  if (params.get('debug') === '1') panel.toggle(true);
}
void game.start().then(() => {
  if (!boot) return;
  if (!game.webgl) return explain(BOOT_STEPS.noWebgl);
  doing = '';
  boot.classList.add('done');
  // Only if it is still the loading card: a driver failure may have put its message here in the meantime.
  setTimeout(() => boot.classList.contains('done') && boot.remove(), 700);
});
