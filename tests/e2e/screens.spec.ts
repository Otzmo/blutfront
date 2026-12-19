import { expect, test } from '@playwright/test';
import { freshStart } from './helpers';

// Bilder der Hauptbildschirme zum Anschauen (keine Pixelvergleiche: Feuer, Nebel und Krähen bewegen sich).
for (const [w, h] of [
  [1920, 1080],
  [1280, 800],
] as const) {
  test(`Hauptmenü ${w}×${h}`, async ({ page }, info) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await freshStart(page);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: info.outputPath(`menu-${w}x${h}.png`) });
    expect(errors).toEqual([]);
  });
}
