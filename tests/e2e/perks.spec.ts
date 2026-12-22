// Relikte mit Fähigkeiten: Das Knochenamulett lässt den ersten gefallenen Trupp in der Schlacht wieder aufstehen.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { clickText, settle, waitForScene } from './helpers';

type Battle = {
  res: { ticks: number; units: { squad: number; side: number }[]; frames: Int32Array } | null;
  simTick: number;
  dead: Uint8Array;
  sprites: { visible: boolean; active: boolean }[];
};
type Win = { __game: { scene: { getScene(k: string): unknown } } };

test('Knochenamulett: der gefallene Trupp erhebt sich sichtbar wieder', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const run = JSON.parse(readFileSync(new URL('../fixtures/savegames/run-kampagne-v2.json', import.meta.url), 'utf8')) as {
    squads: Record<string, unknown>[];
    relics?: string[];
    nextId: number;
    campaign: Record<string, unknown>;
  };
  run.relics = ['knochenamulett'];
  run.campaign.target = [0, 0];
  // Schwer verwundete Trupps vorn fallen sicher, der Held steht weit hinten.
  const [hero] = run.squads;
  delete hero.hp;
  run.squads = [
    { ...hero, cx: 0, cy: 11 },
    ...[4, 5, 6].map((cx, i) => ({ id: 2 + i, unit: run.squads[1].unit, hp: [60, 60, 60], cx, cy: 9 })),
  ];
  run.nextId = 9;
  await page.addInitScript((run) => {
    localStorage.clear();
    localStorage.setItem('blutfront.campaign.v1', run);
    localStorage.setItem('blutfront.settings', JSON.stringify({ version: 1, muted: true, mode: 'kampagne' }));
  }, JSON.stringify(run));
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await expect
    .poll(() => page.evaluate(() => ((window as unknown as Win).__game.scene.getScene('Battle') as Battle).simTick), { timeout: 20_000 })
    .toBeGreaterThan(2);
  // Tick, in dem der Trupp aufsteht: Figuren ohne Leben haben wieder welches. Kurz davor weiterspielen.
  const unit = await page.evaluate(() => {
    const b = (window as unknown as Win).__game.scene.getScene('Battle') as Battle;
    const { frames, units, ticks } = b.res!;
    for (let t = 1; t <= ticks; t++)
      for (let i = 0; i < units.length; i++)
        if (frames[((t - 1) * units.length + i) * 3 + 2] === 0 && frames[(t * units.length + i) * 3 + 2] > 0) {
          b.simTick = t - 6;
          return i;
        }
    return -1;
  });
  expect(unit).toBeGreaterThanOrEqual(0);
  const state = () =>
    page.evaluate((i) => {
      const b = (window as unknown as Win).__game.scene.getScene('Battle') as Battle;
      return { dead: b.dead[i], shown: b.sprites[i].active && b.sprites[i].visible };
    }, unit);
  await expect.poll(async () => (await state()).dead, { intervals: [20] }).toBe(1);
  await expect.poll(state, { intervals: [50] }).toEqual({ dead: 0, shown: true });
  if (process.env.SHOT) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: process.env.SHOT });
  }
  expect(errors).toEqual([]);
});
