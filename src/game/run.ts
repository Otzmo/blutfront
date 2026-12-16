// Spielstand eines Feldzugs: Gold, Trupps mit Ausrüstung, aktuelle Welle.
import { hashInts, randomSeed } from '../sim/rng';
import { archetypeCost, type ArchetypeDef } from './archetypes';
import { DEFAULT_GROUP, DEFAULT_ORDERS, GRID, MAX_GROUPS, PLAYER_ROWS, type GroupOrders, type Orders, type SquadPlacement } from '../sim/types';
import {
  BASES, defaultLoadout, fitExtras, isValidLoadout, loadoutCost, migrateLoadout, otherFaction, removedRefund,
  type BaseType, type Faction, type Loadout,
} from '../sim/units';

export const START_GOLD = 500;
export const GOLD_PER_WIN = 250;
/** Beim Umrüsten oder Entlassen gibt es diesen Anteil zurück (Prozent). */
export const REFUND_PCT = 100;

export interface Squad {
  id: number;
  unit: Loadout;
  cx: number | null;
  cy: number | null;
  /** Befehle; fehlt das Feld (alte Spielstände), gelten die Standardbefehle. */
  orders?: Orders;
  /** Verband 1–6 (fehlt: in keinem Verband). */
  group?: number;
  /** Leibwache: Kennung des Trupps, den dieser Trupp schützt. */
  guard?: number;
  /** Bezahlter Preis, wenn er vom Ausrüstungspreis abweicht (Archetypen mit Auf- oder Abschlag). */
  paid?: number;
}

/** Wert eines Trupps: was er gekostet hat. */
export function squadValue(sq: Squad): number {
  return sq.paid ?? loadoutCost(sq.unit);
}

export interface RunState {
  version: 2;
  faction: Faction;
  enemyFaction: Faction;
  seed: number;
  wave: number; // nächste zu schlagende Welle, 1-basiert
  gold: number;
  squads: Squad[];
  nextId: number;
  battles: number;
  /** Heer des Spielers in der letzten gewonnenen Schlacht: die Gegner-KI stellt sich darauf ein. */
  scouted?: Loadout[];
  /** Verhalten der Verbände (Schlüssel = Nummer). */
  groups?: Record<string, GroupOrders>;
  /** Archetypen-Modus: beide Seiten nur mit festen Trupps, kein freies Ausrüsten. */
  archetypes?: boolean;
}

export function newRun(faction: Faction, archetypes = false): RunState {
  return {
    ...(archetypes ? { archetypes: true } : {}),
    version: 2,
    faction,
    enemyFaction: otherFaction(faction),
    seed: randomSeed(),
    wave: 1,
    gold: START_GOLD,
    squads: [],
    nextId: 1,
    battles: 0,
  };
}

const refund = (v: number) => Math.floor((v * REFUND_PCT) / 100);

/** Neuen Trupp mit Grundausrüstung anwerben. Gibt null zurück, wenn das Gold fehlt. */
export function recruit(run: RunState, base: BaseType): Squad | null {
  const unit = defaultLoadout(base);
  const cost = loadoutCost(unit);
  if (run.gold < cost) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit, cx: null, cy: null };
  run.squads.push(sq);
  return sq;
}

/** Archetyp anwerben: feste Ausrüstung und Grundbefehle. */
export function recruitArchetype(run: RunState, a: ArchetypeDef): Squad | null {
  const cost = archetypeCost(a);
  if (run.gold < cost) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null };
  if (cost !== loadoutCost(a.unit)) sq.paid = cost;
  if (a.orders) sq.orders = { ...a.orders };
  run.squads.push(sq);
  return sq;
}

/** Trupp mit gleicher Ausrüstung und gleichen Befehlen nochmal anwerben. */
export function duplicate(run: RunState, src: Squad): Squad | null {
  const cost = squadValue(src);
  if (run.gold < cost) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...src.unit }, cx: null, cy: null };
  if (src.paid !== undefined) sq.paid = src.paid;
  if (src.orders) sq.orders = { ...src.orders };
  if (src.group) sq.group = src.group;
  run.squads.push(sq);
  return sq;
}

