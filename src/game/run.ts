import { hashInts, randomSeed } from '../sim/rng';
import { NO_MODS, PLAYER_ROWS, GRID, type SquadPlacement, type UnitMods } from '../sim/types';
import { FACTION_UNITS, UNITS, otherFaction, unitsOfRole, type Faction, type UnitKind } from '../sim/units';
import type { Reward } from './rewards';
import { applyRelics, type RelicId } from './relics';

export const TOTAL_WAVES = 10;
export const BOSS_WAVES = [5, 10];
export const MAX_DIFFICULTY = 5;

export interface Squad {
  id: number;
  kind: UnitKind;
  cx: number | null;
  cy: number | null;
}

export interface RunState {
  version: 1;
  faction: Faction;
  enemyFaction: Faction;
  difficulty: number;
  seed: number;
  wave: number; // nächste zu schlagende Welle, 1-basiert
  squads: Squad[];
  upgrades: Partial<Record<UnitKind, UnitMods>>;
  nextId: number;
  pendingRewards: Reward[] | null;
  battles: number;
  relics?: RelicId[];
  pendingEvent?: string | null;
  seenEvents?: string[];
  nextWaveBuff?: number; // Prozent, um den die nächste Welle stärker ist
}

export function isBoss(wave: number): boolean {
  return BOSS_WAVES.includes(wave);
}

export function newRun(faction: Faction, difficulty: number): RunState {
  const run: RunState = {
    version: 1,
    faction,
    enemyFaction: otherFaction(faction),
    difficulty,
    seed: randomSeed(),
    wave: 1,
    squads: [],
    upgrades: {},
    nextId: 1,
    pendingRewards: null,
    battles: 0,
  };
  const melee = unitsOfRole(faction, 'nahkampf');
  const ranged = unitsOfRole(faction, 'fernkampf');
  addSquad(run, melee, 6, 8);
  addSquad(run, melee, 7, 8);
  addSquad(run, ranged, 6, 10);
  addSquad(run, ranged, 7, 10);
  return run;
}

export function addSquad(run: RunState, kind: UnitKind, cx: number | null = null, cy: number | null = null): Squad {
  const sq: Squad = { id: run.nextId++, kind, cx, cy };
  run.squads.push(sq);
  return sq;
}

/** Nur die gekauften Verbesserungen, ohne Relikte. */
export function upgradeMods(run: RunState, kind: UnitKind): UnitMods {
  return { ...NO_MODS, ...(run.upgrades[kind] ?? {}) };
}

/** Verbesserungen plus Relikte: das, was in der Schlacht gilt. */
export function modsFor(run: RunState, kind: UnitKind): UnitMods {
  return applyRelics(run.relics ?? [], kind, upgradeMods(run, kind));
}

export function placements(run: RunState): SquadPlacement[] {
  return run.squads
    .filter((s) => s.cx !== null && s.cy !== null)
    .map((s) => ({ kind: s.kind, cx: s.cx!, cy: s.cy!, mods: modsFor(run, s.kind) }));
}

export function battleSeed(run: RunState): number {
  return hashInts(run.seed, run.wave, run.battles, 0xba77);
}

export function isPlayerCell(cx: number, cy: number): boolean {
  return cx >= 0 && cx < GRID && PLAYER_ROWS.includes(cy);
}

export function armyValue(run: RunState): number {
  return run.squads.reduce((sum, s) => sum + UNITS[s.kind].cost, 0);
}

export function factionKinds(run: RunState): UnitKind[] {
  return FACTION_UNITS[run.faction];
}

// ---------- Speichern ----------
const RUN_KEY = 'blutfront.run.v1';
const PROFILE_KEY = 'blutfront.profile.v1';

export interface Profile {
  unlocked: number; // höchste freigeschaltete Schwierigkeit
  victories: number;
  bestWave: number;
}

export function saveRun(run: RunState) {
  try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); } catch { /* Speicher voll oder gesperrt */ }
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.version !== 1) return null;
    // Entfernte Einheitenarten aus alten Spielständen streichen
    run.squads = run.squads.filter((q) => q.kind in UNITS);
    for (const k of Object.keys(run.upgrades)) if (!(k in UNITS)) delete run.upgrades[k as UnitKind];
    if (run.pendingRewards?.some((r) => r.type !== 'relic' && !(r.kind in UNITS))) run.pendingRewards = null;
    return run;
  } catch {
    return null;
  }
}

export function clearRun() {
  try { localStorage.removeItem(RUN_KEY); } catch { /* egal */ }
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return { unlocked: 1, victories: 0, bestWave: 0, ...JSON.parse(raw) };
  } catch { /* egal */ }
  return { unlocked: 1, victories: 0, bestWave: 0 };
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* egal */ }
}
