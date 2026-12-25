import { describe, expect, it } from 'vitest';
import { generateWave, placeAsPlayer } from '../../src/core/waves';
import { GRID, PLAYER_ROWS } from '../../src/core/types';
import { Rng } from '../../src/core/rng';
import { ARCHETYPE_LOADOUTS } from '../../src/core/archetypes';
import { T_HILL, T_PLAIN, type TerrainId } from '../../src/core/terrain';

describe('Befehle der Gegner-KI', () => {
  it('Schützen halten immer Abstand, Reiter in der Mitte warten als Reserve', () => {
    let ranged = 0;
    let reserve = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = generateWave(seed, 8, 'orks');
      for (const q of w.squads) {
        if (q.unit.base !== 'geraet' && q.unit.ranged) {
          ranged++;
          expect(q.orders?.move, `Seed ${seed}`).toBe('abstand');
        } else if (q.unit.base === 'reiter' && Math.abs(2 * q.cx - (GRID - 1)) < 6) {
          reserve++;
          expect(q.orders?.move, `Seed ${seed}`).toBe('vorruecken');
          expect([5, 10], `Seed ${seed}`).toContain(q.orders?.start);
        }
      }
    }
    expect(ranged).toBeGreaterThan(20);
    expect(reserve).toBeGreaterThan(3);
  });

  it('in der ersten Welle gibt es noch keine Befehle', () => {
    const w = generateWave(5, 1, 'orks');
    expect(w.squads.every((q) => !q.orders)).toBe(true);
  });
});

describe('Gegner-KI für die Spielerseite (Test-Bot)', () => {
  it('stellt gespiegelt in die eigenen Reihen, jede Zelle einmal, Schützen mit Abstand', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = generateWave(seed, 8, 'orks');
      const units = w.squads.slice(0, 12).map((q) => q.unit);
      const spots = placeAsPlayer(new Rng(seed), units, w.terrain, 8);
      expect(spots).toHaveLength(units.length);
      expect(new Set(spots.map((p) => `${p.cx},${p.cy}`)).size).toBe(units.length);
      spots.forEach((p, i) => {
        expect(PLAYER_ROWS).toContain(p.cy);
        if (units[i].ranged && units[i].base !== 'geraet') expect(p.orders?.move).toBe('abstand');
      });
    }
  });

  it('sieht das Gelände auf der eigenen Seite: Schützen gehen auf den Hügel', () => {
    const terrain: TerrainId[] = Array.from({ length: GRID * GRID }, () => T_PLAIN);
    // Hügel in der mittleren Spielerreihe, mitten im Feld
    terrain[10 * GRID + 5] = T_HILL;
    terrain[10 * GRID + 6] = T_HILL;
    const bow = ARCHETYPE_LOADOUTS.find((u) => u.ranged && u.base === 'fuss')!;
    const front = ARCHETYPE_LOADOUTS.find((u) => !u.ranged && u.base === 'fuss')!;
    const [, b] = placeAsPlayer(new Rng(1), [front, bow], terrain, 8);
    expect(terrain[b.cy * GRID + b.cx]).toBe(T_HILL);
  });
});
