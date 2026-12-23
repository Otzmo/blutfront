// Erfolge gehen erst nach der gezeigten Schlacht an Steam. Eine nachgebaute Desktop-Brücke schreibt die Meldungen mit.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, freshStart, settle, waitForScene } from './helpers';

const ID = 'schlachten_50'; // hängt nicht vom Ausgang der Schlacht ab
const fixture = (name: string) => readFileSync(new URL(`../fixtures/savegames/${name}`, import.meta.url), 'utf8');

/** Startet das Spiel mit Steam-Ersatz und spielt bis in die 50. Schlacht (Erfolg `ID`). */
async function startBattle(page: Page): Promise<string[]> {
  const profile = JSON.stringify({
    ...JSON.parse(fixture('profile-v2.json')),
    stats: { battles: 49, won: 20, lost: 29, kills: 0, fallen: 0, dealt: 0, byArch: {} },
  });
  await page.addInitScript(() => {
    const key = (n: string) => `datei.${n}`;
    (window as unknown as { blutfrontDesktop: object }).blutfrontDesktop = {
      readFile: (n: string) => localStorage.getItem(key(n)),
      writeFile: (n: string, text: string) => localStorage.setItem(key(n), text),
      removeFile: (n: string) => localStorage.removeItem(key(n)),
      listFiles: () =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith('datei.'))
          .map((k) => k.slice(6)),
      appendLog: () => undefined,
      readLog: () => '',
      setFullscreen: () => undefined,
      isFullscreen: () => false,
      onFullscreenChange: () => () => undefined,
      quit: () => undefined,
      steam: {
        available: true,
        unlock: (id: string) => localStorage.setItem('steam', `${localStorage.getItem('steam') ?? ''}${id};`),
      },
    };
  });
  const errors = await freshStart(page);
  await page.evaluate(
    ([run, profile]) => {
      localStorage.setItem('datei.run.v2.json', run);
      localStorage.setItem('datei.profile.v2.json', profile);
      localStorage.setItem('datei.settings.json', JSON.stringify({ version: 1, muted: true, mode: 'wellen' }));
    },
    [fixture('run-wellen-v2.json'), profile],
  );
  await page.reload();
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  await clickText(page, 'Zum Kampf!');
  await waitForScene(page, 'Battle');
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { __game: { scene: { getScene(k: string): { simTick: number } } } }).__game.scene.getScene('Battle')
              .simTick,
        ),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(2);
  return errors;
}

const reported = (page: Page) => page.evaluate(() => (localStorage.getItem('steam') ?? '').split(';').filter(Boolean));
const saved = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('datei.profile.v2.json')!) as { achievements?: string[] }).achievements ?? []);

test('Erfolg geht erst mit dem Ergebnis an Steam, auch beim Überspringen', async ({ page }) => {
  const errors = await startBattle(page);
  expect(await saved(page)).toContain(ID);
  expect(await reported(page)).toEqual([]);
  await clickText(page, 'Überspringen');
  await expect.poll(() => findText(page, 'Auswertung ▸')).not.toBeNull();
  // genau die gespeicherten Erfolge, jeder einmal
  expect((await reported(page)).sort()).toEqual((await saved(page)).sort());
  expect(errors).toEqual([]);
});

test('Spiel mitten in der Schlacht beendet: Erfolg wird beim nächsten Start gemeldet', async ({ page }) => {
  const errors = await startBattle(page);
  expect(await reported(page)).toEqual([]);
  await page.reload();
  await waitForScene(page, 'Menu');
  await expect.poll(() => reported(page)).toContain(ID);
  expect(errors).toEqual([]);
});
