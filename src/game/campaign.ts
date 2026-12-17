// Kampagne: Weltkarte mit drei Regionen, Anführer und Rivale, bleibende Verluste, Veteranen.
// Konzept: docs/kampagne-konzept.md
import { hashInts, randomSeed, Rng } from '../sim/rng';
import { T_FOREST, T_HILL, T_RUINS, T_SWAMP, type TerrainId } from '../sim/terrain';
import { ENEMY_ROWS, GRID, type BattleResult, type SquadPlacement } from '../sim/types';
import { loadoutCost, unitDef, type Faction, type Loadout } from '../sim/units';
import { archetypeCost, archetypeOf, ARCHETYPES, type ArchetypeDef } from './archetypes';
import {
  loadProfile, placements, saveProfile, squadValue, strengthPermille,
  type CampaignState, type LeaderId, type MapNode, type NodeType, type RivalId, type RunState, type Squad,
} from './run';
import { generateWave, type Wave } from './waves';

// ---------- Zahlen (Startwerte, Balancing später) ----------
export const CAMPAIGN_START_GOLD = 600;
export const GOLD_BATTLE = 200;
export const GOLD_HARD = 400; // solange es keine Banner gibt: 250 + 150 statt Banner
export const GOLD_BOSS = 450;
export const HEAL_PCT = 60;
export const STAGES = 6;
export const BOSS_STAGE = STAGES;
const FAME = { schlacht: 1, schwer: 2, boss: 5, sieg: 10 };
/** Veteranenränge: Bonus auf Leben und Schaden. */
export const RANK_PCT = [0, 10, 20];
export const RANK_NAMES = ['Rekrut', 'Veteran', 'Elite'];
const RANK_XP = [0, 2, 5];

// ---------- Anführer und Rivalen ----------
export interface Bonus {
  /** Archetyp, für den der Bonus gilt. */
  arch: string;
  text: string;
  armorAdd?: number;
  dmgPct?: number;
  /** Preisnachlass in Prozent (nur Rivale, für sein Heer). */
  pricePct?: number;
}

export interface CommanderDef {
  id: string;
  name: string;
  /** Archetyp seines Trupps auf dem Feld. */
  arch: string;
  style: string;
  desc: string;
  bonuses: Bonus[];
  /** In dieser Etappe spielbar. */
  available: boolean;
}

export const LEADERS: Record<LeaderId, CommanderDef> = {
  anselm: {
    id: 'anselm', name: 'Bruder Anselm, Feldprediger', arch: 'schildwall', style: 'Fußvolk', available: true,
    desc: 'Ein Mönch in Kettenhemd, der Gebete und Befehle gleich laut brüllt.',
    bonuses: [
      { arch: 'schildwall', text: 'Schildwall +1 Rüstung', armorAdd: 1 },
      { arch: 'pikeniere', text: 'Pikeniere +20 % Schaden', dmgPct: 20 },
    ],
  },
  ulrich: {
    id: 'ulrich', name: 'Markgraf Ulrich Eisenhand', arch: 'ritter', style: 'Reiterei', available: false,
    desc: 'Alter Grenzgraf, der seine Ritter selbst in den Sturm führt.',
    bonuses: [
      { arch: 'ritter', text: 'Ritter +15 % Leben' },
      { arch: 'jaeger', text: 'Jäger +25 % Anlaufschaden' },
    ],
  },
  mechthild: {
    id: 'mechthild', name: 'Hauptfrau Mechthild vom Grauen Turm', arch: 'bogen', style: 'Schützen', available: false,
    desc: 'Befehligt die Turmschützen; trifft auf 200 Schritt ein Krähenauge.',
    bonuses: [
      { arch: 'bogen', text: 'Bogenschützen +1 Feld Reichweite' },
      { arch: 'armbrust', text: 'Armbrustschützen laden 15 % schneller' },
    ],
  },
};

