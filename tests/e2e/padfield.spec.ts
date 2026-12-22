import { expect, test, type Page } from '@playwright/test';
import { clickText, freshStart, settle, waitForScene } from './helpers';

type DS = {
  run: { squads: { id: number; cx: number | null; cy: number | null }[] };
  padCur: { cx: number; cy: number } | null;
  padCarry: unknown;
  changed(): void;
};
const deploy = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    return { cur: s.padCur, carry: !!s.padCarry, squads: s.run.squads.map((q) => ({ id: q.id, cx: q.cx, cy: q.cy })) };
  });

test('Feldlager: Trupp mit Pfeiltasten aufnehmen und versetzen', async ({ page }) => {
  const errors = await freshStart(page);
  await settle(page, 1500);
  await clickText(page, 'Neuer Feldzug');
  await waitForScene(page, 'Deploy');
  await settle(page, 1000);
  await page.evaluate(() => {
    const s = (window as unknown as { __game: { scene: { getScene(k: string): unknown } } }).__game.scene.getScene('Deploy') as DS;
    s.run.squads.push({ id: 99, unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true }, cx: 6, cy: 10 } as never);
    s.changed();
  });
  // „Hoch“ aus der unteren Leiste, bis der Feldzeiger erscheint
  for (let i = 0; i < 12 && !(await deploy(page)).cur; i++) {
    await page.keyboard.press('ArrowUp');
    await settle(page, 120);
  }
  expect((await deploy(page)).cur).toEqual({ cx: 6, cy: 10 }); // startet beim ersten Trupp
  await page.keyboard.press('Enter'); // aufnehmen
  expect((await deploy(page)).carry).toBe(true);
  await page.keyboard.press('ArrowUp');
  await settle(page, 150);
  await page.screenshot({ path: 'test-results/padfield.png' });
  await page.keyboard.press('Enter'); // hinstellen
  await settle(page, 150);
  const after = await deploy(page);
  expect(after.carry).toBe(false);
  expect(after.squads[0]).toMatchObject({ cx: 5, cy: 10 });
  await page.keyboard.press('Escape'); // zurück zu den Knöpfen
  await settle(page, 150);
  expect((await deploy(page)).cur).toBeNull();
  expect(errors).toEqual([]);
});
