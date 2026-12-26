import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const g = 'window.__game';

// The copy that "Play Sojourner.bat" opens: one page, straight from the disk, with no server behind it.
test('the packed game plays from the disk, loads nothing else and keeps its save', async ({ page }) => {
  const game = pathToFileURL(resolve('play/Sojourner.html')).href, errors: string[] = [], outside: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => {
    if (!r.url().startsWith(game) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  const ready = (scene: string) => page.waitForFunction(`${g}?.ready?.() && ${g}.scene() === '${scene}'`, null, { timeout: 90000 });
  await page.goto(game + '?debug=1');
  await ready('title');
  // As a player starts: New game, past the intro card, onto the bridge.
  await page.getByText('New game').click();
  await page.locator('[data-screen=intro]').click();
  await ready('bridge');
  for (const planet of ['amara', 'korr']) {
    await page.evaluate(`${g}.goto('planet', { planet: '${planet}' })`);
    await ready('planet');
    await page.evaluate(`${g}.step(1)`);
    expect(await page.evaluate(`${g}.renderInfo().webgl`)).toBe(true);
  }
  // The save is there after closing the page and opening it again.
  await page.evaluate(`${g}.goto('systemMap')`);
  await ready('systemMap');
  await page.reload();
  await ready('title');
  await expect(page.getByText('Continue')).toBeEnabled();
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});