export const RIVALS: Record<RivalId, CommanderDef> = {
  murgash: {
    id: 'murgash', name: 'Murgash der Schädelsammler', arch: 'schlaechter', style: 'Horde', available: true,
    desc: 'Trägt die Schädel besiegter Hauptleute am Gürtel. Kommt mit vielen, billigen Kriegern.',
    bonuses: [
      { arch: 'schlaechter', text: 'Schädelspalter +15 % Schaden', dmgPct: 15 },
      { arch: 'plaenkler', text: 'Steinwerfer kosten 20 % weniger', pricePct: 20 },
    ],
  },
  vrakka: {
    id: 'vrakka', name: 'Vrakka Wolfsmutter', arch: 'jaeger', style: 'Wolfsreiter', available: false,
    desc: 'Ihre Wolfsrudel umgehen jede Linie.',
    bonuses: [
      { arch: 'jaeger', text: 'Wolfshetzer +15 % Tempo' },
      { arch: 'reiterschuetzen', text: 'Wolfsschützen +1 Feld Reichweite' },
    ],
  },
  dhurok: {
    id: 'dhurok', name: 'Dhurok Steinrufer', arch: 'schildwall', style: 'Belagerung', available: false,
    desc: 'Lässt Felsen regnen, während seine Eisenhäute die Stellung halten.',
    bonuses: [
      { arch: 'belagerung', text: 'Felsschleuder +25 % Flächenradius' },
      { arch: 'schildwall', text: 'Eisenhaut +15 % Leben' },
    ],
  },
};

// ---------- Regionen ----------
export interface RegionDef {
  name: string;
  land: string;
  boss: string;
  terrain: TerrainId[];
}

export const REGIONS: RegionDef[] = [
  { name: 'Die Grenzmark', land: 'Dörfer und Wälder', boss: 'Der Überfall auf Wolfsbrück', terrain: [T_FOREST, T_FOREST, T_HILL, T_SWAMP] },
  { name: 'Das Schwarzmoor', land: 'Flussauen und Sümpfe', boss: 'Die Krähenfurt', terrain: [T_SWAMP, T_SWAMP, T_FOREST, T_RUINS] },
  { name: 'Die Aschberge', land: 'Orkland', boss: 'Die Feste des Rivalen', terrain: [T_HILL, T_HILL, T_RUINS, T_RUINS] },
];

export const NODE_INFO: Record<NodeType, { name: string; icon: string; desc: string }> = {
  schlacht: { name: 'Schlacht', icon: '⚔', desc: `Kampf gegen einen Kriegstrupp. Beute: ${GOLD_BATTLE} Gold.` },
  schwer: { name: 'Schwere Schlacht', icon: '☠', desc: `Starker Feind. Beute: ${GOLD_HARD} Gold.` },
  dorf: { name: 'Dorf', icon: '⌂', desc: 'Die Dörfler helfen: alle Archetypen beim nächsten Anwerben 25 % billiger.' },
  lager: { name: 'Feldlager', icon: '▲', desc: 'Rast: alle Verluste werden kostenlos aufgefüllt und geheilt.' },
  schmiede: { name: 'Schmiede', icon: '⚒', desc: 'Ein Trupp deiner Wahl steigt um einen Veteranenrang auf.' },
  boss: { name: 'Festung', icon: '♜', desc: `Der Rivale selbst stellt sich. Beute: ${GOLD_BOSS} Gold.` },
};

export const isBattle = (t: NodeType) => t === 'schlacht' || t === 'schwer' || t === 'boss';

// ---------- Karte ----------
/** Erzeugt die Wege einer Region: Stufe 1 immer Schlacht, Stufe 6 immer Rast, schwere Schlachten ab Stufe 3,
 *  nie zwei Ruhe-Orte hintereinander (damit hat jeder Weg mindestens drei Schlachten), Wege kreuzen sich nicht. */
