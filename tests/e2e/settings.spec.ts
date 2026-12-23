import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, freshStart, settle, waitForScene } from './helpers';

const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? '{}') as Record<string, unknown>);

test('Einstellungen: Lautstärke, Vollbild, Kamerawackeln, Sprache – gespeichert', async ({ page }) => {
  const errors = await freshStart(page);
  await settle(page, 1500);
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
  await settle(page, 400);
  await clickText(page, '×'); // Handbuch schließen
  await settle(page, 300);
  await clickText(page, '☰');

  await clickText(page, 'Deutsch', 'Sprache');
  await clickText(page, '×');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, '☰');
  for (const name of ['English', 'Français', 'Español', 'Русский', '中文']) await clickText(page, name, 'Language');
  await clickText(page, '×');
  await settle(page, 800);

  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 800);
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
  await settle(page, 1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await clickText(page, '☰');
  await clickText(page, 'Einstellungen');
  await clickText(page, '+', 'Gesamtlautstärke');
  await page.keyboard.press('Escape');
  await settle(page, 300);
  await expect.poll(() => findText(page, 'Gesamtlautstärke')).toBeNull();
  expect(errors).toEqual([]);
});

test('Einstellungen: Grafikstufe wirkt sofort, bleibt gespeichert und sinkt bei Ruckeln von selbst', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const errors = await freshStart(page);
  /** Bildrate vortäuschen, damit der Test auf jedem Rechner gleich läuft. */
  const fps = (n: number) =>
    page.evaluate((n) => {
      const g = (window as unknown as { __game: { loop: object } }).__game;
      Object.defineProperty(g.loop, 'actualFps', { get: () => n, set: () => undefined, configurable: true });
    }, n);
  const width = () => page.evaluate(() => document.querySelector('canvas')!.width);
  await fps(60);
  await settle(page, 1200);
  await clickText(page, '☰');
  for (const [now, next, w] of [
    ['Hoch', 'mittel', 1600],
    ['Mittel', 'niedrig', 1280],
    ['Niedrig', 'hoch', 1920],
    ['Hoch', 'mittel', 1600],
  ] as const) {
    await clickText(page, now, 'Grafik');
    await expect.poll(width).toBe(w);
    await expect.poll(async () => (await settings(page)).quality).toBe(next);
  }
  await page.reload();
  await waitForScene(page, 'Menu');
  await fps(60);
  await expect.poll(width).toBe(1600);
  // zu langsam: das Spiel senkt die Stufe selbst, die gespeicherte Wahl bleibt
  await fps(20);
  await expect.poll(width, { timeout: 30_000 }).toBe(1280);
  expect((await settings(page)).quality).toBe('mittel');
  await clickText(page, '☰');
  await clickText(page, 'Grafik automatisch gesenkt, weil das Bild ruckelte.');
  expect(errors).toEqual([]);
});

test('Einstellungen: Lizenzen lesen und blättern, mit Tastatur schließbar, ohne GPL-Teil im Spiel', async ({ page }) => {
  const errors = await freshStart(page);
  await settle(page, 1500);
  await clickText(page, '☰');
  await clickText(page, 'Ansehen ▸', 'Lizenzen');
  await expect.poll(() => findText(page, 'Seite 1/1')).not.toBeNull();
  await page.screenshot({ path: 'test-results/lizenzen-phaser.png' });
  await clickText(page, 'Teile in Phaser');
  await page.screenshot({ path: 'test-results/lizenzen-teile.png' });
  await clickText(page, 'Weiter ›');
  await expect.poll(() => findText(page, 'Seite 1/1')).toBeNull();
  await page.screenshot({ path: 'test-results/lizenzen-seite2.png' });
  // Tastatur: Schließen-Knopf ist das erste Ziel, darunter die Liste
  await page.keyboard.press('ArrowDown');
  await settle(page, 200);
  await page.screenshot({ path: 'test-results/lizenzen-tastatur.png' });
  await page.keyboard.press('Escape');
  await settle(page, 300);
  await expect.poll(() => findText(page, 'Teile in Phaser')).toBeNull();
  // Der Video-Ersatzteil aus Phaser (GPL) darf nicht ausgeliefert werden
  const code = await page.evaluate(async () => {
    const urls = [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.src);
    return (await Promise.all(urls.map((u) => fetch(u).then((r) => r.text())))).join('\n');
  });
  expect(code.length).toBeGreaterThan(500_000);
  expect(code).not.toContain('_rvfcpolyfillmap');
  expect(errors).toEqual([]);
});
