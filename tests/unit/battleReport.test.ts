import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/core/simulate';
import { generateWave } from '../../src/core/waves';
import { battleReport, TIMELINE_POINTS } from '../../src/core/battleReport';
import { GRID } from '../../src/core/types';

function battle(seed: number) {
  const a = generateWave(seed, 5, 'orks');
  const b = generateWave(seed + 1, 5, 'orks');
  // Seite 0 auf die Spielerreihen spiegeln
  const mine = a.squads.slice(0, 8).map((q) => ({ ...q, cy: GRID - 1 - q.cy }));
  return simulate({ seed, sides: [mine, b.squads.slice(0, 8)], terrain: a.terrain });
}

describe('Schlacht-Auswertung', () => {
  it('Summen passen zu den Truppwerten, Verlauf beginnt bei 100 %', () => {
    const r = battle(7);
    const rep = battleReport(r);
    for (const side of [0, 1] as const) {
      const qs = r.squads.filter((q) => q.side === side);
      expect(rep.totals[side].squads).toBe(qs.length);
      expect(rep.totals[side].dealt).toBe(qs.reduce((s, q) => s + q.dealt, 0));
      expect(rep.totals[side].lost).toBe(qs.reduce((s, q) => s + q.lost, 0));
      expect(rep.squads[side]).toHaveLength(qs.length);
      expect(rep.timeline[side]).toHaveLength(TIMELINE_POINTS);
      expect(rep.timeline[side][0]).toBe(100);
      // sortiert nach Schaden
      for (let i = 1; i < rep.squads[side].length; i++)
        expect(rep.squads[side][i - 1].dealt).toBeGreaterThanOrEqual(rep.squads[side][i].dealt);
    }
    expect(rep.seconds).toBeGreaterThan(0);
  });

  it('der Verlierer endet schwächer; der Wendepunkt liegt in der Schlacht', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = battle(seed);
      const rep = battleReport(r);
      if (r.winner === -1) continue;
      const w = r.winner;
      expect(rep.timeline[w][TIMELINE_POINTS - 1]).toBeGreaterThanOrEqual(rep.timeline[1 - w][TIMELINE_POINTS - 1]);
      expect(rep.turnSecond).toBeGreaterThanOrEqual(0);
      expect(rep.turnSecond).toBeLessThanOrEqual(rep.seconds);
    }
  });
});
