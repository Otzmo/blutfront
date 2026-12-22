// Festgehaltene Ergebnisse vieler Schlachten: Umbauten an der Simulation dürfen keine einzige verändern.
// Schlägt der Test fehl und die Kampfregeln oder Werte sollten sich NICHT ändern, ist der Umbau fehlerhaft.
// War die Regeländerung gewollt: `npx vitest run tests/unit/simGolden.test.ts -u` hält die neuen Ergebnisse fest.
import { describe, expect, it } from 'vitest';
import { hashInts } from '../../src/core/rng';
import { simulate } from '../../src/core/simulate';
import { sampleBattle } from '../fixtures/battles';

const BATTLES = 120;

/** Kurzfassung einer Schlacht: Ausgang, Dauer, Prüfsumme des Verlaufs und der Auswertung. */
function summary(nr: number): string {
  const r = simulate(sampleBattle(nr));
  const stats = r.squads.flatMap((q) => [q.lost, q.dealt, q.taken, q.kills, ...(q.endHp ?? [])]);
  return [nr, r.winner, r.leaderEnd?.how ?? (r.timeout ? 'zeit' : 'kampf'), r.ticks, r.checksum, hashInts(...stats)].join(' ');
}

describe('Simulation: festgehaltene Ergebnisse', () => {
  it('jede Schlacht läuft genau wie bisher', () => {
    expect(Array.from({ length: BATTLES }, (_, nr) => summary(nr))).toMatchSnapshot();
  }, 60_000);
});
