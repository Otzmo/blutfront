import type { ConditionId } from '../sim/effects';
// Gegnerwellen: die KI kauft mit ihrem Gold zufällig ausgerüstete Trupps.
import { hashInts, Rng } from '../sim/rng';
import { generateTerrain, speedPctOn, T_FOREST, T_HILL, T_RUINS, T_SWAMP, TERRAIN, type TerrainId } from '../sim/terrain';
import { ENEMY_ROWS, GRID, MAX_GROUPS, MAX_SQUADS, type GroupOrders, type Orders, type SquadPlacement } from '../sim/types';
import { allLoadouts, loadoutCost, unitDef, WEAPONS, type Faction, type Loadout, type Role } from '../sim/units';
import { ARCHETYPE_LOADOUTS, archetypePrice } from './archetypes';
import { GOLD_PER_WIN, START_GOLD, type RunState } from './run';

type Archetype = 'horde' | 'schuetzen' | 'sturm' | 'gemischt' | 'geschuetz';

const ARCHETYPE_NAMES: Record<Archetype, string> = {
  horde: 'Sturmhaufen',
  schuetzen: 'Schützenlinie',
  sturm: 'Reiterangriff',
  gemischt: 'Kriegsschar',
  geschuetz: 'Belagerungstross',
};

const ARCHETYPE_WEIGHTS: Record<Archetype, Record<Role, number>> = {
  horde: { nahkampf: 7, fernkampf: 2, kavallerie: 1, schwer: 1 },
  schuetzen: { nahkampf: 3, fernkampf: 6, kavallerie: 1, schwer: 1 },
  sturm: { nahkampf: 2, fernkampf: 2, kavallerie: 6, schwer: 1 },
  gemischt: { nahkampf: 4, fernkampf: 3, kavallerie: 2, schwer: 2 },
  geschuetz: { nahkampf: 4, fernkampf: 2, kavallerie: 1, schwer: 4 },
};

export interface Wave {
  name: string;
  budget: number;
  squads: SquadPlacement[];
  terrain: TerrainId[];
  /** Kampagne: Bedingung der Schlacht. */
  condition?: ConditionId;
}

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

const ALL = allLoadouts();

/** Anteile im gesichteten Heer des Spielers (0..100). */
interface Scout { reiter: number; schuetzen: number; geraet: number; fuss: number; schwer: number }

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

/** Wie gut eine Ausrüstung gegen das gesichtete Heer passt (100 = neutral). */
function counterWeight(l: Loadout, sc: Scout): number {
  const d = unitDef(l);
  const w = WEAPONS[l.weapon];
  let k = 100;
  if ((w.bonusVs.reiter ?? 100) > 100 || (l.ranged && (WEAPONS[l.ranged].bonusVs.reiter ?? 100) > 100)) k += sc.reiter * 2;
  if (d.hunter || l.base === 'reiter') k += sc.schuetzen;
  if (l.armor === 'schwer' && l.base === 'fuss') k += Math.floor(sc.schuetzen / 2);
  if (l.shield) k += Math.floor(sc.schuetzen / 2);
  if ((w.bonusVs.geraet ?? 100) >= 150 || d.hunter) k += sc.geraet * 2;
  if (w.splash || (d.bonusVs.fuss ?? 100) > 100 || l.base === 'geraet' && d.splash) k += sc.fuss;
  if (l.ranged === 'armbrust') k += sc.schwer;
  return k;
}

/**
 * Befehle der Gegner-KI, passend zu Einheit, Platz und Gelände:
 * Schützen halten oft Abstand, Reiter an der Flanke umgehen,
 * Reiter in der Mitte warten als Reserve, Nahkämpfer im Wald lauern im Hinterhalt,
 * Speere jagen Reiter, Säbelreiter jagen Schützen (gegen viele Schützen öfter).
 */
function enemyOrders(rng: Rng, q: { unit: Loadout; cx: number; cy: number }, wave: number, terrain: TerrainId[], sc: Scout | null): Orders | undefined {
  if (wave < 2) return undefined;
  const l = q.unit;
  const d = unitDef(l);
  const t = terrain[q.cy * GRID + q.cx];
  const flank = Math.abs(2 * q.cx - (GRID - 1)) >= 6;
  const o: Orders = { target: 'naechster', strict: false, move: 'vorruecken', wait: 10 };
  const roll = rng.int(100);
  if (l.base === 'geraet') {
    if (d.projectile !== 'none') { if (roll < 50) o.target = 'fuss'; if (t === T_HILL || roll >= 70) o.move = 'halten'; }
    else if (flank || roll < 40) o.move = 'flanke';
  } else if (l.ranged) {
    if (roll < 60) o.move = 'abstand';
    const r2 = rng.int(100);
    if ((sc?.reiter ?? 0) >= 30 && (WEAPONS[l.ranged].bonusVs.reiter ?? 100) > 100 && r2 < 60) o.target = 'reiter';
    else if (r2 < 35) o.target = 'verwundet';
  } else if (l.base === 'reiter') {
    const hunt = d.hunter || (sc?.schuetzen ?? 0) >= 35;
    if (hunt) o.target = 'schuetzen';
    if (flank) o.move = roll < 75 ? 'flanke' : 'vorruecken';
    else { o.move = roll < 55 ? 'warten' : 'vorruecken'; o.wait = roll < 25 ? 5 : 10; }
  } else {
    const w = WEAPONS[l.weapon];
    if ((w.bonusVs.reiter ?? 100) > 100 && (sc?.reiter ?? 0) >= 15) { o.target = 'reiter'; if (roll < 30) o.move = 'stellung'; }
    else if ((w.bonusVs.reiter ?? 100) > 100 && roll < 30) o.target = 'reiter';
    else if (t === T_FOREST && roll < 60) o.move = 'hinterhalt';
    else if (roll < 8) o.move = 'hinterhalt';
  }
  return o.target === 'naechster' && o.move === 'vorruecken' ? undefined : o;
}

