import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

type Game = { scene: { getScenes(a: boolean): { scene: { key: string } }[]; stop(k: string): void; start(k: string): void } };

/** Kampagne im Spielstand auf eine Region stellen; mit `boss` steht die Festungsschlacht an. */
async function setRegion(page: Page, id: string, boss: boolean) {
  await page.evaluate(
    ([id, boss]) => {
      const key = 'blutfront.campaign.v1';
      const run = JSON.parse(localStorage.getItem(key)!) as {
        campaign: { regions?: string[]; region: number; target?: [number, number]; battleNo: number };
      };
      const others = ['grenzmark', 'schwarzmoor', 'aschberge'].filter((x) => x !== id);
      run.campaign.regions = [id as string, others[0], others[1]];
      run.campaign.region = 0;
      run.campaign.battleNo = 5;
      if (boss) run.campaign.target = [6, 0];
      else delete run.campaign.target;
      localStorage.setItem(key, JSON.stringify(run));
      const g = (window as unknown as { __game: Game }).__game;
      for (const sc of g.scene.getScenes(true)) g.scene.stop(sc.scene.key);
      g.scene.start('Map');
    },
    [id, boss] as const,
  );
}

const NEW = [
  ['frosthang', 'Der Frosthang', 'Felswände sperren das Feld'],
  ['totenfelder', 'Die Totenfelder', 'Grabhügel liegen verstreut'],
  ['steppe', 'Die Sengende Ebene', 'Eine Wagenburg schützt den Feind'],
  ['flussland', 'Das Flussland', 'Zwei Flüsse teilen das Feld'],
  ['brandforst', 'Der Brennende Forst', 'Brennende Streifen im Niemandsland'],
] as const;

test('Kampagne: neue Regionen mit Karte, Festung im Feldlager und Schlacht', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.waitForTimeout(1500);
  const has = (s: string) =>
    page.evaluate((s) => {
      type O = { type: string; text?: string; list?: O[] };
      const g = (window as unknown as { __game: { scene: { getScenes(a: boolean): { children: { list: O[] } }[] } } }).__game;
      const all: string[] = [];
      const walk = (l: O[]) => l.forEach((o) => (o.type === 'Text' && o.text && all.push(o.text), o.list && walk(o.list)));
      g.scene.getScenes(true).forEach((sc) => walk(sc.children.list));
      return all.some((x) => x.includes(s));
    }, s);
  for (const [id, name, rule] of NEW) {
    // Karte: Name der Region
    await setRegion(page, id, false);
    await waitForScene(page, 'Map');
    await page.waitForTimeout(2500);
    await expect.poll(() => has(name)).toBe(true);
    await page.screenshot({ path: `test-results/region-${id}-karte.png` });
    // Festung im Feldlager: Besonderheit steht in den Hinweisen
    await setRegion(page, id, true);
    await waitForScene(page, 'Deploy');
    await page.waitForTimeout(2000);
    await expect.poll(() => has(rule)).toBe(true);
    await page.screenshot({ path: `test-results/region-${id}-feldlager.png` });
  }
  // Eine Festungsschlacht im Brennenden Forst
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'test-results/region-brandforst-schlacht.png' });
  expect(errors).toEqual([]);
});
