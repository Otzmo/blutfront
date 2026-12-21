import { expect, test } from '@playwright/test';
import { freshStart, waitForScene } from './helpers';
import { readFileSync } from 'node:fs';

type Lang = { end: { campaign: { won: Record<'menschen' | 'orks', string[]> } } };
const load = (l: string) => JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8')) as Lang;
const LANGS = {
  'de-DE': load('de'),
  'en-US': load('en'),
  'fr-FR': load('fr'),
  'es-ES': load('es'),
  'ru-RU': load('ru'),
  'zh-CN': load('zh'),
};

// Jeder Siegtext der Kampagne passt auf die Schriftrolle, ohne die Zeile darunter zu berühren.
for (const [locale, lang] of Object.entries(LANGS)) {
  test(`Siegtexte passen auf die Schriftrolle (${locale})`, async ({ browser }) => {
    const ctx = await browser.newContext({ locale });
    const page = await ctx.newPage();
    const errors = await freshStart(page);
    for (const faction of ['menschen', 'orks'] as const) {
      const variants = lang.end.campaign.won[faction];
      await page.evaluate((faction) => {
        type S = { scene: { start(key: string, data: unknown): void } };
        const g = (window as unknown as { __game: { scene: { getScenes(a: boolean): S[] } } }).__game;
        g.scene.getScenes(true)[0].scene.start('End', { wave: 1, faction, campaign: { won: true, fame: 5, battles: 9, region: 2 } });
      }, faction);
      await waitForScene(page, 'End');
      await page.waitForTimeout(1500);
      const gaps = await page.evaluate((variants) => {
        type T = { type: string; text: string; setText(s: string): void; getBounds(): { top: number; bottom: number } };
        type S = { scene: { key: string }; children: { list: T[] } };
        const g = (window as unknown as { __game: { scene: { getScenes(a: boolean): S[] } } }).__game;
        const list = g.scene
          .getScenes(true)
          .find((s) => s.scene.key === 'End')!
          .children.list.filter((o) => o.type === 'Text');
        const won = list.find((o) => variants.includes(o.text))!;
        const next = list[list.indexOf(won) + 1];
        return variants.map((v) => {
          won.setText(v);
          return next.getBounds().top - won.getBounds().bottom;
        });
      }, variants);
      for (const gap of gaps) expect(gap).toBeGreaterThan(0);
      await page.screenshot({ path: `test-results/end-won-${locale}-${faction}.png` });
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
