import type { BannerId, ConditionId } from '../sim/effects';
// Spielstand eines Feldzugs: Gold, Trupps mit Ausrüstung, aktuelle Welle.
import { hashInts, randomSeed } from '../sim/rng';
import { archetypeCost, archetypeOf, type ArchetypeDef } from './archetypes';
import { DEFAULT_GROUP, DEFAULT_ORDERS, GRID, MAX_GROUPS, MAX_SQUADS, PLAYER_ROWS, type GroupOrders, type Orders, type SquadPlacement } from '../sim/types';
import {
  BASES, defaultLoadout, fitExtras, isValidLoadout, loadoutCost, migrateLoadout, otherFaction, removedRefund, unitDef,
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
  /** Kampagne: Leben je lebender Figur in Promille (fehlt: volle Stärke). */
  hp?: number[];
  /** Kampagne: überlebte Schlachten (Veteranenrang). */
  xp?: number;
  /** Kampagne: der eigene Anführer (darf nicht fallen, kann nicht entlassen werden). */
  leader?: boolean;
  /** Kampagne: getragenes Banner. */
  banner?: BannerId;
}

// ---------- Kampagne (Typen; Regeln in campaign.ts) ----------
export type CommanderId = 'ulrich' | 'mechthild' | 'anselm' | 'murgash' | 'vrakka' | 'dhurok';
export type LeaderId = CommanderId;
export type RivalId = CommanderId;
export type NodeType = 'schlacht' | 'schwer' | 'dorf' | 'lager' | 'schmiede' | 'boss';
export interface MapNode {
  t: NodeType;
  /** Verbindungen zu Orten der nächsten Stufe (Indizes). */
  links: number[];
  /** Stärkefaktor des Gegners in Prozent (nur Schlachten). */
  str?: number;
  /** Bedingung der Schlacht (Wetter, Tageszeit, Boden). */
  cond?: ConditionId;
}
export interface CampaignState {
  leader: LeaderId;
  rival: RivalId;
  /** Je Region: Stufen 0–5 und Stufe 6 = Boss. */
  map: MapNode[][][];
  region: number;
  /** Aktuelle Stufe (-1 = am Eingang der Region) und Ort. */
  stage: number;
  node: number;
  /** Gegangener Weg: [Region, Stufe, Ort]. */
  path: [number, number, number][];
  /** Gewählte Schlacht, die gerade geschlagen wird. */
  target?: [number, number];
  /** Anzahl geschlagener Schlachten im Lauf. */
  battleNo: number;
  /** Dorf besucht: nächstes Anwerben billiger. */
  discount?: boolean;
  /** In diesem Lauf verdienter Ruhm. */
  fame: number;
  /** Kampagne gewonnen. */
  won?: boolean;
  /** Banner im Besitz (getragen werden sie über Squad.banner, höchstens 3). */
  banners?: BannerId[];
  /** Nach der Bossschlacht: zwei Banner zur Wahl. */
  bannerChoice?: BannerId[];
  /** Preisnachlass des Anführers für einen Archetyp. */
  cheap?: { arch: string; pct: number };
}

export const CAMPAIGN_MAX_SQUADS = 12;
export const CAMPAIGN_DISCOUNT_PCT = 25;
export const CAMPAIGN_SELL_PCT = 50;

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
  /** Kampagne statt Wellen-Modus. */
  campaign?: CampaignState;
}

/** Höchstzahl der Trupps im Heer. */
export function maxSquads(run: RunState): number {
  return run.campaign ? CAMPAIGN_MAX_SQUADS : MAX_SQUADS;
}

/** Anwerbepreis eines Archetyps (Kampagne: Dorf-Rabatt). */
export function recruitPrice(run: RunState, a: ArchetypeDef): number {
  let c = archetypeCost(a);
  const ch = run.campaign?.cheap;
  if (ch && ch.arch === a.id) c = Math.floor((c * (100 - ch.pct)) / 100);
  return run.campaign?.discount ? Math.floor((c * (100 - CAMPAIGN_DISCOUNT_PCT)) / 100) : c;
}

/** Anteil lebender Kraft eines Trupps in Promille (Kampagne). */
export function strengthPermille(sq: Squad, size: number): number {
  if (!sq.hp) return 1000;
  return Math.floor(sq.hp.reduce((a, b) => a + b, 0) / Math.max(1, size));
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
  const cost = recruitPrice(run, a);
  if (run.gold < cost || run.squads.length >= maxSquads(run)) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null };
  if (cost !== loadoutCost(a.unit)) sq.paid = cost;
  if (a.orders) sq.orders = { ...a.orders };
  run.squads.push(sq);
  return sq;
}

