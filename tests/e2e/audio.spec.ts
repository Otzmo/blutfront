import { expect, test } from '@playwright/test';
import { freshStart } from './helpers';

type Preview = (what: string, bars?: number, wav?: boolean) => Promise<{ peak: number; rms: number; wav?: string }>;
const SOUNDS = ['clash', 'bow', 'whoosh', 'boom', 'thud', 'fire', 'hex', 'death', 'horn', 'victory', 'defeat', 'click', 'pick', 'step'];
const MUSIC = ['menu', 'march', 'battle'];

test('Ton: jedes Geräusch und jedes Stück klingt hörbar und übersteuert nicht', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await freshStart(page);
  const levels = await page.evaluate(
    async ([sounds, music]) => {
      const p = (window as unknown as { __audioPreview: Preview }).__audioPreview;
      const out: Record<string, { peak: number; rms: number }> = {};
      for (const s of sounds) out[`sfx:${s}`] = await p(`sfx:${s}`);
      for (const m of music) out[`music:${m}`] = await p(`music:${m}`, 2);
      return out;
    },
    [SOUNDS, MUSIC] as const,
  );
  for (const [k, v] of Object.entries(levels)) {
    expect(Number.isFinite(v.peak), k).toBe(true);
    expect(v.peak, `${k} zu leise`).toBeGreaterThan(0.02);
    expect(v.peak, `${k} übersteuert`).toBeLessThanOrEqual(1);
  }
  console.log(
    Object.entries(levels)
      .map(([k, v]) => `${k} peak ${v.peak.toFixed(2)} rms ${v.rms.toFixed(3)}`)
      .join('\n'),
  );
  expect(errors).toEqual([]);
});
