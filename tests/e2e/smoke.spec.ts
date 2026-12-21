import { expect, test } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

test('Spiel startet und zeigt das Hauptmenü', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('Wellen-Modus lässt sich neu starten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  expect(errors).toEqual([]);
});

test('Kampagne lässt sich neu starten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});

test('Spielstand bleibt nach Neuladen erhalten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});

test('Kampagne mit Schwierigkeit Blutfront starten', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Blutfront');
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  const level = await page.evaluate(() => {
    const g = (window as unknown as { __game: { scene: { getScene(k: string): { run: { campaign: { difficulty: string } } } } } }).__game;
    return g.scene.getScene('Map').run.campaign.difficulty;
  });
  expect(level).toBe('blutfront');
  expect(errors).toEqual([]);
});

test('Kampagne: Veteranenrang im Feldlager kaufen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neue Kampagne');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  await clickText(page, 'Feldzug beginnen');
  await waitForScene(page, 'Map');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { scene: { getScene(k: string): { arrive(s: number, n: number): void } } } }).__game;
    g.scene.getScene('Map').arrive(0, 0);
  });
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1500);
  type Sq = { id: number; leader?: boolean; xp?: number; cx: number | null; cy: number | null };
  type DS = {
    run: { gold: number; nextId: number; squads: Sq[] };
    sel: unknown;
    changed(): void;
    children: { list: { type: string; text?: string }[] };
  };
  const label = await page.evaluate(() => {
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    const hero = s.run.squads.find((q) => q.leader)!;
    const q: Sq = { ...JSON.parse(JSON.stringify(hero)), id: s.run.nextId++, xp: 0 };
    delete q.leader;
    q.cx = 1;
    q.cy = 11;
    s.run.squads.push(q);
    s.run.gold = 2000;
    s.sel = { side: 0, squad: q };
    s.changed();
    const all: string[] = [];
    const walk = (l: { type: string; text?: string; list?: unknown[] }[]) => {
      for (const o of l) {
        if (o.type === 'Text' && o.text) all.push(o.text);
        if (o.list) walk(o.list as typeof l);
      }
    };
    walk(s.children.list);
    return all.find((x) => x.startsWith('★ Veteran')) ?? '';
  });
  expect(label).not.toBe('');
  await clickText(page, label);
  const after = await page.evaluate(() => {
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    const q = s.run.squads[s.run.squads.length - 1];
    return { xp: q.xp, gold: s.run.gold };
  });
  expect(after.xp).toBe(2);
  expect(after.gold).toBeLessThan(2000);
  expect(errors).toEqual([]);
});

test('Schlacht: Auswertung öffnen, Reiter wechseln, schließen', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    type DS = { run: { squads: unknown[]; nextId: number }; changed(): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    const unit = { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true };
    for (const [cx, cy] of [
      [4, 9],
      [5, 9],
      [6, 9],
    ])
      s.run.squads.push({ id: s.run.nextId++, unit, cx, cy });
    s.changed();
  });
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await page.waitForTimeout(1000);
  await clickText(page, 'Überspringen');
  // warten, bis das Ergebnis mit dem Knopf da ist
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          type S = { children: { list: { type: string; text?: string; list?: unknown[] }[] } };
          const s = (window as unknown as { __game: { scene: { getScene(k: string): S } } }).__game.scene.getScene('Battle');
          const walk = (l: { type: string; text?: string; list?: unknown[] }[]): boolean =>
            l.some((o) => (o.type === 'Text' && o.text === 'Auswertung ▸') || (o.list ? walk(o.list as typeof l) : false));
          return walk(s.children.list);
        }),
      { timeout: 30000 },
    )
    .toBe(true);
  await clickText(page, 'Auswertung ▸');
  await page.waitForTimeout(400);
  const hasText = (label: string) =>
    page.evaluate((label) => {
      type O = { type: string; text?: string; visible?: boolean; list?: unknown[] };
      const s = (window as unknown as { __game: { scene: { getScene(k: string): { children: { list: O[] } } } } }).__game.scene.getScene(
        'Battle',
      );
      const walk = (l: O[]): boolean =>
        l.some((o) => (o.type === 'Text' && o.visible && o.text === label) || (o.list ? walk(o.list as O[]) : false));
      return walk(s.children.list);
    }, label);
  expect(await hasText('Kräfteverlauf (Leben in %)')).toBe(true);
  await clickText(page, 'Feinde', 'Übersicht'); // der Reiter, nicht die gleichnamige Spaltenüberschrift
  await page.waitForTimeout(300);
  expect(await hasText('je 100 Gold')).toBe(true);
  expect(await hasText('Kräfteverlauf (Leben in %)')).toBe(false);
  await clickText(page, '×');
  await page.waitForTimeout(300);
  expect(await hasText('je 100 Gold')).toBe(false);
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});
