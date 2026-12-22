// Abläufe aus der großen Prüfung im Dezember 2026, die einmal falsch waren.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, settle, waitForScene } from './helpers';

type Run = {
  seed: number;
  squads: { id: number; xp?: number; leader?: boolean }[];
  campaign: Record<string, unknown> & { region: number };
};
const run = () => JSON.parse(readFileSync(new URL('../fixtures/savegames/run-kampagne-v2.json', import.meta.url), 'utf8')) as Run;

/** Startet mit diesem Feldzug auf der Karte; das Neuladen behält den Spielstand. */
async function openMap(page: Page, r: Run) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(
    ([run, settings]) => {
      if (sessionStorage.getItem('e2e.seeded')) return;
      sessionStorage.setItem('e2e.seeded', '1');
      localStorage.clear();
      localStorage.setItem('blutfront.campaign.v1', run);
      localStorage.setItem('blutfront.settings', settings);
    },
    [
      JSON.stringify(r),
      JSON.stringify({ version: 1, muted: true, mode: 'kampagne', chapterSeen: `${r.seed}:${r.campaign.region}` }),
    ] as const,
  );
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  await settle(page, 1200);
  return errors;
}

test('Aufgeben: mehrfaches Klicken schreibt den Ruhm nur einmal gut', async ({ page }) => {
  const r = run();
  delete r.campaign.target;
  r.campaign.fame = 7;
  const errors = await openMap(page, r);
  await clickText(page, 'Aufgeben');
  const at = (await findText(page, 'Wirklich?'))!;
  for (let i = 0; i < 6; i++) await page.mouse.click(at.x, at.y, { delay: 20 });
  await waitForScene(page, 'End');
  const fame = await page.evaluate(
    () => (JSON.parse(localStorage.getItem('blutfront.profile.v2')!) as { fame: { menschen: number } }).fame.menschen,
  );
  expect(fame).toBe(7);
  expect(errors).toEqual([]);
});

test('Schmiede: die Wahl ist nach dem Neuladen noch da', async ({ page }) => {
  const r = run();
  delete r.campaign.target;
  r.campaign.forge = true;
  for (const q of r.squads) if (!q.leader) q.xp = 0;
  const errors = await openMap(page, r);
  await expect.poll(() => findText(page, 'Schmiede: wer steigt auf?')).not.toBeNull();
  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  await expect.poll(() => findText(page, 'Schmiede: wer steigt auf?')).not.toBeNull();
  expect(errors).toEqual([]);
});

test('Fehlerbildschirm: mit dem Controller bedienbar', async ({ page }) => {
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await page.evaluate(() => {
    const pad = {
      id: 'Xbox',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    navigator.getGamepads = () => [pad] as unknown as Gamepad[];
    (window as unknown as { press(i: number): Promise<void> }).press = async (i) => {
      const frame = () => new Promise((next) => requestAnimationFrame(next));
      for (const down of [true, false]) {
        pad.buttons[i].pressed = down;
        await frame();
        await frame();
      }
    };
    setTimeout(() => {
      throw new Error('Absichtlicher Testfehler');
    });
  });
  await expect(page.locator('#error-screen')).toBeVisible();
  const press = (i: number) => page.evaluate((i) => (window as unknown as { press(i: number): Promise<void> }).press(i), i);
  const buttons = page.locator('#error-screen button');
  await expect(buttons.nth(0)).toBeFocused();
  await press(15);
  await expect(buttons.nth(1)).toBeFocused();
  await press(14);
  await expect(buttons.nth(0)).toBeFocused();
  await Promise.all([page.waitForEvent('load'), press(0).catch(() => undefined)]);
  await waitForScene(page, 'Menu');
  await expect(page.locator('#error-screen')).toHaveCount(0);
});

test('Einstellungen beim Aufbruch offen gelassen: im Feldlager stürzt nichts ab', async ({ page }) => {
  const r = run();
  delete r.campaign.target;
  const errors = await openMap(page, r);
  await page.evaluate(() => {
    type M = { run: { campaign: { stage: number; region: number; map: { t: string }[][][] } }; go(stage: number, node: number): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Map') as M;
    const c = s.run.campaign;
    const stage = c.map[c.region].findIndex((row, i) => i > c.stage && row.some((n) => n.t === 'schlacht'));
    s.go(
      stage,
      c.map[c.region][stage].findIndex((n) => n.t === 'schlacht'),
    );
  });
  await clickText(page, '☰');
  expect(await findText(page, 'Gesamtlautstärke')).not.toBeNull();
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await page.keyboard.press('KeyM');
  await settle(page, 300);
  await page.keyboard.press('KeyM');
  await settle(page, 300);
  expect(errors).toEqual([]);
});

test('Neuer Feldzug: der Ruhm des alten bleibt erhalten', async ({ page }) => {
  const r = run();
  delete r.campaign.target;
  r.campaign.fame = 7;
  const errors = await openMap(page, r);
  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Neue Kampagne');
  await clickText(page, 'Alten verwerfen?');
  await waitForScene(page, 'CampaignSetup');
  await settle(page, 800);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  const fame = await page.evaluate(
    () => (JSON.parse(localStorage.getItem('blutfront.profile.v2')!) as { fame: { menschen: number } }).fame.menschen,
  );
  expect(fame).toBe(7);
  expect(errors).toEqual([]);
});
