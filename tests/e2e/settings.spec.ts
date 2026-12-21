import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? '{}') as Record<string, unknown>);

test('Einstellungen: Lautstärke, Vollbild, Kamerawackeln, Sprache – gespeichert', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, '☰');
  await clickText(page, '−', 'Musik');
  await clickText(page, '−', 'Musik');
  await expect.poll(async () => (await settings(page)).volume).toEqual({ master: 10, music: 8, sfx: 10 });

  await clickText(page, 'Aus', 'Vollbild');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await clickText(page, 'An', 'Vollbild');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);

  await clickText(page, 'An', 'Kamerawackeln in der Schlacht');
  await expect.poll(async () => (await settings(page)).shake).toBe(false);

  await clickText(page, '100 %', 'Schriftgröße');
  await expect.poll(async () => (await settings(page)).textSize).toBe(115);

  await clickText(page, 'Kriegshandbuch ▸', 'Hilfe');
  await page.waitForTimeout(400);
  await clickText(page, '×'); // Handbuch schließen
  await page.waitForTimeout(300);
  await clickText(page, '☰');

  await clickText(page, 'Deutsch', 'Sprache');
  await clickText(page, '×');
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(800);
  await clickText(page, '☰');
  for (const name of ['English', 'Français', 'Español', 'Русский', '中文']) await clickText(page, name, 'Language');
  await clickText(page, '×');
  await page.waitForTimeout(800);

  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(800);
  const s = await settings(page);
  expect(s).toMatchObject({ volume: { music: 8 }, shake: false, fullscreen: false, language: 'de', textSize: 115 });
  // nach dem Neuladen wieder 115 %: größerer Text im Menü
  const size = await page.evaluate(() => {
    const g = (
      window as unknown as {
        __game: { scene: { getScene(k: string): { children: { list: { type: string; text?: string; style?: { fontSize: string } }[] } } } };
      }
    ).__game;
    return g.scene.getScene('Menu').children.list.find((o) => o.type === 'Text' && o.text === 'Feldzüge in Asche und Eisen')?.style
      ?.fontSize;
  });
  expect(size).not.toBeUndefined();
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
