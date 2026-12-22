import { expect, test, type Page } from '@playwright/test';
import { activeScenes, clickText, freshStart, waitForScene } from './helpers';

/** Nachgebauter Controller: der Test drückt Knöpfe und bewegt den Stick. */
async function fakePad(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pad: Gamepad };
    w.__pad = {
      id: 'Xbox Wireless Controller',
      connected: true,
      index: 0,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    } as unknown as Gamepad;
    navigator.getGamepads = () => [w.__pad];
  });
}
/** Wartet, bis das Spiel mindestens `ms` und drei Bilder weiter ist (langsame Rechner zeichnen selten). */
async function settle(page: Page, ms: number) {
  await page.waitForTimeout(ms);
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next));
  });
}
async function padPress(page: Page, button: number) {
  const hold = (pressed: boolean) =>
    page.evaluate(
      ([button, pressed]) => {
        (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[button].pressed = pressed;
      },
      [button, pressed] as const,
    );
  await hold(true);
  await settle(page, 150);
  await hold(false);
  await settle(page, 250);
}

test('Menü und Kampagnenstart nur mit der Tastatur', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowUp'); // zeigt den Fokus auf dem ersten Hauptknopf („Neuer Feldzug“)
  await page.keyboard.press('ArrowRight'); // weiter zu „Neue Kampagne“
  await page.keyboard.press('Enter');
  await waitForScene(page, 'CampaignSetup');
  await page.waitForTimeout(1200);
  // in einer neuen Szene liegt der Fokus gleich auf dem Hauptknopf („Feldzug beginnen“)
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Map');
  expect(errors).toEqual([]);
});

test('Controller: Knopf startet, Zurück schließt die Hilfe, Stick zeigt den Zeiger', async ({ page }) => {
  await fakePad(page);
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await padPress(page, 3); // Y = Hilfe
  await page.waitForTimeout(400);
  const helpOpen = () =>
    page.evaluate(() =>
      (window as unknown as { __game: Phaser.Game }).__game.scene
        .getScene('Menu')
        .children.list.some((o) => (o as Phaser.GameObjects.Text).text === 'Kriegshandbuch'),
    );
  await expect.poll(helpOpen).toBe(true);
  await padPress(page, 1); // B = Zurück
  await expect.poll(helpOpen).toBe(false);
  // Nach dem Schließen der Hilfe ist der Fokus schon sichtbar („Neuer Feldzug“); rechts daneben „Neue Kampagne“
  await padPress(page, 15);
  await padPress(page, 0); // A: „Neue Kampagne“
  await waitForScene(page, 'CampaignSetup');
  await page.evaluate(() => ((window as unknown as { __pad: { axes: number[] } }).__pad.axes = [0.9, 0, 0, 0]));
  await settle(page, 400);
  await page.evaluate(() => ((window as unknown as { __pad: { axes: number[] } }).__pad.axes = [0, 0, 0, 0]));
  const cursor = await page.evaluate(() =>
    [...document.querySelectorAll('div[aria-hidden="true"]')].some((d) => (d as HTMLElement).style.display === 'block'),
  );
  expect(cursor).toBe(true);
  expect(errors).toEqual([]);
});

test('Tastenbelegung lässt sich ändern und bleibt gespeichert', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, '☰');
  await clickText(page, 'Anpassen ▸');
  await page.waitForTimeout(400);
  await clickText(page, 'F1  /  H'); // Hilfe
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? '{}'));
  expect(saved.keys?.help?.[0]).toBe('KeyJ');
  await page.reload();
  await waitForScene(page, 'Menu');
  await page.waitForTimeout(1500);
  await page.keyboard.press('KeyJ'); // öffnet jetzt die Hilfe
  await page.waitForTimeout(400);
  expect(await activeScenes(page)).toContain('Menu');
  await clickText(page, '×');
  expect(errors).toEqual([]);
});