/** Gegner bildet ab Welle 3 Verbände und stellt Leibwachen für sein Kriegsgerät ab. */
function enemyGroups(rng: Rng, squads: SquadPlacement[], wave: number): SquadPlacement[] {
  if (wave < 3) return squads;
  const maxGroups = Math.min(MAX_GROUPS, wave >= 7 ? 3 : wave >= 5 ? 2 : 1);
  const kind = (q: SquadPlacement) => q.unit.base === 'geraet' ? 'geraet' : q.unit.base === 'reiter' ? 'reiter' : q.unit.ranged ? 'schuetzen' : 'fuss';
  const kinds = ['fuss', 'schuetzen', 'reiter'] as const;
  let g = 0;
  for (const k of kinds) {
    if (g >= maxGroups) break;
    const members = squads.filter((q) => kind(q) === k && !q.group);
    if (members.length < 2 || rng.int(100) < 30) continue;
    g++;
    const pick = members.slice(0, Math.min(6, members.length));
    const go: GroupOrders = {
      beistand: k !== 'schuetzen' ? rng.int(100) < 75 : rng.int(100) < 35,
      geschlossen: k === 'fuss' ? rng.int(100) < 45 : false,
      ziel: k === 'schuetzen' ? rng.int(100) < 70 : rng.int(100) < 25,
    };
    if (!go.beistand && !go.geschlossen && !go.ziel) go.beistand = true;
    for (const q of pick) { q.group = g; q.groupOrders = go; }
  }
  // Leibwache: ein Nahkampftrupp ohne Verband schützt Kriegsgerät oder Schützen.
  for (const ward of squads) {
    if (kind(ward) !== 'geraet' && !(kind(ward) === 'schuetzen' && wave >= 5)) continue;
    if (rng.int(100) >= 45) continue;
    let best: SquadPlacement | null = null;
    let bestD = Infinity;
    for (const q of squads) {
      if (kind(q) !== 'fuss' || q.group || q.guard !== undefined) continue;
      const d = (q.cx - ward.cx) ** 2 + (q.cy - ward.cy) ** 2;
      if (d < bestD) { bestD = d; best = q; }
    }
    if (best) best.guard = ward.id;
  }
  return squads;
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
}

export function generateWave(seed: number, wave: number, _faction: Faction, scouted?: Loadout[], onlyArchetypes = false, opts: WaveOpts = {}): Wave {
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
  const price = opts.price ?? (onlyArchetypes ? archetypePrice : loadoutCost);
  const chosen: Loadout[] = [];
  let left = budget;
  let machines = 0;
  while (chosen.length < maxSquads) {
    const avail = (onlyArchetypes ? ARCHETYPE_LOADOUTS : ALL).filter((l) => {
      const c = price(l);
      if (c > left) return false;
      if (l.base === 'geraet' && machines >= maxMachines) return false;
      if (l.base === 'reiter' && wave < 2) return false;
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
    name: vet > 0 ? `${ARCHETYPE_NAMES[arch]} (Veteranen +${vet}%)` : ARCHETYPE_NAMES[arch],
    budget,
    squads: enemyGroups(rng, placeEnemy(rng, chosen, terrain, sc, wave).map((s, i) => {
      const orders = enemyOrders(rng, s, wave, terrain, sc);
      return { ...s, id: i + 1, ...(vet > 0 ? { vet } : {}), ...(orders ? { orders } : {}) };
    }), wave),
    terrain,
  };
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
function placeEnemy(rng: Rng, units: Loadout[], terrain: TerrainId[], sc: Scout | null, wave: number): SquadPlacement[] {
  const taken = new Map<string, Loadout>();
  const at = (cx: number, cy: number) => taken.get(`${cx},${cy}`);
  const mid2 = GRID - 1; // doppelte Mitte (2·5,5)
  // Reiter-Flanke: die Seite mit der freieren Bahn
  const flankCost = (cols: number[]) => cols.reduce((sum, c) => sum + laneCost(terrain, c, 'reiter'), 0);
  const left = [0, 1, 2, 3];
  const right = [GRID - 1, GRID - 2, GRID - 3, GRID - 4];
  const cavSide = flankCost(left) + rng.int(30) < flankCost(right) + rng.int(30) ? -1 : 1;
  const splitCav = (sc?.schuetzen ?? 0) >= 40 || rng.int(100) < 25;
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
      if (manyRiders && (WEAPONS[l.weapon].bonusVs.reiter ?? 100) > 100) v += center * 4;
    } else if (slot === 'schuetzen') {
      v += cy === MID ? 30 : cy === BACK ? 22 : 0;
      const shield = at(cx, cy + 1);
      if (shield && slotOf(shield) === 'front') v += 30; // direkt hinter eigenen Nahkämpfern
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
    return v;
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
        if (v > bestV) { bestV = v; best = [cx, cy]; }
      }
    }
    if (!best) break;
    taken.set(`${best[0]},${best[1]}`, l);
    out.push({ unit: l, cx: best[0], cy: best[1] });
  }
  return out;
}

/** Die Welle, gegen die der Feldzug als Nächstes kämpft. */
export function currentWave(run: RunState): Wave {
  return generateWave(run.seed, run.wave, run.enemyFaction, run.scouted, !!run.archetypes);
}
