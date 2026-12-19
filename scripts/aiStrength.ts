// Stärke der Gegner-Aufstellung und -Befehle: Zufallsheere gleichen Goldes, der Spieler stellt automatisch auf
// (wie ein einfacher Spieler), der Gegner mit seiner KI (placeEnemy + enemyOrders). Gleiche Heere auf beiden
// Seiten getauscht, damit nur Aufstellung und Befehle zählen. Ausgabe: Siegquote der KI (50 % = so gut wie autoPlace).
// Aufruf: npx vite-node scripts/aiStrength.ts -- <Paarungen> [Welle für die Befehle, Standard 8]
import { simulate } from '../src/core/simulate';
import { generateWave } from '../src/core/waves';
import { autoPlace } from '../src/core/autoplace';
import { newRun, placements } from '../src/core/run';
import { Rng, hashInts } from '../src/core/rng';
import { ARCH_STATS } from '../src/content/archetypes';
import { ARCHETYPES } from '../src/core/archetypes';
import type { Loadout } from '../src/core/units';

const args = process.argv.slice(2).filter((a) => a !== '--');
const N = Number(args[0] ?? 300);
const WAVE = Number(args[1] ?? 8);
const BUDGETS = [700, 1300, 2000];
const price = (id: string) => ARCH_STATS.find((a) => a.id === id)!.price;

function army(rng: Rng, budget: number): string[] {
  const out: string[] = [];
  let left = budget;
  for (;;) {
    const avail = ARCHETYPES.filter(
      (a) =>
        price(a.id) <= left &&
        out.filter((x) => x === a.id).length < 4 &&
        !(a.unit.base === 'geraet' && out.filter((x) => x === a.id).length >= 2),
    );
    if (!avail.length || out.length >= 12) break;
    const a = avail[rng.int(avail.length)];
    out.push(a.id);
    left -= price(a.id);
  }
  return out;
}

/** 1 = KI gewinnt, 0 = Spieler gewinnt, 0,5 = unentschieden. */
function fight(seed: number, player: string[], ai: string[]): number {
  const run = newRun('menschen', seed);
  run.squads = player.map((id, i) => ({ id: i + 1, unit: { ...ARCHETYPES.find((x) => x.id === id)!.unit }, cx: null, cy: null }));
  autoPlace(run, true);
  const picks: Loadout[] = ai.map((id) => ({ ...ARCHETYPES.find((x) => x.id === id)!.unit }));
  const w = generateWave(seed, WAVE, 'orks', undefined, true, { picks, budget: 0, maxSquads: 12, salt: seed, noVet: true });
  const r = simulate({ seed, sides: [placements(run), w.squads], terrain: w.terrain });
  return r.winner === 1 ? 1 : r.winner === 0 ? 0 : 0.5;
}

const rng = new Rng(hashInts(9191, N));
const byBudget: Record<number, number[]> = {};
const t0 = performance.now();
for (let k = 0; k < N; k++) {
  const budget = BUDGETS[k % BUDGETS.length];
  const A = army(rng, budget);
  const B = army(rng, budget);
  const s = hashInts(k, 0x77);
  (byBudget[budget] ??= []).push(fight(s, A, B), fight(s ^ 0x55, B, A));
}
const all = Object.values(byBudget).flat();
const pct = (v: number[]) => ((v.reduce((a, b) => a + b, 0) * 100) / v.length).toFixed(1);
console.log(`KI-Siegquote ${pct(all)} % aus ${all.length} Schlachten (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
for (const [b, v] of Object.entries(byBudget)) console.log(`  ${b} Gold: ${pct(v)} %`);
