// Gegnerwellen: die KI kauft mit ihrem Gold zufällig ausgerüstete Trupps.
import { hashInts, Rng } from '../sim/rng';
import { generateTerrain, type TerrainId } from '../sim/terrain';
import { ENEMY_ROWS, GRID, MAX_SQUADS, type SquadPlacement } from '../sim/types';
import { allLoadouts, loadoutCost, unitDef, type Faction, type Loadout, type Role } from '../sim/units';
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

export function generateWave(seed: number, wave: number, _faction: Faction): Wave {
  const rng = new Rng(hashInts(seed, wave, 0x3a7e));
  const archetypes: Archetype[] = wave <= 2 ? ['horde', 'schuetzen', 'gemischt'] : ['horde', 'schuetzen', 'sturm', 'gemischt', 'geschuetz'];
  const arch = rng.pick(archetypes);
  const weights = ARCHETYPE_WEIGHTS[arch];
  const budget = enemyBudget(wave);
  // Mit steigender Welle wird die Ausrüstung im Schnitt teurer; bei viel Gold sowieso.
  const targetCost = Math.min(280, Math.max(70 + wave * 9, Math.floor(budget / MAX_SQUADS)));
  const maxMachines = wave < 3 ? 0 : 1 + Math.floor(wave / 5);
  const maxSquads = MAX_SQUADS;

  const chosen: Loadout[] = [];
  let left = budget;
  let machines = 0;
  while (chosen.length < maxSquads) {
    const avail = ALL.filter((l) => {
      const c = loadoutCost(l);
      if (c > left) return false;
      if (l.base === 'geraet' && machines >= maxMachines) return false;
      if (l.base === 'reiter' && wave < 2) return false;
      return true;
    });
    if (avail.length === 0) break;
    const w = avail.map((l) => {
      const c = loadoutCost(l);
      const near = Math.max(4, 100 - Math.abs(c - targetCost));
      return weights[unitDef(l).role] * near;
    });
    const pick = rng.weighted(avail, w);
    chosen.push(pick);
    left -= loadoutCost(pick);
    if (pick.base === 'geraet') machines++;
  }

  // Übriges Gold (Heer voll) macht die Gegner zu Veteranen: mehr Leben und Schaden.
  const spent = budget - left;
  const vet = chosen.length >= maxSquads && spent > 0 ? Math.min(400, Math.floor((left * 100) / spent)) : 0;
  return {
    name: vet > 0 ? `${ARCHETYPE_NAMES[arch]} (Veteranen +${vet}%)` : ARCHETYPE_NAMES[arch],
    budget,
    squads: placeEnemy(rng, chosen).map((s) => (vet > 0 ? { ...s, vet } : s)),
    terrain: generateTerrain(seed, wave),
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

function placeEnemy(rng: Rng, units: Loadout[]): SquadPlacement[] {
  const used = new Set<string>();
  const center = columnsFromCenter();
  const preferredRows: Record<Role, number[]> = {
    nahkampf: [ENEMY_FRONT_TO_BACK[0], ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[2]],
    kavallerie: [ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[0], ENEMY_FRONT_TO_BACK[2]],
    fernkampf: [ENEMY_FRONT_TO_BACK[2], ENEMY_FRONT_TO_BACK[3], ENEMY_FRONT_TO_BACK[1]],
    schwer: [ENEMY_FRONT_TO_BACK[4], ENEMY_FRONT_TO_BACK[5], ENEMY_FRONT_TO_BACK[3]],
  };
  const out: SquadPlacement[] = [];
  // Ein Teil der Truppen leicht nach links oder rechts versetzen, für Abwechslung.
  const shift = rng.int(5) - 2;
  const flankCav = rng.int(2) === 0;
  for (const unit of units) {
    const def = unitDef(unit);
    const rows = preferredRows[def.role];
    let placed = false;
    const colOrder = def.role === 'kavallerie' && flankCav ? [...center].reverse() : center;
    for (const row of [...rows, ...ENEMY_FRONT_TO_BACK]) {
      for (const c0 of colOrder) {
        const c = Math.min(GRID - 1, Math.max(0, c0 + shift));
        const key = `${c},${row}`;
        if (used.has(key)) continue;
        used.add(key);
        out.push({ unit, cx: c, cy: row });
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
  return generateWave(run.seed, run.wave, run.enemyFaction);
}
