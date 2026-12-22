import type { BannerId, ConditionId } from '../content/effects';
// Spielstand eines Feldzugs: Gold, Trupps (Archetypen), aktuelle Welle.
import { BAL, HERO_BONUSES, MAX_SAME_ARCH, RANK_XP } from '../content/campaign';
import { hashInts } from './rng';
import { archetypeCost, archetypeOf, type ArchetypeDef } from './archetypes';
import { DEFAULT_ORDERS, GRID, MOVE_ORDERS, PLAYER_ROWS, type Orders, type SquadPlacement } from './types';
import { loadoutCost, otherFaction, unitDef, type Faction, type Loadout } from './units';

/** Startgold im Wellen-Modus (Dezember 2026 wie in der Kampagne 600, vorher 500). */
export const START_GOLD = 600;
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
  /** Erfahrung für den Veteranenrang (Kampagne: überlebte Schlachten; beide Modi: gekaufte Ränge). */
  xp?: number;
  /** Spezialisierung (`SPECS`), gewählt ab dem Veteranenrang. */
  spec?: string;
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
export type NodeType = 'schlacht' | 'schwer' | 'relikt' | 'ereignis' | 'dorf' | 'lager' | 'schmiede' | 'boss';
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
  /** Schwierigkeitsstufe (`DIFFICULTIES`); fehlt in alten Spielständen = Knappe. */
  difficulty?: string;
  leader: HeroDef;
  rival: RivalDef;
  /** Wie viele Angaben über den Rivalen schon bekannt sind (Wetter, Banner, Boni). */
  rivalKnown?: number;
  /** Kennungen der drei Regionen dieser Kampagne (`REGION_POOL`); fehlt in alten Spielständen = feste Reihenfolge. */
  regions?: string[];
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
  /** Wert des eigenen Heeres beim Vormerken der Schlacht (Untergrenze fürs Gegnergold, bleibt im Feldlager fest). */
  targetWorth?: number;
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
  /** In der Schmiede angekommen, der Trupp ist noch nicht gewählt. */
  forge?: boolean;
}

/** Höchstzahl eigener Trupps, in Kampagne und Wellen-Modus (Wunsch des Nutzers). */
export const CAMPAIGN_MAX_SQUADS = 12;
export const CAMPAIGN_DISCOUNT_PCT = 25;
export const CAMPAIGN_SELL_PCT = 50;

/** Wert eines Trupps: was er gekostet hat. */
export function squadValue(sq: Squad): number {
  return sq.paid ?? loadoutCost(sq.unit);
}

/** Version des Spielstands (Format und Migrationen: `save.ts`). */
export const RUN_VERSION = 4;

export interface RunState {
  version: typeof RUN_VERSION;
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
  /** Relikte im Besitz (wirken auf alle passenden eigenen Trupps). */
  relics?: string[];
  /** Nach der Schlacht: Relikte zur Wahl. */
  relicChoice?: string[];
  /** Offenes Ereignis (Kennung aus `content/events.ts`), wartet auf die Wahl. */
  event?: string;
  /** Schon erlebte Ereignisse (keins doppelt, bis alle dran waren). */
  seenEvents?: string[];
  /** Änderung des Gegnergolds der nächsten Schlacht in % (aus Ereignissen). */
  nextEnemyPct?: number;
}

