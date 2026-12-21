// Fairness der Seiten: Zufallsheere gleichen Goldes, beide Seiten stellen mit derselben KI auf
// (Spieler über placeAsPlayer = gespiegelte Gegner-Aufstellung, Gegner über generateWave).
// Jede Paarung zweimal mit getauschten Seiten, dazu Spiegelkämpfe (gleiches Heer auf beiden Seiten).
// Ausgabe: Siegquote der linken Seite (Spieler). 50 % = fair.
// Aufruf: npx vite-node scripts/sideFairness.ts -- <Paarungen>
import { simulate } from '../src/core/simulate';
import { generateWave, placeAsPlayer } from '../src/core/waves';
import { Rng, hashInts } from '../src/core/rng';
import { ARCH_STATS } from '../src/content/archetypes';
import { ARCHETYPES } from '../src/core/archetypes';
import type { SquadPlacement } from '../src/core/types';
import type { Loadout } from '../src/core/units';

const args = process.argv.slice(2).filter((a) => a !== '--');
const N = Number(args[0] ?? 200);
const WAVE = 8;
const BUDGETS = [700, 1300, 2000];
const price = (id: string) => ARCH_STATS.find((a) => a.id === id)!.price;
const unit = (id: string): Loadout => ({ ...ARCHETYPES.find((x) => x.id === id)!.unit });

function army(rng: Rng, budget: number): string[] {
  const out: string[] = [];
  let left = budget;
  for (;;) {
    const avail = ARCHETYPES.filter((a) => price(a.id) <= left && out.filter((x) => x === a.id).length < 3);
    if (!avail.length || out.length >= 12) break;
    const a = avail[rng.int(avail.length)];
    out.push(a.id);
    left -= price(a.id);
  }
  return out;
}

/** 1 = linke Seite (Spieler) gewinnt, 0 = rechte, 0,5 = unentschieden. */
function fight(seed: number, left: string[], right: string[]): number {
  const w = generateWave(seed, WAVE, 'orks', undefined, { picks: right.map(unit), budget: 0, maxSquads: 12, salt: seed, noVet: true });
  const units = left.map(unit);
  const spots = placeAsPlayer(new Rng(seed), units, w.terrain, WAVE);
  const mine: SquadPlacement[] = units.map((u, i) => ({
    unit: u,
    cx: spots[i].cx,
    cy: spots[i].cy,
    ...(spots[i].orders ? { orders: spots[i].orders } : {}),
  }));
  const r = simulate({ seed, sides: [mine, w.squads], terrain: w.terrain });
  return r.winner === 0 ? 1 : r.winner === 1 ? 0 : 0.5;
}

const rng = new Rng(hashInts(4242, N));
const swapped: number[] = [];
const mirror: number[] = [];
for (let k = 0; k < N; k++) {
  const budget = BUDGETS[k % BUDGETS.length];
  const A = army(rng, budget);
  const B = army(rng, budget);
  const s = hashInts(k, 0x99);
  swapped.push(fight(s, A, B), fight(s, B, A));
  mirror.push(fight(s ^ 0x31, A, A));
}
const pct = (v: number[]) => ((v.reduce((a, b) => a + b, 0) * 100) / v.length).toFixed(1);
console.log(
  `Linke Seite (Spieler) gewinnt: getauschte Paarungen ${pct(swapped)} % (${swapped.length}), Spiegelkämpfe ${pct(mirror)} % (${mirror.length})`,
);
