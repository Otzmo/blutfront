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

/** Startet mit diesem Feldzug auf der Karte (bzw. in `scene`); das Neuladen behält den Spielstand. */
async function openMap(page: Page, r: Run, scene = 'Map', settings: Record<string, unknown> = {}) {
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
      JSON.stringify({ version: 1, muted: true, mode: 'kampagne', chapterSeen: `${r.seed}:${r.campaign.region}`, ...settings }),
    ] as const,
  );
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, scene);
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

test('Schrift 130 %: das Trupp-Profil endet über der Leiste', async ({ page }) => {
  const r = run();
  const map = r.campaign.map as { t: string }[][][];
  const stage = map[r.campaign.region].findIndex((row) => row.some((n) => n.t === 'schlacht'));
  r.campaign.target = [stage, map[r.campaign.region][stage].findIndex((n) => n.t === 'schlacht')];
  const errors = await openMap(page, r, 'Deploy', { textSize: 130 });
  const lowest = await page.evaluate(() => {
    type O = { type: string; active: boolean; getBounds(): { bottom: number } };
    type D = { run: { squads: unknown[] }; sel: unknown; tab: string; panelObjs: O[]; changed(): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as D;
    s.tab = 'profile';
    return s.run.squads.map((squad) => {
      s.sel = { side: 0, squad };
      s.changed();
      return Math.max(...s.panelObjs.filter((o) => o.type === 'Text' && o.active).map((o) => o.getBounds().bottom));
    });
  });
  expect(lowest.length).toBeGreaterThan(0);
  // Die Leiste beginnt bei 652
  for (const y of lowest) expect(y).toBeLessThan(652);
  expect(errors).toEqual([]);
});

test('Aufgeben: die Rückfrage verfällt, und ein laufender Marsch belebt den Feldzug nicht wieder', async ({ page }) => {
  const r = run();
  delete r.campaign.target;
  const errors = await openMap(page, r);
  await clickText(page, 'Aufgeben');
  await expect.poll(() => findText(page, 'Wirklich?')).not.toBeNull();
  await expect.poll(() => findText(page, 'Aufgeben')).not.toBeNull();
  // Ankunft genau während des Vorhangs nach dem Aufgeben
  await clickText(page, 'Aufgeben');
  await clickText(page, 'Wirklich?');
  await page.evaluate(() => {
    type M = { run: { campaign: { stage: number } }; arrive(stage: number, node: number): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Map') as M;
    s.arrive(s.run.campaign.stage + 1, 0);
  });
  await waitForScene(page, 'End');
  expect(await page.evaluate(() => localStorage.getItem('blutfront.campaign.v1'))).toBeNull();
  expect(errors).toEqual([]);
});

for (const [language, label] of [
  ['de', 'Zum Kampf!'],
  ['fr', 'Au combat !'],
] as const) {
  test(`Handy, Kampagne auf ${language}: „Zum Kampf!“ ist groß genug, Gold bleibt lesbar`, async ({ page }) => {
    const r = run();
    r.campaign.target = [(r.campaign.stage as number) + 1, 0];
    (r as unknown as { gold: number }).gold = 12345;
    await page.setViewportSize({ width: 844, height: 390 });
    await page.addInitScript(
      ([run, settings]) => {
        localStorage.setItem('blutfront.campaign.v1', run);
        localStorage.setItem('blutfront.settings', settings);
      },
      [JSON.stringify(r), JSON.stringify({ version: 1, muted: true, mode: 'kampagne', language, textSize: 130 })] as const,
    );
    await page.goto('/?handy=1');
    await waitForScene(page, 'Menu');
    await settle(page, 800);
    await page.evaluate(() => {
      const g = (window as unknown as { __game: { scene: { stop(k: string): void; start(k: string): void } } }).__game;
      g.scene.stop('Menu');
      g.scene.start('Deploy');
    });
    await waitForScene(page, 'Deploy');
    await settle(page, 1000);
    await page.screenshot({ path: `test-results/handy-leiste-${language}.png` });
    expect(await findText(page, label)).not.toBeNull();
    const size = await page.evaluate(() => {
      type T = { type: string; displayWidth: number; scaleX: number };
      const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as {
        fight: { container: { list: T[] } };
        goldText: T;
      };
      return { fight: s.fight.container.list.find((o) => o.type === 'Text')!.scaleX, gold: s.goldText.displayWidth };
    });
    expect(size.fight).toBeGreaterThan(0.75);
    expect(size.gold).toBeLessThanOrEqual(107);
  });
}