export function generateRegion(seed: number, region: number): MapNode[][] {
  const rng = new Rng(hashInts(seed, region, 0xa11a5));
  const counts: number[] = [];
  for (let s = 0; s < STAGES; s++) counts.push(2 + rng.int(3));
  const stages: MapNode[][] = counts.map((c) => Array.from({ length: c }, () => ({ t: 'schlacht' as NodeType, links: [] })));
  // Verbindungen: Ort i führt zu einem zusammenhängenden Bereich der nächsten Stufe (kreuzungsfrei, jeder Ort erreichbar).
  for (let s = 0; s < STAGES - 1; s++) {
    const n = counts[s];
    const m = counts[s + 1];
    for (let i = 0; i < n; i++) {
      const lo = Math.floor((i * m) / n);
      const hi = Math.max(lo, Math.ceil(((i + 1) * m) / n) - 1);
      const links: number[] = [];
      for (let j = lo; j <= Math.min(hi, lo + 1); j++) links.push(j);
      stages[s][i].links = links;
    }
    // sicherstellen, dass jeder Ort der nächsten Stufe erreichbar ist
    for (let j = 0; j < m; j++) {
      if (stages[s].some((nd) => nd.links.includes(j))) continue;
      const i = Math.min(n - 1, Math.floor((j * n) / m));
      stages[s][i].links.push(j);
      stages[s][i].links.sort((a, b) => a - b);
    }
  }
  for (const nd of stages[STAGES - 1]) nd.links = [0];
  const rest = (t: NodeType) => t === 'dorf' || t === 'lager' || t === 'schmiede';
  for (let s = 0; s < STAGES; s++) {
    for (let i = 0; i < counts[s]; i++) {
      const nd = stages[s][i];
      if (s === 0 || s === STAGES - 2) { nd.t = 'schlacht'; }
      else if (s === STAGES - 1) { nd.t = rng.int(100) < 60 ? 'lager' : 'schmiede'; }
      else {
        const parentRest = stages[s - 1].some((p) => p.links.includes(i) && rest(p.t));
        const opts: [NodeType, number][] = [['schlacht', 50], ['dorf', 15], ['lager', 10], ['schmiede', 10]];
        if (s >= 2) opts.push(['schwer', 15]);
        const pool = parentRest ? opts.filter(([t]) => !rest(t)) : opts;
        nd.t = rng.weighted(pool.map((o) => o[0]), pool.map((o) => o[1]));
      }
      if (nd.t === 'schlacht') nd.str = 90 + rng.int(3) * 10;
      if (nd.t === 'schwer') nd.str = 130;
    }
  }
  const boss: MapNode = { t: 'boss', links: [], str: region === 2 ? 180 : 150 };
  return [...stages, [boss]];
}

export function newCampaign(leader: LeaderId, rival: RivalId): RunState {
  const seed = randomSeed();
  const c: CampaignState = {
    leader, rival, map: [0, 1, 2].map((r) => generateRegion(seed, r)),
    region: 0, stage: -1, node: 0, path: [], battleNo: 0, fame: 0,
  };
  const run: RunState = {
    version: 2, faction: 'menschen', enemyFaction: 'orks', seed, wave: 1, gold: CAMPAIGN_START_GOLD,
    squads: [], nextId: 1, battles: 0, archetypes: true, campaign: c,
  };
  const a = archetypeById(LEADERS[leader].arch)!;
  run.squads.push({ id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null, leader: true, xp: RANK_XP[2], ...(a.orders ? { orders: { ...a.orders } } : {}) });
  return run;
}

export function archetypeById(id: string): ArchetypeDef | undefined {
  return ARCHETYPES.find((a) => a.id === id);
}

/** Orte, die man jetzt wählen kann: [Stufe, Ort]. */
export function reachable(c: CampaignState): [number, number][] {
  if (c.won) return [];
  const reg = c.map[c.region];
  if (c.stage < 0) return reg[0].map((_, i) => [0, i] as [number, number]);
  if (c.stage >= BOSS_STAGE) return [];
  return reg[c.stage][c.node].links.map((j) => [c.stage + 1, j] as [number, number]);
}

export function nodeAt(c: CampaignState, stage: number, node: number): MapNode {
  return c.map[c.region][stage][node];
}

// ---------- Veteranen, Heilen ----------
export function rankOf(sq: Squad): number {
  if (sq.leader) return 2;
  const xp = sq.xp ?? 0;
  return xp >= RANK_XP[2] ? 2 : xp >= RANK_XP[1] ? 1 : 0;
}

export function squadSize(sq: Squad): number {
  return unitDef(sq.unit).squadSize;
}

