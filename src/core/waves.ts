import type { ConditionId } from '../content/effects';
// Gegnerwellen: die KI kauft mit ihrem Gold Trupps der 9 Trupparten.
import { hashInts, Rng } from './rng';
import { generateTerrain, speedPctOn, T_FOREST, T_HILL, T_RUINS, T_SWAMP, TERRAIN, type TerrainId } from './terrain';
import { ENEMY_ROWS, GRID, MAX_SQUADS, type Orders, type SquadPlacement } from './types';
import { loadoutCost, unitDef, type Faction, type Loadout, type Role } from './units';
import { ARCHETYPE_LOADOUTS, archetypePrice } from './archetypes';
import { armyValue, GOLD_PER_WIN, START_GOLD, type RunState } from './run';
import { BAL, MAX_SAME_ARCH } from '../content/campaign';
import { archetypeOf } from './archetypes';
import { offerRelics, relicSum } from './relics';
import { RELIC_WAVE_EVERY } from '../content/relics';
import { EVENT_WAVE_EVERY } from '../content/events';
import { pickEvent, withEventPct } from './events';

/** Art des Gegnerheers im Wellen-Modus (Name: Sprachdatei `waveKind.<art>`). */
export type WaveKind = 'horde' | 'schuetzen' | 'sturm' | 'gemischt' | 'geschuetz';
type Archetype = WaveKind;

const ARCHETYPE_WEIGHTS: Record<Archetype, Record<Role, number>> = {
  horde: { nahkampf: 7, fernkampf: 2, kavallerie: 1, schwer: 1 },
  schuetzen: { nahkampf: 3, fernkampf: 6, kavallerie: 1, schwer: 1 },
  sturm: { nahkampf: 2, fernkampf: 2, kavallerie: 6, schwer: 1 },
  gemischt: { nahkampf: 4, fernkampf: 3, kavallerie: 2, schwer: 2 },
  geschuetz: { nahkampf: 4, fernkampf: 2, kavallerie: 1, schwer: 4 },
};

export interface Wave {
  kind: WaveKind;
  /** Veteranen-Zuschlag in Prozent (übriges Gold), 0 = keiner. */
  vet: number;
  /** Festung: Name des Rivalen, der das Heer führt. */
  leaderName?: string;
  budget: number;
  squads: SquadPlacement[];
  terrain: TerrainId[];
  /** Kampagne: Bedingung der Schlacht. */
  condition?: ConditionId;
  /** Kampagne: Schlachtordnung der Aufstellung. */
  formation?: Formation;
}

/** Schlachtordnungen der Gegner-Aufstellung (Kampagne). */
export type Formation = 'keil' | 'flanken' | 'staffel' | 'linie';
/** Namen und Beschreibungen: Sprachdatei `formation.<id>`. */
export const FORMATION_IDS: Formation[] = ['keil', 'flanken', 'staffel', 'linie'];

/** Gegner-Gold: in Welle 1 so viel wie der Spieler, danach wächst sein Einkommen jede Welle um 4 %. */
export function enemyBudget(wave: number): number {
  let b = START_GOLD;
  for (let k = 1; k < wave; k++) b += Math.floor((GOLD_PER_WIN * (100 + 4 * k)) / 100);
  return b;
}

/** So viel Gold hat der Spieler insgesamt erhalten, wenn er Welle `wave` beginnt. */
export function playerIncome(wave: number): number {
  return START_GOLD + (wave - 1) * GOLD_PER_WIN;
}

/** Anteile im gesichteten Heer des Spielers (0..100). */
interface Scout {
  reiter: number;
  schuetzen: number;
  geraet: number;
  fuss: number;
  schwer: number;
}

function scout(army: Loadout[] | undefined): Scout | null {
  if (!army || army.length === 0) return null;
  let total = 0;
  const s: Scout = { reiter: 0, schuetzen: 0, geraet: 0, fuss: 0, schwer: 0 };
  for (const l of army) {
    const v = loadoutCost(l);
    total += v;
    if (l.base === 'reiter') s.reiter += v;
    if (l.base === 'geraet') s.geraet += v;
    if (l.base === 'fuss' && !l.ranged) s.fuss += v;
    if (l.ranged || unitDef(l).projectile !== 'none') s.schuetzen += v;
    if (l.armor === 'schwer') s.schwer += v;
  }
  for (const k of Object.keys(s) as (keyof Scout)[]) s[k] = Math.floor((s[k] * 100) / total);
  return s;
}

