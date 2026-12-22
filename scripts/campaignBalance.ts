// Fester Messbefehl fürs Balancing der Kampagne: Siegquote des Bots je Stufe, als Anfänger und mit allem freigeschaltet,
// mit Ampel gegen die Ziele. Ablauf und Regeln: docs/decisions/009-balancing.md.
// NUR AUF AUSDRÜCKLICHEN AUFTRAG DES NUTZERS als Messung starten. Probelauf (zählt nicht): --laeufe=4
//
// Aufruf: npm run balance:kampagne -- [--laeufe=400] [--start=2000] [--gegnergold=120,128,136]
//   --laeufe      Kampagnen je Feld der Tabelle; unter 400 gilt es als Probelauf ohne Ampel
//   --start       erste Startzahl; gleiche Startzahl und gleiche Spielwerte = genau gleiches Ergebnis
//   --gegnergold  Gegnergold der drei Stufen nur für diese Messung überschreiben (ändert nichts am Spiel)
//
// Der Bot heilt vor jeder Schlacht, kauft und stellt auf wie die Gegner-KI, kauft mit vollem Heer Veteranenränge und
// wählt Weg, Ereignisse, Relikte, Richtungen und Bannerträger zufällig. Er kennt den Ausgang der Schlacht vorher nicht.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BANNER_IDS, BANNERS } from '../src/content/effects';
import { EVENT_BY_ID } from '../src/content/events';
import { RELICS } from '../src/content/relics';
import { SPECS } from '../src/content/specs';
import { archetypeOf } from '../src/core/archetypes';
import {
  applyCampaignResult,
  buyPromotion,
  campaignPlacements,
  campaignWave,
  carryBanner,
  chooseBanner,
  DIFFICULTIES,
  enterNode,
  healCost,
  HERO_ARCHS,
  isBattle,
  missingPermille,
  newCampaign,
  nodeAt,
  promote,
  promoteCost,
  randomRival,
  reachable,
  rivalArmy,
  squadValueFull,
} from '../src/core/campaign';
import { canChooseEvent, chooseEvent } from '../src/core/events';
import { loadProfile, memoryProfileStore, saveProfile, useProfileStore } from '../src/core/profile';
import { chooseRelic, relicSum } from '../src/core/relics';
import { hashInts, Rng } from '../src/core/rng';
import { archFull, battleSeed, maxSquads, recruitArchetype, recruitPrice, type RivalDef, type RunState } from '../src/core/run';
import { simulate } from '../src/core/simulate';
import { canChooseSpec, chooseSpec, specsOf } from '../src/core/specs';
import { placeAsPlayer } from '../src/core/waves';

/** Ziele des Nutzers (22. Dezember 2026): Siegquote in Prozent. Nur er verschiebt sie. */
const GOALS = {
  anfaenger: { knappe: 30, kriegsherr: 20, blutfront: 10 },
  alles: { knappe: 50, kriegsherr: 40, blutfront: 30 },
} as const;
/** Erlaubte Abweichung in Punkten. */
const TOLERANCE = 5;
/** So viele Kampagnen je Feld braucht eine gültige Messung. */
const FULL_RUNS = 400;
/** Arbeitspaket eines Teilprozesses. */
const CHUNK = 25;

type Level = keyof (typeof GOALS)['alles'];
type Player = keyof typeof GOALS;
const LEVELS: Level[] = ['knappe', 'kriegsherr', 'blutfront'];
const LEVEL_NAMES: Record<Level, string> = { knappe: 'Knappe', kriegsherr: 'Kriegsherr', blutfront: 'Blutfront' };
const PLAYERS: Player[] = ['anfaenger', 'alles'];
/** Heldenboni des Bots: die freien bzw. die beiden stärksten zum Freischalten. */
const BONUSES: Record<Player, string[]> = { anfaenger: ['schaden', 'leben'], alles: ['eifer', 'berserker'] };
const RIVAL_NAMES = ['A', 'B', 'C'];

/** Profil des Bots: nichts oder alles freigeschaltet. Nur im Arbeitsspeicher. */
function setProfile(player: Player) {
  useProfileStore(memoryProfileStore());
  if (player === 'anfaenger') return;
  const p = loadProfile();
  p.banners = { menschen: [...BANNER_IDS], orks: [] };
  p.relics = { menschen: RELICS.map((r) => r.id), orks: [] };
  p.specs = { menschen: SPECS.map((s) => s.id), orks: [] };
  saveProfile(p);
}

/** Ein angebotenes Relikt zufällig nehmen. */
function takeRelic(run: RunState, choice: Rng) {
  if (run.relicChoice) chooseRelic(run, run.relicChoice[choice.int(run.relicChoice.length)]);
}

