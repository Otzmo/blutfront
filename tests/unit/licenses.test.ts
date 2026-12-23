import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LICENSES, reflow } from '../../src/content/licenses';

const words = (s: string) =>
  s
    .replace(/-{10,}/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
const body = (id: string) => LICENSES.find((l) => l.id === id)!.body;

describe('Lizenzen', () => {
  // Nach einem Update mit neuem Text: Datei aus dem Paket nach src/content/licenses/ kopieren
  it.each([
    ['phaser', 'phaser/LICENSE.md'],
    ['eventemitter3', 'eventemitter3/LICENSE'],
    ['zod', 'zod/LICENSE'],
    ['electron', 'electron/LICENSE'],
    ['cinzel', '@fontsource/cinzel/LICENSE'],
    ['ebGaramond', '@fontsource/eb-garamond/LICENSE'],
  ])('%s: Text wie im installierten Paket', (id, file) => {
    expect(words(body(id))).toBe(words(readFileSync(join(__dirname, '../../node_modules', file), 'utf8')));
  });

  it('keine weiteren ausgelieferten Bausteine, jeder Eintrag nennt Urheber', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')) as Record<string, Record<string, string>>;
    // Bausteine in `dependencies` würden ebenfalls ausgeliefert: bei neuen hier und in der Lizenzliste eintragen
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
    for (const l of LICENSES) expect(l.body, l.id).toMatch(/copyright/i);
  });

  it('Umbruch ändert nur Zeilen, nie den Wortlaut', () => {
    for (const l of LICENSES) expect(words(reflow(l.body)), l.id).toBe(words(l.body));
  });

  it('Teile in Phaser: Urheber und Lizenzarten vollständig', () => {
    for (const s of [
      'Liam Brummitt',
      'Stefan Hedman',
      'Mapbox',
      'Vladimir Agafonkin',
      'Brandon Jones',
      'MIT LICENSE',
      'ISC LICENSE',
      'BSD 2-CLAUSE',
    ])
      expect(body('phaserParts')).toContain(s);
  });
});