/** Wie gut eine Truppart gegen das gesichtete Heer passt (100 = neutral). */
function counterWeight(l: Loadout, sc: Scout): number {
  const d = unitDef(l);
  let k = 100;
  if ((d.bonusVs.reiter ?? 100) > 100) k += sc.reiter * 2;
  if (l.base === 'reiter') k += sc.schuetzen;
  if (l.armor === 'schwer' && l.base === 'fuss') k += Math.floor(sc.schuetzen / 2);
  if (l.shield) k += Math.floor(sc.schuetzen / 2);
  if ((d.bonusVs.geraet ?? 100) >= 150) k += sc.geraet * 2;
  if (d.splash > 0 || (d.bonusVs.fuss ?? 100) > 100) k += sc.fuss;
  if (l.ranged === 'armbrust') k += sc.schwer;
  return k;
}

/**
 * Befehle der Gegner-KI, passend zu Einheit, Platz und Gelände (Ziel ist immer der nächste Feind, keine Flanke):
 * Schützen (auch berittene) halten immer Abstand, Reiter in der Mitte warten immer als Reserve, Schleudern auf
 * Hügeln halten, Nahkämpfer im Wald warten oft ab.
 * Gemessen mit `scripts/aiStrength.ts` (gleiche Heere, Spieler stellt automatisch auf): Abstand und Reserve
 * immer statt in 60 % bzw. 55 % der Fälle hob die Siegquote der KI von 64 % auf 70 %.
 */
function enemyOrders(rng: Rng, q: { unit: Loadout; cx: number; cy: number }, wave: number, terrain: TerrainId[]): Orders | undefined {
  if (wave < 2) return undefined;
  const l = q.unit;
  const d = unitDef(l);
  const t = terrain[q.cy * GRID + q.cx];
  const flank = Math.abs(2 * q.cx - (GRID - 1)) >= 6;
  const o: Orders = { move: 'vorruecken', wait: 10 };
  const roll = rng.int(100);
  if (l.base === 'geraet') {
    if (d.projectile !== 'none' && (t === T_HILL || roll >= 70)) o.move = 'halten';
  } else if (l.ranged) {
    o.move = 'abstand';
  } else if (l.base === 'reiter') {
    if (!flank) {
      o.move = 'warten';
      o.wait = roll < 25 ? 5 : 10;
    }
  } else if ((t === T_FOREST && roll < 60) || roll < 8) o.move = 'warten';
  return o.move === 'vorruecken' ? undefined : o;
}

/** Vorgaben für Kampagnenschlachten. */
export interface WaveOpts {
  budget?: number;
  maxSquads?: number;
  /** Gewicht je Archetyp-Ausrüstung in Prozent (bevorzugte Archetypen des Rivalen). */
  weight?: (l: Loadout) => number;
  /** Preis je Ausrüstung (z. B. Rabatt des Rivalen). */
  price?: (l: Loadout) => number;
  terrainKinds?: TerrainId[];
  /** Kein Veteranenbonus aus übrigem Gold. */
  noVet?: boolean;
  /** Zufalls-Schlüssel, damit verschiedene Schlachten gleicher Stufe verschieden ausfallen. */
  salt?: number;
  /** Fest vorgegebenes Heer (Kampagne): ersetzt den Einkauf. */
  picks?: Loadout[];
  /** Schlachtordnung der Aufstellung (Kampagne). */
  formation?: Formation;
}

