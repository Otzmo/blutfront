// Spielt viele Kampagnen mit einem einfachen Bot (Menschen), um Startgold und Gegnergold zu prüfen.
// Bot: heilt vor jeder Schlacht, kauft mehrere zufällige Heere gegen die sichtbare Gegnerarmee und nimmt das beste,
// wählt den Weg zufällig (Feldlager bevorzugt, wenn verwundet), steigert in der Schmiede einen Trupp.
// Aufruf: npx vite-node scripts/campaignBalance.ts -- <Läufe> <Versuche> [BAL-Werte als key=wert,...] [Preise id=preis,...]

import { simulate } from '../src/core/simulate';
import {
  chooseBanner,
  sellBanner,
  applyCampaignResult,
  BAL,
  campaignPlacements,
  campaignWave,
  enterNode,
  healAll,
  healCost,
  HERO_ARCHS,
  isBattle,
  newCampaign,
  nodeAt,
  promote,
  reachable,
  missingPermille,
} from '../src/core/campaign';
import { battleSeed, maxSquads, recruitArchetype, recruitPrice, type RunState } from '../src/core/run';
import { autoPlace } from '../src/core/autoplace';
import { placeAsPlayer } from '../src/core/waves';
import { Rng, hashInts } from '../src/core/rng';
import { ARCHETYPES } from '../src/core/archetypes';
import { ARCH_STATS } from '../src/content/archetypes';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../src/content/campaign';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const args = argv.filter((a) => !a.startsWith('--stufe='));
const RUNS = Number(args[0] ?? 40);
const TRIES = Number(args[1] ?? 4);
// Stufe mit --stufe=knappe|kriegsherr|blutfront. Der Bot spielt immer ohne Heldenboni
// und ohne Banner, damit die Messung nur die Stufe zeigt (Wunsch des Nutzers).
const LEVEL = argv.find((a) => a.startsWith('--stufe='))?.slice(8) ?? DEFAULT_DIFFICULTY;
if (!DIFFICULTIES.some((d) => d.id === LEVEL)) throw new Error(`Unbekannte Stufe: ${LEVEL}`);
if (args[2])
  for (const kv of args[2].split(',')) {
    const [k, v] = kv.split('=');
    (BAL as unknown as Record<string, unknown>)[k] = v.includes('/') ? v.split('/').map(Number) : Number(v);
  }
if (args[3])
  for (const kv of args[3].split(',')) {
    const [id, p] = kv.split('=');
    ARCH_STATS.find((a) => a.id === id)!.price = Number(p);
  }

const clone = (r: RunState): RunState => JSON.parse(JSON.stringify(r));

const RIVAL_NAMES = ['Rivale A', 'Rivale B', 'Rivale C'];

function shop(run: RunState, rng: Rng) {
  for (;;) {
    const avail = ARCHETYPES.filter((a) => recruitPrice(run, a) <= run.gold);
    if (!avail.length || run.squads.length >= maxSquads(run)) break;
    recruitArchetype(run, avail[rng.int(avail.length)]);
  }
  placeBot(run, rng);
}

/**
 * Aufstellung wie ein guter Spieler: dieselbe Aufstellungs- und Befehls-KI wie die Gegner
 * (`placeAsPlayer`). Der Held steht hinten in der Mitte (einfache Automatik), wie beim Rivalen.
 */
function placeBot(run: RunState, rng: Rng) {
  const w = campaignWave(run);
  const wave = Math.min(12, 2 + run.campaign!.battleNo);
  const army = run.squads.filter((q) => !q.leader);
  const spots = placeAsPlayer(
    rng,
    army.map((q) => q.unit),
    w.terrain,
    wave,
  );
  for (const q of run.squads) {
    q.cx = null;
    q.cy = null;
    delete q.orders;
  }
  army.forEach((q, i) => {
    q.cx = spots[i].cx;
    q.cy = spots[i].cy;
    if (spots[i].orders) q.orders = spots[i].orders;
  });
  autoPlace(run); // nur noch der Held: hinten, möglichst mittig
}

