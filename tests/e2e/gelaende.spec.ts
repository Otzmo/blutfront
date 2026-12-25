// Gelände wirkt je Truppenart: Handbuchseiten „Kategorien“ und „Gelände“ und die Anzeige im Feldlager,
// in allen Sprachen, mit größter Schrift, am Rechner und auf dem Handy.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ARCHETYPES } from '../../src/core/archetypes';
import { newRun, recruitArchetype } from '../../src/core/run';
import { clickText, findText, settle, waitForScene } from './helpers';

type Txt = {
  type: string;
  text: string;
  visible: boolean;
  scaleX: number;
  getBounds(): { left: number; right: number; top: number; bottom: number };
};

/** Alle Texte des offenen Handbuchs, die über den Bildschirm ragen oder übermäßig geschrumpft sind. */
const badTexts = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as { __game: { scene: { getScene(k: string): { children: { list: Txt[] } } } } }).__game;
    return g.scene
      .getScene('Deploy')
      .children.list.filter((o) => o.type === 'Text' && o.visible && (o as unknown as { depth: number }).depth >= 50_040)
      .filter((o) => {
        const b = o.getBounds();
        return b.left < 0 || b.right > 1280 || b.top < 0 || b.bottom > 720 || o.scaleX < 0.6;
      })
      .map((o) => `${o.scaleX.toFixed(2)} ${o.text}`);
  });

for (const lang of ['de', 'en', 'fr', 'es', 'ru', 'zh'] as const)
  for (const phone of [false, true]) {
    test(`Handbuch auf ${lang}: Kategorien und Gelände passen auf die Seite${phone ? ' (Handy)' : ''}`, async ({ page }) => {
      test.setTimeout(180_000);
      const texts = JSON.parse(readFileSync(new URL(`../../src/i18n/${lang}.json`, import.meta.url), 'utf8')) as {
        help: Record<'groups' | 'terrain', { name: string }>;
        ground: { group: Record<string, string>; effect: Record<string, string> };
        arch: { belagerung: { name: { menschen: string } } };
        terrain: Record<string, { name: string }>;
      };
      const run = { ...newRun('menschen', 7), gold: 100_000 };
      for (const a of ARCHETYPES.slice(0, 3)) recruitArchetype(run, a);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && m.text().includes('Text fehlt')) errors.push(m.text());
      });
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
      await page.evaluate(() => {
        const g = (window as unknown as { __game: { scene: { stop(k: string): void; start(k: string): void } } }).__game;
        g.scene.stop('Menu');
        g.scene.start('Deploy');
      });
      await waitForScene(page, 'Deploy');
      await settle(page, 600);
      await page.keyboard.press('F1');
      await settle(page, 300);
      const tag = `${lang}${phone ? '-handy' : ''}`;
      await clickText(page, texts.help.groups.name);
      await settle(page, 200);
      for (const name of [...Object.values(texts.ground.group), texts.arch.belagerung.name.menschen])
        expect(await findText(page, name), name).not.toBeNull();
      await page.screenshot({ path: `test-results/hilfe-kategorien-${tag}.png` });
      expect(await badTexts(page), tag).toEqual([]);
      await clickText(page, texts.help.terrain.name);
      await settle(page, 200);
      for (const id of [0, 1, 2, 3, 6]) expect(await findText(page, texts.terrain[id].name), `Gelände ${id}`).not.toBeNull();
      await page.screenshot({ path: `test-results/hilfe-gelaende-${tag}.png` });
      expect(await badTexts(page), tag).toEqual([]);
      await page.keyboard.press('Escape');
      await settle(page, 200);
      // Feldlager: Infotafel eines Waldfelds und Profil eines Trupps, der im Wald steht (nur seine eigenen Wirkungen)
      const profile = await page.evaluate(() => {
        type Item = { type: string; text?: string; list?: Item[]; getBounds?(): { bottom: number } };
        type Camp = {
          wave: { terrain: number[] };
          run: { squads: { cx: number | null; cy: number | null }[] };
          sel: object | null;
          tab: string;
          info: { show(cx: number, cy: number, x: number, y: number): void };
          changed(): void;
          panelObjs: Item[];
        };
        const g = (window as unknown as { __game: { scene: { getScene(k: string): Camp } } }).__game;
        const s = g.scene.getScene('Deploy');
        const squad = s.run.squads[0];
        [squad.cx, squad.cy] = [2, 9];
        s.wave.terrain[9 * 12 + 2] = 1;
        s.wave.terrain[5 * 12 + 9] = 1;
        s.sel = { side: 0, squad };
        s.tab = 'profile';
        s.changed();
        s.info.show(9, 5, 1000, 300);
        // Handy: Das ganze Fenster liegt in einem Behälter, der Rahmen ist so hoch wie das Spielfeld
        const texts = s.panelObjs.flatMap((o) => [o, ...(o.list ?? [])]).filter((o) => o.type === 'Text');
        return { text: texts.map((o) => o.text).join('\n'), bottom: Math.max(...texts.map((o) => o.getBounds!().bottom)) };
      });
      // Darunter liegt die Leiste mit den Knöpfen
      expect(profile.bottom, tag).toBeLessThan(phone ? 645 : 652);
      expect(profile.text).toContain(texts.ground.effect.rangedTaken.replace('{n}', '−40'));
      expect(profile.text).not.toContain(texts.ground.effect.speed.replace('{n}', '−50'));
      await settle(page, 200);
      await page.screenshot({ path: `test-results/gelaende-feldlager-${tag}.png` });
      expect(errors).toEqual([]);
    });
  }
