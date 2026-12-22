// Kampagne: Weltkarte mit drei von acht Regionen, Anführer und Rivale, bleibende Verluste, Veteranen.
// Konzept: docs/kampagne-konzept.md
import { hashInts, Rng } from './rng';
import { BANNER_IDS, BANNERS, bannerFits, CONDITION_IDS, type BannerId, type ConditionId } from '../content/effects';
import {
  addBarrows,
  addCanyon,
  addFire,
  addPalisade,
  addRiver,
  addTwoRivers,
  addWagons,
  T_FOREST,
  T_HILL,
  T_RUINS,
  T_SWAMP,
  type TerrainId,
} from './terrain';
import { DEFAULT_ORDERS, ENEMY_ROWS, GRID, type BattleResult, type SquadPlacement } from './types';
import { loadoutCost, otherFaction, unitDef, type Faction, type Loadout } from './units';
import { archetypeCost, archetypeOf, ARCHETYPES, type ArchetypeDef } from './archetypes';
import {
  placements,
  rankOf,
  squadValue,
  strengthPermille,
  type CampaignState,
  type HeroDef,
  type MapNode,
  type RivalDef,
  type NodeType,
  type RunState,
  type Squad,
  RUN_VERSION,
} from './run';
import { FORMATION_IDS, generateWave, type Wave } from './waves';
import { addBonus, healsWounded, offerRelics, relicBonus, relicPerks, relicSum } from './relics';
import { specBonus } from './specs';
import { pickEvent } from './events';
import { RELIC_NODE_STR } from '../content/relics';
import { loadProfile, saveProfile } from './profile';
import { UNLOCK_ALL } from './unlockAll';
import {
  BAL,
  BANNER_VALUE,
  MAX_SAME_ARCH,
  RANK_PCT,
  REINF_PCT,
  REINF_TICK,
  COND_PCT,
  DOCTRINES,
  FAME,
  HERO_BONUS_SLOTS,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  type Difficulty,
  HERO_BONUSES,
  MAX_CARRIED,
  RANK_XP,
  STAGES,
  TASKS,
  type Bonus,
  type Doctrine,
  type Role,
  type Task,
} from '../content/campaign';
export * from '../content/campaign';

// ---------- Zahlen ----------
export const CAMPAIGN_START_GOLD = BAL.startGold;
export const BOSS_STAGE = STAGES;
// ---------- Anführer und Rivalen ----------
export const BONUS_BY_ID = new Map(HERO_BONUSES.map((b) => [b.id, b]));
/** Trupparten, die ein Held führen kann: alle Archetypen. */
export const HERO_ARCHS = ARCHETYPES.map((a) => a.id);

/** Zufälliger Heldenname (für Held und Rivale) aus der Namensliste der Sprache. */
export function heroName(names: string[], seed: number, avoid?: string): string {
  const list = names.filter((n) => n !== avoid);
  return list[new Rng(seed).int(list.length)];
}

export const taskOf = (nd: MapNode): Task | undefined =>
  nd.t === 'schlacht' || nd.t === 'schwer' || nd.t === 'relikt' ? (TASKS.find((t) => t.id === nd.task) ?? TASKS[0]) : undefined;
export const doctrineOf = (r: RivalDef): Doctrine => DOCTRINES.find((d) => d.id === r.doctrine) ?? DOCTRINES[DOCTRINES.length - 1];
/**
 * Heer des Rivalen: folgt seiner Kriegsordnung (Anteile je Rolle), seine Truppart macht etwa ein Viertel aus,
 * keine Truppart mehr als `MAX_SAME_ARCH`-mal. Kein Kontern gegen das Heer des Spielers.
 */
export function rivalArmy(
  rng: Rng,
  budget: number,
  maxSquads: number,
  rival: RivalDef,
  price: (l: Loadout) => number,
  battleNo: number,
  prior: Loadout[] = [],
  task?: Task,
): Loadout[] {
  const share = { ...doctrineOf(rival).share };
  for (const [r, v] of Object.entries(task?.shift ?? {}) as [Role, number][]) share[r] += v;
  const all = [...prior];
  const out: Loadout[] = [];
  let left = budget;
  const targetCost = Math.min(280, Math.max(70 + (2 + battleNo) * 9, Math.floor(budget / Math.max(1, maxSquads))));
  const maxMachines = battleNo < 1 ? 0 : Math.max(task?.machines ?? 0, 1 + Math.floor((2 + battleNo) / 5));
  const count = (id: string) => all.filter((l) => archetypeOf(l)?.id === id).length;
  const roleCount = (r: Role) => all.filter((l) => unitDef(l).role === r).length;
  const ok = (a: ArchetypeDef) =>
    price(a.unit) <= left &&
    count(a.id) < MAX_SAME_ARCH &&
    !(a.unit.base === 'geraet' && all.filter((l) => l.base === 'geraet').length >= maxMachines);
  while (out.length < maxSquads) {
    const n = all.length + 1;
    const fav = ARCHETYPES.find((a) => a.id === rival.arch);
    let pick: ArchetypeDef | undefined;
    if (fav && ok(fav) && count(fav.id) * 4 < n) pick = fav;
    if (!pick) {
      // Rolle mit dem größten Rückstand auf ihren Anteil, die noch etwas Kaufbares hat.
      const roles = (Object.keys(share) as Role[])
        .filter((r) => ARCHETYPES.some((a) => unitDef(a.unit).role === r && ok(a)))
        .sort((p, q) => share[q] * n - roleCount(q) * 100 - (share[p] * n - roleCount(p) * 100));
      if (!roles.length) break;
      const cands = ARCHETYPES.filter((a) => unitDef(a.unit).role === roles[0] && ok(a));
      pick = rng.weighted(
        cands,
        cands.map((a) => Math.max(4, 100 - Math.abs(price(a.unit) - targetCost))),
      );
    }
    const l = { ...pick.unit };
    out.push(l);
    all.push(l);
    left -= price(l);
  }
  return out;
}

