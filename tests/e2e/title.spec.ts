import { test, expect } from '@playwright/test';
import { boot, litFraction, shot, errorsOf } from './helpers';

test('title screen loads with WebGL and is not blank', async ({ page }) => {
  await boot(page);
  expect(await page.evaluate(() => (window as any).__game.scene())).toBe('title');
  expect(await page.evaluate(() => (window as any).__game.renderInfo().webgl)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.getByText('New game')).toBeVisible();
  await shot(page, 'M0/title.png');
  expect(await litFraction(page)).toBeGreaterThan(0.01);
  expect(errorsOf(page)).toEqual([]);
});

test('the loading card counts the surfaces as they are made and lifts once the title is drawn', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.__steps = [];
    new MutationObserver(() => {
      const s = document.querySelector('#boot .step')?.textContent;
      if (s && w.__steps[w.__steps.length - 1] !== s) w.__steps.push(s);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await boot(page);
  const steps: string[] = await page.evaluate(() => (window as any).__steps);
  const counts = steps.map((s) => /^Preparing surfaces (\d+) of (\d+)$/.exec(s)).filter((m) => m !== null).map((m) => [Number(m[1]), Number(m[2])]);
  // The count starts at none and only ever rises: it is surfaces finished by the graphics card, not surfaces queued.
  expect(counts.length).toBeGreaterThan(5);
  expect(counts[0][0]).toBe(0);
  for (let i = 1; i < counts.length; i++) expect(counts[i][0]).toBeGreaterThan(counts[i - 1][0]);
  expect(new Set(counts.map((c) => c[1])).size).toBe(1);
  expect(counts[counts.length - 1][0]).toBeLessThan(counts[0][1]);
  expect(steps[steps.length - 1]).toBe('Opening the title screen');
  // Every surface got a program of its own; one program for all of them is what froze Chrome on Windows.
  expect(await page.evaluate(() => (window as any).__game.scene())).toBe('title');
  expect(await litFraction(page)).toBeGreaterThan(0.01);
  expect(errorsOf(page)).toEqual([]);
});
