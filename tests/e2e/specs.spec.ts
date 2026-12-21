import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

type O = { type: string; text?: string; visible?: boolean; list?: unknown[] };
type Sq = { id: number; unit: object; xp?: number; spec?: string; cx: number | null; cy: number | null; orders?: object };
type DS = { run: { gold: number; nextId: number; squads: Sq[] }; sel: unknown; changed(): void; children: { list: O[] } };
type Game = { scene: { getScene(k: string): unknown; start(k: string, d?: object): void; stop(k: string): void } };

const texts = (page: Page, scene: string) =>
  page.evaluate((scene) => {
    const s = (window as unknown as { __game: Game }).__game.scene.getScene(scene) as { children: { list: O[] } };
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

test('Ruhmeshalle: Reiter Richtungen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Game }).__game;
    g.scene.stop('Menu');
    g.scene.start('Fame', { faction: 'menschen' });
  });
  await waitForScene(page, 'Fame');
  await page.waitForTimeout(600);
  await clickText(page, 'Richtungen');
  await page.waitForTimeout(300);
  const all = await texts(page, 'Fame');
  expect(all).toContain('Bollwerk');
  expect(all).toContain('Schnelllader');
  expect(errors).toEqual([]);
});

test('Wellen-Modus: Veteran kaufen und Richtung wählen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1200);
  // Schildwall ins Heer setzen und auswählen
  await page.evaluate(() => {
    const s = (window as unknown as { __game: Game }).__game.scene.getScene('Deploy') as DS;
    const q: Sq = { id: s.run.nextId++, unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true }, cx: 1, cy: 11 };
    s.run.squads.push(q);
    s.run.gold = 2000;
    s.sel = { side: 0, squad: q };
    s.changed();
  });
  await page.waitForTimeout(300);
  const promote = (await texts(page, 'Deploy')).find((x) => x.startsWith('★ Veteran'));
  expect(promote).toBeTruthy();
  await clickText(page, promote!);
  await page.waitForTimeout(300);
  await clickText(page, 'Richtung wählen ▸');
  await page.waitForTimeout(400);
  expect(await texts(page, 'Deploy')).toContain('Sturmschild');
  await clickText(page, 'Wählen', 'Bollwerk');
  await page.waitForTimeout(600);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.run.v2')!) as { squads: Sq[] });
  const q = saved.squads[saved.squads.length - 1];
  expect(q.xp).toBeGreaterThanOrEqual(2);
  expect(q.spec).toBe('bollwerk');
  expect((await texts(page, 'Deploy')).some((x) => x.includes('Veteran · Bollwerk'))).toBe(true);
  expect(errors).toEqual([]);
});
