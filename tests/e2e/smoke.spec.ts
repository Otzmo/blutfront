import { expect, test } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

test('Spiel startet und zeigt das Hauptmenü', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('Wellen-Modus lässt sich neu starten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  expect(errors).toEqual([]);
});

test('Kampagne lässt sich neu starten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});

test('Spielstand bleibt nach Neuladen erhalten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});
