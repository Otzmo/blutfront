// Preis-Balancing der Archetypen: Zufallsheere gleichen Goldes kämpfen gegeneinander (jede Paarung auf beiden Seiten).
// Für jeden Archetyp: Siegquote der Heere, gewichtet mit seinem Goldanteil. Über 50 % = zu billig, unter 50 % = zu teuer.
// Aufruf: npx vite-node scripts/archBalance.ts -- <Schlachten je Runde> <Runden> [Preise als id=preis,...]
import { simulate } from '../src/core/simulate';
import { generateWave } from '../src/core/waves';
import { autoPlace } from '../src/core/autoplace';
import { newRun, placements } from '../src/core/run';
import { Rng, hashInts } from '../src/core/rng';
import { ARCH_STATS } from '../src/content/archetypes';
import { ARCHETYPES } from '../src/core/archetypes';
import type { Loadout } from '../src/core/units';

const args = process.argv.slice(2).filter((a) => a !== '--');
const N = Number(args[0] ?? 200);
const ROUNDS = Number(args[1] ?? 1);
if (args[2])
  for (const kv of args[2].split(',')) {
    const [id, p] = kv.split('=');
    ARCH_STATS.find((a) => a.id === id)!.price = Number(p);
  }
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

function fight(seed: number, a: string[], b: string[]): number {
  // a als Spieler (autoPlace), b als Gegner (Gegner-Aufstellung). 1 = a gewinnt.
  const run = newRun('menschen', seed);
  run.squads = a.map((id, i) => {
    const d = ARCHETYPES.find((x) => x.id === id)!;
    return { id: i + 1, unit: { ...d.unit }, cx: null, cy: null, ...(d.orders ? { orders: { ...d.orders } } : {}) };
  });
  autoPlace(run, true);
  const picks: Loadout[] = b.map((id) => ({ ...ARCHETYPES.find((x) => x.id === id)!.unit }));
  const w = generateWave(seed, 8, 'orks', undefined, true, { picks, budget: 0, maxSquads: 12, salt: seed, noVet: true });
  const r = simulate({ seed, sides: [placements(run), w.squads], terrain: w.terrain });
  return r.winner === 0 ? 1 : r.winner === 1 ? 0 : 0.5;
}

for (let round = 0; round < ROUNDS; round++) {
  const wsum: Record<string, number> = {},
    wwin: Record<string, number> = {};
  const rng = new Rng(hashInts(4242, round));
  const t0 = performance.now();
  for (let k = 0; k < N; k++) {
    const budget = BUDGETS[k % BUDGETS.length];
    const A = army(rng, budget),
      B = army(rng, budget);
    const s = hashInts(k, round, 0x99);
    const ra = (fight(s, A, B) + (1 - fight(s ^ 0x55, B, A))) / 2;
    for (const [arm, res] of [
      [A, ra],
      [B, 1 - ra],
    ] as const) {
      const tot = arm.reduce((x, id) => x + price(id), 0);
      for (const id of arm) {
        wsum[id] = (wsum[id] ?? 0) + price(id) / tot;
        wwin[id] = (wwin[id] ?? 0) + (price(id) / tot) * res;
      }
    }
  }
  console.log(`Runde ${round + 1}: ${N} Paarungen in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  const line: string[] = [];
  for (const a of ARCH_STATS) {
    const wr = wwin[a.id] / wsum[a.id];
    const old = a.price;
    if (round < ROUNDS - 1 || ROUNDS > 1) a.price = Math.max(40, Math.round((old * (1 + 0.8 * (wr - 0.5))) / 5) * 5);
    console.log(`  ${a.id.padEnd(16)} Preis ${String(old).padStart(4)}  Sieg ${(wr * 100).toFixed(1).padStart(5)} %  -> ${a.price}`);
    line.push(`${a.id}=${a.price}`);
  }
  console.log('  ' + line.join(','));
}
