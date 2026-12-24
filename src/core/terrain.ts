// Gelände: eine Art pro Rasterzelle (GRID × GRID). Rein deterministisch.
import { hashInts, Rng } from './rng';
import { GRID } from './types';
import type { BaseType, Projectile } from './units';

export const T_PLAIN = 0;
export const T_FOREST = 1;
export const T_SWAMP = 2;
export const T_HILL = 3;
export const T_RUINS = 4;
/** Fluss: unpassierbar. */
export const T_RIVER = 5;
/** Furt: langsam, für Reiter weniger. */
export const T_FORD = 6;
/** Palisade: unpassierbar, Deckung für die Seite dahinter, Steinschleudern zerstören sie. */
export const T_PALISADE = 7;
/** Felswand (Schlucht): unpassierbar, nicht zerstörbar. */
export const T_CLIFF = 8;
/** Wagen der Wagenburg: wie die Palisade (unpassierbar, Deckung, Steinschleudern zerstören sie). */
export const T_WAGON = 9;
/** Grabhügel: wirkt wie Ruinen. */
export const T_BARROW = 10;
/** Brennender Boden: begehbar, kostet aber jede Sekunde Leben (`FIRE_PCT`). */
export const T_FIRE = 11;
export type TerrainId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
/** Zerstörbare Sperren mit Deckung für die Seite dahinter. */
export const isWall = (t: TerrainId) => t === T_PALISADE || t === T_WAGON;
export const isBlocked = (t: TerrainId) => t === T_RIVER || t === T_CLIFF || isWall(t);
/** Schaden durch Feuer: Prozent des vollen Lebens je Sekunde für jede Figur im brennenden Feld. */
export const FIRE_PCT = 5;

/**
 * Wer vom Gelände betroffen ist (Wunsch des Nutzers, 24. Dezember 2026): Jeder Trupp ist Infanterie oder Reiter und
 * dazu Nahkampf oder Fernkampf, beide Wirkungen gelten zusammen. Die Steinschleuder ist
 * weder Infanterie noch Reiter, zählt im Gelände aber wie Reiter mit Fernkampf.
 */
export type TroopGroup = 'infanterie' | 'reiter' | 'nahkampf' | 'fernkampf';

/** Wirkung auf den Trupp, der in diesem Gelände steht; alles in Prozent, 100 = normal. */
export interface GroundEffect {
  speed: number;
  /** Ankommender Fernkampfschaden. */
  rangedTaken: number;
  /** Reichweite von Schüssen. */
  range: number;
  /** Eigener Schaden gegen Reiter. */
  vsRiders: number;
}

const RUINS: Partial<Record<TroopGroup, Partial<GroundEffect>>> = {
  nahkampf: { rangedTaken: 50 },
  reiter: { speed: 35 },
};

/** Je Gelände ein Vorteil und ein Nachteil. Was hier fehlt, wirkt auf niemanden. */
export const TERRAIN_EFFECTS: Partial<Record<TerrainId, Partial<Record<TroopGroup, Partial<GroundEffect>>>>> = {
  [T_FOREST]: { infanterie: { rangedTaken: 60 }, reiter: { speed: 50 } },
  [T_SWAMP]: { infanterie: { vsRiders: 120 }, reiter: { speed: 40 } },
  [T_HILL]: { fernkampf: { range: 125 }, infanterie: { speed: 70 } },
  [T_RUINS]: RUINS,
  // Die Furt bremst alle, Reiter aber deutlich weniger: Das ist ihr Vorteil.
  [T_FORD]: { reiter: { speed: 70 }, infanterie: { speed: 50 } },
  [T_BARROW]: RUINS,
};

/** Was für die Gruppen eines Trupps zählt (passt auf `UnitDef`). */
export interface TroopKind {
  base: BaseType;
  projectile: Projectile;
}

export function troopGroups(k: TroopKind): TroopGroup[] {
  return [k.base === 'fuss' ? 'infanterie' : 'reiter', k.projectile === 'none' ? 'nahkampf' : 'fernkampf'];
}

const NORMAL: GroundEffect = { speed: 100, rangedTaken: 100, range: 100, vsRiders: 100 };
const merged = new Map<string, GroundEffect>();

/** Gesamte Wirkung eines Geländes auf einen Trupp (Infanterie/Reiter und Nah-/Fernkampf zusammen). */
export function groundOn(t: TerrainId, k: TroopKind): GroundEffect {
  const effects = TERRAIN_EFFECTS[t];
  if (!effects) return NORMAL;
  const key = `${t}|${k.base}|${k.projectile === 'none'}`;
  let e = merged.get(key);
  if (!e) {
    e = { ...NORMAL };
    // Die beiden Gruppen eines Trupps ändern nie denselben Wert (Test in terrainEffects.test.ts).
    for (const g of troopGroups(k)) Object.assign(e, effects[g]);
    merged.set(key, e);
  }
  return e;
}

/** Lebenspunkte eines Palisadenstücks. */
export const PALISADE_HP = 200;

/** Die beiden mittleren Reihen des Felds: 5 liegt etwas näher am Feind, 6 etwas näher am Spieler. */
const MIDDLE_ROWS = [GRID / 2 - 1, GRID / 2];

/** Bossort (und manche Wellen): Fluss quer über das Niemandsland mit zwei Furten. */
export function addRiver(t: TerrainId[], seed: number, row = MIDDLE_ROWS[0]): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0x51f));
  const out = [...t];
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