export function generateWave(seed: number, wave: number, _faction: Faction, scouted?: Loadout[], opts: WaveOpts = {}): Wave {
  const rng = new Rng(opts.salt !== undefined ? hashInts(seed, wave, 0x3a7e, opts.salt) : hashInts(seed, wave, 0x3a7e));
  const archetypes: Archetype[] = wave <= 2 ? ['horde', 'schuetzen', 'gemischt'] : ['horde', 'schuetzen', 'sturm', 'gemischt', 'geschuetz'];
  const arch = rng.pick(archetypes);
  const weights = ARCHETYPE_WEIGHTS[arch];
  const budget = opts.budget ?? enemyBudget(wave);
  // Mit steigender Welle wird die Ausrüstung im Schnitt teurer; bei viel Gold sowieso.
  const maxSquads = opts.maxSquads ?? MAX_SQUADS;
  const targetCost = Math.min(280, Math.max(70 + wave * 9, Math.floor(budget / maxSquads)));
  const maxMachines = wave < 3 ? 0 : 1 + Math.floor(wave / 5);
  // Ab Welle 3 stellt sich der Gegner auf das zuletzt gesichtete Heer ein, später immer stärker.
  const sc = wave >= 3 ? scout(scouted) : null;
  const counterPct = Math.min(100, (wave - 2) * 20);

  const terrain = generateTerrain(opts.salt !== undefined ? hashInts(seed, opts.salt) : seed, wave, opts.terrainKinds);
  const price = opts.price ?? archetypePrice;
  const chosen: Loadout[] = [];
  let left = budget;
  let machines = 0;
  if (opts.picks) {
    chosen.push(...opts.picks);
    left -= opts.picks.reduce((s, l) => s + price(l), 0);
  }
  while (!opts.picks && chosen.length < maxSquads) {
    const avail = ARCHETYPE_LOADOUTS.filter((l) => {
      const c = price(l);
      if (c > left) return false;
      if (l.base === 'geraet' && machines >= maxMachines) return false;
      if (l.base === 'reiter' && wave < 2) return false;
      // höchstens 3 Trupps je Truppart (wie beim Spieler)
      const id = archetypeOf(l)?.id;
      if (id && chosen.filter((q) => archetypeOf(q)?.id === id).length >= MAX_SAME_ARCH) return false;
      return true;
    });
    if (avail.length === 0) break;
    const w = avail.map((l) => {
      const c = price(l);
      const near = Math.max(4, 100 - Math.abs(c - targetCost));
      const base = Math.floor((weights[unitDef(l).role] * near * (opts.weight ? opts.weight(l) : 100)) / 100);
      return sc ? Math.floor((base * (100 * (100 - counterPct) + counterWeight(l, sc) * counterPct)) / 10000) : base;
    });
    const pick = rng.weighted(avail, w);
    chosen.push(pick);
    left -= price(pick);
    if (pick.base === 'geraet') machines++;
  }

  // Übriges Gold (Heer voll) macht die Gegner zu Veteranen: mehr Leben und Schaden.
  const spent = budget - left;
  const vet = !opts.noVet && chosen.length >= maxSquads && spent > 0 ? Math.min(400, Math.floor((left * 100) / spent)) : 0;
  return {
    kind: arch,
    vet,
    budget,
    ...(opts.formation ? { formation: opts.formation } : {}),
    squads: placeEnemy(rng, chosen, terrain, sc, wave, opts.formation).map((s, i) => {
      const orders = enemyOrders(rng, s, wave, terrain);
      return { ...s, id: i + 1, ...(vet > 0 ? { vet } : {}), ...(orders ? { orders } : {}) };
    }),
    terrain,
  };
}

/** Zuschlag je Schlachtordnung auf die Bewertung eines Feldes. center: 1..11, klein = Mitte. */
function formationScore(f: Formation | undefined, slot: Slot, _cx: number, cy: number, center: number): number {
  if (!f) return 0;
  if (f === 'keil') {
    if (slot === 'front') return -center * 6 + (cy === MID ? 20 : 0);
    if (slot === 'reiter') return -center * 10;
    if (slot === 'schuetzen') return -center * 3;
    return 0;
  }
  if (f === 'flanken') {
    if (slot === 'front') return center * 6;
    if (slot === 'reiter') return center * 4;
    if (slot === 'schuetzen') return -center * 4;
    return 0;
  }
  if (f === 'staffel') {
    if (slot === 'front') return -center * 8 + (cy === MID ? 35 : cy === BACK ? 25 : 0);
    if (slot === 'schuetzen') return -center * 6 + (cy === BACK ? 25 : 0);
    if (slot === 'reiter') return -center * 3 + (cy === BACK ? 30 : 0);
    return 0;
  }
  // linie: alles Fußvolk vorn über die ganze Breite
  if (slot === 'front') return (cy === FRONT ? 80 : 0) + Math.floor(center / 2);
  if (slot === 'schuetzen') return (cy === MID ? 30 : 0) + center * 2;
  return 0;
}

// Reihen von vorne (zum Spieler) nach hinten.
const ENEMY_FRONT_TO_BACK = [...ENEMY_ROWS].reverse();
const FRONT = ENEMY_FRONT_TO_BACK[0];
const MID = ENEMY_FRONT_TO_BACK[1];
const BACK = ENEMY_FRONT_TO_BACK[2];

type Slot = 'front' | 'schuetzen' | 'reiter' | 'geraet';

function slotOf(l: Loadout): Slot {
  if (l.base === 'geraet') return 'geraet';
  if (l.base === 'reiter') return 'reiter';
  return l.ranged ? 'schuetzen' : 'front';
}

