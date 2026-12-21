import { describe, expect, it } from 'vitest';
import { LANGS, num, setLanguage, systemLanguage } from '../../src/i18n';
import { breakUnits, wrapCjk } from '../../src/gfx/cjkWrap';

describe('weitere Sprachen', () => {
  it('Systemsprache wird erkannt, unbekannte werden Englisch', () => {
    expect(systemLanguage('fr-FR')).toBe('fr');
    expect(systemLanguage('es-MX')).toBe('es');
    expect(systemLanguage('ru')).toBe('ru');
    expect(systemLanguage('zh-CN')).toBe('zh');
    expect(systemLanguage('de-AT')).toBe('de');
    expect(systemLanguage('pt-BR')).toBe('en');
    expect(LANGS).toEqual(['de', 'en', 'fr', 'es', 'ru', 'zh']);
  });

  it('Zahlen im Format der Sprache', () => {
    setLanguage('de');
    expect(num(1234.5)).toBe('1.234,5');
    setLanguage('en');
    expect(num(1234.5)).toBe('1,234.5');
    setLanguage('zh');
    expect(num(1234.5)).toBe('1,234.5');
    setLanguage('de');
  });

  it('chinesischer Umbruch: zwischen Zeichen, nie vor Satzzeichen', () => {
    expect(breakUnits('你好，世界。')).toEqual(['你', '好，', '世', '界。']);
    expect(breakUnits('攻击 12 金')).toEqual(['攻', '击 ', '12 ', '金']);
    expect(breakUnits('（弓箭手）')).toEqual(['（弓', '箭', '手）']);
    // jedes Zeichen 10 breit: 4 Zeichen je Zeile
    const w = wrapCjk('一二三四五六七八，九', 40, (s) => [...s].length * 10);
    expect(w).toBe('一二三四\n五六七\n八，九');
    expect(wrapCjk('第一行\n第二行', 100, (s) => s.length * 10)).toBe('第一行\n第二行');
  });
});
