// Gegnerwellen aus einem Punktebudget erzeugen.
import { hashInts, Rng } from '../sim/rng';
import { ENEMY_ROWS, GRID, type SquadPlacement, type UnitMods } from '../sim/types';
import { FACTION_UNITS, UNITS, type Faction, type Role, type UnitKind } from '../sim/units';
import { isBoss, type RunState } from './run';

type Archetype = 'horde' | 'schuetzen' | 'sturm' | 'gemischt' | 'schwer';

const ARCHETYPE_NAMES: Record<Archetype, string> = {
  horde: 'Sturmhaufen',
  schuetzen: 'Schützenlinie',
  sturm: 'Reiterangriff',
  gemischt: 'Kriegsschar',
  schwer: 'Schweres Geschütz',
};

const ARCHETYPE_WEIGHTS: Record<Archetype, Record<Role, number>> = {
  horde: { nahkampf: 7, fernkampf: 2, kavallerie: 1, schwer: 1 },
  schuetzen: { nahkampf: 3, fernkampf: 6, kavallerie: 1, schwer: 1 },
  sturm: { nahkampf: 2, fernkampf: 2, kavallerie: 6, schwer: 1 },
  gemischt: { nahkampf: 4, fernkampf: 3, kavallerie: 2, schwer: 2 },
  schwer: { nahkampf: 4, fernkampf: 2, kavallerie: 1, schwer: 4 },
};

export interface Wave {
  name: string;
  boss: boolean;
  budget: number;
  squads: SquadPlacement[];
}

export function waveBudget(wave: number, difficulty: number): number {
  const base = 260 + (wave - 1) * 75 + Math.round(Math.pow(wave, 1.5) * 6);
  const diff = 1 + 0.12 * (difficulty - 1);
  const boss = isBoss(wave) ? (wave === 5 ? 1.15 : 1.3) : 1;
  return Math.round(base * diff * boss);
}

export function waveMods(wave: number, difficulty: number): UnitMods {
  const growth = (wave - 1) * difficulty;
  return { hpPct: 100 + growth, dmgPct: 100 + growth, armor: difficulty >= 4 && wave >= 5 ? 1 : 0, speedPct: 100, extra: 0 };
}

export function generateWave(seed: number, wave: number, difficulty: number, faction: Faction, buff = 0): Wave {
  const rng = new Rng(hashInts(seed, wave, 0x3a7e));
  const boss = isBoss(wave);
  const kinds = FACTION_UNITS[faction];
  const archetypes: Archetype[] = wave <= 2 ? ['horde', 'schuetzen', 'gemischt'] : ['horde', 'schuetzen', 'sturm', 'gemischt', 'schwer'];
  const arch = boss ? 'schwer' : rng.pick(archetypes);
  const weights = ARCHETYPE_WEIGHTS[arch];
  const budget = waveBudget(wave, difficulty);

  const chosen: UnitKind[] = [];
  let left = budget;
  if (boss) {
    // Kern des Boss-Heeres: schwere Einheit, sonst die teuerste Truppe (zwei Trupps)
    const heavy = kinds.find((k) => UNITS[k].role === 'schwer');
    const core = heavy ?? kinds.reduce((a, b) => (UNITS[b].cost > UNITS[a].cost ? b : a));
    for (let n = heavy ? 1 : 2; n > 0; n--) { chosen.push(core); left -= UNITS[core].cost; }
  }
  const minCost = Math.min(...kinds.map((k) => UNITS[k].cost));
  while (left >= minCost) {
    // Schwere Einheiten erst ab Welle 3, Reiter ab Welle 2.
    const avail = kinds.filter((k) => {
      const d = UNITS[k];
      if (d.cost > left) return false;
      if (d.role === 'schwer' && wave < 3) return false;
      if (d.role === 'kavallerie' && wave < 2) return false;
      if (d.cost >= 150 && wave < 2) return false;
      return true;
    });
    if (avail.length === 0) break;
    const k = rng.weighted(avail, avail.map((a) => weights[UNITS[a].role]));
    chosen.push(k);
    left -= UNITS[k].cost;
  }

  const mods = waveMods(wave, difficulty);
  mods.hpPct += buff;
  mods.dmgPct += buff;
  const squads = placeEnemy(rng, chosen).map((p) => ({ ...p, mods }));
  return {
    name: boss ? (wave === 10 ? 'Der Kriegsherr' : 'Vorhut des Kriegsherrn') : ARCHETYPE_NAMES[arch],
    boss,
    budget,
    squads,
  };
}

// Reihen von vorne (zum Spieler) nach hinten.
const ENEMY_FRONT_TO_BACK = [...ENEMY_ROWS].reverse();

function columnsFromCenter(): number[] {
  const cols: number[] = [];
  const mid = GRID / 2;
  for (let d = 0; d < GRID; d++) {
    const a = mid - 1 - Math.floor(d / 2) * 1;
    const b = mid + Math.floor(d / 2);
    const c = d % 2 === 0 ? a : b;
    if (c >= 0 && c < GRID && !cols.includes(c)) cols.push(c);
  }
  for (let c = 0; c < GRID; c++) if (!cols.includes(c)) cols.push(c);
  return cols;
}

function placeEnemy(rng: Rng, kinds: UnitKind[]): Omit<SquadPlacement, 'mods'>[] {
  const used = new Set<string>();
  const center = columnsFromCenter();
  const preferredRows: Record<Role, number[]> = {
    nahkampf: [ENEMY_FRONT_TO_BACK[0], ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[2]],
    kavallerie: [ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[0], ENEMY_FRONT_TO_BACK[2]],
    fernkampf: [ENEMY_FRONT_TO_BACK[2], ENEMY_FRONT_TO_BACK[3], ENEMY_FRONT_TO_BACK[1]],
    schwer: [ENEMY_FRONT_TO_BACK[4], ENEMY_FRONT_TO_BACK[5], ENEMY_FRONT_TO_BACK[3]],
  };
  const out: Omit<SquadPlacement, 'mods'>[] = [];
  // Ein Teil der Truppen leicht nach links oder rechts versetzen, für Abwechslung.
  const shift = rng.int(5) - 2;
  const flankCav = rng.int(2) === 0;
  for (const kind of kinds) {
    const def = UNITS[kind];
    let rows = preferredRows[def.role];
    let placed = false;
    const colOrder = def.role === 'kavallerie' && flankCav ? [...center].reverse() : center;
    for (const row of [...rows, ...ENEMY_FRONT_TO_BACK]) {
      for (const c0 of colOrder) {
        const c = Math.min(GRID - 1, Math.max(0, c0 + shift));
        const key = `${c},${row}`;
        if (used.has(key)) continue;
        used.add(key);
        out.push({ kind, cx: c, cy: row });
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return out;
}

/** Die Welle, gegen die der Feldzug als Nächstes kämpft. */
export function currentWave(run: RunState): Wave {
  return generateWave(run.seed, run.wave, run.difficulty, run.enemyFaction, run.nextWaveBuff ?? 0);
}