/** Neue Ausrüstung: Schild und Zweitwaffe fallen weg, wenn sie nicht mehr passen. */
export function nextLoadout(sq: Squad, change: Partial<Loadout>): Loadout {
  const l: Loadout = { ...sq.unit, ...change };
  // Schild und Zweitwaffe schließen sich aus: das zuletzt gewählte gilt.
  if (change.shield) delete l.offhand;
  if (change.offhand) delete l.shield;
  for (const k of ['ranged', 'offhand', 'shield'] as const) if (l[k] === undefined || l[k] === null || l[k] === false) delete l[k];
  return fitExtras(l);
}

/** Preis eines Umrüstens: neuer Preis minus Erstattung des alten. */
export function changeCost(sq: Squad, change: Partial<Loadout>): number {
  return loadoutCost(nextLoadout(sq, change)) - refund(loadoutCost(sq.unit));
}

export function changeLoadout(run: RunState, sq: Squad, change: Partial<Loadout>): boolean {
  const next = nextLoadout(sq, change);
  if (sameLoadout(next, sq.unit) || !isValidLoadout(next)) return false;
  const cost = changeCost(sq, change);
  if (run.gold < cost) return false;
  run.gold -= cost;
  sq.unit = next;
  return true;
}

/** Alle Trupps entlassen; gibt das erstattete Gold zurück. */
export function dismissAll(run: RunState): number {
  const gold = run.squads.reduce((sum, q) => sum + dismissValue(q), 0);
  run.gold += gold;
  run.squads = [];
  run.groups = {};
  return gold;
}

export function dismissValue(sq: Squad): number {
  return refund(squadValue(sq));
}

export function dismiss(run: RunState, sq: Squad) {
  run.gold += dismissValue(sq);
  run.squads = run.squads.filter((s) => s.id !== sq.id);
  for (const q of run.squads) if (q.guard === sq.id) delete q.guard;
  cleanGroups(run);
}

// ---------- Verbände und Leibwache ----------
export function groupMembers(run: RunState, g: number): Squad[] {
  return run.squads.filter((q) => q.group === g);
}

export function groupOrders(run: RunState, g: number): GroupOrders {
  return run.groups?.[g] ?? { ...DEFAULT_GROUP };
}

/** Leere Verbände entfernen. */
export function cleanGroups(run: RunState) {
  if (!run.groups) return;
  for (const k of Object.keys(run.groups)) if (!run.squads.some((q) => q.group === Number(k))) delete run.groups[k];
}

/** Bildet aus den Trupps einen neuen Verband (oder erweitert den gemeinsamen). Gibt die Nummer zurück oder null, wenn alle Nummern belegt sind. */
export function formGroup(run: RunState, squads: Squad[]): number | null {
  const used = new Set(run.squads.map((q) => q.group).filter((g) => g !== undefined));
  let g = 0;
  for (let k = 1; k <= MAX_GROUPS; k++) if (!used.has(k) || squads.every((q) => q.group === k)) { g = k; break; }
  if (!g) {
    // Alle Nummern belegt: frei werdende Nummer suchen, wenn alle Mitglieder eines Verbands in der Auswahl sind.
    for (let k = 1; k <= MAX_GROUPS; k++) if (groupMembers(run, k).every((q) => squads.includes(q))) { g = k; break; }
  }
  if (!g) return null;
  run.groups ??= {};
  if (!run.groups[g]) run.groups[g] = { ...DEFAULT_GROUP };
  for (const q of squads) q.group = g;
  cleanGroups(run);
  return g;
}

export function disbandGroup(run: RunState, g: number) {
  for (const q of run.squads) if (q.group === g) delete q.group;
  cleanGroups(run);
}

export function leaveGroup(run: RunState, sq: Squad) {
  delete sq.group;
  cleanGroups(run);
}

