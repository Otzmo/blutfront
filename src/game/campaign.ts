// Kampagne: Weltkarte mit drei Regionen, Anführer und Rivale, bleibende Verluste, Veteranen.
// Konzept: docs/kampagne-konzept.md
import { hashInts, randomSeed, Rng } from '../sim/rng';
import { BANNER_IDS, BANNERS, CONDITION_IDS, type BannerId, type ConditionId } from '../sim/effects';
import { addPalisade, addRiver, T_FOREST, T_HILL, T_RUINS, T_SWAMP, type TerrainId } from '../sim/terrain';
import { DEFAULT_ORDERS, ENEMY_ROWS, GRID, type BattleResult, type SquadPlacement } from '../sim/types';
import { loadoutCost, otherFaction, unitDef, type Faction, type Loadout } from '../sim/units';
import { archetypeCost, archetypeOf, ARCHETYPES, type ArchetypeDef } from './archetypes';
import {
  loadProfile, placements, saveProfile, squadValue, strengthPermille,
  type CampaignState, type CommanderId, type MapNode, type NodeType, type RunState, type Squad,
} from './run';
import { generateWave, type Wave } from './waves';

// ---------- Zahlen ----------
/** Alle Stellschrauben der Kampagne an einer Stelle (Balancing). */
export const BAL = {
  startGold: 600,
  goldBattle: 250,
  goldHard: 400,
  goldHardBanner: 250,
  goldBoss: 450,
  healPct: 40,
  enemyBase: 350,
  enemyPer: 80,
  hardStr: 130,
  bossStr: [130, 140, 145],
  /** Zusätzliches Leben des Anführer-Trupps in Prozent (seine Garde). */
  leaderHp: 40,
  /** Höchstzahl gegnerischer Trupps (normal, Boss Region 1/2, Boss Region 3). */
  enemyMax: 12,
  bossMax: [10, 10, 12],
};
export const CAMPAIGN_START_GOLD = BAL.startGold;
export const GOLD_BATTLE = BAL.goldBattle;
export const GOLD_HARD = BAL.goldHard; // ohne freie Banner
export const GOLD_HARD_BANNER = BAL.goldHardBanner;
/** Wert eines Banners; Verkauf bringt die Hälfte. */
export const BANNER_VALUE = 200;
export const MAX_CARRIED = 3;
export const GOLD_BOSS = BAL.goldBoss;
export const HEAL_PCT = BAL.healPct;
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
  hpPct?: number;
  speedPct?: number;
  chargePct?: number;
  splashPct?: number;
  cdPct?: number;
  rangeAdd?: number;
  /** Preisnachlass in Prozent. */
  pricePct?: number;
}

export interface CommanderDef {
  id: CommanderId;
  faction: Faction;
  name: string;
  /** Archetyp seines Trupps auf dem Feld. */
  arch: string;
  style: string;
  desc: string;
  bonuses: Bonus[];
  /** Bedingung in seiner Bossschlacht. */
  weather: ConditionId;
  /** Banner, das er in der Bossschlacht trägt. */
  banner: BannerId;
}

