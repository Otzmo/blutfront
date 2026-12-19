import { describe, expect, it } from 'vitest';
import { ARCH_STATS } from '../../src/content/archetypes';
import de from '../../src/i18n/de.json';
import { BANNERS, CONDITIONS } from '../../src/content/effects';
import { DOCTRINES, HERO_BONUSES, TASKS } from '../../src/content/campaign';

// Die Spieldaten werden beim Laden mit Zod geprüft; hier zusätzlich ihr Zusammenhang.
describe('Spieldaten', () => {
  it('jeder Archetyp hat Werte und Texte, Kennungen eindeutig', () => {
    const ids = ARCH_STATS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(de.arch).sort()).toEqual([...ids].sort());
  });
  it('Banner und Wetter tragen ihre eigene Kennung', () => {
    for (const [k, b] of Object.entries(BANNERS)) expect(b.id).toBe(k);
    for (const [k, c] of Object.entries(CONDITIONS)) expect(c.id).toBe(k);
  });
  it('Kriegsordnungen ergeben 100 %, Kennungen eindeutig', () => {
    for (const d of DOCTRINES) expect(Object.values(d.share).reduce((a, b) => a + b, 0)).toBe(100);
    for (const list of [DOCTRINES, TASKS, HERO_BONUSES]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
});
