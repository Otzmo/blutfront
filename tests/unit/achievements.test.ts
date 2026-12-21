import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/core/simulate';
import { generateWave } from '../../src/core/waves';
import { emptyStats, favoriteArch, recordBattle } from '../../src/core/achievements';
import { ACHIEVEMENTS } from '../../src/content/achievements';
import { newRun } from '../../src/core/run';
import { emptyProfile } from '../../src/core/save';
import { GRID, type BattleResult } from '../../src/core/types';

function battle(seed: number, mineN = 8, foeN = 8): BattleResult {
  const a = generateWave(seed, 5, 'orks');
  const b = generateWave(seed + 1, 5, 'orks');
  const mine = a.squads.slice(0, mineN).map((q) => ({ ...q, cy: GRID - 1 - q.cy }));
  return simulate({ seed, sides: [mine, b.squads.slice(0, foeN)], terrain: a.terrain });
}

describe('Statistik und Erfolge', () => {
  it('jeder Erfolg hat eine Prüfung', () => {
    const p = emptyProfile();
    // wirft, wenn eine Prüfung fehlt
    expect(() => recordBattle(p, { win: false, r: battle(1), run: newRun('menschen', 1) })).not.toThrow();
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });

  it('zählt Schlachten, Siege, Feinde und Schaden der eigenen Seite', () => {
    const p = emptyProfile();
    const run = newRun('menschen', 1);
    let kills = 0;
    let dealt = 0;
    let won = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const r = battle(seed);
      const win = r.winner === 0;
      if (win) won++;
      for (const q of r.squads.filter((q) => q.side === 0)) {
        kills += q.kills;
        dealt += q.dealt;
      }
      recordBattle(p, { win, r, run });
    }
    expect(p.stats?.battles).toBe(3);
    expect(p.stats?.won).toBe(won);
    expect(p.stats?.lost).toBe(3 - won);
    expect(p.stats?.kills).toBe(kills);
    expect(p.stats?.dealt).toBe(dealt);
    expect(Object.values(p.stats!.byArch).reduce((a, b) => a + b, 0)).toBe(dealt);
  });

  it('erster Sieg wird einmal freigeschaltet, danach nicht erneut gemeldet', () => {
    let seed = 1;
    let r = battle(seed);
    while (r.winner !== 0) r = battle(++seed, 10, 4);
    const p = emptyProfile();
    const run = newRun('menschen', 1);
    expect(recordBattle(p, { win: true, r, run })).toContain('erster_sieg');
    expect(recordBattle(p, { win: true, r, run })).not.toContain('erster_sieg');
    expect(p.achievements!.filter((a) => a === 'erster_sieg')).toHaveLength(1);
  });

  it('Wellen-Erfolge nach der gewonnenen Welle', () => {
    const p = emptyProfile();
    const run = newRun('menschen', 1);
    const r = battle(2);
    expect(recordBattle(p, { win: true, waveWon: 9, r, run })).not.toContain('welle_10');
    expect(recordBattle(p, { win: true, waveWon: 10, r, run })).toContain('welle_10');
  });

  it('Zähl-Erfolge über mehrere Schlachten', () => {
    const p = emptyProfile();
    p.stats = { ...emptyStats(), battles: 49 };
    expect(recordBattle(p, { win: false, r: battle(3), run: newRun('menschen', 1) })).toContain('schlachten_50');
  });

  it('stärkste Truppart ist die mit dem meisten Schaden', () => {
    expect(favoriteArch({ ...emptyStats(), byArch: { ritter: 10, bogen: 30, schildwall: 5 } })).toBe('bogen');
    expect(favoriteArch(emptyStats())).toBeNull();
  });
});