/** Ufer und Lücken frei von bremsendem Gelände halten. */
function clearRow(out: TerrainId[], row: number) {
  if (row < 0 || row >= GRID) return;
  for (let x = 0; x < GRID; x++) if (out[row * GRID + x] === T_SWAMP || out[row * GRID + x] === T_RUINS) out[row * GRID + x] = T_PLAIN;
}

/** Festung Frosthang: eine Schlucht, Felswände in zwei Reihen, nur ein Durchgang von 3–4 Feldern. */
export function addCanyon(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0xca4));
  const out = [...t];
  const w = 3 + rng.int(2);
  const a = Math.floor((GRID - w) / 2) - 1 + rng.int(3);
  for (const row of [5, 6]) for (let x = 0; x < GRID; x++) out[row * GRID + x] = x >= a && x < a + w ? T_PLAIN : T_CLIFF;
  clearRow(out, 4);
  clearRow(out, 7);
  return out;
}

/** Festung Flussland: zwei Flüsse mit je zwei Furten. */
export function addTwoRivers(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0x2f1));
  const out = [...t];
  for (const row of [4, 7]) {
    const a = 1 + rng.int(3);
    const b = GRID - 3 - rng.int(3);
    for (let x = 0; x < GRID; x++) out[row * GRID + x] = x === a || x === a + 1 || x === b || x === b + 1 ? T_FORD : T_RIVER;
  }
  for (const row of [3, 5, 6, 8]) clearRow(out, row);
  return out;
}

/** Festung Sengende Ebene: Wagenburg vor dem Feind, Durchgänge nur ganz außen. */
export function addWagons(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0x3a9));
  const out = [...t];
  const row = 3;
  // links oder rechts ein Durchgang von zwei Feldern, auf der anderen Seite einer
  const wide = rng.int(2);
  for (let x = 0; x < GRID; x++) {
    const gap = x === 0 || x === GRID - 1 || (wide === 0 ? x === 1 : x === GRID - 2);
    out[row * GRID + x] = gap ? T_PLAIN : T_WAGON;
  }
  for (let x = 0; x < GRID; x++) if (out[4 * GRID + x] !== T_PLAIN && out[4 * GRID + x] !== T_HILL) out[4 * GRID + x] = T_PLAIN;
  return out;
}

/** Festung Totenfelder: sechs Grabhügel verstreut im Niemandsland, nie nebeneinander. */
export function addBarrows(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0xb44));
  const out = [...t];
  const placed: [number, number][] = [];
  for (let k = 0; k < 60 && placed.length < 6; k++) {
    const x = rng.int(GRID);
    const y = 3 + rng.int(6);
    if (placed.some(([px, py]) => Math.abs(px - x) <= 1 && Math.abs(py - y) <= 1)) continue;
    placed.push([x, y]);
    out[y * GRID + x] = T_BARROW;
  }
  return out;
}

/** Festung Brennender Forst: drei brennende Streifen von je drei Feldern quer im Niemandsland. */
export function addFire(t: TerrainId[], seed: number): TerrainId[] {
  const rng = new Rng(hashInts(seed, 0xf14e));
  const out = [...t];
  const rows = [4, 6, 7];
  rows.forEach((row, k) => {
    // die Streifen liegen links, in der Mitte und rechts, damit immer ein Weg drumherum bleibt
    const x0 = k * 4 + rng.int(2);
    for (let x = x0; x < x0 + 3; x++) out[row * GRID + x] = T_FIRE;
  });
  return out;
}

export function emptyTerrain(): TerrainId[] {
  return new Array(GRID * GRID).fill(T_PLAIN);
}

/** Gelände einer Welle: je ein 3×3-Stück Wald, Sumpf, Hügel und Ruinen an zufälliger Stelle.
 *  Zwischen zwei Stücken liegen immer mindestens zwei freie Felder.
 *  Mit `river` fließt ein Fluss mit zwei Furten durch die Mitte; Fluss und Ufer bleiben frei von Stücken, damit er keins
 *  überdeckt. Er liegt mal in der einen, mal in der anderen mittleren Reihe, damit keine Seite immer näher am Wasser steht. */
export const PIECE_SIZE = 3;
export const PIECE_GAP = 2;

export function generateTerrain(seed: number, wave: number, pieceKinds?: TerrainId[], river = false): TerrainId[] {
  const rng = new Rng(hashInts(seed, wave, 0x7e44a1));
  const kinds: TerrainId[] = pieceKinds ? [...pieceKinds] : [T_FOREST, T_SWAMP, T_HILL, T_RUINS];
  const span = GRID - PIECE_SIZE + 1;
  const riverRow = river ? MIDDLE_ROWS[hashInts(seed, wave, 0x51a) % 2] : -1;
  let t = emptyTerrain();
  for (let attempt = 0; attempt < 50; attempt++) {
    t = emptyTerrain();
    const pieces: [number, number][] = [];
    for (let n = 0; n < kinds.length; n++) {
      // alle Ecken, die genug Abstand zu den bisherigen Stücken haben
      const free: [number, number][] = [];
      for (let y0 = 0; y0 < span; y0++) {
        if (river && y0 <= riverRow + 1 && y0 + PIECE_SIZE > riverRow - 1) continue;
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
  return river ? addRiver(t, hashInts(seed, wave), riverRow) : t;
}
