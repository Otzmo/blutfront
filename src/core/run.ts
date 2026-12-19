import type { BannerId, ConditionId } from '../content/effects';
// Spielstand eines Feldzugs: Gold, Trupps (Archetypen), aktuelle Welle.
import { hashInts } from './rng';
import { archetypeCost, archetypeOf, isArchetype, type ArchetypeDef } from './archetypes';
import { DEFAULT_ORDERS, GRID, MAX_SQUADS, MOVE_ORDERS, PLAYER_ROWS, type Orders, type SquadPlacement } from './types';
import {
  BASES,
  defaultLoadout,
  isValidLoadout,
  loadoutCost,
  migrateLoadout,
  otherFaction,
  removedRefund,
  unitDef,
  type BaseType,
  type Faction,
  type Loadout,
} from './units';

export const START_GOLD = 500;
export const GOLD_PER_WIN = 250;
/** Beim Entlassen gibt es diesen Anteil zurück (Prozent). */
export const REFUND_PCT = 100;

export interface Squad {
  id: number;
  unit: Loadout;
  cx: number | null;
  cy: number | null;
  /** Befehle; fehlt das Feld (alte Spielstände), gelten die Standardbefehle. */
  orders?: Orders;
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
/** Eigener Held: im Feldlager selbst zusammengestellt. */
export interface HeroDef {
  name: string;
  /** Archetyp seines Trupps (nur Nahkämpfer zu Fuß). */
  arch: string;
  /** Ids der Heldenboni (gelten für alle eigenen Trupps). */
  bonuses: string[];
}
/** Rivale: zufällig erzeugt, zeigt sich im Lauf nach und nach. */
export interface RivalDef extends HeroDef {
  /** Banner, das er in seinen Festungen trägt. */
  banner: BannerId;
  /** Bedingung seiner Festungen. */
  weather: ConditionId;
  /** Kriegsordnung: nach ihr stellt er alle seine Heere zusammen (`DOCTRINES` in campaign.ts). */
  doctrine?: string;
}
export type NodeType = 'schlacht' | 'schwer' | 'dorf' | 'lager' | 'schmiede' | 'boss';
export interface MapNode {
  t: NodeType;
  /** Verbindungen zu Orten der nächsten Stufe (Indizes). */
  links: number[];
  /** Stärkefaktor des Gegners in Prozent (nur Schlachten). */
  str?: number;
  /** Bedingung der Schlacht (Wetter, Tageszeit, Boden). */
  cond?: ConditionId;
  /** Auftrag des Feindheers (`TASKS` in campaign.ts), nur normale und schwere Schlachten. */
  task?: string;
}
export interface CampaignState {
  leader: HeroDef;
  rival: RivalDef;
  /** Wie viele Angaben über den Rivalen schon bekannt sind (Wetter, Banner, Boni). */
  rivalKnown?: number;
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
  /** Preisnachlass des Helden ('*' = alle Trupparten). */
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
  if (ch && (ch.arch === '*' || ch.arch === a.id)) c = Math.floor((c * (100 - ch.pct)) / 100);
  return run.campaign?.discount ? Math.floor((c * (100 - CAMPAIGN_DISCOUNT_PCT)) / 100) : c;
}

/** Anteil lebender Kraft eines Trupps in Promille (Kampagne). */
export function strengthPermille(sq: Squad, size: number): number {
  if (!sq.hp) return 1000;
  return Math.floor(sq.hp.reduce((a, b) => a + b, 0) / Math.max(1, size));
}

/** Neuer Lauf im Wellen-Modus. `seed` bestimmt alle Zufälle des Laufs. */
export function newRun(faction: Faction, seed: number): RunState {
  return {
    version: 2,
    faction,
    enemyFaction: otherFaction(faction),
    seed,
    wave: 1,
    gold: START_GOLD,
    squads: [],
    nextId: 1,
    battles: 0,
  };
}

const refund = (v: number) => Math.floor((v * REFUND_PCT) / 100);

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
  if (run.campaign) {
    const a = archetypeOf(src.unit);
    if (a) return recruitPrice(run, a);
  }
  return squadValue(src);
}

/** Trupp derselben Art mit gleichen Befehlen nochmal anwerben. */
export function duplicate(run: RunState, src: Squad): Squad | null {
  const cost = duplicatePrice(run, src);
  if (run.gold < cost || run.squads.length >= maxSquads(run)) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...src.unit }, cx: null, cy: null };
  if (run.campaign) {
    if (cost !== loadoutCost(src.unit)) sq.paid = cost;
  } else if (src.paid !== undefined) sq.paid = src.paid;
  if (src.orders) sq.orders = { ...src.orders };
  run.squads.push(sq);
  return sq;
}