/**
 * Wie schwer der Weg durch das Niemandsland in Spalte cx ist (0 = frei).
 * Zählt Sumpf, Wald und Ruinen nach Tempoverlust; Reiter und Gerät leiden stärker.
 */
function laneCost(terrain: TerrainId[], cx: number, base: Loadout['base']): number {
  let c = 0;
  for (let cy = FRONT + 1; cy < GRID - ENEMY_ROWS.length; cy++) {
    const t = terrain[cy * GRID + cx];
    c += 100 - speedPctOn(t, base);
    if (base !== 'fuss' && TERRAIN[t].noCharge) c += 20;
  }
  return c;
}

/**
 * Aufstellung der Gegner-KI wie ein Feldherr:
 * - Schilde und schwere Rüstung vorn in der Mitte, dahinter die übrigen Nahkämpfer,
 * - Schützen direkt hinter eigenen Nahkämpfern, gern auf Hügel (Reichweite), Ruinen oder Wald (Deckung),
 * - Reiter an einer Flanke mit freier Bahn (kein Sumpf, Wald, keine Ruinen davor), gegen viele Schützen auch verteilt,
 * - Kriegsgerät hinten in der Mitte, gern auf dem Hügel,
 * - Nahkämpfer meiden Bahnen durch Sumpf; gegen viele Reiter stehen Speere an den Flanken.
 * Jede Zelle wird bewertet, der Trupp nimmt die beste freie. Etwas Zufall sorgt für Abwechslung.
 */
function placeEnemy(
  rng: Rng,
  units: Loadout[],
  terrain: TerrainId[],
  sc: Scout | null,
  wave: number,
  formation?: Formation,
): SquadPlacement[] {
  const taken = new Map<string, Loadout>();
  const at = (cx: number, cy: number) => taken.get(`${cx},${cy}`);
  const mid2 = GRID - 1; // doppelte Mitte (2·5,5)
  // Reiter-Flanke: die Seite mit der freieren Bahn
  const flankCost = (cols: number[]) => cols.reduce((sum, c) => sum + laneCost(terrain, c, 'reiter'), 0);
  const left = [0, 1, 2, 3];
  const right = [GRID - 1, GRID - 2, GRID - 3, GRID - 4];
  const cavSide = flankCost(left) + rng.int(30) < flankCost(right) + rng.int(30) ? -1 : 1;
  const splitCav = formation === 'flanken' || (formation !== 'keil' && ((sc?.schuetzen ?? 0) >= 40 || rng.int(100) < 25));
  const manyRiders = (sc?.reiter ?? 0) >= 30;
  const jitter = wave <= 2 ? 25 : 10; // frühe Wellen bleiben unberechenbarer

  const score = (l: Loadout, cx: number, cy: number, idx: number): number => {
    const slot = slotOf(l);
    const t = terrain[cy * GRID + cx];
    const center = Math.abs(2 * cx - mid2); // 1..11, klein = Mitte
    let v = rng.int(jitter);
    if (t === T_SWAMP) v -= 45;
    if (slot === 'front') {
      const tough = l.shield || l.armor === 'schwer';
      v += cy === FRONT ? (tough ? 60 : 40) : cy === MID ? 15 : 0;
      v -= Math.floor(center / 2);
      v -= Math.floor(laneCost(terrain, cx, 'fuss') / 8);
      if (t === T_HILL) v += 12;
      if (t === T_FOREST) v += 6;
      // Speere gegen viele Reiter an die Flanken
      if (manyRiders && (unitDef(l).bonusVs.reiter ?? 100) > 100) v += center * 4;
    } else if (slot === 'schuetzen') {
      v += cy === MID ? 30 : cy === BACK ? 22 : 0;
      const shield = at(cx, cy + 1);
      if (shield && slotOf(shield) === 'front')
        v += 30; // direkt hinter eigenen Nahkämpfern
      else if (cy === MID && !at(cx, FRONT)) v -= 15; // ungedeckt
      v -= center * 2;
      if (t === T_HILL) v += 40;
      if (t === T_RUINS) v += 30;
      if (t === T_FOREST) v += 22;
    } else if (slot === 'reiter') {
      v += cy === FRONT ? 20 : cy === MID ? 25 : 5;
      const side = Math.sign(2 * cx - mid2);
      const wantSide = splitCav ? (idx % 2 === 0 ? cavSide : -cavSide) : cavSide;
      v += side === wantSide ? center * 6 : -center * 2;
      v -= Math.floor(laneCost(terrain, cx, 'reiter') / 3);
      if (t === T_FOREST || t === T_RUINS) v -= 45;
    } else {
      v += cy === BACK ? 45 : cy === MID ? 10 : -30;
      v -= center * 4;
      if (t === T_HILL) v += 30;
      if (t === T_FOREST || t === T_RUINS) v -= 40;
    }
    return v + formationScore(formation, slot, cx, cy, center);
  };

  // Reihenfolge: zähe Front, übrige Front, Gerät, Schützen (brauchen die Front), Reiter
  const prio = (l: Loadout) => {
    const s = slotOf(l);
    if (s === 'front') return l.shield || l.armor === 'schwer' ? 0 : 1;
    return s === 'geraet' ? 2 : s === 'schuetzen' ? 3 : 4;
  };
  const order = units.map((l, i) => ({ l, i })).sort((a, b) => prio(a.l) - prio(b.l) || a.i - b.i);
  const out: SquadPlacement[] = [];
  let cavIdx = 0;
  for (const { l } of order) {
    let best: [number, number] | null = null;
    let bestV = -Infinity;
    const idx = slotOf(l) === 'reiter' ? cavIdx++ : 0;
    for (const cy of ENEMY_FRONT_TO_BACK) {
      for (let cx = 0; cx < GRID; cx++) {
        if (at(cx, cy)) continue;
        const v = score(l, cx, cy, idx);
        if (v > bestV) {
          bestV = v;
          best = [cx, cy];
        }
      }
    }
    if (!best) break;
    taken.set(`${best[0]},${best[1]}`, l);
    out.push({ unit: l, cx: best[0], cy: best[1] });
  }
  return out;
}

