// Spielt viele Runs automatisch durch, um die Balance grob zu prüfen.
import { simulate } from '../src/sim/simulate';
import { currentWave } from '../src/game/waves';
import { eventById, eventOptions, rollEvent } from '../src/game/events';
import { battleSeed, newRun, placements, TOTAL_WAVES } from '../src/game/run';
import { applyReward, rollRewards } from '../src/game/rewards';
import { autoPlace } from '../src/game/autoplace';
import { Rng } from '../src/sim/rng';
import type { Faction } from '../src/sim/units';

const RUNS = Number(process.argv[2] ?? 40);
const difficulty = Number(process.argv[3] ?? 1);
for (const faction of ['menschen', 'orks'] as Faction[]) {
  const reached = new Array(TOTAL_WAVES + 2).fill(0);
  let ms = 0;
  const pick = new Rng(123);
  for (let r = 0; r < RUNS; r++) {
    const run = newRun(faction, difficulty);
    run.seed = 1000 + r;
    while (run.wave <= TOTAL_WAVES) {
      autoPlace(run, true);
      const w = currentWave(run);
      const t0 = performance.now();
      const res = simulate({ seed: battleSeed(run), sides: [placements(run), w.squads] });
      ms = Math.max(ms, performance.now() - t0);
      if (res.winner !== 0) break;
      run.wave++;
      run.nextWaveBuff = 0;
      const rw = rollRewards(run);
      applyReward(run, rw[pick.int(rw.length)]);
      const evId = rollEvent(run);
      if (evId) {
        run.seenEvents = [...(run.seenEvents ?? []), evId];
        const opts = eventOptions(run, eventById(evId)!);
        opts[pick.int(opts.length)].apply(run);
      }
    }
    reached[run.wave]++;
  }
  console.log(faction, 'verloren in Welle (Index) / 11 = Sieg:', reached.slice(1).join(' '), ` | max Sim ${ms.toFixed(0)} ms`);
}