export const COMMANDERS: Record<CommanderId, CommanderDef> = {
  anselm: {
    id: 'anselm', faction: 'menschen', name: 'Bruder Anselm, Feldprediger', arch: 'schildwall', style: 'Fußvolk',
    desc: 'Ein Mönch in Kettenhemd, der Gebete und Befehle gleich laut brüllt.', weather: 'schlamm', banner: 'eiserne_linie',
    bonuses: [
      { arch: 'schildwall', text: 'Schildwall +1 Rüstung', armorAdd: 1 },
      { arch: 'pikeniere', text: 'Pikeniere +20 % Schaden', dmgPct: 20 },
    ],
  },
  ulrich: {
    id: 'ulrich', faction: 'menschen', name: 'Markgraf Ulrich Eisenhand', arch: 'ritter', style: 'Reiterei',
    desc: 'Alter Grenzgraf, der seine Ritter selbst in den Sturm führt.', weather: 'frost', banner: 'ansturmstandarte',
    bonuses: [
      { arch: 'ritter', text: 'Ritter +15 % Leben', hpPct: 15 },
      { arch: 'jaeger', text: 'Jäger +25 % Ansturmschaden', chargePct: 25 },
    ],
  },
  mechthild: {
    id: 'mechthild', faction: 'menschen', name: 'Hauptfrau Mechthild vom Grauen Turm', arch: 'bogen', style: 'Schützen',
    desc: 'Befehligt die Turmschützen; trifft auf 200 Schritt ein Krähenauge.', weather: 'glutsommer', banner: 'falkenauge',
    bonuses: [
      { arch: 'bogen', text: 'Bogenschützen +1 Feld Reichweite', rangeAdd: 1000 },
      { arch: 'armbrust', text: 'Armbrustschützen laden 15 % schneller', cdPct: 15 },
    ],
  },
  murgash: {
    id: 'murgash', faction: 'orks', name: 'Murgash der Schädelsammler', arch: 'schlaechter', style: 'Horde',
    desc: 'Trägt die Schädel besiegter Hauptleute am Gürtel. Kommt mit vielen, billigen Kriegern.', weather: 'nebel', banner: 'blutbanner',
    bonuses: [
      { arch: 'schlaechter', text: 'Schädelspalter +15 % Schaden', dmgPct: 15 },
      { arch: 'plaenkler', text: 'Steinwerfer kosten 15 % weniger', pricePct: 15 },
    ],
  },
  vrakka: {
    id: 'vrakka', faction: 'orks', name: 'Vrakka Wolfsmutter', arch: 'jaeger', style: 'Wolfsreiter',
    desc: 'Ihre Wolfsrudel umgehen jede Linie.', weather: 'frost', banner: 'sturmbanner',
    bonuses: [
      { arch: 'jaeger', text: 'Wolfshetzer +15 % Tempo und +15 % Leben', speedPct: 15, hpPct: 15 },
      { arch: 'reiterschuetzen', text: 'Wolfsschützen +1 Feld Reichweite', rangeAdd: 1000 },
    ],
  },
  dhurok: {
    id: 'dhurok', faction: 'orks', name: 'Dhurok Steinrufer', arch: 'schildwall', style: 'Belagerung',
    desc: 'Lässt Felsen regnen, während seine Eisenhäute die Stellung halten.', weather: 'glutsommer', banner: 'wolkenschild',
    bonuses: [
      { arch: 'belagerung', text: 'Felsschleuder +25 % Flächenradius', splashPct: 25 },
      { arch: 'schildwall', text: 'Eisenhaut +25 % Leben', hpPct: 25 },
    ],
  },
};
/** Anführer und Rivalen sind dieselben Figuren: wer nicht spielt, ist Rivale. */
export const LEADERS = COMMANDERS;
export const RIVALS = COMMANDERS;
export function commandersOf(f: Faction): CommanderDef[] {
  return Object.values(COMMANDERS).filter((c) => c.faction === f);
}

// ---------- Regionen ----------
export type BossRule = 'verstaerkung' | 'fluss' | 'palisade';
export interface RegionDef {
  name: string;
  land: string;
  boss: string;
  terrain: TerrainId[];
  /** Mögliche Bedingungen dieser Gegend. */
  conds: ConditionId[];
}

const GRENZMARK: Omit<RegionDef, 'boss'> = { name: 'Die Grenzmark', land: 'Dörfer und Wälder', terrain: [T_FOREST, T_FOREST, T_HILL, T_SWAMP], conds: ['regen', 'nebel', 'nacht', 'frost', 'glatteis'] };
const SCHWARZMOOR: Omit<RegionDef, 'boss'> = { name: 'Das Schwarzmoor', land: 'Flussauen und Sümpfe', terrain: [T_SWAMP, T_SWAMP, T_FOREST, T_RUINS], conds: ['regen', 'nebel', 'schlamm', 'nacht'] };
const ASCHBERGE: Omit<RegionDef, 'boss'> = { name: 'Die Aschberge', land: 'Orkland', terrain: [T_HILL, T_HILL, T_RUINS, T_RUINS], conds: ['glutsommer', 'nacht', 'nebel', 'frost', 'glatteis'] };

