// Gegnerwellen: die KI kauft mit ihrem Gold zufällig ausgerüstete Trupps.
import { hashInts, Rng } from '../sim/rng';
import { generateTerrain, type TerrainId } from '../sim/terrain';
import { ENEMY_ROWS, GRID, MAX_GROUPS, MAX_SQUADS, type GroupOrders, type Orders, type SquadPlacement } from '../sim/types';
import { allLoadouts, loadoutCost, unitDef, WEAPONS, type Faction, type Loadout, type Role } from '../sim/units';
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
  if ((w.bonusVs.reiter ?? 100) >= 150 || (l.ranged && (WEAPONS[l.ranged].bonusVs.reiter ?? 100) >= 140)) k += sc.reiter * 2;
  if (d.hunter || l.base === 'reiter') k += sc.schuetzen;
  if (l.armor === 'schwer' && l.base === 'fuss') k += Math.floor(sc.schuetzen / 2);
  if ((w.bonusVs.geraet ?? 100) >= 150 || d.hunter) k += sc.geraet * 2;
  if (w.splash || (d.bonusVs.fuss ?? 100) > 100 || l.base === 'geraet' && d.splash) k += sc.fuss;
  if (l.ranged === 'armbrust' || l.ranged === 'schwere_armbrust' || l.weapon === 'hammer') k += sc.schwer;
  return k;
}

/** Befehle der Gegner-KI, passend zur Einheit. */
function enemyOrders(rng: Rng, l: Loadout, wave: number): Orders | undefined {
  if (wave < 2) return undefined;
  const d = unitDef(l);
  const o: Orders = { target: 'naechster', strict: false, move: 'vorruecken', wait: 10 };
  const roll = rng.int(100);
  if (l.base === 'geraet') {
    if (d.projectile !== 'none') { if (roll < 40) o.target = 'fuss'; }
    else if (roll < 50) o.move = 'flanke';
  } else if (l.ranged) {
    if (roll < 50) o.move = 'abstand';
    if (rng.int(100) < 35) o.target = 'verwundet';
  } else if (l.base === 'reiter') {
    if (d.hunter) { o.target = 'schuetzen'; o.move = roll < 50 ? 'flanke' : 'vorruecken'; }
    else { o.move = roll < 25 ? 'warten' : roll < 50 ? 'flanke' : 'vorruecken'; o.wait = 5; }
  } else {
    const w = WEAPONS[l.weapon];
    if ((w.bonusVs.reiter ?? 100) >= 150) { o.target = 'reiter'; if (roll < 25) o.move = 'stellung'; }
    else if ((w.bonusVs.geraet ?? 100) >= 150) o.target = 'geraet';
    else if (roll < 10) o.move = 'hinterhalt';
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
      ausloeser: rng.int(100) < 50,
    };
    if (!go.beistand && !go.geschlossen && !go.ziel && !go.ausloeser) go.beistand = true;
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

export function generateWave(seed: number, wave: number, _faction: Faction, scouted?: Loadout[]): Wave {
  const rng = new Rng(hashInts(seed, wave, 0x3a7e));
  const archetypes: Archetype[] = wave <= 2 ? ['horde', 'schuetzen', 'gemischt'] : ['horde', 'schuetzen', 'sturm', 'gemischt', 'geschuetz'];
  const arch = rng.pick(archetypes);
  const weights = ARCHETYPE_WEIGHTS[arch];
  const budget = enemyBudget(wave);
  // Mit steigender Welle wird die Ausrüstung im Schnitt teurer; bei viel Gold sowieso.
  const targetCost = Math.min(280, Math.max(70 + wave * 9, Math.floor(budget / MAX_SQUADS)));
  const maxMachines = wave < 3 ? 0 : 1 + Math.floor(wave / 5);
  const maxSquads = MAX_SQUADS;
  // Ab Welle 3 stellt sich der Gegner auf das zuletzt gesichtete Heer ein, später immer stärker.
  const sc = wave >= 3 ? scout(scouted) : null;
  const counterPct = Math.min(100, (wave - 2) * 20);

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
      const base = weights[unitDef(l).role] * near;
      return sc ? Math.floor((base * (100 * (100 - counterPct) + counterWeight(l, sc) * counterPct)) / 10000) : base;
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
    squads: enemyGroups(rng, placeEnemy(rng, chosen).map((s, i) => {
      const orders = enemyOrders(rng, s.unit, wave);
      return { ...s, id: i + 1, ...(vet > 0 ? { vet } : {}), ...(orders ? { orders } : {}) };
    }), wave),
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
    kavallerie: [ENEMY_FRONT_TO_BACK[0], ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[2]],
    fernkampf: [ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[2], ENEMY_FRONT_TO_BACK[0]],
    schwer: [ENEMY_FRONT_TO_BACK[2], ENEMY_FRONT_TO_BACK[1], ENEMY_FRONT_TO_BACK[0]],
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
  return generateWave(run.seed, run.wave, run.enemyFaction, run.scouted);
}
