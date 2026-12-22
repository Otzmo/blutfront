import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickText, settle, waitForScene } from './helpers';

const fixture = (name: string) => readFileSync(new URL(`../fixtures/savegames/${name}`, import.meta.url), 'utf8');

async function startWith(page: Page, entries: Record<string, string>) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Vor jedem Skript der Seite und nur beim ersten Laden: so liest das Spiel die Stände nie vorher.
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem('e2e.seeded')) return;
    sessionStorage.setItem('e2e.seeded', '1');
    localStorage.clear();
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
  }, entries);
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 1500);
  return errors;
}

test('alter Spielstand (Kampagne, Profil, Einstellungen) lädt nach dem Update', async ({ page }) => {
  const errors = await startWith(page, {
    'blutfront.campaign.v1': fixture('run-kampagne-v2.json'),
    'blutfront.profile.v2': fixture('profile-v0.json'),
    'blutfront.mode': 'kampagne',
    'blutfront.muted': '1',
    'blutfront.build': '1797577785000',
  });
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? 'null') as unknown);
  expect(settings).toMatchObject({ muted: true, mode: 'kampagne' });
  expect(errors).toEqual([]);
});

test('beschädigter Spielstand: Sicherung wird geladen und gemeldet', async ({ page }) => {
  const errors = await startWith(page, {
    'blutfront.run.v2': '{kaputt',
    'blutfront.run.v2.bak': fixture('run-wellen-v2.json'),
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        type S = { children: { list: { type: string; text?: string }[] } };
        const g = (window as unknown as { __game: { scene: { getScene(k: string): S } } }).__game;
        return g.scene.getScene('Menu').children.list.some((o) => o.type === 'Text' && (o.text ?? '').includes('Sicherung'));
      }),
    )
    .toBe(true);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  expect(errors).toEqual([]);
});
