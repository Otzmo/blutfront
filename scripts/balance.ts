// Spielt viele Feldzüge mit einem einfachen Bot durch, um die Balance grob zu prüfen.
// Der Bot kauft mit seinem Gold zufällige Ausrüstungen (wie die Gegner-KI) und stellt automatisch auf.
import { simulate } from '../src/sim/simulate';
import { currentWave } from '../src/game/waves';
import { battleSeed, GOLD_PER_WIN, newRun, placements } from '../src/game/run';
import { autoPlace } from '../src/game/autoplace';
import { Rng } from '../src/sim/rng';
import { MAX_SQUADS } from '../src/sim/types';
import { loadoutCost, type Faction } from '../src/sim/units';
import { ARCHETYPE_LOADOUTS } from '../src/game/archetypes';

const RUNS = Number(process.argv[2] ?? 30);
/** Wie viele Einkaufsvarianten der Bot gegen die sichtbare Welle ausprobiert (1 = rein zufällig). */
const TRIES = Number(process.argv[3] ?? 6);
const MAX_WAVE = 60;
const ALL = ARCHETYPE_LOADOUTS;

for (const faction of ['menschen', 'orks'] as Faction[]) {
  const reached: number[] = [];
  let ms = 0;
  let maxUnits = 0;
  for (let r = 0; r < RUNS; r++) {
    const run = newRun(faction);
    run.seed = 1000 + r;
    const pick = new Rng(77 + r);
    while (run.wave <= MAX_WAVE) {
      // Gold ausgeben: mehrere zufällige Einkäufe gegen die sichtbare Welle testen, den besten nehmen.
      const w = currentWave(run);
      const target = Math.min(280, 70 + run.wave * 9);
      const baseSquads = run.squads.map((q) => ({ ...q }));
      let best: { squads: typeof run.squads; gold: number; score: number } | null = null;
      for (let k = 0; k < TRIES; k++) {
        const trial = { ...run, squads: baseSquads.map((q) => ({ ...q })), gold: run.gold };
        for (;;) {
          const avail = ALL.filter((l) => loadoutCost(l) <= trial.gold);
          if (!avail.length || trial.squads.length >= MAX_SQUADS) break;
          const l = pick.weighted(
            avail,
            avail.map((x) => Math.max(4, 100 - Math.abs(loadoutCost(x) - target))),
          );
          trial.gold -= loadoutCost(l);
          trial.squads.push({ id: trial.nextId++, unit: l, cx: null, cy: null });
        }
        autoPlace(trial, true);
        if (TRIES === 1) {
          best = { squads: trial.squads, gold: trial.gold, score: 0 };
          break;
        }
        const r2 = simulate({ seed: battleSeed(trial) ^ k, sides: [placements(trial), w.squads], terrain: w.terrain });
        const score = (r2.winner === 0 ? 100000 : 0) + r2.survivors[0] * 10 - r2.survivors[1] * 10;
        if (!best || score > best.score) best = { squads: trial.squads, gold: trial.gold, score };
      }
      run.squads = best!.squads;
      run.gold = best!.gold;
      run.nextId = Math.max(run.nextId, ...run.squads.map((q) => q.id + 1));
      const t0 = performance.now();
      const res = simulate({ seed: battleSeed(run), sides: [placements(run), w.squads], terrain: w.terrain });
      ms = Math.max(ms, performance.now() - t0);
      maxUnits = Math.max(maxUnits, res.units.length);
      if (res.winner !== 0) break;
      run.scouted = run.squads.map((q) => q.unit);
      run.wave++;
      run.gold += GOLD_PER_WIN;
    }
    reached.push(run.wave);
  }
  reached.sort((a, b) => a - b);
  const avg = reached.reduce((a, b) => a + b, 0) / reached.length;
  console.log(
    `${faction}: erreichte Welle Ø ${avg.toFixed(1)} | Median ${reached[Math.floor(reached.length / 2)]} | min ${reached[0]} max ${reached[reached.length - 1]} | max Sim ${ms.toFixed(0)} ms bei ${maxUnits} Figuren`,
  );
  console.log('  ', reached.join(' '));
}