/** Zum nächsten Ort ziehen (verwundet lieber ins Lager, sonst ins Dorf). Wahr, wenn dort eine Schlacht wartet. */
function travel(run: RunState, rng: Rng, choice: Rng): boolean {
  const c = run.campaign!;
  const opts = reachable(c);
  const hurt = run.squads.some((q) => missingPermille(q) > 300);
  const pref = opts.filter(([s, n]) => nodeAt(c, s, n).t === (hurt ? 'lager' : 'dorf'));
  const [stage, node] = pref.length ? pref[0] : opts[rng.int(opts.length)];
  const { t } = nodeAt(c, stage, node);
  enterNode(run, stage, node);
  if (run.event) {
    const open = EVENT_BY_ID.get(run.event)!
      .choices.map((_, i) => i)
      .filter((i) => canChooseEvent(run, i));
    if (open.length) chooseEvent(run, open[choice.int(open.length)]);
    else delete run.event;
    takeRelic(run, choice);
  }
  if (t === 'schmiede') {
    const q = run.squads.filter((sq) => !sq.leader);
    if (q.length) promote(q[rng.int(q.length)]);
    delete c.forge;
  }
  return isBattle(t);
}

/** Feldlager: heilen, anwerben, Ränge kaufen, Richtungen und Banner vergeben. */
function prepare(run: RunState, plan: RivalDef, rng: Rng, choice: Rng) {
  const c = run.campaign!;
  for (const q of run.squads) {
    const cost = healCost(q, c.leader, relicSum(run, 'healOffPct'));
    if (cost && cost <= run.gold) {
      run.gold -= cost;
      delete q.hp;
    }
  }
  const free = maxSquads(run) - run.squads.length;
  if (free > 0) {
    const prior = run.squads.filter((q) => !q.leader).map((q) => q.unit);
    for (const l of rivalArmy(rng, run.gold, free, plan, (u) => recruitPrice(run, archetypeOf(u)!), c.battleNo, prior)) {
      const a = archetypeOf(l)!;
      if (!archFull(run, a.unit)) recruitArchetype(run, a);
    }
  }
  if (run.squads.length >= maxSquads(run))
    for (const q of [...run.squads].sort((a, b) => squadValueFull(b) - squadValueFull(a))) while (promoteCost(q) && buyPromotion(run, q));
  for (const q of run.squads) {
    if (!canChooseSpec(q)) continue;
    // Beim Anfänger ist keine Richtung freigeschaltet, dann bleibt die Wahl ohne Wirkung.
    const specs = specsOf(archetypeOf(q.unit)!.id);
    chooseSpec(run, q, specs[choice.int(specs.length)].id);
  }
  for (const b of c.banners ?? []) {
    if (run.squads.some((q) => q.banner === b)) continue;
    const { arch } = BANNERS[b];
    const bearers = run.squads.filter((q) => !q.banner && !q.leader && (!arch || archetypeOf(q.unit)?.id === arch));
    if (bearers.length) carryBanner(run, bearers[choice.int(bearers.length)], b);
  }
}

/** Aufstellen mit der KI der Gegner und kämpfen. */
function fight(run: RunState, rng: Rng) {
  const w = campaignWave(run);
  const wave = Math.min(12, 2 + run.campaign!.battleNo);
  const spots = placeAsPlayer(
    rng,
    run.squads.map((q) => q.unit),
    w.terrain,
    wave,
  );
  run.squads.forEach((q, i) => {
    q.cx = spots[i].cx;
    q.cy = spots[i].cy;
    delete q.orders;
    if (spots[i].orders) q.orders = spots[i].orders;
  });
  return simulate({
    seed: battleSeed(run),
    sides: [campaignPlacements(run), w.squads],
    terrain: w.terrain,
    ...(w.condition ? { condition: w.condition } : {}),
  });
}

/** Eine ganze Kampagne spielen. Wahr = gewonnen. */
function playCampaign(level: Level, player: Player, r: number): boolean {
  const rng = new Rng(hashInts(9001, r));
  const choice = new Rng(hashInts(77, r));
  const hero = { name: 'Bot', arch: HERO_ARCHS[r % HERO_ARCHS.length], bonuses: BONUSES[player] };
  const run = newCampaign('menschen', hero, 5000 + r, RIVAL_NAMES, level);
  const plan: RivalDef = { ...randomRival(RIVAL_NAMES, 7000 + r), arch: hero.arch };
  while (!run.campaign!.won) {
    if (!travel(run, rng, choice)) continue;
    prepare(run, plan, rng, choice);
    const out = applyCampaignResult(run, fight(run, rng));
    if (!out.win) return false;
    takeRelic(run, choice);
    if (out.bannerChoice) chooseBanner(run, out.bannerChoice[0]);
  }
  return true;
}