/** Kapitel je Fraktion: die Menschen ziehen ins Orkland, die Orks in die Grenzmark. */
export const REGIONS_BY: Record<Faction, RegionDef[]> = {
  menschen: [
    { ...GRENZMARK, boss: 'Der Überfall auf Wolfsbrück' },
    { ...SCHWARZMOOR, boss: 'Die Krähenfurt' },
    { ...ASCHBERGE, boss: 'Die Feste des Rivalen' },
  ],
  orks: [
    { ...ASCHBERGE, land: 'Heimat der Clans', boss: 'Der Überfall am Aschpass' },
    { ...SCHWARZMOOR, boss: 'Die Krähenfurt' },
    { ...GRENZMARK, land: 'Menschenland', boss: 'Die Burg des Rivalen' },
  ],
};
/** Für ältere Aufrufe: Kapitel der Menschen. */
export const REGIONS = REGIONS_BY.menschen;
export function regionsOf(run: RunState): RegionDef[] {
  return REGIONS_BY[run.faction];
}
export const BOSS_RULES: BossRule[] = ['verstaerkung', 'fluss', 'palisade'];
export const BOSS_RULE_TEXT: Record<BossRule, string> = {
  verstaerkung: 'Nach 20 Sekunden trifft Verstärkung am Rand ein.',
  fluss: 'Ein Fluss teilt das Feld, nur zwei Furten führen hinüber.',
  palisade: 'Eine Palisade mit zwei Lücken schützt den Feind; Steinschleudern zerschlagen sie.',
};
/** Anteil an Schlachten mit Bedingung je Kapitel (schwere Schlachten und Bosse immer). */
const COND_PCT = [30, 60, 70];
/** Verstärkung: Anteil des Gegnergolds und Ankunft in Ticks. */
export const REINF_PCT = 30;
export const REINF_TICK = 20 * 20;

export const NODE_INFO: Record<NodeType, { name: string; icon: string; desc: string }> = {
  schlacht: { name: 'Schlacht', icon: '⚔', desc: `Kampf gegen einen Kriegstrupp. Beute: ${GOLD_BATTLE} Gold.` },
  schwer: { name: 'Schwere Schlacht', icon: '☠', desc: `Starker Feind mit Banner. Beute: ${GOLD_HARD_BANNER} Gold und ein Banner (ohne freie Banner ${GOLD_HARD} Gold).` },
  dorf: { name: 'Dorf', icon: '⌂', desc: 'Die Dörfler helfen: alle Archetypen beim nächsten Anwerben 25 % billiger.' },
  lager: { name: 'Feldlager', icon: '▲', desc: 'Rast: alle Verluste werden kostenlos aufgefüllt und geheilt.' },
  schmiede: { name: 'Schmiede', icon: '⚒', desc: 'Ein Trupp deiner Wahl steigt um einen Veteranenrang auf.' },
  boss: { name: 'Festung', icon: '♜', desc: `Der Rivale selbst stellt sich. Beute: ${GOLD_BOSS} Gold und ein Banner aus zweien zur Wahl.` },
};

export const isBattle = (t: NodeType) => t === 'schlacht' || t === 'schwer' || t === 'boss';

// ---------- Karte ----------
/** Erzeugt die Wege einer Region: Stufe 1 immer Schlacht, Stufe 6 immer Rast, schwere Schlachten ab Stufe 3,
 *  nie zwei Ruhe-Orte hintereinander (damit hat jeder Weg mindestens drei Schlachten), Wege kreuzen sich nicht. */
export function generateRegion(seed: number, region: number, faction: Faction = 'menschen'): MapNode[][] {
  const conds = REGIONS_BY[faction][region].conds;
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
      if (nd.t === 'schwer') nd.str = BAL.hardStr;
      if (nd.t === 'schwer' || (nd.t === 'schlacht' && rng.int(100) < COND_PCT[region])) nd.cond = conds[rng.int(conds.length)];
    }
  }
  const boss: MapNode = { t: 'boss', links: [], str: BAL.bossStr[region] };
  return [...stages, [boss]];
}

