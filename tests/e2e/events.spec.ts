import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

type O = { type: string; text?: string; visible?: boolean; list?: unknown[] };
type Game = { scene: { getScene(k: string): { children: { list: O[] }; scene: { restart(): void } } } };

const texts = (page: Page, scene: string) =>
  page.evaluate((scene) => {
    const s = (window as unknown as { __game: Game }).__game.scene.getScene(scene);
    const all: string[] = [];
    const walk = (l: O[]) => {
      for (const o of l) {
        if (o.type === 'Text' && o.text && o.visible !== false) all.push(o.text);
        if (o.list) walk(o.list as O[]);
      }
    };
    walk(s.children.list);
    return all;
  }, scene);

/** Ereignis im Spielstand vormerken und die Szene neu aufbauen. */
async function setEvent(page: Page, doc: string, scene: string, id: string, gold: number) {
  await page.evaluate(
    ([doc, scene, id, gold]) => {
      const key = `blutfront.${doc}`;
      const run = JSON.parse(localStorage.getItem(key)!) as { event?: string; gold: number };
      run.event = id as string;
      run.gold = gold as number;
      localStorage.setItem(key, JSON.stringify(run));
      (window as unknown as { __game: Game }).__game.scene.getScene(scene as string).scene.restart();
    },
    [doc, scene, id, gold] as const,
  );
  await page.waitForTimeout(1200);
}

const saved = (page: Page, doc: string) =>
  page.evaluate((doc) => JSON.parse(localStorage.getItem(`blutfront.${doc}`)!) as { event?: string; gold: number }, doc);

test('Wellen-Modus: keine Ereignisse und keine Relikte', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1000);
  // Alter Spielstand mit offenem Ereignis: im Wellen-Modus erscheint nichts
  await setEvent(page, 'run.v2', 'Deploy', 'bruecke', 500);
  const all = await texts(page, 'Deploy');
  expect(all).not.toContain('Eingestürzte Brücke');
  expect(all.some((x) => x.startsWith('Relikte'))).toBe(false);
  expect(errors).toEqual([]);
});

test('Kampagne: Ereignis auf der Karte entscheiden', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.waitForTimeout(800);
  await setEvent(page, 'campaign.v1', 'Map', 'fieber', 500);
  expect(await texts(page, 'Map')).toContain('Fieber im Lager');
  await clickText(page, 'Heiler bezahlen');
  await page.waitForTimeout(400);
  expect(await texts(page, 'Map')).toContain('Alle Trupps sind geheilt.');
  await clickText(page, 'Weiter');
  await page.waitForTimeout(1200);
  const run = await saved(page, 'campaign.v1');
  expect(run.event).toBeUndefined();
  expect(run.gold).toBe(380);
  expect(errors).toEqual([]);
});
