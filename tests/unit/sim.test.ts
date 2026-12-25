import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/core/simulate';
import { generateWave } from '../../src/core/waves';
import { GRID, type BattleSetup } from '../../src/core/types';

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
  }, 20000);
});

describe('Befehle', () => {
  // Schlächter: Fußtrupp ohne Schild
  const foot = { base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' } as const;
  const one = (orders?: import('../../src/core/types').Orders): BattleSetup => ({
    seed: 5,
    sides: [[{ unit: foot, cx: 5, cy: 10, orders }], [{ unit: foot, cx: 5, cy: 1 }]],
  });
  // Mittlere y-Position der Spielerfiguren nach t Ticks
  const meanY = (r: ReturnType<typeof simulate>, t: number) => {
    const n = r.units.length;
    let sum = 0,
      cnt = 0;
    r.units.forEach((u, i) => {
      if (u.side === 0) {
        sum += r.frames[(t * n + i) * 3 + 1];
        cnt++;
      }
    });
    return sum / cnt;
  };

  it('sind deterministisch', () => {
    const o: import('../../src/core/types').Orders = { move: 'flanke', start: 0, path: [-4000, -2000, -4000, -8000], pathHold: true };
    expect(simulate(one(o)).checksum).toBe(simulate(one(o)).checksum);
  });

  it('Halten bleibt stehen, Vorrücken läuft los', () => {
    const adv = simulate(one());
    const hold = simulate(one({ move: 'halten', start: 0 }));
    expect(meanY(adv, 40)).toBeLessThan(meanY(adv, 0) - 1000);
    expect(meanY(hold, 40)).toBe(meanY(hold, 0));
  });

  it('Gezeichneter Weg mit Halten: läuft den Weg ab und bleibt am Ende stehen', () => {
    const path = [-4000, -2000, -4000, -6000];
    const r = simulate(one({ move: 'flanke', start: 0, path, pathHold: true }));
    const n = r.units.length;
    const at = (t: number) => {
      let x = 0,
        y = 0,
        c = 0;
      r.units.forEach((u, i) => {
        if (u.side === 0) {
          x += r.frames[(t * n + i) * 3];
          y += r.frames[(t * n + i) * 3 + 1];
          c++;
        }
      });
      return [x / c, y / c];
    };
    const [x0, y0] = at(0);
    const t = Math.min(r.ticks, 200);
    const [x1, y1] = at(t);
    expect(Math.abs(x1 - (x0 - 4000))).toBeLessThan(300);
    expect(Math.abs(y1 - (y0 - 6000))).toBeLessThan(300);
  });

  it('Flanke mit Wartezeit geht erst danach los und nimmt dann denselben Weg', () => {
    const path = [-4000, -2000, -4000, -6000];
    const now = simulate(one({ move: 'flanke', start: 0, path, pathHold: true }));
    const late = simulate(one({ move: 'flanke', start: 5, path, pathHold: true }));
    expect(meanY(late, 100)).toBe(meanY(late, 0));
    expect(Math.abs(meanY(late, 180) - meanY(now, 80))).toBeLessThan(200);
  });

  it('Feind nah: wartet, bis ein Feind auf 3 Felder heran ist, und geht dann los', () => {
    const near = simulate(one({ move: 'vorruecken', start: 'nah' }));
    const n = near.units.length;
    const foeY = (t: number) => {
      const ys = near.units.flatMap((u, i) =>
        u.side === 1 && near.frames[(t * n + i) * 3 + 2] > 0 ? [near.frames[(t * n + i) * 3 + 1]] : [],
      );
      return Math.max(...ys);
    };
    const start = meanY(near, 0);
    let t = 0;
    while (meanY(near, t) === start) t++;
    const gap = start - foeY(t);
    expect(gap).toBeGreaterThan(5000);
    expect(gap).toBeLessThanOrEqual(6000);
    expect(meanY(near, t + 10)).toBeLessThan(start - 300);
  });

  it('Feind nah: kommt keiner, bleibt der Trupp stehen', () => {
    const r = simulate({
      seed: 5,
      sides: [
        [{ unit: foot, cx: 5, cy: 10, orders: { move: 'flanke', start: 'nah' } }],
        [{ unit: foot, cx: 5, cy: 1, orders: { move: 'halten', start: 0 } }],
      ],
    });
    expect(r.timeout).toBe(true);
    expect(meanY(r, r.ticks)).toBe(meanY(r, 0));
  });

  it('Halten kennt keine Startzeit', () => {
    expect(simulate(one({ move: 'halten', start: 'nah' })).checksum).toBe(simulate(one({ move: 'halten', start: 0 })).checksum);
  });

  it('Warten rückt erst nach der Wartezeit vor', () => {
    const r = simulate(one({ move: 'vorruecken', start: 5 }));
    expect(meanY(r, 100)).toBe(meanY(r, 0));
    expect(meanY(r, 140)).toBeLessThan(meanY(r, 0) - 500);
  });
});

describe('Schützen', () => {
  it('Schützen schießen und wechseln im Nahkampf auf die Nahkampfwaffe', () => {
    const archers = { base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' } as const;
    const foot = { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true } as const;
    const r = simulate({
      seed: 3,
      sides: [[{ unit: archers, cx: 5, cy: 10, orders: { move: 'halten', start: 0 } }], [{ unit: foot, cx: 5, cy: 1 }]],
    });
    let shots = 0,
      melee = 0;
    for (let e = 0; e < r.events.length; e += 6) {
      if (r.units[r.events[e + 1]].side !== 0) continue;
      const code = r.events[e + 2];
      if (code === 0) melee++;
      else if (code >= 10 && code < 20) shots++;
    }
    expect(shots).toBeGreaterThan(0);
    expect(melee).toBeGreaterThan(0);
  });

  it('Alte Spielstände: Fernkampfwaffe wird zur Zweitwaffe', async () => {
    const { migrateLoadout, isValidLoadout } = await import('../../src/core/units');
    const m = migrateLoadout({ base: 'fuss', weapon: 'langbogen', armor: 'leicht' });
    expect(m).toEqual({ base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' });
    expect(isValidLoadout(m)).toBe(true);
  });
});

describe('Trupparten', () => {
  it('nur die 9 Trupparten sind gültig; Schild nimmt 25 % des Fernkampfschadens', async () => {
    const u = await import('../../src/core/units');
    const { ARCHETYPES } = await import('../../src/core/archetypes');
    for (const a of ARCHETYPES) expect(u.isValidLoadout(a.unit), a.id).toBe(true);
    expect(u.isValidLoadout({ base: 'fuss', weapon: 'schwert', armor: 'leicht' })).toBe(false);
    expect(() => u.unitDef({ base: 'fuss', weapon: 'schwert', armor: 'leicht' })).toThrow('Keine Truppart');
    const wall = ARCHETYPES.find((a) => a.id === 'schildwall')!;
    expect(u.unitDef(wall.unit).rangedTakenPct).toBe(75);
    expect(u.unitDef(ARCHETYPES.find((a) => a.id === 'bogen')!.unit).rangedTakenPct).toBe(100);
  });
});