/** Zufälliger Rivale: Truppart, zwei Boni, Banner und Wetter seiner Festungen. */
export function randomRival(names: string[], seed: number): RivalDef {
  const rng = new Rng(hashInts(seed, 0x51a1));
  // Nur Boni, die in der Schlacht oder beim Anwerben wirken (Gold, Heilen und Truppzahl betreffen nur den Spieler).
  const pool = HERO_BONUSES.filter((b) => !b.goldPct && !b.healOffPct && !b.squadsAdd).map((b) => b.id);
  const bonuses: string[] = [];
  while (bonuses.length < HERO_BONUS_SLOTS && pool.length) {
    const id = pool.splice(rng.int(pool.length), 1)[0];
    if (bonusAllowed(bonuses, id)) bonuses.push(id);
  }
  const name = names[rng.int(names.length)];
  const arch = HERO_ARCHS[rng.int(HERO_ARCHS.length)];
  // Sein Banner: ein allgemeines oder das seiner eigenen Truppart.
  const banners = BANNER_IDS.filter((b) => bannerFits(b, [arch]));
  return {
    name,
    arch,
    bonuses,
    banner: banners[rng.int(banners.length)],
    weather: CONDITION_IDS[rng.int(CONDITION_IDS.length)],
    doctrine: DOCTRINES[rng.int(DOCTRINES.length)].id,
  };
}

/** Was man über den Rivalen weiß: Reihenfolge Kriegsordnung, Wetter, Banner, Bonus 1, Bonus 2. Vor der Festung alles. */
export const RIVAL_FACTS = 3 + HERO_BONUS_SLOTS;
export function rivalKnown(c: CampaignState): number {
  if (c.region > 0 || c.stage >= BOSS_STAGE - 1) return RIVAL_FACTS;
  return Math.min(RIVAL_FACTS, c.rivalKnown ?? 0);
}
/** Darf `id` zu den gewählten Boni? Nicht zwei Boni derselben Gruppe (kein Wert doppelt). */
export function bonusAllowed(chosen: string[], id: string): boolean {
  const g = BONUS_BY_ID.get(id)?.group;
  return !chosen.includes(id) && (!g || !chosen.some((c) => BONUS_BY_ID.get(c)?.group === g));
}
/** Summe eines Zahlenfelds über die Boni eines Helden. */
export function bonusSum(h: HeroDef, key: 'goldPct' | 'healOffPct' | 'squadsAdd' | 'archXp'): number {
  return heroBonuses(h.bonuses).reduce((sum, b) => sum + (b[key] ?? 0), 0);
}
/** Heldenboni als Liste. */
export function heroBonuses(ids: string[]): Bonus[] {
  return ids.map((id) => BONUS_BY_ID.get(id)).filter((b): b is Bonus => !!b);
}

// ---------- Regionen ----------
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
/** Regionen je Kampagne. */
export const CAMPAIGN_REGIONS = 3;

/** Feste Reihenfolge alter Spielstände (vor der Zufallswahl): die Menschen ziehen ins Orkland, die Orks in die Grenzmark. */
export const REGIONS_BY: Record<Faction, RegionDef[]> = {
  menschen: [GRENZMARK, SCHWARZMOOR, ASCHBERGE],
  orks: [ASCHBERGE, SCHWARZMOOR, GRENZMARK],
};
/** Drei verschiedene Regionen zufällig aus dem Vorrat. */
export function pickRegions(seed: number): RegionId[] {
  const rng = new Rng(hashInts(seed, 0x7e610));
  const ids = REGION_POOL.map((r) => r.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, CAMPAIGN_REGIONS);
}
/** Regionen einer Kampagne; alte Spielstände ohne `regions` behalten die feste Reihenfolge. */
export function campaignRegions(faction: Faction, c?: CampaignState): RegionDef[] {
  const ids = c?.regions;
  if (ids && ids.length === CAMPAIGN_REGIONS && ids.every((id) => REGION_BY_ID.has(id as RegionId)))
    return ids.map((id) => REGION_BY_ID.get(id as RegionId)!);
  return REGIONS_BY[faction];
}
export function regionsOf(run: RunState): RegionDef[] {
  return campaignRegions(run.faction, run.campaign);
}