/** Fehlender Anteil (Promille) an Figuren und Leben. */
export function missingPermille(sq: Squad): number {
  return 1000 - strengthPermille(sq, squadSize(sq));
}

/** Preis, um einen Trupp aufzufüllen und zu heilen. */
export function healCost(sq: Squad): number {
  const miss = missingPermille(sq);
  if (miss <= 0) return 0;
  return Math.max(1, Math.ceil((squadValueFull(sq) * HEAL_PCT * miss) / 100000));
}

/** Voller Preis eines Trupps (der Anführer zählt wie ein angeworbener Trupp). */
export function squadValueFull(sq: Squad): number {
  if (sq.leader) { const a = archetypeOf(sq.unit); return a ? archetypeCost(a) : loadoutCost(sq.unit); }
  return squadValue(sq);
}

export function heal(sq: Squad) {
  delete sq.hp;
}

export function healAll(run: RunState) {
  for (const q of run.squads) heal(q);
}

/** Lebende Figuren eines Trupps. */
export function aliveFigures(sq: Squad): number {
  return sq.hp ? sq.hp.length : squadSize(sq);
}

// ---------- Boni ----------
function leaderBonus(c: CampaignState, l: Loadout): { armorAdd: number; dmgPct: number } {
  const a = archetypeOf(l);
  let armorAdd = 0;
  let dmgPct = 0;
  if (a) for (const b of LEADERS[c.leader].bonuses) if (b.arch === a.id) { armorAdd += b.armorAdd ?? 0; dmgPct += b.dmgPct ?? 0; }
  return { armorAdd, dmgPct };
}

/** Aufstellung des Spielers mit Verwundungen, Veteranenrängen, Anführer und Boni. */
export function campaignPlacements(run: RunState): SquadPlacement[] {
  const c = run.campaign!;
  const byId = new Map(run.squads.map((q) => [q.id, q]));
  return placements(run).map((p) => {
    const sq = byId.get(p.id!)!;
    const b = leaderBonus(c, sq.unit);
    const rank = rankOf(sq);
    return {
      ...p,
      ...(sq.hp ? { hp: sq.hp } : {}),
      ...(RANK_PCT[rank] ? { vet: RANK_PCT[rank] } : {}),
      ...(b.armorAdd ? { armorAdd: b.armorAdd } : {}),
      ...(b.dmgPct ? { dmgPct: b.dmgPct } : {}),
      ...(sq.leader ? { leader: 'hold' as const } : {}),
    };
  });
}

/** Aufstellung für die nächste Schlacht, je Modus. */
export function battlePlacements(run: RunState): SquadPlacement[] {
  return run.campaign ? campaignPlacements(run) : placements(run);
}

// ---------- Gegner ----------
export const RIVAL_ID = 999;

/** Gegnergold einer Schlacht: (450 + 170 × Nummer der Schlacht) × Stärke. */
export function enemyGold(c: CampaignState, nd: MapNode): number {
  return Math.floor(((450 + 170 * (c.battleNo + 1)) * (nd.str ?? 100)) / 100);
}

export function campaignWave(run: RunState): Wave {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  const boss = nd.t === 'boss';
  const rival = RIVALS[c.rival];
  const fav = new Set(rival.bonuses.map((b) => b.arch));
  const disc = (l: Loadout) => {
    const a = archetypeOf(l);
    const base = a ? archetypeCost(a) : loadoutCost(l);
    const off = boss && a ? rival.bonuses.find((b) => b.arch === a.id)?.pricePct ?? 0 : 0;
    return Math.floor((base * (100 - off)) / 100);
  };
  let budget = enemyGold(c, nd);
  const rivalArch = archetypeById(rival.arch)!;
  if (boss) budget = Math.max(0, budget - 2 * archetypeCost(rivalArch));
  const pseudoWave = Math.min(12, 2 + c.battleNo);
  const w = generateWave(run.seed, pseudoWave, run.enemyFaction, run.scouted, true, {
    budget,
    maxSquads: boss ? (c.region === 2 ? 14 : 10) : 12,
    weight: (l) => (fav.has(archetypeOf(l)?.id ?? '') ? 300 : 100),
    price: disc,
    terrainKinds: REGIONS[c.region].terrain,
    noVet: true,
    salt: hashInts(c.region, stage, node, 0xc4a),
  });
  if (boss) {
    // Rivalen-Boni gelten nur in der Bossschlacht.
    for (const q of w.squads) {
      const a = archetypeOf(q.unit);
      const dmg = a ? rival.bonuses.find((b) => b.arch === a.id)?.dmgPct ?? 0 : 0;
      if (dmg) q.dmgPct = dmg;
    }
    addRival(w, c, rivalArch);
  }
  return w;
}

