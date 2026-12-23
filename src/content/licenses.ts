// Lizenztexte der fremden Bausteine, die mit dem Spiel ausgeliefert werden. Sie müssen laut Lizenz im Spiel stehen und
// bleiben im englischen Original. Die Texte in `licenses/` sind Kopien aus den Paketen; der Test `licenses.test.ts`
// schlägt an, wenn ein Paket nach einem Update einen anderen Text hat.
import phaser from './licenses/phaser.txt?raw';
import phaserParts from './licenses/phaser-parts.txt?raw';
import eventemitter3 from './licenses/eventemitter3.txt?raw';
import zod from './licenses/zod.txt?raw';
import electron from './licenses/electron.txt?raw';
import cinzel from './licenses/cinzel.txt?raw';
import ebGaramond from './licenses/eb-garamond.txt?raw';

export interface LicenseEntry {
  id: string;
  /** Eigenname des Bausteins; ohne Namen steht der Knopftext in den Sprachdateien (`licenses.<id>`). */
  name?: string;
  body: string;
}

export const LICENSES: LicenseEntry[] = [
  { id: 'phaser', name: 'Phaser', body: phaser },
  { id: 'phaserParts', body: phaserParts },
  { id: 'eventemitter3', name: 'EventEmitter3', body: eventemitter3 },
  { id: 'zod', name: 'Zod', body: zod },
  { id: 'electron', name: 'Electron', body: electron },
  { id: 'cinzel', name: 'Cinzel', body: cinzel },
  { id: 'ebGaramond', name: 'EB Garamond', body: ebGaramond },
];

/** Hebt den festen Zeilenumbruch der Originaldateien auf, damit der Text ins Fenster fließt. Der Wortlaut bleibt gleich. */
export function reflow(raw: string): string {
  const out: string[] = [];
  let joinNext = false;
  for (const line of raw.replace(/\r\n/g, '\n').trim().split('\n')) {
    const s = line.trim();
    const rule = /^-{10,}$/.test(s);
    if (joinNext && s && !rule) {
      out[out.length - 1] += ` ${s}`;
      continue;
    }
    out.push(rule ? '' : s);
    // Ein Absatz beginnt mit einer vollen Zeile und reicht bis zur Leerzeile; Namen und Überschriften bleiben eigene Zeilen
    joinNext = !rule && s.length >= 45 && !/^Copyright|https?:\/\/\S+$/i.test(s);
  }
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
