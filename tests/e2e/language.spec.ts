import { expect, test } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

test('Sprache lässt sich umschalten und bleibt gespeichert', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, '☰');
  await clickText(page, 'Deutsch', 'Sprache');
  await clickText(page, '×');
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await clickText(page, 'New Campaign');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Begin campaign');
  await waitForScene(page, 'Map');
  // nach dem Neuladen weiter Englisch
  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await clickText(page, '☰');
  await clickText(page, 'English', 'Language');
  await clickText(page, '×');
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});

test('ohne Einstellung gilt die Systemsprache', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'New Run');
  await waitForScene(page, 'Deploy');
  expect(errors).toEqual([]);
  await ctx.close();
});