/** Höchstzahl der Trupps im Heer. */
export function maxSquads(run: RunState): number {
  if (!run.campaign) return CAMPAIGN_MAX_SQUADS;
  // Heldenbonus „Feldherr“: mehr Trupps
  const extra = run.campaign.leader.bonuses.reduce((n, id) => n + (HERO_BONUSES.find((b) => b.id === id)?.squadsAdd ?? 0), 0);
  return CAMPAIGN_MAX_SQUADS + extra;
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
    version: RUN_VERSION,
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
/**
 * Höchstens `MAX_SAME_ARCH` Trupps je Truppart, in Kampagne und Wellen-Modus; der Held zählt nicht mit (Wunsch des Nutzers Dezember 2026).
 * Alte Spielstände mit mehr Trupps behalten sie, werben aber keine weiteren an.
 */
export function archFull(run: RunState, unit: Loadout): boolean {
  const id = archetypeOf(unit)?.id;
  return !!id && run.squads.filter((q) => !q.leader && archetypeOf(q.unit)?.id === id).length >= MAX_SAME_ARCH;
}

export function recruitArchetype(run: RunState, a: ArchetypeDef): Squad | null {
  const cost = recruitPrice(run, a);
  if (run.gold < cost || run.squads.length >= maxSquads(run) || archFull(run, a.unit)) return null;
  run.gold -= cost;
  const sq: Squad = { id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null };
  if (cost !== loadoutCost(a.unit)) sq.paid = cost;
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
  if (run.gold < cost || run.squads.length >= maxSquads(run) || archFull(run, src.unit)) return null;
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
  // Veteranenränge zählen mit (Wunsch des Nutzers Dezember 2026): Rang-Gold geht beim Entlassen nicht verloren.
  const value = rankedValue(sq);
  if (run?.campaign) {
    const size = sq.hp ? Math.max(sq.hp.length, 1) : 1;
    const full = sq.hp ? Math.floor((value * strengthPermille(sq, squadSizeOf(sq, size))) / 1000) : value;
    return Math.floor((full * CAMPAIGN_SELL_PCT) / 100);
  }
  return refund(value);
}

/** Wert eines Trupps mit Veteranenrängen: Preis plus je Rang der Rangpreis (`BAL.promotePct`). Anführer ohne Rang-Aufschlag. */
export function rankedValue(sq: Squad): number {
  const v = squadValue(sq);
  return sq.leader ? v : v + rankOf(sq) * Math.floor((v * BAL.promotePct) / 100);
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

/** Veteranenrang eines Trupps: 0 = keiner, 1 = Veteran, 2 = Elite (der Anführer zählt als Elite). */
export function rankOf(sq: Squad): number {
  if (sq.leader) return 2;
  const xp = sq.xp ?? 0;
  return xp >= RANK_XP[2] ? 2 : xp >= RANK_XP[1] ? 1 : 0;
}

/** Wert des Heeres: Preis aller Trupps, je Veteranenrang + `BAL.promotePct` (gekaufte Ränge zählen mit). */
export function armyValue(run: RunState): number {
  return run.squads.reduce((sum, s) => sum + rankedValue(s), 0);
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

// ---------- Spielstand-Typen (Lesen und Schreiben: src/platform/save.ts, Format: save.ts) ----------
export type GameMode = 'wellen' | 'kampagne';

/** Zahlen über alle Schlachten (Ruhmeshalle, Erfolge). */
export interface ProfileStats {
  battles: number;
  won: number;
  lost: number;
  /** Feinde getötet, eigene Krieger gefallen, Schaden verteilt. */
  kills: number;
  fallen: number;
  dealt: number;
  /** Schaden je Truppart (Kennung). */
  byArch: Record<string, number>;
}

export interface Profile {
  version: 3;
  /** Höchste erreichte Welle je Fraktion. */
  best: Record<Faction, number>;
  campaigns: number;
  /** Ruhm aus der Kampagne je Fraktion. */
  fame?: Record<Faction, number>;
  /** Gewonnene Kampagnen je Fraktion. */
  wins?: Record<Faction, number>;
  /** Schwierigkeitsstufen, auf denen je Fraktion schon eine Kampagne gewonnen wurde. */
  wonDifficulty?: Record<Faction, string[]>;
  /** Zuletzt gewählte Schwierigkeitsstufe. */
  lastDifficulty?: string;
  /** In der Ruhmeshalle freigeschaltete Banner je Fraktion. */
  banners?: Record<Faction, BannerId[]>;
  /** In der Ruhmeshalle freigeschaltete Heldenboni je Fraktion. */
  heroBonuses?: Record<Faction, string[]>;
  /** In der Ruhmeshalle freigeschaltete Relikte je Fraktion. */
  relics?: Record<Faction, string[]>;
  /** In der Ruhmeshalle freigeschaltete Spezialisierungen je Fraktion. */
  specs?: Record<Faction, string[]>;
  /** Zuletzt gewählter Held je Fraktion. */
  lastHero?: Partial<Record<Faction, HeroDef>>;
  /** Statistik über alle Schlachten. */
  stats?: ProfileStats;
  /** Freigeschaltete Erfolge (Kennungen). */
  achievements?: string[];
}