// ---------- Aufruf ----------
const argv = process.argv.slice(2).filter((a) => a !== '--');
const unknown = argv.filter((a) => !/^--(laeufe|start|gegnergold|teil)=/.test(a));
if (unknown.length) throw new Error(`Unbekannte Angabe: ${unknown.join(' ')}`);
const option = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
function wholeNumber(name: string, text: string, min: number): number {
  const n = Number(text);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${name}: ganze Zahl ab ${min} erwartet, nicht „${text}“`);
  return n;
}
const runs = wholeNumber('laeufe', option('laeufe') ?? String(FULL_RUNS), 1);
const start = wholeNumber('start', option('start') ?? '2000', 0);
const gold = option('gegnergold');
if (gold) {
  const values = gold.split(',').map((v) => wholeNumber('gegnergold', v, 1));
  if (values.length !== LEVELS.length) throw new Error('--gegnergold braucht drei Werte, zum Beispiel 120,128,136');
  LEVELS.forEach((l, i) => (DIFFICULTIES.find((d) => d.id === l)!.enemyPct = values[i]));
}
const enemyPct = (l: Level) => DIFFICULTIES.find((d) => d.id === l)!.enemyPct;

interface Part {
  level: Level;
  player: Player;
  from: number;
  count: number;
}

/** Ein Arbeitspaket in einem eigenen Prozess rechnen (nutzt alle Prozessorkerne). Ergebnis: Zahl der Siege. */
function runPart(p: Part): Promise<number> {
  const viteNode = fileURLToPath(new URL('../node_modules/vite-node/vite-node.mjs', import.meta.url));
  const args = [viteNode, fileURLToPath(import.meta.url), '--', `--teil=${p.level},${p.player},${p.from},${p.count}`];
  if (gold) args.push(`--gegnergold=${gold}`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d) => (text += d));
    child.on('error', reject);
    child.on('close', (code) => {
      const wins = /^SIEGE (\d+)$/m.exec(text)?.[1];
      if (code === 0 && wins !== undefined) resolve(Number(wins));
      else reject(new Error(`Teilmessung ${p.level}/${p.player} ab ${p.from} fehlgeschlagen (Code ${code})`));
    });
  });
}

async function measure() {
  const parts: Part[] = [];
  for (const level of LEVELS)
    for (const player of PLAYERS)
      for (let k = 0; k < runs; k += CHUNK) parts.push({ level, player, from: start + k, count: Math.min(CHUNK, runs - k) });
  const wins = new Map<string, number>();
  const queue = [...parts];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const key = `${p.level} ${p.player}`;
      const won = await runPart(p);
      wins.set(key, (wins.get(key) ?? 0) + won);
    }
  };
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), parts.length) }, worker));

  const valid = runs >= FULL_RUNS;
  let red = 0;
  const cell = (level: Level, player: Player) => {
    const rate = (wins.get(`${level} ${player}`)! * 100) / runs;
    const goal = GOALS[player][level];
    const ok = Math.abs(rate - goal) <= TOLERANCE;
    if (!ok) red++;
    return `${valid ? (ok ? '🟢 ' : '🔴 ') : ''}${rate.toFixed(1).replace('.', ',')} % (Ziel ${goal})`;
  };
  console.log(`Siegquote des Bots, je ${runs} Kampagnen, Startzahlen ${start} bis ${start + runs - 1}, Ziele ±${TOLERANCE} Punkte\n`);
  console.log('| Stufe | Gegnergold | Anfänger | alles freigeschaltet |\n|---|---|---|---|');
  for (const l of LEVELS) console.log(`| ${LEVEL_NAMES[l]} | ${enemyPct(l)} % | ${cell(l, 'anfaenger')} | ${cell(l, 'alles')} |`);
  if (!valid) console.log(`\nPROBELAUF: zählt nicht als Messung (dafür mindestens ${FULL_RUNS} Kampagnen je Feld).`);
  else console.log(red ? `\n🔴 ${red} von 6 Werten außerhalb der Spanne.` : '\n🟢 Alles im Ziel: nichts ändern.');
}

const part = option('teil');
if (part) {
  const [level, player, from, count] = part.split(',') as [Level, Player, string, string];
  setProfile(player);
  let won = 0;
  for (let r = Number(from); r < Number(from) + Number(count); r++) if (playCampaign(level, player, r)) won++;
  console.log(`SIEGE ${won}`);
} else await measure();
