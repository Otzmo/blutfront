// Wellen-Modus: Name und Aussehen der Region je Welle, Hinweis auf den Fluss, Passform in allen Sprachen.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ARCHETYPES } from '../../src/core/archetypes';
import { newRun, recruitArchetype } from '../../src/core/run';
import { REGION_POOL, waveHasRiver, waveRegion, type RegionId } from '../../src/core/regions';
import { clickText, freshStart, settle, waitForScene } from './helpers';

type T = { type: string; text?: string; visible: boolean; list?: T[]; getBounds(): { left: number; right: number } };
type Game = {
  scene: {
    getScenes(a: boolean): { scene: { key: string }; children: { list: T[] } }[];
    stop(k: string): void;
    start(k: string): void;
  };
  scale: { width: number };
};

/** Ein Seed, bei dem Welle 1 in dieser Region spielt, mit oder ohne Fluss. */
function seedFor(id: RegionId, river: boolean): number {
  for (let seed = 1; ; seed++) if (waveRegion(seed, 1).id === id && waveHasRiver(seed, 1) === river) return seed;
}

/** Wellen-Spielstand auf diesen Seed stellen und das Feldlager neu öffnen. */
async function openWave(page: Page, seed: number) {
  await page.evaluate((seed) => {
    const key = 'blutfront.run.v2';
    const run = JSON.parse(localStorage.getItem(key)!) as { seed: number };
    run.seed = seed;
    localStorage.setItem(key, JSON.stringify(run));
    const g = (window as unknown as { __game: Game }).__game;
    for (const sc of g.scene.getScenes(true)) g.scene.stop(sc.scene.key);
    g.scene.start('Deploy');
  }, seed);
  await waitForScene(page, 'Deploy');
  await settle(page, 1500);
}

/** Text der Hinweiszeile, die `part` enthält, und ob sie ganz im Bild liegt. */
const note = (page: Page, part: string) =>
  page.evaluate((part) => {
    const g = (window as unknown as { __game: Game }).__game;
    const all: T[] = [];
    const walk = (l: T[]) => l.forEach((o) => (o.type === 'Text' && o.visible && all.push(o), o.list && walk(o.list)));
    g.scene.getScenes(true).forEach((s) => walk(s.children.list));
    const hit = all.find((o) => o.text?.includes(part));
    if (!hit) return null;
    const b = hit.getBounds();
    return { text: hit.text!, fits: b.left >= 0 && b.right <= g.scale.width };
  }, part);

async function startWaves(page: Page, start = 'Neuer Feldzug') {
  const errors = await freshStart(page);
  await settle(page, 1500);
  await clickText(page, start);
  await waitForScene(page, 'Deploy');
  await settle(page, 800);
  return errors;
}

const NAMES: Record<RegionId, string> = {
  grenzmark: 'Die Grenzmark',
  schwarzmoor: 'Das Schwarzmoor',
  aschberge: 'Die Aschberge',
  frosthang: 'Der Frosthang',
  totenfelder: 'Die Totenfelder',
  steppe: 'Die Sengende Ebene',
  flussland: 'Das Flussland',
  brandforst: 'Der Brennende Forst',
};

// Je Region ein eigener Test: Alle zusammen dauern auf den langsamen Rechnern von GitHub zu lange.
for (const R of REGION_POOL) {
  test(`Wellen-Modus: Region ${R.id} mit Namen, der Fluss wird angesagt`, async ({ page }) => {
    const errors = await startWaves(page);
    for (const river of R.id === 'flussland' ? [true] : [false, true]) {
      await openWave(page, seedFor(R.id, river));
      const n = await note(page, NAMES[R.id]);
      expect(n?.fits, R.id).toBe(true);
      expect(n!.text.includes('Ein Fluss teilt das Feld'), R.id).toBe(river);
      await page.screenshot({ path: `test-results/welle-${R.id}${river ? '-fluss' : ''}.png` });
    }
    expect(errors).toEqual([]);
  });
}

// Größte Schrift, am Rechner und auf dem Handy: Hinweis mit Fluss und Ansage vor der Schlacht passen ins Bild.
for (const lang of ['de', 'en', 'fr', 'es', 'ru', 'zh'] as const)
  for (const phone of [false, true]) {
    test(`Wellen-Modus auf ${lang}: Region und Fluss passen ins Bild${phone ? ' (Handy)' : ''}`, async ({ page }) => {
      test.setTimeout(180_000);
      const texts = JSON.parse(readFileSync(new URL(`../../src/i18n/${lang}.json`, import.meta.url), 'utf8')) as {
        region: Record<string, { name: string }>;
        deploy: { toBattle: string };
      };
      const name = texts.region.brandforst.name;
      const run = { ...newRun('menschen', seedFor('brandforst', true)), gold: 100_000 };
      for (let i = 0; i < 3; i++) recruitArchetype(run, ARCHETYPES[i]);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(
        ([run, settings]) => {
          localStorage.clear();
          localStorage.setItem('blutfront.run.v2', run);
          localStorage.setItem('blutfront.settings', settings);
        },
        [JSON.stringify(run), JSON.stringify({ version: 1, muted: true, mode: 'wellen', language: lang, textSize: 130 })] as const,
      );
      if (phone) await page.setViewportSize({ width: 844, height: 390 });
      await page.goto(phone ? '/?handy=1' : '/');
      await waitForScene(page, 'Menu');
      await openWave(page, run.seed);
      const n = await note(page, name);
      const tag = `${lang}${phone ? '-handy' : ''}`;
      expect(n?.fits, tag).toBe(true);
      await page.screenshot({ path: `test-results/welle-text-${tag}.png` });
      await clickText(page, texts.deploy.toBattle);
      await waitForScene(page, 'Battle');
      await expect.poll(() => note(page, name), { intervals: [50] }).not.toBeNull();
      expect((await note(page, name))?.fits, tag).toBe(true);
      await page.screenshot({ path: `test-results/welle-ansage-${tag}.png` });
      expect(errors).toEqual([]);
    });
  }