/** Preis für „Nochmal“: in der Kampagne der Anwerbepreis des Archetyps. */
export function duplicatePrice(run: RunState, src: Squad): number {
  if (run.campaign) { const a = archetypeOf(src.unit); if (a) return recruitPrice(run, a); }
  return squadValue(src);
}

/** Trupp mit gleicher Ausrüstung und gleichen Befehlen nochmal anwerben. */
export function duplicate(run: RunState, src: Squad): Squad | null {
  const cost = duplicatePrice(run, src);
  if (run.gold < cost || run.squads.length >= maxSquads(run)) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...src.unit }, cx: null, cy: null };
  if (run.campaign) { if (cost !== loadoutCost(src.unit)) sq.paid = cost; }
  else if (src.paid !== undefined) sq.paid = src.paid;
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
  const gone = run.squads.filter((q) => !q.leader);
  const gold = gone.reduce((sum, q) => sum + dismissValue(q, run), 0);
  run.gold += gold;
  run.squads = run.squads.filter((q) => q.leader);
  for (const q of run.squads) delete q.guard;
  for (const q of run.squads) delete q.group;
  run.groups = {};
  return gold;
}

/** Erstattung beim Entlassen: Wellen-Modus voll, Kampagne die Hälfte der lebenden Kraft. */
export function dismissValue(sq: Squad, run?: RunState): number {
  if (sq.leader) return 0;
  if (run?.campaign) {
    const size = sq.hp ? Math.max(sq.hp.length, 1) : 1;
    const full = sq.hp ? Math.floor((squadValue(sq) * strengthPermille(sq, squadSizeOf(sq, size))) / 1000) : squadValue(sq);
    return Math.floor((full * CAMPAIGN_SELL_PCT) / 100);
  }
  return refund(squadValue(sq));
}

function squadSizeOf(sq: Squad, fallback: number): number {
  try { return unitDef(sq.unit).squadSize; } catch { return fallback; }
}

export function dismiss(run: RunState, sq: Squad) {
  if (sq.leader) return;
  run.gold += dismissValue(sq, run);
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
export type GameMode = 'wellen' | 'kampagne';
const MODE_KEY = 'blutfront.mode';
const RUN_KEYS: Record<GameMode, string> = { wellen: 'blutfront.run.v2', kampagne: 'blutfront.campaign.v1' };
let mode: GameMode = (() => { try { return localStorage.getItem(MODE_KEY) === 'kampagne' ? 'kampagne' : 'wellen'; } catch { return 'wellen'; } })();

/** Aktiver Modus: bestimmt, welcher Spielstand geladen und gespeichert wird. */
export function setMode(m: GameMode) {
  mode = m;
  try { localStorage.setItem(MODE_KEY, m); } catch { /* egal */ }
}
export function getMode(): GameMode { return mode; }
const runKey = () => RUN_KEYS[mode];
const PROFILE_KEY = 'blutfront.profile.v2';

export interface Profile {
  /** Höchste erreichte Welle je Fraktion. */
  best: Record<Faction, number>;
  campaigns: number;
  /** Ruhm aus der Kampagne je Fraktion. */
  fame?: Record<Faction, number>;
  /** Gewonnene Kampagnen je Fraktion. */
  wins?: Record<Faction, number>;
  /** In der Ruhmeshalle freigeschaltete Banner je Fraktion. */
  banners?: Record<Faction, BannerId[]>;
}

export function saveRun(run: RunState) {
  try { localStorage.setItem(runKey(), JSON.stringify(run)); } catch { /* Speicher voll oder gesperrt */ }
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(runKey());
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

/** Spielstand eines bestimmten Modus lesen, ohne den aktiven Modus zu wechseln. */
export function peekRun(m: GameMode): RunState | null {
  const prev = mode;
  mode = m;
  try { return loadRun(); } finally { mode = prev; }
}

export function clearRun() {
  try {
    localStorage.removeItem(runKey());
    if (mode === 'wellen') localStorage.removeItem('blutfront.run.v1');
  } catch { /* egal */ }
}

export function loadProfile(): Profile {
  const empty: Profile = { best: { menschen: 0, orks: 0 }, campaigns: 0 };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Profile>;
      return { ...p, best: { ...empty.best, ...(p.best ?? {}) }, campaigns: p.campaigns ?? 0 };
    }
  } catch { /* egal */ }
  return empty;
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* egal */ }
}