export const isBattle = (t: NodeType) => t === 'schlacht' || t === 'schwer' || t === 'relikt' || t === 'boss';

// ---------- Karte ----------
/** Erzeugt die Wege einer Region: Stufe 1 immer Schlacht, Stufe 6 immer Rast, schwere Schlachten ab Stufe 3,
 *  nie zwei Ruhe-Orte hintereinander (damit hat jeder Weg mindestens drei Schlachten), Wege kreuzen sich nicht. */
export function generateRegion(seed: number, region: number, def: RegionDef = REGIONS_BY.menschen[region]): MapNode[][] {
  const conds = def.conds;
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
  const rest = (t: NodeType) => t === 'dorf' || t === 'lager' || t === 'schmiede' || t === 'ereignis';
  for (let s = 0; s < STAGES; s++) {
    for (let i = 0; i < counts[s]; i++) {
      const nd = stages[s][i];
      if (s === 0 || s === STAGES - 2) {
        nd.t = 'schlacht';
      } else if (s === STAGES - 1) {
        nd.t = rng.int(100) < 60 ? 'lager' : 'schmiede';
      } else {
        const parentRest = stages[s - 1].some((p) => p.links.includes(i) && rest(p.t));
        const opts: [NodeType, number][] = [
          ['schlacht', 40],
          ['ereignis', 12],
          ['dorf', 15],
          ['lager', 10],
          ['schmiede', 10],
        ];
        if (s >= 2) opts.push(['schwer', 15]);
        opts.push(['relikt', 18]);
        const pool = parentRest ? opts.filter(([t]) => !rest(t)) : opts;
        nd.t = rng.weighted(
          pool.map((o) => o[0]),
          pool.map((o) => o[1]),
        );
      }
      if (nd.t === 'schlacht') nd.str = 90 + rng.int(3) * 10;
      if (nd.t === 'schwer') nd.str = BAL.hardStr;
      if (nd.t === 'relikt') nd.str = RELIC_NODE_STR;
      if (nd.t === 'schwer' || ((nd.t === 'schlacht' || nd.t === 'relikt') && rng.int(100) < COND_PCT[region]))
        nd.cond = conds[rng.int(conds.length)];
    }
  }
  // Jede Region hat mindestens einen Relikt-Ort: sonst wird eine normale Schlacht der Stufen 2–4 dazu.
  if (!stages.some((nodes) => nodes.some((nd) => nd.t === 'relikt'))) {
    const mid = (t: NodeType) => stages.slice(1, STAGES - 2).flatMap((nodes) => nodes.filter((nd) => nd.t === t));
    let cand = mid('schlacht');
    if (!cand.length) cand = mid('schwer');
    if (cand.length) {
      const nd = cand[new Rng(hashInts(seed, region, 0x4e11)).int(cand.length)];
      nd.t = 'relikt';
      nd.str = RELIC_NODE_STR;
    }
  }
  // Jede Region hat mindestens ein Ereignis: sonst wird ein Dorf oder Lager der Stufen 2–4 dazu (beides Ruhe-Orte,
  // die Regel „nie zwei Ruhe-Orte hintereinander“ bleibt), notfalls eine Schlacht ohne Ruhe-Ort davor und danach.
  if (!stages.some((nodes) => nodes.some((nd) => nd.t === 'ereignis'))) {
    const erng = new Rng(hashInts(seed, region, 0xe7e47));
    const mid = (f: (nd: MapNode, s: number, i: number) => boolean) =>
      stages.flatMap((nodes, s) => (s >= 1 && s <= STAGES - 3 ? nodes.filter((nd, i) => f(nd, s, i)) : []));
    let cand = mid((nd) => nd.t === 'dorf' || nd.t === 'lager');
    if (!cand.length)
      cand = mid(
        (nd, s, i) =>
          nd.t === 'schlacht' &&
          !stages[s - 1].some((p) => p.links.includes(i) && rest(p.t)) &&
          !nd.links.some((j) => rest(stages[s + 1][j].t)),
      );
    // Seltene Karten ohne beides: eine Schmiede (auch Ruhe-Ort), sonst eine schwere Schlacht (dann gibt es dort keinen Ruhe-Ort).
    if (!cand.length) cand = mid((nd) => nd.t === 'schmiede');
    if (!cand.length) cand = mid((nd) => nd.t === 'schwer');
    if (cand.length) {
      const nd = cand[erng.int(cand.length)];
      nd.t = 'ereignis';
      delete nd.str;
      delete nd.cond;
    }
  }
  // Aufträge der Feindheere (eigener Zufall, damit die Karte gleich bleibt). Die allererste Schlacht hat keinen Tross.
  const trng = new Rng(hashInts(seed, region, 0x7a5c));
  stages.forEach((nodes, s) =>
    nodes.forEach((nd) => {
      if (nd.t !== 'schlacht' && nd.t !== 'schwer' && nd.t !== 'relikt') return;
      const pool = region === 0 && s === 0 ? TASKS.filter((t) => t.id !== 'tross') : TASKS;
      nd.task = pool[trng.int(pool.length)].id;
    }),
  );
  const boss: MapNode = { t: 'boss', links: [], str: BAL.bossStr[region] };
  return [...stages, [boss]];
}

