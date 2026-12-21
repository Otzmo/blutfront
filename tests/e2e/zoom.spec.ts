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

test('Zoom im Feldlager: Mausrad und E vergrößern, Klick trifft vergrößert das richtige Feld, Esc zeigt alles', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.waitForTimeout(1000);
  const deploy = () =>
    page.evaluate(() => {
      type DS = { zc: { zoom: number }; sel: { squad?: { id: number } } | null };
      const s = (window as unknown as { __game: { scene: { getScene(k: string): DS } } }).__game.scene.getScene('Deploy');
      return { zoom: s.zc.zoom, sel: s.sel?.squad?.id ?? null };
    });
  await page.evaluate(() => {
    type DS = { run: { squads: unknown[] }; changed(): void };
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    s.run.squads.push({ id: 77, unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true }, cx: 6, cy: 10 });
    s.changed();
  });
  expect((await deploy()).zoom).toBe(1);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await deploy()).zoom).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await deploy()).zoom).toBe(1);
  // Mausrad vergrößert; danach trifft ein Klick auf den vergrößerten Trupp diesen Trupp
  const at = await page.evaluate(() => {
    // Mitte der eigenen Figuren (eigenes Heer steht links) auf dem Bildschirm, Kamera ungezoomt
    type G = {
      scene: { getScene(k: string): { children: { list: { texture?: { key: string }; x: number; y: number; depth: number }[] } } };
    };
    const g = (window as unknown as { __game: G }).__game;
    const fig = g.scene.getScene('Deploy').children.list.filter((o) => o.texture?.key.startsWith('u_') && o.x < 640);
    const xs = fig.map((o) => o.x);
    const ys = fig.map((o) => o.y);
    return { x: xs.reduce((a, b) => a + b, 0) / xs.length, y: ys.reduce((a, b) => a + b, 0) / ys.length };
  });
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + (640 * box.width) / 1280, box.y + (300 * box.height) / 720);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(80);
  }
  await expect.poll(async () => (await deploy()).zoom).toBeGreaterThan(1.3);
  // Am Kartenrand hält die Ansicht an; der Trupp liegt dann woanders auf dem Bildschirm: neu ausrechnen
  const z = await page.evaluate(({ x, y }) => {
    type C = { zoom: number; scrollX: number; scrollY: number };
    const c = (window as unknown as { __game: { scene: { getScene(k: string): { cameras: { main: C } } } } }).__game.scene.getScene(
      'Deploy',
    ).cameras.main;
    return { x: (x - c.scrollX - 640) * c.zoom + 640, y: (y - c.scrollY - 360) * c.zoom + 360 };
  }, at);
  await page.mouse.click(box.x + (z.x * box.width) / 1280, box.y + (z.y * box.height) / 720);
  await expect.poll(async () => (await deploy()).sel).toBe(77);
  await page.screenshot({ path: 'test-results/zoom-deploy.png' });
  expect(errors).toEqual([]);
});
