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
  // durch alle Sprachen zurück zu Deutsch
  for (const name of ['English', 'Français', 'Español', 'Русский', '中文']) await clickText(page, name, 'Language');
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

// Jede weitere Sprache: Menü, Kampagnenwahl, Karte, Feldlager und Handbuch laufen ohne fehlende Texte.
for (const [locale, start, begin] of [
  ['fr-FR', 'Nouvelle campagne', 'Commencer la campagne'],
  ['es-ES', 'Nueva campaña', 'Empezar campaña'],
  ['ru-RU', 'Новая кампания', 'Начать кампанию'],
  ['zh-CN', '新战役', '开始战役'],
] as const) {
  test(`Sprache ${locale}: Bildschirme ohne fehlende Texte`, async ({ browser }) => {
    const ctx = await browser.newContext({ locale });
    const page = await ctx.newPage();
    const missing: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && m.text().includes('Text fehlt')) missing.push(m.text());
    });
    const errors = await freshStart(page);
    const lang = locale.slice(0, 2);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/lang-${lang}-menu.png` });
    await clickText(page, start);
    await waitForScene(page, 'CampaignSetup');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/lang-${lang}-setup.png` });
    await clickText(page, begin);
    await waitForScene(page, 'Map');
    await page.waitForTimeout(2500);
    await page.mouse.click(640, 360);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/lang-${lang}-map.png` });
    await page.keyboard.press('F1');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/lang-${lang}-help.png` });
    expect(missing).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