/** Stufe einer Kampagne (alte Spielstände ohne Angabe: Knappe). */
export function difficultyOf(c: CampaignState): Difficulty {
  return DIFFICULTIES.find((d) => d.id === c.difficulty) ?? DIFFICULTIES[0];
}

/** Neue Kampagne. `rivalNames`: mögliche Namen des Rivalen (aus der Sprachdatei seiner Fraktion). */
export function newCampaign(
  faction: Faction,
  hero: HeroDef,
  seed: number,
  rivalNames: string[],
  difficulty: string = DEFAULT_DIFFICULTY,
): RunState {
  const leader: HeroDef = { name: hero.name, arch: hero.arch, bonuses: hero.bonuses.slice(0, HERO_BONUS_SLOTS) };
  const rival = randomRival(rivalNames, seed);
  const regions = pickRegions(seed);
  const map = regions.map((id, r) => generateRegion(seed, r, REGION_BY_ID.get(id)));
  for (const reg of map) reg[BOSS_STAGE][0].cond = rival.weather;
  const c: CampaignState = {
    difficulty: DIFFICULTIES.some((d) => d.id === difficulty) ? difficulty : DEFAULT_DIFFICULTY,
    leader,
    rival,
    rivalKnown: 0,
    regions,
    map,
    region: 0,
    stage: -1,
    node: 0,
    path: [],
    battleNo: 0,
    fame: 0,
    banners: [],
  };
  const cheap = heroBonuses(leader.bonuses).find((b) => b.pricePct);
  if (cheap) c.cheap = { arch: '*', pct: cheap.pricePct! };
  const run: RunState = {
    version: RUN_VERSION,
    faction,
    enemyFaction: otherFaction(faction),
    seed,
    wave: 1,
    gold: BAL.startGold - heroCost(leader.arch),
    squads: [],
    nextId: 1,
    battles: 0,
    campaign: c,
  };
  const a = archetypeById(leader.arch)!;
  // Der Anführer hält zu Beginn hinter seinem Heer (Befehl lässt sich im Feldlager ändern).
  const orders = { ...DEFAULT_ORDERS, move: 'halten' as const };
  run.squads.push({ id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null, leader: true, xp: RANK_XP[2], orders });
  return run;
}

/** Der Trupp des Helden kostet zu Beginn seinen Anwerbepreis vom Startgold. */
export function heroCost(arch: string): number {
  const a = archetypeById(arch);
  return a ? archetypeCost(a) : 0;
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
export { rankOf };

export function squadSize(sq: Squad): number {
  return unitDef(sq.unit).squadSize;
}

/** Fehlender Anteil (Promille) an Figuren und Leben. */
export function missingPermille(sq: Squad): number {
  return 1000 - strengthPermille(sq, squadSize(sq));
}

/** Preis, um einen Trupp aufzufüllen und zu heilen. */
export function healCost(sq: Squad, leader?: HeroDef, relicOffPct = 0): number {
  const miss = missingPermille(sq);
  if (miss <= 0) return 0;
  const off = Math.min(90, (leader ? bonusSum(leader, 'healOffPct') : 0) + relicOffPct);
  return Math.max(1, Math.ceil((squadValueFull(sq) * BAL.healPct * miss * (100 - off)) / 10000000));
}

/** Voller Preis eines Trupps (der Anführer zählt wie ein angeworbener Trupp). */
export function squadValueFull(sq: Squad): number {
  if (sq.leader) {
    const a = archetypeOf(sq.unit);
    return a ? archetypeCost(a) : loadoutCost(sq.unit);
  }
  return squadValue(sq);
}

export function heal(sq: Squad) {
  delete sq.hp;
}

export function healAll(run: RunState) {
  for (const q of run.squads) heal(q);
}

// ---------- Boni ----------
type StatBonus = Pick<SquadPlacement, 'armorAdd' | 'dmgPct' | 'hpPct' | 'speedPct' | 'chargePct' | 'splashPct' | 'cdPct' | 'rangeAdd'>;
const STAT_KEYS = ['armorAdd', 'dmgPct', 'hpPct', 'speedPct', 'cdPct'] as const;
/** Werte-Boni eines Helden (gelten für alle Trupps; ohne Preisnachlass). */
export function commanderBonus(h: HeroDef): StatBonus {
  const out: StatBonus = {};
  for (const b of heroBonuses(h.bonuses)) for (const k of STAT_KEYS) if (b[k]) out[k] = (out[k] ?? 0) + b[k]!;
  return out;
}

/** Boni eines Helden für einen bestimmten Trupp: allgemeine Werte, dazu die eigene Truppart des Helden und der Nähe-Bonus am Heldentrupp. */
type HeroSquadBonus = StatBonus & Pick<SquadPlacement, 'auraDmgPct' | 'auraArmor' | 'arrowPct'>;
export function heroSquadBonus(h: HeroDef, unit: Loadout, heroSquad: boolean): HeroSquadBonus {
  const out: HeroSquadBonus = commanderBonus(h);
  const own = archetypeOf(unit)?.id === h.arch;
  for (const b of heroBonuses(h.bonuses)) {
    if (own && b.archDmgPct) out.dmgPct = (out.dmgPct ?? 0) + b.archDmgPct;
    if (own && b.archArmor) out.armorAdd = (out.armorAdd ?? 0) + b.archArmor;
    if (b.arrowPct) out.arrowPct = (out.arrowPct ?? 0) + b.arrowPct;
    if (heroSquad && b.auraArmor) out.auraArmor = (out.auraArmor ?? 0) + b.auraArmor;
    if (heroSquad && b.auraDmgPct) out.auraDmgPct = (out.auraDmgPct ?? 0) + b.auraDmgPct;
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
    const bonus = addBonus(addBonus(heroSquadBonus(c.leader, sq.unit, !!sq.leader), relicBonus(run, sq.unit)), specBonus(sq));
    const perks = relicPerks(run, sq.unit);
    return {
      ...p,
      ...(perks ? { perks } : {}),
      ...(sq.hp ? { hp: sq.hp } : {}),
      ...(RANK_PCT[rank] ? { vet: RANK_PCT[rank] } : {}),
      ...bonus,
      ...(sq.leader ? { leader: 'hold' as const, hpPct: (bonus.hpPct ?? 0) + BAL.leaderHp } : {}),
      ...(sq.banner ? { banner: sq.banner } : {}),
    };
  });
}

