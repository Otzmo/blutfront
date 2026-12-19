import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

/** Zoomstufe der Hauptkamera in der Schlacht. */
async function battleZoom(page: Page): Promise<number> {
  return page.evaluate(() => {
    type B = { zc?: { zoom: number } };
    const g = (window as unknown as { __game: { scene: { getScene(k: string): B } } }).__game;
    return g.scene.getScene('Battle').zc?.zoom ?? -1;
  });
}

test('Zoom in der Schlacht: E vergrößert, Esc zeigt wieder alles, + Knopf vergrößert', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    type DS = { run: { squads: unknown[] }; changed(): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    s.run.squads.push({ id: 99, unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true }, cx: 6, cy: 10 });
    s.changed();
  });
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await page.waitForTimeout(1500);
  // Vorspann überspringen
  await page.mouse.click(640, 300);
  await page.waitForTimeout(800);
  expect(await battleZoom(page)).toBe(1);
  await page.keyboard.press('KeyE');
  await expect.poll(() => battleZoom(page)).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  await expect.poll(() => battleZoom(page)).toBe(1);
  await clickText(page, '+');
  await expect.poll(() => battleZoom(page)).toBeGreaterThan(1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/zoom.png' });
  expect(errors).toEqual([]);
});
