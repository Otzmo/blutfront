// Gelände: eine Art pro Rasterzelle (GRID × GRID). Rein deterministisch.
import { hashInts, Rng } from './rng';
import { GRID } from './types';
import type { BaseType } from './units';

export const T_PLAIN = 0;
export const T_FOREST = 1;
export const T_SWAMP = 2;
export const T_HILL = 3;
export const T_RIVER = 4;
export const T_FORD = 5;
export const T_RUINS = 6;
export type TerrainId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface TerrainDef {
  id: TerrainId;
  name: string;
  /** Tempo in Prozent für Fußtruppen bzw. Reiter und Gerät. */
  speedFoot: number;
  speedMounted: number;
  /** Ankommender Fernkampfschaden in Prozent (Deckung). */
  rangedTaken: number;
  /** Ankommender Nahkampfschaden in Prozent. */
  meleeTaken: number;
  /** Reichweite für Schützen in Prozent. */
  rangePct: number;
  /** Kein Ansturm aus diesem Gelände heraus. */
  noCharge: boolean;
  lines: string[];
}

export const TERRAIN: Record<TerrainId, TerrainDef> = {
  0: { id: 0, name: 'Ebene', speedFoot: 100, speedMounted: 100, rangedTaken: 100, meleeTaken: 100, rangePct: 100, noCharge: false, lines: ['Keine Besonderheiten.'] },
  1: {
    id: 1, name: 'Toter Wald', speedFoot: 85, speedMounted: 50, rangedTaken: 60, meleeTaken: 100, rangePct: 100, noCharge: true,
    lines: ['Deckung: −40 % Fernkampfschaden', 'Fußtruppen −15 % Tempo', 'Reiter und Gerät −50 % Tempo', 'Kein Ansturm möglich'],
  },
  2: {
    id: 2, name: 'Sumpf', speedFoot: 55, speedMounted: 40, rangedTaken: 100, meleeTaken: 100, rangePct: 100, noCharge: true,
    lines: ['Fußtruppen −45 % Tempo', 'Reiter und Gerät −60 % Tempo', 'Kein Ansturm möglich'],
  },
  3: {
    id: 3, name: 'Hügel', speedFoot: 80, speedMounted: 75, rangedTaken: 100, meleeTaken: 85, rangePct: 125, noCharge: false,
    lines: ['Schützen: +25 % Reichweite', 'Höhenvorteil: −15 % Nahkampfschaden', 'Alle −20 % Tempo'],
  },
  4: {
    id: 4, name: 'Fluss', speedFoot: 40, speedMounted: 40, rangedTaken: 125, meleeTaken: 125, rangePct: 100, noCharge: true,
    lines: ['Alle −60 % Tempo', 'Im Wasser: +25 % erlittener Schaden', 'Kein Ansturm möglich', 'Furten sind schneller'],
  },
  5: {
    id: 5, name: 'Furt', speedFoot: 75, speedMounted: 70, rangedTaken: 110, meleeTaken: 110, rangePct: 100, noCharge: true,
    lines: ['Seichte Stelle im Fluss', 'Alle −25 % Tempo', '+10 % erlittener Schaden', 'Kein Ansturm möglich'],
  },
  6: {
    id: 6, name: 'Ruinen', speedFoot: 75, speedMounted: 35, rangedTaken: 50, meleeTaken: 100, rangePct: 100, noCharge: false,
    lines: ['Starke Deckung: −50 % Fernkampfschaden', 'Fußtruppen −25 % Tempo', 'Reiter und Gerät −65 % Tempo'],
  },
};

export function speedPctOn(t: TerrainId, base: BaseType): number {
  const d = TERRAIN[t];
  return base === 'fuss' ? d.speedFoot : d.speedMounted;
}

export function emptyTerrain(): TerrainId[] {
  return new Array(GRID * GRID).fill(T_PLAIN);
}

/** Gelände einer Welle: vier zufällige 3×3-Stücke aus Wald, Sumpf, Hügel und Ruinen.
 *  Zwischen zwei Stücken liegen immer mindestens zwei freie Felder. */
export const TERRAIN_PIECES = 4;
export const PIECE_SIZE = 3;
export const PIECE_GAP = 2;

export function generateTerrain(seed: number, wave: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, wave, 0x7e44a1));
  const kinds: TerrainId[] = [T_FOREST, T_SWAMP, T_HILL, T_RUINS];
  const weights = [4, 3, 3, 3];
  const span = GRID - PIECE_SIZE + 1;
  let t = emptyTerrain();
  for (let attempt = 0; attempt < 50; attempt++) {
    t = emptyTerrain();
    const pieces: [number, number][] = [];
    for (let n = 0; n < TERRAIN_PIECES; n++) {
      // alle Ecken, die genug Abstand zu den bisherigen Stücken haben
      const free: [number, number][] = [];
      for (let y0 = 0; y0 < span; y0++) {
        for (let x0 = 0; x0 < span; x0++) {
          const ok = pieces.every(([px, py]) =>
            x0 >= px + PIECE_SIZE + PIECE_GAP || px >= x0 + PIECE_SIZE + PIECE_GAP
            || y0 >= py + PIECE_SIZE + PIECE_GAP || py >= y0 + PIECE_SIZE + PIECE_GAP);
          if (ok) free.push([x0, y0]);
        }
      }
      if (free.length === 0) break;
      pieces.push(free[rng.int(free.length)]);
    }
    if (pieces.length < TERRAIN_PIECES) continue;
    for (const [x0, y0] of pieces) {
      const kind = rng.weighted(kinds, weights);
      for (let y = y0; y < y0 + PIECE_SIZE; y++) for (let x = x0; x < x0 + PIECE_SIZE; x++) t[y * GRID + x] = kind;
    }
    break;
  }
  return t;
}
