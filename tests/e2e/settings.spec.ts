import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? '{}') as Record<string, unknown>);

test('Einstellungen: Lautstärke, Vollbild, Kamerawackeln, Sprache – gespeichert', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Einstellungen');
  await clickText(page, '−', 'Musik');
  await clickText(page, '−', 'Musik');
  await expect.poll(async () => (await settings(page)).volume).toEqual({ master: 10, music: 8, sfx: 10 });

  await clickText(page, 'Aus', 'Vollbild');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await clickText(page, 'An', 'Vollbild');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);

  await clickText(page, 'An', 'Kamerawackeln in der Schlacht');
  await expect.poll(async () => (await settings(page)).shake).toBe(false);

  await clickText(page, 'Deutsch', 'Sprache');
  await clickText(page, '×');
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(800);
  await clickText(page, 'Settings');
  await clickText(page, 'English', 'Language');
  await clickText(page, '×');
  await page.waitForTimeout(800);

  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(800);
  const s = await settings(page);
  expect(s).toMatchObject({ volume: { music: 8 }, shake: false, fullscreen: false, language: 'de' });
  expect(errors).toEqual([]);
});

test('Einstellungen im Feldlager über das ☰-Menü, mit Controller schließbar', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(800);
  await clickText(page, '☰');
  await clickText(page, 'Einstellungen');
  await clickText(page, '+', 'Gesamtlautstärke');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(clickText(page, 'Gesamtlautstärke')).rejects.toThrow();
  expect(errors).toEqual([]);
});