/** Aufstellung für die nächste Schlacht, je Modus. */
export function battlePlacements(run: RunState): SquadPlacement[] {
  if (run.campaign) return campaignPlacements(run);
  // Wellen-Modus: gekaufte Veteranenränge und Spezialisierung (Relikte wirken nur in der Kampagne)
  const byId = new Map(run.squads.map((q) => [q.id, q]));
  return placements(run).map((p) => {
    const sq = byId.get(p.id!)!;
    const rank = rankOf(sq);
    return { ...p, ...(RANK_PCT[rank] ? { vet: RANK_PCT[rank] } : {}), ...addBonus(relicBonus(run, p.unit), specBonus(sq)) };
  });
}

// ---------- Gegner ----------
export const RIVAL_ID = 999;

/** Wert des eigenen Heeres: Preis aller Trupps (Held voll, je Veteranenrang + `promotePct`) plus ungenutztes Gold. */
export function playerWorth(run: RunState): number {
  const ranks = (sq: Squad) => Math.floor((squadValueFull(sq) * (100 + BAL.promotePct * rankOf(sq))) / 100);
  return run.squads.reduce((sum, sq) => sum + ranks(sq), 0) + run.gold;
}

/**
 * Gegnergold einer Schlacht: (Grundwert + Zuwachs × Nummer der Schlacht) × Stärke × Stufe,
 * aber nie weniger als `BAL.floorPct` Prozent vom Wert des eigenen Heeres × Stufe (Wunsch des Nutzers Dezember 2026).
 */
export function enemyGold(c: CampaignState, nd: MapNode, worth = 0, eventPct = 0): number {
  const f = nd.t === 'boss' ? BAL.bossStr[c.region] : nd.t === 'schwer' ? BAL.hardStr : (nd.str ?? 100);
  const pct = difficultyOf(c).enemyPct;
  const base = Math.floor(((BAL.enemyBase + BAL.enemyPer * (c.battleNo + 1)) * f * pct) / 10000);
  // Ereignisse ändern das Gegnergold der nächsten Schlacht (`RunState.nextEnemyPct`).
  return Math.floor((Math.max(base, Math.floor((worth * BAL.floorPct * pct) / 10000)) * (100 + eventPct)) / 100);
}