/** Rivale mit Elite-Leibwache hinten in der Mitte. */
function addRival(w: Wave, c: CampaignState, a: ArchetypeDef) {
  const rival = RIVALS[c.rival];
  const dmg = rival.bonuses.find((b) => b.arch === a.id)?.dmgPct ?? 0;
  const back = ENEMY_ROWS[0];
  const front = ENEMY_ROWS[1];
  const cx = Math.floor(GRID / 2);
  const free = (x: number, y: number) => !w.squads.some((q) => q.cx === x && q.cy === y);
  const move = (x: number, y: number) => {
    const q = w.squads.find((s) => s.cx === x && s.cy === y);
    if (!q) return;
    for (const cy of [...ENEMY_ROWS].reverse()) for (let k = 0; k < GRID; k++) {
      const nx = (cx + (k % 2 ? -1 : 1) * Math.ceil(k / 2) + GRID) % GRID;
      if (free(nx, cy) && !(nx === cx && (cy === back || cy === front))) { q.cx = nx; q.cy = cy; return; }
    }
  };
  move(cx, back);
  move(cx, front);
  const base = { unit: { ...a.unit }, vet: RANK_PCT[2], ...(dmg ? { dmgPct: dmg } : {}) };
  w.squads.push({ ...base, cx, cy: back, id: RIVAL_ID, leader: c.region === 2 ? 'hold' : 'flee', orders: { target: 'naechster', strict: false, move: 'halten', wait: 10 } });
  w.squads.push({ ...base, cx, cy: front, id: RIVAL_ID - 1, guard: RIVAL_ID });
  w.name = rival.name;
}

/** Gegner der anstehenden Schlacht, je Modus. */
export function battleWave(run: RunState, fallback: (run: RunState) => Wave): Wave {
  return run.campaign ? campaignWave(run) : fallback(run);
}

/** Kurzer Titel für die Leiste unten. */
export function campaignShort(run: RunState): string {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const t = nodeAt(c, stage, node).t;
  return t === 'boss' ? 'Festung' : t === 'schwer' ? 'Schwere Schl.' : 'Schlacht';
}

export function battleLabel(run: RunState): string {
  const c = run.campaign;
  if (!c) return `Welle ${run.wave}`;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  return nd.t === 'boss' ? REGIONS[c.region].boss : `${NODE_INFO[nd.t].name} · ${REGIONS[c.region].name}`;
}

// ---------- Ergebnis ----------
export interface CampaignOutcome {
  win: boolean;
  gold: number;
  fame: number;
  /** Trupps, die aufgestiegen sind. */
  promoted: string[];
  /** Vernichtete Trupps. */
  lostSquads: number;
  /** Rivale ist geflohen. */
  rivalFled: boolean;
  /** Region geschafft (nach dem Boss). */
  regionDone: boolean;
  /** Kampagne gewonnen. */
  campaignWon: boolean;
  leaderFell: boolean;
}

