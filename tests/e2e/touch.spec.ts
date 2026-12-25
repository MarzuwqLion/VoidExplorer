import { test, expect, type CDPSession, type Page } from '@playwright/test';
import { boot, gotoScene, step, shot, errorsOf } from './helpers';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

const run = <T>(page: Page, code: string): Promise<T> => page.evaluate(code) as Promise<T>;
type P = { x: number; y: number; id: number };
const send = (c: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: P[]): Promise<unknown> => c.send('Input.dispatchTouchEvent', { type, touchPoints: points });
/** Middle of an element on screen. */
async function mid(page: Page, sel: string, id: number): Promise<P> {
  const b = (await page.locator(sel).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
}

test('thumb controls walk, turn, fire, reload, swap and pause', async ({ page }) => {
  await boot(page);
  await gotoScene(page, 'planet', { planet: 'korr' });
  await page.evaluate(() => (window as any).__game.god(true));
  const c = await page.context().newCDPSession(page);
  await step(page, 0.4);
  expect(await run(page, '__game.input.device()')).toBe('touch');
  await expect(page.locator('.tbtn.fire')).toBeVisible();
  // Left thumb pushes forward while the right thumb turns the view.
  const at = await run<{ x: number; z: number }>(page, '({ x: __game.game.scene.world.player.pos.x, z: __game.game.scene.world.player.pos.z })');
  const yaw = await run<number>(page, '__game.game.scene.world.cam.yaw');
  await send(c, 'touchStart', [{ x: 150, y: 280, id: 1 }]);
  await send(c, 'touchMove', [{ x: 150, y: 236, id: 1 }]);
  await step(page, 0.8);
  await send(c, 'touchStart', [{ x: 150, y: 236, id: 1 }, { x: 520, y: 170, id: 2 }]);
  await send(c, 'touchMove', [{ x: 150, y: 236, id: 1 }, { x: 620, y: 170, id: 2 }]);
  await step(page, 0.2);
  const now = await run<{ x: number; z: number }>(page, '({ x: __game.game.scene.world.player.pos.x, z: __game.game.scene.world.player.pos.z })');
  expect(Math.hypot(now.x - at.x, now.z - at.z)).toBeGreaterThan(1.5);
  const turned = await run<number>(page, '__game.game.scene.world.cam.yaw');
  expect(Math.abs(turned - yaw)).toBeGreaterThan(15);
  // Past the ring: sprint.
  await send(c, 'touchMove', [{ x: 150, y: 190, id: 1 }, { x: 620, y: 170, id: 2 }]);
  await step(page, 0.6);
  expect(await run(page, '__game.game.input.down("sprint")')).toBe(true);
  await send(c, 'touchEnd', []);
  await step(page, 0.3);
  expect(await run(page, 'Math.hypot(__game.game.input.move.x, __game.game.input.move.y)')).toBe(0);
  // Fire until the magazine drops, then reload.
  const mag = (): Promise<number> => run(page, '__game.game.scene.combat.weapons.slot.mag');
  const full = await mag();
  const fire = await mid(page, '.tbtn.fire', 3);
  await send(c, 'touchStart', [fire]);
  await step(page, 0.4);
  await shot(page, 'M28/fight.png');
  await send(c, 'touchEnd', []);
  expect(await mag()).toBeLessThan(full);
  await send(c, 'touchStart', [await mid(page, '.tbtn.reload', 4)]);
  await send(c, 'touchEnd', []);
  await step(page, 3.5);
  expect(await mag()).toBe(full);
  // Aim stays on until tapped again; tapping a weapon draws it.
  for (const want of [true, false]) {
    await send(c, 'touchStart', [await mid(page, '.tbtn.aim', 5)]);
    await send(c, 'touchEnd', []);
    await step(page, 0.3);
    expect(await run(page, '__game.game.input.down("aim")')).toBe(want);
  }
  const before = await page.locator('.hud-wpn .slot.on').getAttribute('data-act');
  const other = before === 'weapon1' ? 'weapon2' : 'weapon1';
  await send(c, 'touchStart', [await mid(page, '[data-act=' + other + ']', 6)]);
  await send(c, 'touchEnd', []);
  await step(page, 1);
  expect(await page.locator('.hud-wpn .slot.on').getAttribute('data-act')).toBe(other);
  // Pause and carry on, by finger.
  await send(c, 'touchStart', [await mid(page, '.pad-fight .tbtn.pause', 7)]);
  await send(c, 'touchEnd', []);
  await step(page, 0.2);
  await expect(page.getByText('Paused')).toBeVisible();
  await expect(page.locator('.tbtn.fire')).toBeHidden();
  await page.getByText('Resume').tap();
  await step(page, 0.2);
  await expect(page.locator('.tbtn.fire')).toBeVisible();
  expect(errorsOf(page)).toEqual([]);
});

test('talking, flying and landing work by touch alone', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => localStorage.clear());
  const c = await page.context().newCDPSession(page);
  await gotoScene(page, 'bridge');
  await page.evaluate(() => (window as any).__game.teleport(1.6, 0.05, 0.2));
  await step(page, 0.3);
  await expect(page.locator('.hud-prompt')).toContainText('Tap');
  await send(c, 'touchStart', [await mid(page, '.hud-prompt', 1)]);
  await step(page, 0.1);
  await send(c, 'touchEnd', []);
  await step(page, 0.2);
  expect(await run(page, '__game.info().inDialogue')).toBe(true);
  for (let i = 0; i < 40 && (await run(page, '__game.info().inDialogue')); i++) {
    const leave = page.locator('.choice', { hasText: "I'll take the helm." });
    if (await leave.count()) await leave.tap();
    else if (await page.locator('.choice').count()) await page.locator('.choice').first().tap();
    else await page.locator('.dlg .line').tap();
    await step(page, 0.3);
  }
  expect(await run(page, '__game.state().flags.briefed')).toBe(true);
  // The map: steer with the left thumb, then land from the survey card.
  await gotoScene(page, 'systemMap', { fromBridge: true });
  await step(page, 0.3);
  const x = await run<number>(page, '__game.info().speed');
  await send(c, 'touchStart', [{ x: 150, y: 280, id: 1 }]);
  await send(c, 'touchMove', [{ x: 190, y: 250, id: 1 }]);
  await step(page, 1);
  expect(await run<number>(page, '__game.info().speed')).toBeGreaterThan(x);
  await send(c, 'touchEnd', []);
  const zoom = await run<number>(page, '__game.info().zoom');
  await send(c, 'touchStart', [{ x: 500, y: 200, id: 2 }, { x: 560, y: 200, id: 3 }]);
  await send(c, 'touchMove', [{ x: 440, y: 200, id: 2 }, { x: 620, y: 200, id: 3 }]);
  await step(page, 0.1);
  await send(c, 'touchEnd', []);
  expect(await run<number>(page, '__game.info().zoom')).toBeLessThan(zoom);
  await page.evaluate(() => (window as any).__game.teleportShipTo('korr'));
  await step(page, 0.4);
  await page.waitForTimeout(500);
  await shot(page, 'M28/map.png');
  await send(c, 'touchStart', [await mid(page, '.survey .land', 4)]);
  await send(c, 'touchEnd', []);
  await step(page, 0.2);
  expect(await run(page, '__game.info().phase')).not.toBe('fly');
  expect(errorsOf(page)).toEqual([]);
});

