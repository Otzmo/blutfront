import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, freshStart, settle, waitForScene } from './helpers';

type Sq = { id: number; unit: object; cx: number; cy: number; orders?: object };
type DS = { run: { gold: number; nextId: number; squads: Sq[] }; sel: unknown; multi: Sq[]; changed(): void };
type Game = { scene: { getScene(k: string): unknown } };

/** Stellt einen Schlächter und einen Bogentrupp auf und wählt den ersten (oder beide) aus. */
const place = (page: Page, both = false) =>
  page.evaluate((both) => {
    const s = (window as unknown as { __game: Game }).__game.scene.getScene('Deploy') as DS;
    const add = (unit: object, cx: number) => {
      const q: Sq = { id: s.run.nextId++, unit, cx, cy: 9 };
      s.run.squads.push(q);
      return q;
    };
    const a = add({ base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' }, 4);
    const b = add({ base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' }, 7);
    if (both) s.multi = [a, b];
    else s.sel = { side: 0, squad: a };
    s.changed();
  }, both);
const orders = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __game: Game }).__game.scene.getScene('Deploy') as DS).run.squads.map((q) => q.orders));

async function camp(page: Page, settings?: object): Promise<string[]> {
  if (settings) await page.addInitScript((s) => localStorage.setItem('blutfront.settings', s), JSON.stringify(settings));
  const errors = await freshStart(page);
  await settle(page, 1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await settle(page, 1000);
  return errors;
}

test('Befehle in zwei Stufen: Bewegung und Startzeit, bleiben gespeichert', async ({ page }) => {
  const errors = await camp(page);
  await place(page);
  await settle(page, 300);
  await clickText(page, '10 s');
  expect((await orders(page))[0]).toEqual({ move: 'vorruecken', start: 10 });
  // Die Startzeit bleibt, wenn sich die Bewegung ändert
  await clickText(page, 'Flanke');
  expect((await orders(page))[0]).toEqual({ move: 'flanke', start: 10 });
  await clickText(page, 'Feind nah');
  expect((await orders(page))[0]).toEqual({ move: 'flanke', start: 'nah' });
  await page.screenshot({ path: 'test-results/befehle-feind-nah.png' });
  // Wer hält, geht nie los: keine Startzeit zur Wahl
  await clickText(page, 'Halten');
  expect(await findText(page, 'Feind nah')).toBeNull();
  await clickText(page, 'Vorrücken');
  await clickText(page, 'Feind nah');
  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 1500);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  expect((await orders(page))[0]).toEqual({ move: 'vorruecken', start: 'nah' });
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  expect(errors).toEqual([]);
});

test('Startzeit für mehrere gewählte Trupps gemeinsam', async ({ page }) => {
  const errors = await camp(page);
  await place(page, true);
  await settle(page, 300);
  await clickText(page, '5 s');
  expect(await orders(page)).toEqual([
    { move: 'vorruecken', start: 5 },
    { move: 'vorruecken', start: 5 },
  ]);
  expect(errors).toEqual([]);
});

test('Schrift 130 %: der Erklärtext endet im Trupp-Fenster', async ({ page }) => {
  // freshStart leert den Speicher beim ersten Laden: Die Einstellung gilt ab dem Neuladen.
  const errors = await camp(page, { version: 1, muted: true, mode: 'wellen', textSize: 130 });
  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 1500);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await place(page);
  for (const label of ['Flanke', 'Feind nah']) {
    await clickText(page, label);
    await page.mouse.move(400, 650);
    await settle(page, 200);
    const over = await page.evaluate(() => {
      type O = { type: string; getBounds(): { bottom: number } };
      const s = (window as unknown as { __game: Game }).__game.scene.getScene('Deploy') as {
        panelObjs: O[];
        panelRect: { py: number; PH: number };
      };
      const texts = s.panelObjs.filter((o) => o.type === 'Text');
      return Math.max(...texts.map((o) => o.getBounds().bottom)) - (s.panelRect.py + s.panelRect.PH);
    });
    expect(over, label).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