/** Wendet das Schlachtergebnis auf den Spielstand an. Der Lauf endet bei einer Niederlage. */
export function applyCampaignResult(run: RunState, r: BattleResult): CampaignOutcome {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  const out: CampaignOutcome = {
    win: r.winner === 0, gold: 0, fame: 0, promoted: [], lostSquads: 0, rivalFled: false,
    regionDone: false, campaignWon: false, leaderFell: r.leaderEnd?.side === 0,
  };
  // Verluste übernehmen
  const stats = new Map(r.squads.filter((q) => q.side === 0 && q.id !== undefined).map((q) => [q.id!, q]));
  const survivors: Squad[] = [];
  for (const sq of run.squads) {
    const st = stats.get(sq.id);
    if (!st) { survivors.push(sq); continue; }
    const left = (st.endHp ?? []).filter((v) => v > 0);
    if (left.length === 0 && !sq.leader) { out.lostSquads++; continue; }
    const full = sq.leader || (left.length === squadSize(sq) && left.every((v) => v >= 1000));
    // Der Anführer ist zu Beginn jeder Schlacht wieder voll geheilt.
    if (full) delete sq.hp; else sq.hp = left;
    if (out.win && !sq.leader) {
      const before = rankOf(sq);
      sq.xp = (sq.xp ?? 0) + 1;
      if (rankOf(sq) > before) out.promoted.push(`${archetypeOf(sq.unit)?.name.menschen ?? 'Trupp'}: ${RANK_NAMES[rankOf(sq)]}`);
    }
    survivors.push(sq);
  }
  run.squads = survivors;
  for (const q of run.squads) if (q.guard !== undefined && !run.squads.some((w) => w.id === q.guard)) delete q.guard;
  run.battles++;
  delete c.target;
  c.discount = false;
  if (!out.win) return out;

  c.battleNo++;
  c.stage = stage;
  c.node = node;
  c.path.push([c.region, stage, node]);
  run.scouted = run.squads.filter((q) => q.cx !== null).map((q) => q.unit);
  out.rivalFled = r.leaderEnd?.side === 1 && r.leaderEnd.how === 'fled';
  if (nd.t === 'boss') {
    out.gold = c.region < 2 ? GOLD_BOSS : 0;
    out.fame = FAME.boss;
    out.regionDone = true;
    if (c.region < 2) {
      c.region++;
      c.stage = -1;
      c.node = 0;
      healAll(run); // Rast zwischen den Kapiteln
    } else {
      c.won = true;
      out.campaignWon = true;
      out.fame += FAME.sieg;
    }
  } else {
    out.gold = nd.t === 'schwer' ? GOLD_HARD : GOLD_BATTLE;
    out.fame = nd.t === 'schwer' ? FAME.schwer : FAME.schlacht;
  }
  run.gold += out.gold;
  c.fame += out.fame;
  return out;
}

/** Ruhm des Laufs ins Profil übernehmen (bei Niederlage, Aufgeben oder Sieg). */
export function bankFame(run: RunState) {
  const c = run.campaign;
  if (!c) return;
  const p = loadProfile();
  const f: Faction = run.faction;
  p.fame = { menschen: 0, orks: 0, ...(p.fame ?? {}) };
  p.fame[f] += c.fame;
  if (c.won) { p.wins = { menschen: 0, orks: 0, ...(p.wins ?? {}) }; p.wins[f]++; }
  saveProfile(p);
}

// ---------- Ruhe-Orte ----------
/** Betritt einen Ort. Schlachten werden nur vorgemerkt (Feldlager und Schlacht folgen). Gibt den Text für die Anzeige zurück. */
export function enterNode(run: RunState, stage: number, node: number): string {
  const c = run.campaign!;
  const nd = nodeAt(c, stage, node);
  if (isBattle(nd.t)) { c.target = [stage, node]; return ''; }
  c.stage = stage;
  c.node = node;
  c.path.push([c.region, stage, node]);
  if (nd.t === 'dorf') { c.discount = true; return 'Die Dörfler bieten Unterkunft und Waffen: Beim nächsten Anwerben sind alle Archetypen 25 % billiger.'; }
  if (nd.t === 'lager') { healAll(run); return 'Rast im Feldlager: Alle Trupps sind aufgefüllt und geheilt.'; }
  return '';
}

/** Schmiede: ein Trupp steigt um einen Rang auf. */
export function promote(sq: Squad): boolean {
  const r = rankOf(sq);
  if (r >= 2 || sq.leader) return false;
  sq.xp = RANK_XP[r + 1];
  return true;
}

export function canPromote(run: RunState): boolean {
  return run.squads.some((q) => !q.leader && rankOf(q) < 2);
}
