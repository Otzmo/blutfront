// Gelände: eine Art pro Rasterzelle (GRID × GRID). Rein deterministisch.
import { hashInts, Rng } from './rng';
import { GRID } from './types';
import type { BaseType } from './units';

export const T_PLAIN = 0;
export const T_FOREST = 1;
export const T_SWAMP = 2;
export const T_HILL = 3;
export const T_RUINS = 4;
/** Fluss: unpassierbar. */
export const T_RIVER = 5;
/** Furt: langsam, kein Ansturm. */
export const T_FORD = 6;
/** Palisade: unpassierbar, Deckung für die Seite dahinter, Steinschleudern zerstören sie. */
export const T_PALISADE = 7;
export type TerrainId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const isBlocked = (t: TerrainId) => t === T_RIVER || t === T_PALISADE;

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
  0: {
    id: 0,
    name: 'Ebene',
    speedFoot: 100,
    speedMounted: 100,
    rangedTaken: 100,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: false,
    lines: ['Keine Besonderheiten.'],
  },
  1: {
    id: 1,
    name: 'Toter Wald',
    speedFoot: 85,
    speedMounted: 50,
    rangedTaken: 60,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: true,
    lines: ['Deckung: −40 % Fernkampfschaden', 'Fußtruppen −15 % Tempo', 'Reiter und Gerät −50 % Tempo'],
  },
  2: {
    id: 2,
    name: 'Sumpf',
    speedFoot: 55,
    speedMounted: 40,
    rangedTaken: 100,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: true,
    lines: ['Fußtruppen −45 % Tempo', 'Reiter und Gerät −60 % Tempo'],
  },
  3: {
    id: 3,
    name: 'Hügel',
    speedFoot: 80,
    speedMounted: 75,
    rangedTaken: 100,
    meleeTaken: 85,
    rangePct: 125,
    noCharge: false,
    lines: ['Schützen: +25 % Reichweite', 'Höhenvorteil: −15 % Nahkampfschaden', 'Alle −20 % Tempo'],
  },
  4: {
    id: 4,
    name: 'Ruinen',
    speedFoot: 75,
    speedMounted: 35,
    rangedTaken: 50,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: false,
    lines: ['Starke Deckung: −50 % Fernkampfschaden', 'Fußtruppen −25 % Tempo', 'Reiter und Gerät −65 % Tempo'],
  },
  5: {
    id: 5,
    name: 'Fluss',
    speedFoot: 0,
    speedMounted: 0,
    rangedTaken: 100,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: true,
    lines: ['Unpassierbar, nur über die Furten', 'Schützen schießen darüber hinweg'],
  },
  6: {
    id: 6,
    name: 'Furt',
    speedFoot: 50,
    speedMounted: 45,
    rangedTaken: 100,
    meleeTaken: 110,
    rangePct: 100,
    noCharge: true,
    lines: ['Fußtruppen −50 % Tempo', 'Reiter und Gerät −55 % Tempo', 'Im Wasser: +10 % Nahkampfschaden erlitten'],
  },
  7: {
    id: 7,
    name: 'Palisade',
    speedFoot: 0,
    speedMounted: 0,
    rangedTaken: 100,
    meleeTaken: 100,
    rangePct: 100,
    noCharge: true,
    lines: ['Unpassierbar, nur durch die Lücken', 'Dahinter: −50 % Fernkampfschaden', 'Steinschleudern zerschlagen sie'],
  },
};
/** Lebenspunkte eines Palisadenstücks. */
export const PALISADE_HP = 200;

/** Bossort: Fluss quer über das Niemandsland mit zwei Furten. */
export function addRiver(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0x51f));
  const out = [...t];
  const row = 5;
  const a = 1 + rng.int(3);
  const b = GRID - 3 - rng.int(3);
  for (let x = 0; x < GRID; x++) out[row * GRID + x] = x === a || x === a + 1 || x === b || x === b + 1 ? T_FORD : T_RIVER;
  // Ufer frei von anderem Gelände halten, damit die Furten erreichbar bleiben.
  for (const r of [row - 1, row + 1])
    for (let x = 0; x < GRID; x++) if (out[r * GRID + x] === T_SWAMP || out[r * GRID + x] === T_RUINS) out[r * GRID + x] = T_PLAIN;
  return out;
}

/** Bossort: Palisade vor der gegnerischen Aufstellung mit zwei Lücken. */
export function addPalisade(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0x9a1));
  const out = [...t];
  const row = 3;
  const a = 2 + rng.int(2);
  const b = GRID - 3 - rng.int(2);
  for (let x = 0; x < GRID; x++) out[row * GRID + x] = x === a || x === b ? T_PLAIN : T_PALISADE;
  for (let x = 0; x < GRID; x++) if (out[4 * GRID + x] !== T_PLAIN && out[4 * GRID + x] !== T_HILL) out[4 * GRID + x] = T_PLAIN;
  return out;
}

export function speedPctOn(t: TerrainId, base: BaseType): number {
  const d = TERRAIN[t];
  return base === 'fuss' ? d.speedFoot : d.speedMounted;
}

export function emptyTerrain(): TerrainId[] {
  return new Array(GRID * GRID).fill(T_PLAIN);
}

/** Gelände einer Welle: je ein 3×3-Stück Wald, Sumpf, Hügel und Ruinen an zufälliger Stelle.
 *  Zwischen zwei Stücken liegen immer mindestens zwei freie Felder. */
export const TERRAIN_PIECES = 4; // je Geländeart eins
export const PIECE_SIZE = 3;
export const PIECE_GAP = 2;

export function generateTerrain(seed: number, wave: number, pieceKinds?: TerrainId[]): TerrainId[] {
  const rng = new Rng(hashInts(seed, wave, 0x7e44a1));
  const kinds: TerrainId[] = pieceKinds ? [...pieceKinds] : [T_FOREST, T_SWAMP, T_HILL, T_RUINS];
  const span = GRID - PIECE_SIZE + 1;
  let t = emptyTerrain();
  for (let attempt = 0; attempt < 50; attempt++) {
    t = emptyTerrain();
    const pieces: [number, number][] = [];
    for (let n = 0; n < kinds.length; n++) {
      // alle Ecken, die genug Abstand zu den bisherigen Stücken haben
      const free: [number, number][] = [];
      for (let y0 = 0; y0 < span; y0++) {
        for (let x0 = 0; x0 < span; x0++) {
          const ok = pieces.every(
            ([px, py]) =>
              x0 >= px + PIECE_SIZE + PIECE_GAP ||
              px >= x0 + PIECE_SIZE + PIECE_GAP ||
              y0 >= py + PIECE_SIZE + PIECE_GAP ||
              py >= y0 + PIECE_SIZE + PIECE_GAP,
          );
          if (ok) free.push([x0, y0]);
        }
      }
      if (free.length === 0) break;
      pieces.push(free[rng.int(free.length)]);
    }
    if (pieces.length < kinds.length) continue;
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    for (let n = 0; n < pieces.length; n++) {
      const [x0, y0] = pieces[n];
      const kind = kinds[n];
      for (let y = y0; y < y0 + PIECE_SIZE; y++) for (let x = x0; x < x0 + PIECE_SIZE; x++) t[y * GRID + x] = kind;
    }
    break;
  }
  return t;
}
