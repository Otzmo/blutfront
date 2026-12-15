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

/** Zufälliges Gelände für eine Welle. Der Fluss liegt nur im Niemandsland (Zeilen 6–7). */
export function generateTerrain(seed: number, wave: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, wave, 0x7e44a1));
  const t = emptyTerrain();
  const set = (cx: number, cy: number, v: TerrainId) => {
    if (cx >= 0 && cy >= 0 && cx < GRID && cy < GRID) t[cy * GRID + cx] = v;
  };
  const get = (cx: number, cy: number) => t[cy * GRID + cx];

  // Fluss quer durchs Niemandsland
  if (rng.int(100) < 50) {
    let row = 6 + rng.int(2);
    for (let cx = 0; cx < GRID; cx++) {
      set(cx, row, T_RIVER);
      if (cx < GRID - 1 && rng.int(100) < 25) {
        row = row === 6 ? 7 : 6;
        set(cx, row, T_RIVER);
      }
    }
    const fords = 2 + rng.int(2);
    const used = new Set<number>();
    for (let f = 0; f < fords; f++) {
      let cx = 1 + rng.int(GRID - 2);
      while (used.has(cx) || used.has(cx - 1) || used.has(cx + 1)) cx = (cx + 3) % GRID;
      used.add(cx);
      for (let cy = 6; cy <= 7; cy++) if (get(cx, cy) === T_RIVER) set(cx, cy, T_FORD);
    }
  }

  // Flecken aus Wald, Sumpf, Hügeln und Ruinen
  const kinds: TerrainId[] = [T_FOREST, T_SWAMP, T_HILL, T_RUINS];
  const weights = [4, 3, 3, 2];
  const patches = 3 + rng.int(4);
  for (let p = 0; p < patches; p++) {
    const kind = rng.weighted(kinds, weights);
    const size = kind === T_RUINS ? 1 + rng.int(2) : 2 + rng.int(4);
    let cx = rng.int(GRID);
    let cy = rng.int(GRID);
    for (let s = 0; s < size; s++) {
      const cur = get(cx, cy);
      if (cur !== T_RIVER && cur !== T_FORD) set(cx, cy, kind);
      const dir = rng.int(4);
      cx = Math.min(GRID - 1, Math.max(0, cx + (dir === 0 ? 1 : dir === 1 ? -1 : 0)));
      cy = Math.min(GRID - 1, Math.max(0, cy + (dir === 2 ? 1 : dir === 3 ? -1 : 0)));
    }
  }
  return t;
}
