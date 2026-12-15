import type { UnitKind } from './units';

export const TICK_RATE = 20;
export const MAX_TICKS = 90 * TICK_RATE;
export const SCALE = 1000; // Milli-Felder pro Feld
export const FIELD = 28; // Felder pro Achse
export const CELL = 2; // Felder pro Rasterzelle
export const GRID = FIELD / CELL; // 14 Zellen pro Achse
export const PLAYER_ROWS = [8, 9, 10, 11, 12, 13]; // Zeile 8 = vorderste
export const ENEMY_ROWS = [0, 1, 2, 3, 4, 5]; // Zeile 5 = vorderste

export type Side = 0 | 1; // 0 = Spieler (unten), 1 = Gegner (oben)

export interface UnitMods {
  hpPct: number;
  dmgPct: number;
  armor: number;
  speedPct: number;
  extra: number; // zusätzliche Trupp-Mitglieder
  rangePct?: number; // Reichweite in Prozent (Fernkampf)
  chargePct?: number; // zusätzlicher Ansturm-Bonus in Prozentpunkten
}

export const NO_MODS: UnitMods = { hpPct: 100, dmgPct: 100, armor: 0, speedPct: 100, extra: 0, rangePct: 100, chargePct: 0 };

export interface SquadPlacement {
  kind: UnitKind;
  cx: number;
  cy: number;
  mods: UnitMods;
}

export interface BattleSetup {
  seed: number;
  sides: [SquadPlacement[], SquadPlacement[]];
}

export interface UnitMeta {
  kind: UnitKind;
  side: Side;
  maxHp: number;
  squad: number;
}

// Ereignistypen im Ereignisstrom
export const EV_MELEE = 0;
export const EV_BOLT = 1;
export const EV_SPEAR = 2;
export const EV_SHELL = 3;
export const EV_CLEAVE = 4;
export const EV_FIRE = 5;
export const EV_HEX = 7;
export const EV_STRIDE = 6; // Ints pro Ereignis: tick, attacker, type, tx, ty, arriveTick

export interface SquadStats {
  side: Side;
  kind: UnitKind;
  size: number;
  lost: number;
  dealt: number;
  taken: number;
  kills: number;
}

export interface BattleResult {
  winner: -1 | 0 | 1;
  timeout: boolean;
  ticks: number;
  units: UnitMeta[];
  frames: Int32Array; // (ticks + 1) * units.length * 3 : x, y, hp
  events: Int32Array;
  survivors: [number, number];
  squads: SquadStats[];
  checksum: number;
}