function fight(run: RunState) {
  const w = campaignWave(run);
  return simulate({
    seed: battleSeed(run),
    sides: [campaignPlacements(run), w.squads],
    terrain: w.terrain,
    ...(w.condition ? { condition: w.condition } : {}),
  });
}

const wonAt: number[] = [0, 0, 0];
const lostAt: Record<string, number> = {};
let wins = 0;
const battles: number[] = [];
const firstLoss: number[] = [];
for (let r = 0; r < RUNS; r++) {
  const rng = new Rng(hashInts(9001, r));
  let run = newCampaign('menschen', { name: 'Bot', arch: HERO_ARCHS[r % HERO_ARCHS.length], bonuses: [] }, 5000 + r, RIVAL_NAMES, LEVEL);
  const c0 = run.campaign!;
  let alive = true;
  while (alive && !run.campaign!.won) {
    const c = run.campaign!;
    const opts = reachable(c);
    const hurt = run.squads.some((q) => missingPermille(q) > 300);
    const pref = opts.filter(([s, n]) => nodeAt(c, s, n).t === (hurt ? 'lager' : 'dorf'));
    const [s, n] = pref.length ? pref[0] : opts[rng.int(opts.length)];
    const nd = nodeAt(c, s, n);
    enterNode(run, s, n);
    if (nd.t === 'schmiede') {
      const q = run.squads.filter((x) => !x.leader);
      if (q.length) promote(q[rng.int(q.length)]);
    }
    if (!isBattle(nd.t)) continue;
    // heilen, soweit Gold reicht
    for (const q of run.squads) {
      const hc = healCost(q);
      if (hc && hc <= run.gold) {
        run.gold -= hc;
        delete q.hp;
      }
    }
    let best: { run: RunState; score: number } | null = null;
    for (let k = 0; k < TRIES; k++) {
      const t = clone(run);
      shop(t, rng);
      const res = fight({ ...t, battles: t.battles + 1000 + k });
      const score = (res.winner === 0 ? 100000 : 0) + res.survivors[0] * 10 - res.survivors[1] * 10;
      if (!best || score > best.score) best = { run: t, score };
    }
    run = best!.run;
    const res = fight(run);
    const out = applyCampaignResult(run, res);
    if (!out.win) {
      alive = false;
      const key = `R${c.region + 1} ${nd.t}`;
      lostAt[key] = (lostAt[key] ?? 0) + 1;
      firstLoss.push(c.battleNo);
      break;
    }
    const cc = run.campaign!;
    if (out.regionDone) wonAt[cc.region - (cc.won ? 0 : 1)]++;
    // Ohne Banner: Beute sofort verkaufen, wie ein Spieler, der keine Banner trägt.
    if (out.bannerChoice) chooseBanner(run, out.bannerChoice[0]);
    for (const b of [...(run.campaign!.banners ?? [])]) sellBanner(run, b);
    if (out.regionDone) healAll(run);
  }
  battles.push(run.campaign!.battleNo);
  if (run.campaign!.won) wins++;
  void c0;
}
console.log(
  `BAL ${JSON.stringify({ startGold: BAL.startGold, enemyBase: BAL.enemyBase, enemyPer: BAL.enemyPer, hardStr: BAL.hardStr, bossStr: BAL.bossStr })}`,
);
console.log(
  `Stufe ${LEVEL}, ${RUNS} Kampagnen: Siege ${wins} (${Math.round((wins * 100) / RUNS)} %), Festungen genommen R1 ${wonAt[0]} R2 ${wonAt[1]} R3 ${wonAt[2]}, Ø Schlachten ${(battles.reduce((a, b) => a + b, 0) / RUNS).toFixed(1)}`,
);
console.log('Niederlagen:', JSON.stringify(lostAt));
