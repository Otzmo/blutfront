// Vielfältige Schlachten für Vergleichstests der Simulation: alle Trupparten, Banner, Wetter, Sperren und Befehle.
// Bewusst unabhängig von Preisen und Gegner-KI, damit nur echte Änderungen an den Kampfregeln auffallen.
import { ARCH_STATS } from '../../src/content/archetypes';
import { BANNER_IDS, ConditionIdSchema } from '../../src/content/effects';
import { Rng } from '../../src/core/rng';
import * as T from '../../src/core/terrain';
import { GRID, type BattleSetup, type Orders, type SquadPlacement } from '../../src/core/types';

const CONDITIONS = [undefined, ...ConditionIdSchema.options];
const BARRIERS = [(t: T.TerrainId[]) => t, T.addRiver, T.addPalisade, T.addCanyon, T.addTwoRivers, T.addWagons, T.addBarrows, T.addFire];

function randomOrders(rng: Rng): Orders {
  // Reihenfolge und Zufallszahlen wie vor den zweistufigen Befehlen, damit die festgehaltenen Schlachten vergleichbar bleiben.
  const pick = rng.pick(['vorruecken', 'halten', 'warten', 'abstand', 'flanke'] as const);
  const wait = rng.pick([5, 10, 15] as const);
  const move = pick === 'warten' ? 'vorruecken' : pick;
  const orders: Orders = { move, start: pick === 'warten' ? wait : 0 };
  if (move === 'flanke' && rng.int(2)) {
    orders.path = Array.from({ length: 2 * (1 + rng.int(8)) }, () => (rng.int(24) - 12) * 1000);
    orders.pathHold = rng.int(2) === 0;
  }
  return orders;
}

function randomArmy(rng: Rng, enemy: boolean): SquadPlacement[] {
  const cells = rng.shuffle(Array.from({ length: GRID * 3 }, (_, i) => i));
  return Array.from({ length: 1 + rng.int(12) }, (_, id) => {
    const squad: SquadPlacement = {
      id,
      unit: rng.pick(ARCH_STATS).unit,
      cx: cells[id] % GRID,
      cy: Math.floor(cells[id] / GRID) + (enemy ? 0 : 9),
    };
    if (rng.int(4)) squad.orders = randomOrders(rng);
    if (rng.int(3) === 0) squad.vet = rng.int(30);
    if (rng.int(4) === 0) squad.hp = Array.from({ length: 1 + rng.int(9) }, () => 1 + rng.int(1000));
    if (rng.int(4) === 0) squad.banner = rng.pick(BANNER_IDS);
    if (rng.int(8) === 0) squad.auraDmgPct = 10;
    if (rng.int(6) === 0) squad.arrive = 40 + rng.int(200);
    if (rng.int(3) === 0) {
      // `null` hält die Zufallsfolge gleich (früher stand hier der gestrichene Ansturm).
      const bonus = rng.pick(['armorAdd', 'dmgPct', 'hpPct', 'speedPct', null, 'splashPct', 'cdPct'] as const);
      const value = 1 + rng.int(20);
      if (bonus) squad[bonus] = value;
    }
    if (rng.int(8) === 0) squad.rangeAdd = 1000;
    if (id === 0 && rng.int(3) === 0) squad.leader = enemy && rng.int(2) ? 'flee' : 'hold';
    return squad;
  });
}

export function sampleBattle(nr: number): BattleSetup {
  const rng = new Rng(nr * 7919 + 13);
  const terrain = nr % 10 === 9 ? undefined : BARRIERS[nr % BARRIERS.length](T.generateTerrain(nr, 1 + (nr % 9)), nr);
  const condition = CONDITIONS[Math.floor(nr / BARRIERS.length) % CONDITIONS.length];
  return {
    seed: nr,
    sides: [randomArmy(rng, false), randomArmy(rng, true)],
    ...(terrain ? { terrain } : {}),
    ...(condition ? { condition } : {}),
  };
}
