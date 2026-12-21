import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

type O = { type: string; text?: string; visible?: boolean; list?: unknown[] };
type Game = {
  scene: {
    getScene(k: string): { children: { list: O[] }; scene: { restart(): void } };
    start(k: string, d?: object): void;
    stop(k: string): void;
  };
};

/** Zeigt die Szene den Text `label`? */
const hasText = (page: Page, scene: string, label: string) =>
  page.evaluate(
    ([scene, label]) => {
      const s = (window as unknown as { __game: Game }).__game.scene.getScene(scene);
      const walk = (l: O[]): boolean =>
        l.some((o) => (o.type === 'Text' && o.visible !== false && o.text === label) || (o.list ? walk(o.list as O[]) : false));
      return walk(s.children.list);
    },
    [scene, label] as const,
  );

/** Spielstand im Speicher ändern und die Szene neu aufbauen. */
async function setChoice(page: Page, doc: string, scene: string) {
  await page.evaluate(
    ([doc, scene]) => {
      const key = `blutfront.${doc}`;
      const run = JSON.parse(localStorage.getItem(key)!) as { relicChoice?: string[] };
      run.relicChoice = ['blutkelch', 'knochenamulett'];
      localStorage.setItem(key, JSON.stringify(run));
      (window as unknown as { __game: Game }).__game.scene.getScene(scene).scene.restart();
    },
    [doc, scene] as const,
  );
  await page.waitForTimeout(1200);
}

const relicsOf = (page: Page, doc: string) =>
  page.evaluate((doc) => JSON.parse(localStorage.getItem(`blutfront.${doc}`)!) as { relics?: string[]; relicChoice?: string[] }, doc);

test('Ruhmeshalle: Reiter Relikte', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Game }).__game;
    g.scene.stop('Menu');
    g.scene.start('Fame', { faction: 'menschen' });
  });
  await waitForScene(page, 'Fame');
  await page.waitForTimeout(600);
  await clickText(page, 'Relikte');
  await page.waitForTimeout(300);
  expect(await hasText(page, 'Fame', 'Blutkelch')).toBe(true);
  expect(await hasText(page, 'Fame', 'Wolfszahn')).toBe(true);
  expect(errors).toEqual([]);
});

test('Kampagne: Relikt wählen und in der Liste sehen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.waitForTimeout(800);
  await setChoice(page, 'campaign.v1', 'Map');
  expect(await hasText(page, 'Map', 'Ein Relikt wartet')).toBe(true);
  await clickText(page, 'Blutkelch nehmen');
  await page.waitForTimeout(1200);
  const saved = await relicsOf(page, 'campaign.v1');
  expect(saved.relics).toEqual(['blutkelch']);
  expect(saved.relicChoice).toBeUndefined();
  await clickText(page, 'Relikte 1');
  await page.waitForTimeout(300);
  expect(await hasText(page, 'Map', 'Relikte (1)')).toBe(true);
  await clickText(page, 'Schließen');
  expect(errors).toEqual([]);
});

test('Wellen-Modus: Relikt im Feldlager wählen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1000);
  await setChoice(page, 'run.v2', 'Deploy');
  await clickText(page, 'Knochenamulett nehmen');
  await page.waitForTimeout(1200);
  expect((await relicsOf(page, 'run.v2')).relics).toEqual(['knochenamulett']);
  expect(errors).toEqual([]);
});