/**
 * Aufstellung und Befehle der Gegner-KI für die Spielerseite (Test-Bot): das Feld wird
 * gespiegelt, damit die KI wie gewohnt „nach vorn“ plant, danach zurückgespiegelt.
 * Ergebnis in der Reihenfolge von `units`.
 */
export function placeAsPlayer(
  rng: Rng,
  units: Loadout[],
  terrain: TerrainId[],
  wave: number,
): { cx: number; cy: number; orders?: Orders }[] {
  const flip = (cy: number) => GRID - 1 - cy;
  const mirrored = terrain.map((_, i) => terrain[flip(Math.floor(i / GRID)) * GRID + (i % GRID)]);
  const placed = placeEnemy(rng, units, mirrored, null, wave);
  const free = placed.map((p) => ({ p, orders: enemyOrders(rng, p, wave, mirrored) }));
  return units.map((l) => {
    const k = free.findIndex((f) => f.p.unit === l);
    if (k < 0) throw new Error('placeAsPlayer: kein Platz für einen Trupp');
    const { p, orders } = free.splice(k, 1)[0];
    return { cx: p.cx, cy: flip(p.cy), ...(orders ? { orders } : {}) };
  });
}

/**
 * Die Welle, gegen die der Feldzug als Nächstes kämpft. Das Gegnergold ist nie kleiner als `BAL.floorPct`
 * des eigenen Heereswerts plus ungenutztes Gold (Sicherheitsnetz wie in der Kampagne, Dezember 2026).
 * Anwerben und Entlassen tauschen nur Gold gegen Trupps, der Wert und damit die Welle bleiben gleich.
 */
export function currentWave(run: RunState): Wave {
  const budget = withEventPct(Math.max(enemyBudget(run.wave), Math.floor(((armyValue(run) + run.gold) * BAL.floorPct) / 100)), run);
  return generateWave(run.seed, run.wave, run.enemyFaction, run.scouted, { budget });
}

/** Ausgang einer gewonnenen Welle im Wellen-Modus: Gold (mit Relikt-Bonus), nächste Welle,
 *  nach jeder `RELIC_WAVE_EVERY`-ten Welle Relikte zur Wahl, sonst nach jeder `EVENT_WAVE_EVERY`-ten ein Ereignis. */
export function applyWaveWin(run: RunState): { gold: number; relic?: string; relicChoice?: string[]; event?: string } {
  const won = run.wave;
  delete run.nextEnemyPct;
  run.scouted = run.squads.filter((q) => q.cx !== null).map((q) => q.unit);
  run.wave++;
  run.battles++;
  const gold = Math.floor((GOLD_PER_WIN * (100 + relicSum(run, 'goldPct'))) / 100);
  run.gold += gold;
  if (won % RELIC_WAVE_EVERY === 0) return { gold, ...offerRelics(run, won) };
  if (won % EVENT_WAVE_EVERY === 0) return { gold, event: pickEvent(run, won) };
  return { gold };
}
