import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';
import fr from '../../src/i18n/fr.json';
import es from '../../src/i18n/es.json';
import ru from '../../src/i18n/ru.json';
import zh from '../../src/i18n/zh.json';

type Tree = string | string[] | { [k: string]: Tree };

/** Alle Schlüssel mit ihrem Wert (Listen als ein Eintrag). */
function flatten(tree: Tree, prefix = '', out = new Map<string, string | string[]>()) {
  if (typeof tree === 'string' || Array.isArray(tree)) out.set(prefix, tree);
  else for (const [k, v] of Object.entries(tree)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const DE = flatten(de as Tree);
const OTHERS = { en, fr, es, ru, zh };
const params = (s: string | string[]) =>
  [
    ...[s]
      .flat()
      .join(' ')
      .matchAll(/\{(\w+)\}/g),
  ]
    .map((m) => m[1])
    .sort();

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}
const SRC = files(join(__dirname, '../../src'));

describe('Sprachdateien', () => {
  it.each(Object.entries(OTHERS))('%s hat dieselben Schlüssel wie Deutsch', (_, table) => {
    expect([...flatten(table as Tree).keys()].sort()).toEqual([...DE.keys()].sort());
  });

  it.each(Object.entries(OTHERS))('%s: gleiche Platzhalter, gleiche Listenlänge, kein leerer Text', (_, table) => {
    const L = flatten(table as Tree);
    for (const [k, v] of DE) {
      const e = L.get(k)!;
      expect(params(e), k).toEqual(params(v));
      expect(Array.isArray(e), k).toBe(Array.isArray(v));
      if (Array.isArray(v)) expect((e as string[]).length, k).toBe(v.length);
      else expect(v.trim().length, k).toBeGreaterThan(0);
    }
  });

  it('jeder im Code genannte Schlüssel existiert', () => {
    const missing: string[] = [];
    for (const f of SRC) {
      const code = readFileSync(f, 'utf8');
      // feste Schlüssel: t('a.b') und tList('a.b')
      for (const m of code.matchAll(/\b(?:t|tList)\('([\w.]+)'/g)) if (!DE.has(m[1])) missing.push(`${f}: ${m[1]}`);
      // zusammengesetzte Schlüssel: t(`a.${x}.b`) muss zu mindestens einem Schlüssel passen
      for (const m of code.matchAll(/\b(?:t|tList)\(`([^`]+)`/g)) {
        const re = new RegExp(`^${m[1].replace(/\./g, '\\.').replace(/\$\{[^}]+\}/g, '[\\w.]+')}$`);
        if (![...DE.keys()].some((k) => re.test(k))) missing.push(`${f}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('keine sichtbaren deutschen Texte im Darstellungscode', () => {
    // Faustregel: Zeichenketten mit Umlauten oder typisch deutschen Wörtern gehören in die Sprachdateien.
    // Ausgenommen sind Protokolleinträge (nur für die Fehlersuche, nie für Spieler sichtbar).
    const GERMAN = /[äöüÄÖÜß]|\b(der|die|das|und|ist|nicht|mit|gegen|Trupps?|Feind|Welle|Schlacht)\b/;
    const found: string[] = [];
    for (const f of SRC.filter((p) => /[/\\](scenes|gfx|ui)[/\\]/.test(p) || p.endsWith('main.ts'))) {
      const code = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/log(?:Info|Warn|Error)\(\s*(['`])(?:\\.|(?!\1)[^\\])*\1/g, '');
      for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
        const s = m[1] ?? m[2];
        if (GERMAN.test(s.replace(/\$\{[^}]*\}/g, ''))) found.push(`${f}: ${s.slice(0, 60)}`);
      }
    }
    expect(found).toEqual([]);
  });
});
