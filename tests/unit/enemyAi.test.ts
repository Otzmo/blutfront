import { describe, expect, it } from 'vitest';
import { generateWave } from '../../src/core/waves';
import { GRID } from '../../src/core/types';

describe('Befehle der Gegner-KI', () => {
  it('Schützen halten immer Abstand, Reiter in der Mitte warten als Reserve', () => {
    let ranged = 0;
    let reserve = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = generateWave(seed, 8, 'orks', undefined, true);
      for (const q of w.squads) {
        if (q.unit.base !== 'geraet' && q.unit.ranged) {
          ranged++;
          expect(q.orders?.move, `Seed ${seed}`).toBe('abstand');
        } else if (q.unit.base === 'reiter' && Math.abs(2 * q.cx - (GRID - 1)) < 6) {
          reserve++;
          expect(q.orders?.move, `Seed ${seed}`).toBe('warten');
        }
      }
    }
    expect(ranged).toBeGreaterThan(20);
    expect(reserve).toBeGreaterThan(3);
  });

  it('in der ersten Welle gibt es noch keine Befehle', () => {
    const w = generateWave(5, 1, 'orks', undefined, true);
    expect(w.squads.every((q) => !q.orders)).toBe(true);
  });
});