export function setGroupOrders(run: RunState, g: number, o: GroupOrders) {
  run.groups ??= {};
  run.groups[g] = { ...o };
}

export function setGuard(sq: Squad, ward: Squad | null) {
  if (!ward || ward.id === sq.id) delete sq.guard;
  else sq.guard = ward.id;
}

export function armyValue(run: RunState): number {
  return run.squads.reduce((sum, s) => sum + squadValue(s), 0);
}

export function placements(run: RunState): SquadPlacement[] {
  return run.squads
    .filter((s) => s.cx !== null && s.cy !== null)
    .map((s) => ({
      unit: s.unit, cx: s.cx!, cy: s.cy!, orders: s.orders, id: s.id,
      ...(s.group ? { group: s.group, groupOrders: groupOrders(run, s.group) } : {}),
      ...(s.guard !== undefined ? { guard: s.guard } : {}),
    }));
}

export function squadOrders(s: Squad): Orders {
  return s.orders ?? { ...DEFAULT_ORDERS };
}

/** Befehle setzen: nur für diesen Trupp, für alle mit gleicher Ausrüstung oder für alle des gleichen Grundtyps. */
export function setOrders(run: RunState, squad: Squad, orders: Orders, scope: 'one' | 'loadout' | 'base'): number {
  let count = 0;
  for (const s of run.squads) {
    if (s === squad || (scope === 'loadout' && sameLoadout(s.unit, squad.unit)) || (scope === 'base' && s.unit.base === squad.unit.base)) {
      s.orders = { ...orders };
      count++;
    }
  }
  return count;
}

export function sameLoadout(a: Loadout, b: Loadout): boolean {
  return a.base === b.base && a.weapon === b.weapon && a.ranged === b.ranged && a.armor === b.armor
    && !!a.shield === !!b.shield && a.offhand === b.offhand;
}

export function battleSeed(run: RunState): number {
  return hashInts(run.seed, run.wave, run.battles, 0xba77);
}

export function isPlayerCell(cx: number, cy: number): boolean {
  return cx >= 0 && cx < GRID && PLAYER_ROWS.includes(cy);
}

export function baseCost(base: BaseType): number {
  return loadoutCost(defaultLoadout(base));
}

export { BASES };

// ---------- Speichern ----------
const RUN_KEY = 'blutfront.run.v2';
const PROFILE_KEY = 'blutfront.profile.v2';

export interface Profile {
  /** Höchste erreichte Welle je Fraktion. */
  best: Record<Faction, number>;
  campaigns: number;
}

export function saveRun(run: RunState) {
  try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); } catch { /* Speicher voll oder gesperrt */ }
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.version !== 2) return null;
    for (const q of run.squads) {
      run.gold += removedRefund(q.unit);
      q.unit = migrateLoadout(q.unit);
    }
    if (run.scouted) run.scouted = run.scouted.map(migrateLoadout).filter((l) => isValidLoadout(l));
    run.squads = run.squads.filter((q) => isValidLoadout(q.unit));
    // Felder außerhalb der eigenen Reihen (z. B. nach geänderter Kartenaufteilung) neu aufstellen lassen
    const seen = new Set<string>();
    for (const q of run.squads) {
      const key = `${q.cx},${q.cy}`;
      if (q.cx === null || q.cy === null || !isPlayerCell(q.cx, q.cy) || seen.has(key)) { q.cx = null; q.cy = null; }
      else seen.add(key);
    }
    return run;
  } catch {
    return null;
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(RUN_KEY);
    localStorage.removeItem('blutfront.run.v1');
  } catch { /* egal */ }
}

export function loadProfile(): Profile {
  const empty: Profile = { best: { menschen: 0, orks: 0 }, campaigns: 0 };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Profile>;
      return { best: { ...empty.best, ...(p.best ?? {}) }, campaigns: p.campaigns ?? 0 };
    }
  } catch { /* egal */ }
  return empty;
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* egal */ }
}
