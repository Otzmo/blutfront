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

test('Vollbild-Knopf schaltet um und merkt sich die Wahl', async ({ page }) => {
  const errors = await freshStart(page);
  await page.waitForTimeout(1500);
  await clickText(page, 'Vollbild');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('blutfront.settings') ?? '{}').fullscreen);
  expect(saved).toBe(true);
  await clickText(page, 'Fenster');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  expect(errors).toEqual([]);
});
