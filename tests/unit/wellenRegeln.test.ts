import { describe, expect, it } from 'vitest';
import { archetypeOf } from '../../src/core/archetypes';
import { archetypeById } from '../../src/core/campaign';
import { duplicate, newRun, recruitArchetype, START_GOLD } from '../../src/core/run';
import { currentWave, enemyBudget, generateWave } from '../../src/core/waves';
import { BAL } from '../../src/content/campaign';

// Regeln aus der Kampagne gelten auch im Wellen-Modus (Wunsch des Nutzers Dezember 2026).
describe('Wellen-Modus: gleiche Regeln wie die Kampagne', () => {
  it('Startgold 600, höchstens 3 Trupps je Truppart', () => {
    const run = newRun('menschen', 11);
    expect(START_GOLD).toBe(600);
    expect(run.gold).toBe(600);
    run.gold = 100000;
    const a = archetypeById('bogen')!;
    for (let i = 0; i < 3; i++) expect(recruitArchetype(run, a)).not.toBeNull();
    expect(recruitArchetype(run, a)).toBeNull();
    expect(duplicate(run, run.squads[0])).toBeNull();
    expect(recruitArchetype(run, archetypeById('ritter')!)).not.toBeNull();
  });

  it('Gegner: höchstens 12 Trupps, höchstens 3 je Truppart', () => {
    for (let wave = 1; wave <= 30; wave += 3) {
      const w = generateWave(5, wave, 'orks', undefined, { budget: 20000 });
      expect(w.squads.length).toBeLessThanOrEqual(12);
      const ids = w.squads.map((q) => archetypeOf(q.unit)?.id);
      for (const id of new Set(ids)) expect(ids.filter((x) => x === id).length).toBeLessThanOrEqual(3);
    }
  });

  it('Gegnergold nie kleiner als Untergrenze × (eigenes Heer plus Gold); Anwerben ändert die Welle nicht', () => {
    const run = newRun('menschen', 11);
    run.gold = 10000;
    const before = currentWave(run);
    expect(before.budget).toBe(Math.floor((10000 * BAL.floorPct) / 100));
    recruitArchetype(run, archetypeById('ritter')!);
    expect(currentWave(run)).toEqual(before);
    run.gold = 0;
    run.squads = [];
    expect(currentWave(run).budget).toBe(enemyBudget(run.wave));
  });
});
