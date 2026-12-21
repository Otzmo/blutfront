// Spielt viele Kampagnen mit einem einfachen Bot (Menschen), um Startgold und Gegnergold zu prüfen.
// Bot: heilt vor jeder Schlacht, kauft mit dem übrigen Gold zufällig dazu (ohne die Schlacht vorher auszuprobieren),
// wählt den Weg zufällig (Feldlager bevorzugt, wenn verwundet), steigert in der Schmiede einen Trupp.
// Aufruf: npx vite-node scripts/campaignBalance.ts -- <Läufe> [BAL-Werte als key=wert,...] [Preise id=preis,...] [--stufe=…]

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
  randomRival,
  rivalArmy,
} from '../src/core/campaign';
import { archFull, type RivalDef, battleSeed, maxSquads, recruitArchetype, recruitPrice, type RunState } from '../src/core/run';
import { autoPlace } from '../src/core/autoplace';
import { placeAsPlayer } from '../src/core/waves';
import { Rng, hashInts } from '../src/core/rng';
import { archetypeOf } from '../src/core/archetypes';
import type { Loadout } from '../src/core/units';
import { ARCH_STATS } from '../src/content/archetypes';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../src/content/campaign';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const args = argv.filter((a) => !a.startsWith('--stufe=') && !a.startsWith('--prozent='));
const RUNS = Number(args[0] ?? 100);
// Stufe mit --stufe=knappe|kriegsherr|blutfront. Der Bot spielt immer ohne Heldenboni
// und ohne Banner, damit die Messung nur die Stufe zeigt (Wunsch des Nutzers).
const LEVEL = argv.find((a) => a.startsWith('--stufe='))?.slice(8) ?? DEFAULT_DIFFICULTY;
if (!DIFFICULTIES.some((d) => d.id === LEVEL)) throw new Error(`Unbekannte Stufe: ${LEVEL}`);
// Gegnergold der Stufe zum Messen überschreiben: --prozent=120
const PCT = argv.find((a) => a.startsWith('--prozent='));
if (PCT) DIFFICULTIES.find((d) => d.id === LEVEL)!.enemyPct = Number(PCT.slice(10));
if (args[1])
  for (const kv of args[1].split(',')) {
    const [k, v] = kv.split('=');
    (BAL as unknown as Record<string, unknown>)[k] = v.includes('/') ? v.split('/').map(Number) : Number(v);
  }
if (args[2])
  for (const kv of args[2].split(',')) {
    const [id, p] = kv.split('=');
    ARCH_STATS.find((a) => a.id === id)!.price = Number(p);
  }

const RIVAL_NAMES = ['Rivale A', 'Rivale B', 'Rivale C'];

/**
 * Kaufen mit derselben KI wie der Gegner (`rivalArmy`, Wunsch des Nutzers): eine zufällige Kriegsordnung,
 * die Truppart des Helden als Lieblingstruppe, ergänzt das vorhandene Heer, höchstens 3 je Truppart.
 */
function shop(run: RunState, rng: Rng, plan: RivalDef) {
  const free = maxSquads(run) - run.squads.length;
  if (free > 0) {
    const prior = run.squads.filter((q) => !q.leader).map((q) => q.unit);
    const price = (l: Loadout) => recruitPrice(run, archetypeOf(l)!);
    const picks = rivalArmy(rng, run.gold, free, plan, price, run.campaign!.battleNo, prior);
    for (const l of picks) {
      const a = archetypeOf(l)!;
      if (!archFull(run, a.unit)) recruitArchetype(run, a);
    }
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
  const run = newCampaign('menschen', { name: 'Bot', arch: HERO_ARCHS[r % HERO_ARCHS.length], bonuses: [] }, 5000 + r, RIVAL_NAMES, LEVEL);
  const c0 = run.campaign!;
  const plan: RivalDef = { ...randomRival(RIVAL_NAMES, 7000 + r), arch: run.campaign!.leader.arch };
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
    // Einmal kaufen und aufstellen, dann kämpfen: kein Vorwissen über den Ausgang.
    shop(run, rng, plan);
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
  `Stufe ${LEVEL} (${DIFFICULTIES.find((d) => d.id === LEVEL)!.enemyPct} %), ${RUNS} Kampagnen: Siege ${wins} (${Math.round((wins * 100) / RUNS)} %), Festungen genommen R1 ${wonAt[0]} R2 ${wonAt[1]} R3 ${wonAt[2]}, Ø Schlachten ${(battles.reduce((a, b) => a + b, 0) / RUNS).toFixed(1)}`,
);
console.log('Niederlagen:', JSON.stringify(lostAt));