export function campaignWave(run: RunState): Wave {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  const boss = nd.t === 'boss';
  const rival = c.rival;
  const rivalOff = heroBonuses(rival.bonuses).find((b) => b.pricePct)?.pricePct ?? 0;
  const disc = (l: Loadout) => {
    const a = archetypeOf(l);
    const base = a ? archetypeCost(a) : loadoutCost(l);
    const off = boss && a ? rivalOff : 0;
    return Math.floor((base * (100 - off)) / 100);
  };
  const region = regionsOf(run)[c.region];
  const rule = region.boss;
  // alte Spielstände ohne festgehaltenen Wert: jetziger Wert
  let budget = enemyGold(c, nd, c.targetWorth ?? playerWorth(run), run.nextEnemyPct ?? 0);
  const rivalArch = archetypeById(rival.arch)!;
  if (boss) budget = Math.max(0, budget - 2 * archetypeCost(rivalArch));
  const reinf = boss && rule === 'verstaerkung' ? Math.floor((budget * REINF_PCT) / 100) : 0;
  const pseudoWave = Math.min(12, 2 + c.battleNo);
  const salt = hashInts(c.region, stage, node, 0xc4a);
  const opts = { price: disc, terrainKinds: region.terrain, noVet: true };
  // Heer nach der Kriegsordnung des Rivalen; kein Kontern gegen das Heer des Spielers.
  const army = new Rng(hashInts(run.seed, salt, 0xa2));
  const maxMain = boss ? BAL.bossMax[c.region] - (reinf ? 3 : 0) : BAL.enemyMax;
  const task = taskOf(nd);
  // In der Festung zählt die Leibgarde des Rivalen (seine Truppart) zur 3er-Grenze; der Rivale selbst nicht.
  const main = rivalArmy(army, budget - reinf, maxMain, rival, disc, c.battleNo, boss ? [rivalArch.unit] : [], task);
  // Schlachtordnung: jede Schlacht zufällig; die Festung ist ihre eigene Stellung.
  const formation = boss ? undefined : FORMATION_IDS[army.int(FORMATION_IDS.length)];
  const w = generateWave(run.seed, pseudoWave, run.enemyFaction, undefined, {
    ...opts,
    budget: budget - reinf,
    maxSquads: maxMain,
    salt,
    picks: main,
    formation,
  });
  if (task?.id === 'posten') {
    // Schützenposten: die Schützen halten ihre Stellung.
    for (const q of w.squads) if (q.unit.ranged && q.unit.base === 'fuss') q.orders = { move: 'halten', wait: 10 };
  }
  if (reinf) {
    // Verstärkung: kommt nach 20 s an beiden Rändern hinten an.
    const extra = rivalArmy(army, reinf, 3, rival, disc, c.battleNo, [rivalArch.unit, ...main]);
    const r = generateWave(run.seed, pseudoWave, run.enemyFaction, undefined, {
      ...opts,
      budget: reinf,
      maxSquads: 3,
      salt: salt ^ 0x5eed,
      picks: extra,
    });
    r.squads.forEach((q, k) => {
      w.squads.push({
        ...q,
        cx: k % 2 ? GRID - 1 : 0,
        cy: ENEMY_ROWS[Math.floor(k / 2) % ENEMY_ROWS.length],
        arrive: REINF_TICK,
        orders: { move: 'vorruecken', wait: 10 },
      });
    });
  }
  if (boss) w.terrain = bossTerrain(rule, w.terrain, salt);
  if (nd.cond) w.condition = nd.cond;
  if (boss) {
    // Rivalen-Boni gelten nur in der Bossschlacht.
    for (const q of w.squads) Object.assign(q, heroSquadBonus(c.rival, q.unit, false));
    addRival(w, c, rivalArch);
  } else if (nd.t === 'schwer') {
    // Schwere Schlacht: der Feind trägt ein Banner im vordersten, mittleren Trupp.
    const rng = new Rng(hashInts(salt, 0xba));
    const front = [...w.squads].sort((p, q) => q.cy - p.cy || Math.abs(p.cx * 2 + 1 - GRID) - Math.abs(q.cx * 2 + 1 - GRID))[0];
    if (front) {
      // allgemeines Banner oder eines für die Truppart des Trägers
      const ids = BANNER_IDS.filter((b) => bannerFits(b, [archetypeOf(front.unit)?.id ?? '']));
      front.banner = ids[rng.int(ids.length)];
    }
  }
  return w;
}

/** Gelände der Festung je Besonderheit. */
export function bossTerrain(rule: BossRule, terrain: TerrainId[], salt: number): TerrainId[] {
  switch (rule) {
    case 'fluss':
      return addRiver(terrain, salt);
    case 'palisade':
      return addPalisade(terrain, salt);
    case 'schlucht':
      return addCanyon(terrain, salt);
    case 'grabhuegel':
      return addBarrows(terrain, salt);
    case 'wagenburg':
      return addWagons(terrain, salt);
    case 'zweifluss':
      return addTwoRivers(terrain, salt);
    case 'feuer':
      return addFire(terrain, salt);
    case 'verstaerkung':
      return terrain;
  }
}

/** Rivale mit einem Elite-Trupp vor sich hinten in der Mitte; er trägt sein Banner. Der Elite-Trupp hält die Stellung vor ihm. */
function addRival(w: Wave, c: CampaignState, a: ArchetypeDef) {
  const rival = c.rival;
  const back = ENEMY_ROWS[0];
  const front = ENEMY_ROWS[1];
  const cx = Math.floor(GRID / 2);
  const free = (x: number, y: number) => !w.squads.some((q) => q.cx === x && q.cy === y && !q.arrive);
  const move = (x: number, y: number) => {
    const q = w.squads.find((s) => s.cx === x && s.cy === y && !s.arrive);
    if (!q) return;
    for (const cy of [...ENEMY_ROWS].reverse())
      for (let k = 0; k < GRID; k++) {
        const nx = (cx + (k % 2 ? -1 : 1) * Math.ceil(k / 2) + GRID) % GRID;
        if (free(nx, cy) && !(nx === cx && (cy === back || cy === front))) {
          q.cx = nx;
          q.cy = cy;
          return;
        }
      }
  };
  move(cx, back);
  move(cx, front);
  const base = { unit: { ...a.unit }, vet: RANK_PCT[2], ...heroSquadBonus(c.rival, a.unit, false) };
  w.squads.push({
    ...base,
    ...heroSquadBonus(c.rival, a.unit, true),
    cx,
    cy: back,
    id: RIVAL_ID,
    leader: c.region === 2 ? 'hold' : 'flee',
    banner: rival.banner,
    orders: { move: 'halten', wait: 10 },
  });
  w.squads.push({ ...base, cx, cy: front, id: RIVAL_ID - 1, orders: { move: 'halten', wait: 10 } });
  w.leaderName = rival.name;
}

