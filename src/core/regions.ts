// Die acht Regionen: Gelände, Wetter und Festung je Gegend, dazu die Region jeder Welle im Wellen-Modus.
// Tabelle: docs/kampagne-konzept.md, „Acht Regionen“.
import type { ConditionId } from '../content/effects';
import { hashInts, Rng } from './rng';
import { T_FOREST, T_HILL, T_RUINS, T_SWAMP, type TerrainId } from './terrain';

export type BossRule = 'verstaerkung' | 'fluss' | 'palisade' | 'schlucht' | 'grabhuegel' | 'wagenburg' | 'zweifluss' | 'feuer';
export type RegionId = 'grenzmark' | 'schwarzmoor' | 'aschberge' | 'frosthang' | 'totenfelder' | 'steppe' | 'flussland' | 'brandforst';
/** Eine Gegend; Name, Land, Erzähltext und Festung stehen in den Sprachdateien (`region.<id>`, `map.story`, `boss`). */
export interface RegionDef {
  id: RegionId;
  /** Geländestücke einer Schlacht (je Eintrag ein 3×3-Stück). */
  terrain: TerrainId[];
  /** Mögliche Bedingungen dieser Gegend. */
  conds: ConditionId[];
  /** Besonderheit der Festung am Ende der Region. */
  boss: BossRule;
}

const GRENZMARK: RegionDef = {
  id: 'grenzmark',
  terrain: [T_FOREST, T_FOREST, T_HILL, T_SWAMP],
  conds: ['regen', 'nebel', 'nacht', 'frost', 'glatteis'],
  boss: 'verstaerkung',
};
const SCHWARZMOOR: RegionDef = {
  id: 'schwarzmoor',
  terrain: [T_SWAMP, T_SWAMP, T_FOREST, T_RUINS],
  conds: ['regen', 'nebel', 'schlamm', 'nacht'],
  boss: 'fluss',
};
const ASCHBERGE: RegionDef = {
  id: 'aschberge',
  terrain: [T_HILL, T_HILL, T_RUINS, T_RUINS],
  conds: ['glutsommer', 'nacht', 'nebel', 'frost', 'glatteis'],
  boss: 'palisade',
};
const FROSTHANG: RegionDef = {
  id: 'frosthang',
  terrain: [T_HILL, T_HILL, T_FOREST, T_RUINS],
  conds: ['frost', 'glatteis', 'nebel', 'nacht'],
  boss: 'schlucht',
};
const TOTENFELDER: RegionDef = {
  id: 'totenfelder',
  terrain: [T_RUINS, T_RUINS, T_SWAMP, T_HILL],
  conds: ['nebel', 'nacht', 'regen'],
  boss: 'grabhuegel',
};
const STEPPE: RegionDef = {
  id: 'steppe',
  // fast offen: nur zwei Stücke, gut für Reiter und Schützen
  terrain: [T_HILL, T_RUINS],
  conds: ['glutsommer', 'staubsturm', 'nacht'],
  boss: 'wagenburg',
};
const FLUSSLAND: RegionDef = {
  id: 'flussland',
  terrain: [T_SWAMP, T_SWAMP, T_FOREST, T_FOREST],
  conds: ['regen', 'schlamm', 'nebel'],
  boss: 'zweifluss',
};
const BRANDFORST: RegionDef = {
  id: 'brandforst',
  terrain: [T_FOREST, T_FOREST, T_FOREST, T_RUINS],
  conds: ['nacht', 'glutsommer', 'nebel'],
  boss: 'feuer',
};

/** Alle Regionen; jede Kampagne zieht drei davon (Wunsch des Nutzers Dezember 2026). */
export const REGION_POOL: RegionDef[] = [GRENZMARK, SCHWARZMOOR, ASCHBERGE, FROSTHANG, TOTENFELDER, STEPPE, FLUSSLAND, BRANDFORST];
export const REGION_BY_ID = new Map(REGION_POOL.map((r) => [r.id, r]));
/** Die ersten drei Regionen des Spiels (feste Reihenfolge alter Kampagnen). */
export const REGIONS_START: RegionDef[] = [GRENZMARK, SCHWARZMOOR, ASCHBERGE];

/** Regionen in zufälliger Reihenfolge. */
export function shuffledRegions(rng: Rng): RegionDef[] {
  const out = [...REGION_POOL];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Wellen-Modus: So oft (Prozent) liegt außerhalb des Flusslands ein Fluss in der Mitte. */
export const WAVE_RIVER_PCT = 20;

/**
 * Region einer Welle (Wunsch des Nutzers, 24. Dezember 2026): jede Welle eine andere, zufällig gemischt. Erst wenn alle
 * acht dran waren, wird neu gemischt. Ergibt sich aus Seed und Welle, steht also nicht im Spielstand.
 */
export function waveRegion(seed: number, wave: number): RegionDef {
  const n = REGION_POOL.length;
  const round = (r: number) => shuffledRegions(new Rng(hashInts(seed, r, 0x4e61)));
  const r = Math.floor((wave - 1) / n);
  const order = round(r);
  // Nie zweimal dieselbe hintereinander, auch nicht beim neuen Mischen (der Tausch ändert die letzte Region nicht).
  if (r > 0 && round(r - 1)[n - 1] === order[0]) [order[0], order[1]] = [order[1], order[0]];
  return order[(wave - 1) % n];
}

/** Fluss mit zwei Furten in der Mitte: im Flussland immer, sonst ab und zu. */
export function waveHasRiver(seed: number, wave: number): boolean {
  return waveRegion(seed, wave).id === 'flussland' || new Rng(hashInts(seed, wave, 0x51f7)).int(100) < WAVE_RIVER_PCT;
}
