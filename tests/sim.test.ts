import { describe, expect, it } from 'vitest';
import { simulate } from '../src/sim/simulate';
import { generateWave } from '../src/game/waves';
import { GRID, type BattleSetup } from '../src/sim/types';

function setup(seed: number, wave: number): BattleSetup {
  const a = generateWave(seed + 1, wave, 'menschen');
  const w = generateWave(seed, wave, 'orks');
  // Die Spielerseite bekommt die Aufstellung einer zweiten Welle, gespiegelt in die eigene Hälfte.
  const mine = a.squads.map((s) => ({ ...s, cy: GRID - 1 - s.cy }));
  return { seed, sides: [mine, w.squads], terrain: w.terrain };
}

describe('Simulation', () => {
  it('liefert bei gleicher Eingabe exakt dasselbe Ergebnis', () => {
    for (const seed of [1, 42, 1337, 99999]) {
      const a = simulate(setup(seed, 3));
      const b = simulate(setup(seed, 3));
      expect(a.checksum).toBe(b.checksum);
      expect(a.winner).toBe(b.winner);
      expect(a.ticks).toBe(b.ticks);
    }
  });

  it('unterschiedliche Seeds ergeben unterschiedliche Verläufe', () => {
    const a = simulate(setup(1, 3));
    const b = simulate(setup(2, 3));
    expect(a.checksum).not.toBe(b.checksum);
  });

  it('endet immer und speichert alle Frames', () => {
    const r = simulate(setup(7, 6));
    expect(r.ticks).toBeGreaterThan(0);
    expect(r.frames.length).toBe((r.ticks + 1) * r.units.length * 3);
  });

  it('Gelände verändert den Verlauf', () => {
    const s = setup(11, 5);
    const flat = simulate({ ...s, terrain: undefined });
    const rough = simulate({ ...s, terrain: new Array(196).fill(2) });
    expect(flat.checksum).not.toBe(rough.checksum);
  });

  it('nutzt nur Ganzzahlen in den Frames', () => {
    const r = simulate(setup(5, 4));
    for (const v of r.frames) expect(Number.isInteger(v)).toBe(true);
  });
});