/** Gegner der anstehenden Schlacht, je Modus. */
export function battleWave(run: RunState, fallback: (run: RunState) => Wave): Wave {
  return run.campaign ? campaignWave(run) : fallback(run);
}

// ---------- Ergebnis ----------
export interface CampaignOutcome {
  win: boolean;
  gold: number;
  fame: number;
  /** Aufgestiegene Trupps: Archetyp und neuer Rang. */
  promoted: { arch: string; rank: number }[];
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
  /** Erhaltenes Relikt bzw. Relikte zur Wahl (Relikt-Ort). */
  relic?: string;
  relicChoice?: string[];
}

/** Wendet das Schlachtergebnis auf den Spielstand an. Der Lauf endet bei einer Niederlage. */
export function applyCampaignResult(run: RunState, r: BattleResult): CampaignOutcome {
  const c = run.campaign!;
  const [stage, node] = c.target ?? [0, 0];
  const nd = nodeAt(c, stage, node);
  const out: CampaignOutcome = {
    win: r.winner === 0,
    gold: 0,
    fame: 0,
    promoted: [],
    lostSquads: 0,
    rivalFled: false,
    regionDone: false,
    campaignWon: false,
    leaderFell: r.leaderEnd?.side === 0,
  };
  delete run.nextEnemyPct;
  // Verluste übernehmen
  const stats = new Map(r.squads.filter((q) => q.side === 0 && q.id !== undefined).map((q) => [q.id!, q]));
  const survivors: Squad[] = [];
  for (const sq of run.squads) {
    const st = stats.get(sq.id);
    if (!st) {
      survivors.push(sq);
      continue;
    }
    const left = (st.endHp ?? []).filter((v) => v > 0);
    if (left.length === 0 && !sq.leader) {
      out.lostSquads++;
      continue;
    }
    const healed = out.win && healsWounded(run);
    const full = sq.leader || (left.length === squadSize(sq) && (healed || left.every((v) => v >= 1000)));
    // Der Anführer ist zu Beginn jeder Schlacht wieder voll geheilt.
    if (full) delete sq.hp;
    else sq.hp = healed ? left.map(() => 1000) : left;
    if (out.win && !sq.leader) {
      const before = rankOf(sq);
      const heroArch = archetypeOf(sq.unit)?.id === c.leader.arch;
      sq.xp = (sq.xp ?? 0) + 1 + (heroArch ? bonusSum(c.leader, 'archXp') : 0);
      if (rankOf(sq) > before) out.promoted.push({ arch: archetypeOf(sq.unit)?.id ?? '', rank: rankOf(sq) });
    }
    survivors.push(sq);
  }
  run.squads = survivors;
  run.battles++;
  delete c.target;
  delete c.targetWorth;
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
      Object.assign(out, offerRelics(run, c.battleNo));
      const pool = bannerPool(run);
      const rng = new Rng(hashInts(run.seed, c.battleNo, 0xb055));
      const pick: BannerId[] = [];
      while (pick.length < 2 && pool.length) pick.push(pool.splice(rng.int(pool.length), 1)[0]);
      if (pick.length === 1) {
        c.banners = [...(c.banners ?? []), pick[0]];
        out.banner = pick[0];
      } else if (pick.length === 2) {
        c.bannerChoice = pick;
        out.bannerChoice = pick;
      }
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
    // Jede gewonnene Schlacht verrät eine Angabe über den Rivalen.
    c.rivalKnown = Math.min(RIVAL_FACTS, (c.rivalKnown ?? 0) + 1);
    if (nd.t === 'schwer') {
      const pool = bannerPool(run);
      if (pool.length) {
        const id = pool[new Rng(hashInts(run.seed, c.battleNo, 0xba77)).int(pool.length)];
        c.banners = [...(c.banners ?? []), id];
        out.banner = id;
        out.gold = BAL.goldHardBanner;
      } else out.gold = BAL.goldHard;
    }
    if (nd.t === 'relikt') {
      Object.assign(out, offerRelics(run, c.battleNo));
      if (!out.relic && !out.relicChoice) out.gold = BAL.goldHard;
    }
    out.fame = nd.t === 'schwer' ? FAME.schwer : FAME.schlacht;
  }
  const relicGold = relicSum(run, 'goldPct') + (out.lostSquads ? 0 : relicSum(run, 'flawlessPct'));
  out.gold = Math.floor((out.gold * (100 + bonusSum(c.leader, 'goldPct') + relicGold)) / 100);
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
  if (c.won) {
    p.wins = { menschen: 0, orks: 0, ...(p.wins ?? {}) };
    p.wins[f]++;
    const d = difficultyOf(c).id;
    p.wonDifficulty = { menschen: [], orks: [], ...(p.wonDifficulty ?? {}) };
    if (!p.wonDifficulty[f].includes(d)) p.wonDifficulty[f] = [...p.wonDifficulty[f], d];
  }
  saveProfile(p);
}