test('every screen fits a phone held sideways', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => localStorage.clear());
  /** Anything with words cut off by the screen edge (lists that scroll are checked for reach instead). */
  const cut = (): Promise<string[]> =>
    page.evaluate(() => {
      const bad: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>('#ui *')) {
        const b = e.getBoundingClientRect();
        if (!e.childElementCount && e.textContent?.trim() && b.width > 1 && e.offsetParent && getComputedStyle(e).visibility !== 'hidden') {
          const list = e.closest<HTMLElement>('.screen');
          const scrolls = !!list && list.scrollHeight > list.clientHeight + 1;
          if (b.left < -1 || b.right > innerWidth + 1 || (!scrolls && (b.top < -1 || b.bottom > innerHeight + 1))) bad.push(e.className + ' ' + e.textContent!.slice(0, 30));
        }
      }
      return bad;
    });
  await page.waitForTimeout(400);
  expect(await cut(), 'title').toEqual([]);
  await shot(page, 'M28/title.png');
  for (const name of ['Controls', 'Settings']) {
    await page.getByText(name).tap();
    await page.waitForTimeout(350);
    expect(await cut(), name).toEqual([]);
    // The way out is in reach without scrolling.
    const back = (await page.getByText('Back', { exact: true }).boundingBox())!;
    expect(back.y + back.height).toBeLessThanOrEqual(391);
    await shot(page, 'M28/' + name.toLowerCase() + '.png');
    await page.getByText('Back', { exact: true }).tap();
  }
  await gotoScene(page, 'bridge');
  await page.evaluate(() => (window as any).__game.give('alloy', 9));
  await page.evaluate(() => (window as any).__game.game.scene.world.interactables.find((i: any) => i.id === 'terminal').onUse());
  await step(page, 0.1);
  await page.waitForTimeout(350);
  expect(await cut(), 'upgrades').toEqual([]);
  await shot(page, 'M28/upgrades.png');
  await gotoScene(page, 'end');
  await page.waitForTimeout(1800);
  expect(await cut(), 'end').toEqual([]);
  // Held upright, the game asks to be turned.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Turn your phone sideways to play')).toBeVisible();
  expect(errorsOf(page)).toEqual([]);
});