export function newCampaign(leader: CommanderId, rival: CommanderId, seed = randomSeed()): RunState {
  const faction = COMMANDERS[leader].faction;
  const map = [0, 1, 2].map((r) => generateRegion(seed, r, faction));
  for (const reg of map) reg[BOSS_STAGE][0].cond = COMMANDERS[rival].weather;
  const c: CampaignState = {
    leader, rival, map, region: 0, stage: -1, node: 0, path: [], battleNo: 0, fame: 0, banners: [],
  };
  const cheap = COMMANDERS[leader].bonuses.find((b) => b.pricePct);
  if (cheap) c.cheap = { arch: cheap.arch, pct: cheap.pricePct! };
  const run: RunState = {
    version: 2, faction, enemyFaction: otherFaction(faction), seed, wave: 1, gold: BAL.startGold,
    squads: [], nextId: 1, battles: 0, archetypes: true, campaign: c,
  };
  const a = archetypeById(LEADERS[leader].arch)!;
  // Der Anführer hält zu Beginn Stellung hinter seinem Heer (Befehl lässt sich im Feldlager ändern).
  const orders = { ...(a.orders ?? DEFAULT_ORDERS), move: 'stellung' as const };
  run.squads.push({ id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null, leader: true, xp: RANK_XP[2], orders });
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
  return Math.max(1, Math.ceil((squadValueFull(sq) * BAL.healPct * miss) / 100000));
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
type StatBonus = Pick<SquadPlacement, 'armorAdd' | 'dmgPct' | 'hpPct' | 'speedPct' | 'chargePct' | 'splashPct' | 'cdPct' | 'rangeAdd'>;
const STAT_KEYS = ['armorAdd', 'dmgPct', 'hpPct', 'speedPct', 'chargePct', 'splashPct', 'cdPct', 'rangeAdd'] as const;
/** Werte-Boni eines Befehlshabers für einen Trupp (ohne Preisnachlass). */
export function commanderBonus(id: CommanderId, l: Loadout): StatBonus {
  const a = archetypeOf(l);
  const out: StatBonus = {};
  if (!a) return out;
  for (const b of COMMANDERS[id].bonuses) {
    if (b.arch !== a.id) continue;
    for (const k of STAT_KEYS) if (b[k]) out[k] = (out[k] ?? 0) + b[k]!;
  }
  return out;
}

/** Aufstellung des Spielers mit Verwundungen, Veteranenrängen, Anführer und Boni. */
export function campaignPlacements(run: RunState): SquadPlacement[] {
  const c = run.campaign!;
  const byId = new Map(run.squads.map((q) => [q.id, q]));
  return placements(run).map((p) => {
    const sq = byId.get(p.id!)!;
    const rank = rankOf(sq);
    return {
      ...p,
      ...(sq.hp ? { hp: sq.hp } : {}),
      ...(RANK_PCT[rank] ? { vet: RANK_PCT[rank] } : {}),
      ...commanderBonus(c.leader, sq.unit),
      ...(sq.leader ? { leader: 'hold' as const, hpPct: (commanderBonus(c.leader, sq.unit).hpPct ?? 0) + BAL.leaderHp } : {}),
      ...(sq.banner ? { banner: sq.banner } : {}),
    };
  });
}

/** Aufstellung für die nächste Schlacht, je Modus. */
export function battlePlacements(run: RunState): SquadPlacement[] {
  return run.campaign ? campaignPlacements(run) : placements(run);
}

// ---------- Gegner ----------
export const RIVAL_ID = 999;

/** Gegnergold einer Schlacht: (Grundwert + Zuwachs × Nummer der Schlacht) × Stärke. */
export function enemyGold(c: CampaignState, nd: MapNode): number {
  const f = nd.t === 'boss' ? BAL.bossStr[c.region] : nd.t === 'schwer' ? BAL.hardStr : nd.str ?? 100;
  return Math.floor(((BAL.enemyBase + BAL.enemyPer * (c.battleNo + 1)) * f) / 100);
}

export function campaignWave(run: RunState): Wave {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  const boss = nd.t === 'boss';
  const rival = COMMANDERS[c.rival];
  const fav = new Set(rival.bonuses.map((b) => b.arch));
  const disc = (l: Loadout) => {
    const a = archetypeOf(l);
    const base = a ? archetypeCost(a) : loadoutCost(l);
    const off = boss && a ? rival.bonuses.find((b) => b.arch === a.id)?.pricePct ?? 0 : 0;
    return Math.floor((base * (100 - off)) / 100);
  };
  const region = regionsOf(run)[c.region];
  const rule = BOSS_RULES[c.region];
  let budget = enemyGold(c, nd);
  const rivalArch = archetypeById(rival.arch)!;
  if (boss) budget = Math.max(0, budget - 2 * archetypeCost(rivalArch));
  const reinf = boss && rule === 'verstaerkung' ? Math.floor((budget * REINF_PCT) / 100) : 0;
  const pseudoWave = Math.min(12, 2 + c.battleNo);
  const salt = hashInts(c.region, stage, node, 0xc4a);
  const opts = {
    weight: (l: Loadout) => (fav.has(archetypeOf(l)?.id ?? '') ? 300 : 100),
    price: disc,
    terrainKinds: region.terrain,
    noVet: true,
  };
  const w = generateWave(run.seed, pseudoWave, run.enemyFaction, run.scouted, true, {
    ...opts, budget: budget - reinf, maxSquads: boss ? BAL.bossMax[c.region] - (reinf ? 3 : 0) : BAL.enemyMax, salt,
  });
  if (reinf) {
    // Verstärkung: kommt nach 20 s an beiden Rändern hinten an.
    const r = generateWave(run.seed, pseudoWave, run.enemyFaction, run.scouted, true, { ...opts, budget: reinf, maxSquads: 4, salt: salt ^ 0x5eed });
    r.squads.forEach((q, k) => {
      w.squads.push({ ...q, cx: k % 2 ? GRID - 1 : 0, cy: ENEMY_ROWS[Math.floor(k / 2) % ENEMY_ROWS.length], arrive: REINF_TICK, orders: { target: 'naechster', strict: false, move: 'vorruecken', wait: 10 } });
    });
  }
  if (boss && rule === 'fluss') w.terrain = addRiver(w.terrain, salt);
  if (boss && rule === 'palisade') w.terrain = addPalisade(w.terrain, salt);
  if (nd.cond) w.condition = nd.cond;
  if (boss) {
    // Rivalen-Boni gelten nur in der Bossschlacht.
    for (const q of w.squads) Object.assign(q, commanderBonus(c.rival, q.unit));
    addRival(w, c, rivalArch);
  } else if (nd.t === 'schwer') {
    // Schwere Schlacht: der Feind trägt ein Banner im vordersten, mittleren Trupp.
    const rng = new Rng(hashInts(salt, 0xba));
    const id = BANNER_IDS[rng.int(BANNER_IDS.length)];
    const front = [...w.squads].sort((p, q) => q.cy - p.cy || Math.abs(p.cx * 2 + 1 - GRID) - Math.abs(q.cx * 2 + 1 - GRID))[0];
    if (front) front.banner = id;
  }
  return w;
}

/** Rivale mit Elite-Leibwache hinten in der Mitte; er trägt sein Banner. */
function addRival(w: Wave, c: CampaignState, a: ArchetypeDef) {
  const rival = COMMANDERS[c.rival];
  const back = ENEMY_ROWS[0];
  const front = ENEMY_ROWS[1];
  const cx = Math.floor(GRID / 2);
  const free = (x: number, y: number) => !w.squads.some((q) => q.cx === x && q.cy === y && !q.arrive);
  const move = (x: number, y: number) => {
    const q = w.squads.find((s) => s.cx === x && s.cy === y && !s.arrive);
    if (!q) return;
    for (const cy of [...ENEMY_ROWS].reverse()) for (let k = 0; k < GRID; k++) {
      const nx = (cx + (k % 2 ? -1 : 1) * Math.ceil(k / 2) + GRID) % GRID;
      if (free(nx, cy) && !(nx === cx && (cy === back || cy === front))) { q.cx = nx; q.cy = cy; return; }
    }
  };
  move(cx, back);
  move(cx, front);
  const base = { unit: { ...a.unit }, vet: RANK_PCT[2], ...commanderBonus(c.rival, a.unit) };
  w.squads.push({ ...base, cx, cy: back, id: RIVAL_ID, leader: c.region === 2 ? 'hold' : 'flee', banner: rival.banner, orders: { target: 'naechster', strict: false, move: 'halten', wait: 10 } });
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
  const reg = regionsOf(run)[c.region];
  return nd.t === 'boss' ? reg.boss : `${NODE_INFO[nd.t].name} · ${reg.name}`;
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
  /** Erbeutetes Banner (schwere Schlacht). */
  banner?: BannerId;
  /** Banner zur Wahl (Boss). */
  bannerChoice?: BannerId[];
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
      if (rankOf(sq) > before) out.promoted.push(`${archetypeOf(sq.unit)?.name[run.faction] ?? 'Trupp'}: ${RANK_NAMES[rankOf(sq)]}`);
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
    out.gold = c.region < 2 ? BAL.goldBoss : 0;
    out.fame = FAME.boss;
    out.regionDone = true;
    if (c.region < 2) {
      const pool = bannerPool(run);
      const rng = new Rng(hashInts(run.seed, c.battleNo, 0xb055));
      const pick: BannerId[] = [];
      while (pick.length < 2 && pool.length) pick.push(pool.splice(rng.int(pool.length), 1)[0]);
      if (pick.length === 1) { c.banners = [...(c.banners ?? []), pick[0]]; out.banner = pick[0]; }
      else if (pick.length === 2) { c.bannerChoice = pick; out.bannerChoice = pick; }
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
    out.gold = BAL.goldBattle;
    if (nd.t === 'schwer') {
      const pool = bannerPool(run);
      if (pool.length) {
        const id = pool[new Rng(hashInts(run.seed, c.battleNo, 0xba77)).int(pool.length)];
        c.banners = [...(c.banners ?? []), id];
        out.banner = id;
        out.gold = BAL.goldHardBanner;
      } else out.gold = BAL.goldHard;
    }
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

// ---------- Banner ----------
/** In der Ruhmeshalle freigeschaltete Banner der Fraktion. */
export function unlockedBanners(f: Faction): BannerId[] {
  return loadProfile().banners?.[f] ?? [];
}

/** Banner, die man in diesem Lauf noch erbeuten kann. */
export function bannerPool(run: RunState): BannerId[] {
  const own = new Set(run.campaign?.banners ?? []);
  return unlockedBanners(run.faction).filter((b) => !own.has(b));
}

export function carriedCount(run: RunState): number {
  return run.squads.filter((q) => q.banner).length;
}

/** Banner einem Trupp geben (null = abnehmen). Höchstens drei werden getragen. */
export function carryBanner(run: RunState, sq: Squad, id: BannerId | null): boolean {
  if (id === null) { delete sq.banner; return true; }
  if (!(run.campaign?.banners ?? []).includes(id)) return false;
  const holder = run.squads.find((q) => q.banner === id);
  if (!holder && !sq.banner && carriedCount(run) >= MAX_CARRIED) return false;
  if (holder) delete holder.banner;
  sq.banner = id;
  return true;
}

export function sellBanner(run: RunState, id: BannerId) {
  const c = run.campaign!;
  if (!(c.banners ?? []).includes(id)) return;
  c.banners = c.banners!.filter((b) => b !== id);
  for (const q of run.squads) if (q.banner === id) delete q.banner;
  run.gold += Math.floor(BANNER_VALUE / 2);
}

/** Bossbeute: ein Banner aus der Wahl nehmen. */
export function chooseBanner(run: RunState, id: BannerId) {
  const c = run.campaign!;
  if (!c.bannerChoice?.includes(id)) return;
  c.banners = [...(c.banners ?? []), id];
  delete c.bannerChoice;
}

/** Ruhmeshalle: Banner mit Ruhm freischalten. */
export function unlockBanner(f: Faction, id: BannerId): boolean {
  const p = loadProfile();
  const fame = p.fame?.[f] ?? 0;
  const have = p.banners?.[f] ?? [];
  if (have.includes(id) || fame < BANNERS[id].fame) return false;
  p.fame = { menschen: 0, orks: 0, ...(p.fame ?? {}) };
  p.fame[f] -= BANNERS[id].fame;
  p.banners = { menschen: [], orks: [], ...(p.banners ?? {}) };
  p.banners[f] = [...have, id];
  saveProfile(p);
  return true;
}

export { CONDITION_IDS };