// ---------- Ruhe-Orte ----------
/** Betritt einen Ort. Schlachten werden nur vorgemerkt (Feldlager und Schlacht folgen). Gibt zurück, was geschah (Text: Sprachdatei `node.<art>.enter`). */
export function enterNode(run: RunState, stage: number, node: number): 'dorf' | 'lager' | 'ereignis' | null {
  const c = run.campaign!;
  const nd = nodeAt(c, stage, node);
  if (isBattle(nd.t)) {
    c.target = [stage, node];
    c.targetWorth = playerWorth(run);
    return null;
  }
  c.stage = stage;
  c.node = node;
  c.path.push([c.region, stage, node]);
  if (nd.t === 'dorf') {
    c.discount = true;
    return 'dorf';
  }
  if (nd.t === 'lager') {
    healAll(run);
    return 'lager';
  }
  if (nd.t === 'ereignis') {
    pickEvent(run, hashInts(c.region, stage, node, c.battleNo));
    return 'ereignis';
  }
  if (nd.t === 'schmiede' && canPromote(run)) c.forge = true;
  return null;
}

/** Schmiede am Weg: Der gewählte Trupp steigt auf, die Wahl ist damit erledigt. */
export function useForge(run: RunState, sq: Squad): boolean {
  delete run.campaign!.forge;
  return promote(sq);
}

/** Ein Trupp steigt um einen Rang auf. */
export function promote(sq: Squad): boolean {
  const r = rankOf(sq);
  if (r >= 2 || sq.leader) return false;
  sq.xp = RANK_XP[r + 1];
  return true;
}

/** Preis, um einen Trupp im Feldlager einen Rang aufsteigen zu lassen; 0 = nicht möglich. */
export function promoteCost(sq: Squad): number {
  if (sq.leader || rankOf(sq) >= 2) return 0;
  return Math.max(1, Math.floor((squadValueFull(sq) * BAL.promotePct) / 100));
}

/** Veteranenrang gegen Gold kaufen. */
export function buyPromotion(run: RunState, sq: Squad): boolean {
  const cost = promoteCost(sq);
  if (!cost || run.gold < cost) return false;
  run.gold -= cost;
  return promote(sq);
}

export function canPromote(run: RunState): boolean {
  return run.squads.some((q) => !q.leader && rankOf(q) < 2);
}

// ---------- Banner ----------
/** In der Ruhmeshalle freigeschaltete Banner der Fraktion. */
export function unlockedBanners(f: Faction): BannerId[] {
  return UNLOCK_ALL ? [...BANNER_IDS] : (loadProfile().banners?.[f] ?? []);
}

/** Banner, die man in diesem Lauf noch erbeuten kann: freigeschaltet, noch nicht im Besitz, und Banner einer Truppart nur, wenn sie im Heer ist. */
export function bannerPool(run: RunState): BannerId[] {
  const own = new Set(run.campaign?.banners ?? []);
  const archs = new Set(run.squads.map((q) => archetypeOf(q.unit)?.id ?? ''));
  return unlockedBanners(run.faction).filter((b) => !own.has(b) && bannerFits(b, archs));
}

export function carriedCount(run: RunState): number {
  return run.squads.filter((q) => q.banner).length;
}

/** Banner einem Trupp geben (null = abnehmen). Höchstens drei werden getragen. */
export function carryBanner(run: RunState, sq: Squad, id: BannerId | null): boolean {
  if (id === null) {
    delete sq.banner;
    return true;
  }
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

/** In der Ruhmeshalle freigeschaltete Heldenboni (die freien immer dabei). */
export function unlockedBonuses(f: Faction): string[] {
  const have = new Set(loadProfile().heroBonuses?.[f] ?? []);
  return HERO_BONUSES.filter((b) => UNLOCK_ALL || b.fame === 0 || have.has(b.id)).map((b) => b.id);
}

export function unlockHeroBonus(f: Faction, id: string): boolean {
  const b = BONUS_BY_ID.get(id);
  const p = loadProfile();
  const fame = p.fame?.[f] ?? 0;
  const have = p.heroBonuses?.[f] ?? [];
  if (!b || b.fame === 0 || have.includes(id) || fame < b.fame) return false;
  p.fame = { menschen: 0, orks: 0, ...(p.fame ?? {}) };
  p.fame[f] -= b.fame;
  p.heroBonuses = { menschen: [], orks: [], ...(p.heroBonuses ?? {}) };
  p.heroBonuses[f] = [...have, id];
  saveProfile(p);
  return true;
}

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