/** Alle Trupps entlassen; gibt das erstattete Gold zurück. */
export function dismissAll(run: RunState): number {
  const gone = run.squads.filter((q) => !q.leader);
  const gold = gone.reduce((sum, q) => sum + dismissValue(q, run), 0);
  run.gold += gold;
  run.squads = run.squads.filter((q) => q.leader);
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
  try {
    return unitDef(sq.unit).squadSize;
  } catch {
    return fallback;
  }
}

export function dismiss(run: RunState, sq: Squad) {
  if (sq.leader) return;
  run.gold += dismissValue(sq, run);
  run.squads = run.squads.filter((s) => s.id !== sq.id);
}

export function armyValue(run: RunState): number {
  return run.squads.reduce((sum, s) => sum + squadValue(s), 0);
}

export function placements(run: RunState): SquadPlacement[] {
  return run.squads
    .filter((s) => s.cx !== null && s.cy !== null)
    .map((s) => ({
      unit: s.unit,
      cx: s.cx!,
      cy: s.cy!,
      orders: squadOrders(s),
      id: s.id,
    }));
}

/** Befehle eines Trupps; Befehle aus älteren Fassungen (Ziele, Halten mit Verfolgen, Hinterhalt) werden umgedeutet. */
export function squadOrders(s: Squad): Orders {
  const o = s.orders;
  if (!o) return { ...DEFAULT_ORDERS };
  const m: string = o.move;
  const move: Orders['move'] =
    m === 'stellung' ? 'halten' : m === 'hinterhalt' ? 'warten' : MOVE_ORDERS.includes(o.move) ? o.move : 'vorruecken';
  const out: Orders = { move, wait: o.wait === 5 || o.wait === 15 ? o.wait : 10 };
  if (o.path?.length) out.path = [...o.path];
  if (o.pathHold) out.pathHold = true;
  return out;
}

/** Befehle setzen: nur für diesen Trupp, für alle derselben Truppart oder für alle des gleichen Grundtyps. */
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
  return (
    a.base === b.base &&
    a.weapon === b.weapon &&
    a.ranged === b.ranged &&
    a.armor === b.armor &&
    !!a.shield === !!b.shield &&
    a.offhand === b.offhand
  );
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
let mode: GameMode = (() => {
  try {
    return localStorage.getItem(MODE_KEY) === 'kampagne' ? 'kampagne' : 'wellen';
  } catch {
    return 'wellen';
  }
})();

/** Aktiver Modus: bestimmt, welcher Spielstand geladen und gespeichert wird. */
export function setMode(m: GameMode) {
  mode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* egal */
  }
}
export function getMode(): GameMode {
  return mode;
}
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
  /** In der Ruhmeshalle freigeschaltete Heldenboni je Fraktion. */
  heroBonuses?: Record<Faction, string[]>;
  /** Zuletzt gewählter Held je Fraktion. */
  lastHero?: Partial<Record<Faction, HeroDef>>;
}

export function saveRun(run: RunState) {
  try {
    localStorage.setItem(runKey(), JSON.stringify(run));
  } catch {
    /* Speicher voll oder gesperrt */
  }
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(runKey());
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.version !== 2) return null;
    if (run.campaign && typeof run.campaign.leader !== 'object') return null; // alte Kampagne mit festen Befehlshabern
    for (const q of run.squads) {
      run.gold += removedRefund(q.unit);
      q.unit = migrateLoadout(q.unit);
    }
    if (run.scouted) run.scouted = run.scouted.map(migrateLoadout).filter((l) => isValidLoadout(l));
    // Es gibt nur noch Archetypen: Trupps mit eigener Ausrüstung fallen aus alten Spielständen heraus.
    run.squads = run.squads.filter((q) => isValidLoadout(q.unit) && isArchetype(q.unit));
    delete (run as RunState & { archetypes?: boolean }).archetypes;
    // Felder außerhalb der eigenen Reihen (z. B. nach geänderter Kartenaufteilung) neu aufstellen lassen
    const seen = new Set<string>();
    for (const q of run.squads) {
      const key = `${q.cx},${q.cy}`;
      if (q.cx === null || q.cy === null || !isPlayerCell(q.cx, q.cy) || seen.has(key)) {
        q.cx = null;
        q.cy = null;
      } else seen.add(key);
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
  try {
    return loadRun();
  } finally {
    mode = prev;
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(runKey());
    if (mode === 'wellen') localStorage.removeItem('blutfront.run.v1');
  } catch {
    /* egal */
  }
}

export function loadProfile(): Profile {
  const empty: Profile = { best: { menschen: 0, orks: 0 }, campaigns: 0 };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Profile>;
      return { ...p, best: { ...empty.best, ...(p.best ?? {}) }, campaigns: p.campaigns ?? 0 };
    }
  } catch {
    /* egal */
  }
  return empty;
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* egal */
  }
}
