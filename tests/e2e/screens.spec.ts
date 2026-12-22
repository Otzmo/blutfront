import { expect, test } from '@playwright/test';
import { clickText, freshStart, waitForScene } from './helpers';

// Bilder der Hauptbildschirme zum Anschauen (keine Pixelvergleiche: Feuer, Nebel und Krähen bewegen sich).
// Größen: Full HD, Steam Deck (16:10) und Ultrawide (21:9). Das Spiel behält sein Seitenverhältnis (schwarze Ränder).
const SIZES = [
  [1920, 1080],
  [1280, 800],
  [2560, 1080],
] as const;

/** Prüft, dass die Spielfläche ganz sichtbar und mittig ist und 16:9 behält. */
async function expectLetterbox(page: import('@playwright/test').Page, w: number, h: number) {
  const r = await page.evaluate(() => {
    const b = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  expect(r.w / r.h).toBeCloseTo(16 / 9, 1);
  expect(r.x).toBeGreaterThanOrEqual(-1);
  expect(r.y).toBeGreaterThanOrEqual(-1);
  expect(r.x + r.w).toBeLessThanOrEqual(w + 1);
  expect(r.y + r.h).toBeLessThanOrEqual(h + 1);
  expect(Math.abs(r.x - (w - r.x - r.w))).toBeLessThanOrEqual(2);
  expect(Math.abs(r.y - (h - r.y - r.h))).toBeLessThanOrEqual(2);
}

for (const [w, h] of SIZES) {
  test(`Hauptmenü und Feldlager ${w}×${h}`, async ({ page }, info) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await freshStart(page);
    await page.waitForTimeout(2500);
    await expectLetterbox(page, w, h);
    await page.screenshot({ path: info.outputPath(`menu-${w}x${h}.png`) });
    await clickText(page, 'Neuer Feldzug');
    await waitForScene(page, 'Deploy');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: info.outputPath(`deploy-${w}x${h}.png`) });
    expect(errors).toEqual([]);
  });
}

test('Bild in echter Bildschirmauflösung, Klicks und Vergrößern des Fensters passen', async ({ page }) => {
  const backing = (n: number) => page.waitForFunction((n) => document.querySelector('canvas')?.width === n, n, { timeout: 30000 });
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await freshStart(page);
  await backing(1280);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await backing(1920);
  // die Schrift zieht mit
  await page.waitForFunction(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    return g.scene.getScene('Menu').children.list.some((o) => o.type === 'Text' && (o as Phaser.GameObjects.Text).style.resolution === 1.5);
  });
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await page.setViewportSize({ width: 1280, height: 720 });
  await backing(1280);
  expect(errors).toEqual([]);
});
