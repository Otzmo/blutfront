// Kleinere Abläufe: Pause durch Fenster in der Schlacht, Rekord am Ende, Heldenwahl beim Sprachwechsel.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, freshStart, settle, waitForScene } from './helpers';

type Game = {
  scene: { getScene(k: string): Record<string, unknown>; getScenes(a: boolean): { scene: { start(k: string, d: object): void } }[] };
};
const tick = (page: Page) => page.evaluate(() => (window as unknown as { __game: Game }).__game.scene.getScene('Battle').simTick as number);

test('Schlacht steht still, solange Einstellungen oder Handbuch offen sind', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const run = readFileSync(new URL('../fixtures/savegames/run-wellen-v2.json', import.meta.url), 'utf8');
  await page.addInitScript((run) => {
    localStorage.clear();
    localStorage.setItem('blutfront.run.v2', run);
    localStorage.setItem('blutfront.settings', JSON.stringify({ version: 1, muted: true, mode: 'wellen' }));
  }, run);
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await expect.poll(() => tick(page), { timeout: 20_000 }).toBeGreaterThan(2);

  await clickText(page, '☰');
  const paused = await tick(page);
  await settle(page, 1200);
  expect(await tick(page)).toBe(paused);
  await clickText(page, 'Kriegshandbuch ▸', 'Hilfe');
  await settle(page, 400);
  const inHelp = await tick(page);
  await settle(page, 1200);
  expect(await tick(page)).toBe(inHelp);
  await clickText(page, '×');
  await expect.poll(() => tick(page)).toBeGreaterThan(inHelp + 2);
  expect(errors).toEqual([]);
});

test('Ende im Wellen-Modus: „Neuer Rekord!“ nur, wenn er übertroffen wurde', async ({ page }) => {
  const errors = await freshStart(page);
  for (const record of [true, false]) {
    await page.evaluate((record) => {
      const g = (window as unknown as { __game: Game }).__game;
      g.scene.getScenes(true)[0].scene.start('End', { wave: 3, faction: 'menschen', record });
    }, record);
    await waitForScene(page, 'End');
    await settle(page, 500);
    expect((await findText(page, 'Neuer Rekord!')) !== null).toBe(record);
  }
  expect(errors).toEqual([]);
});

test('Kampagnenstart: Heldenwahl bleibt beim Sprachwechsel', async ({ page }) => {
  const errors = await freshStart(page);
  await settle(page, 1200);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await settle(page, 800);
  const choice = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __game: Game }).__game.scene.getScene('CampaignSetup');
      return JSON.stringify([s.hero, s.difficulty]);
    });
  await clickText(page, 'Ritter · 185 Gold');
  await clickText(page, 'Kriegsherr');
  const before = await choice();
  expect(before).toContain('ritter');
  await clickText(page, '☰');
  await clickText(page, 'Deutsch', 'Sprache');
  await clickText(page, '×');
  await expect.poll(() => findText(page, 'Begin campaign')).not.toBeNull();
  expect(await choice()).toBe(before);
  expect(errors).toEqual([]);
});
