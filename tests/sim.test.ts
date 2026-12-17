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
  }, 20000);
});

describe('Befehle', () => {
  const foot = { base: 'fuss', weapon: 'schwert', armor: 'leicht' } as const;
  const one = (orders?: import('../src/sim/types').Orders): BattleSetup => ({
    seed: 5,
    sides: [[{ unit: foot, cx: 5, cy: 10, orders }], [{ unit: foot, cx: 5, cy: 1 }]],
  });
  // Mittlere y-Position der Spielerfiguren nach t Ticks
  const meanY = (r: ReturnType<typeof simulate>, t: number) => {
    const n = r.units.length;
    let sum = 0, cnt = 0;
    r.units.forEach((u, i) => { if (u.side === 0) { sum += r.frames[(t * n + i) * 3 + 1]; cnt++; } });
    return sum / cnt;
  };

  it('sind deterministisch', () => {
    const o: import('../src/sim/types').Orders = { move: 'flanke', wait: 5, path: [-4000, -2000, -4000, -8000], pathHold: true };
    expect(simulate(one(o)).checksum).toBe(simulate(one(o)).checksum);
  });

  it('Halten bleibt stehen, Vorrücken läuft los', () => {
    const adv = simulate(one());
    const hold = simulate(one({ move: 'halten', wait: 10 }));
    expect(meanY(adv, 40)).toBeLessThan(meanY(adv, 0) - 1000);
    expect(meanY(hold, 40)).toBe(meanY(hold, 0));
  });

  it('Gezeichneter Weg mit Halten: läuft den Weg ab und bleibt am Ende stehen', () => {
    const path = [-4000, -2000, -4000, -6000];
    const r = simulate(one({ move: 'flanke', wait: 10, path, pathHold: true }));
    const n = r.units.length;
    const at = (t: number) => { let x = 0, y = 0, c = 0; r.units.forEach((u, i) => { if (u.side === 0) { x += r.frames[(t * n + i) * 3]; y += r.frames[(t * n + i) * 3 + 1]; c++; } }); return [x / c, y / c]; };
    const [x0, y0] = at(0);
    const t = Math.min(r.ticks, 200);
    const [x1, y1] = at(t);
    expect(Math.abs(x1 - (x0 - 4000))).toBeLessThan(300);
    expect(Math.abs(y1 - (y0 - 6000))).toBeLessThan(300);
  });

  it('Warten rückt erst nach der Wartezeit vor', () => {
    const r = simulate(one({ move: 'warten', wait: 5 }));
    expect(meanY(r, 100)).toBe(meanY(r, 0));
    expect(meanY(r, 140)).toBeLessThan(meanY(r, 0) - 500);
  });
});

describe('Zweitwaffe', () => {
  it('Schützen schießen und wechseln im Nahkampf auf die Nahkampfwaffe', () => {
    const archers = { base: 'fuss', weapon: 'axt', ranged: 'langbogen', armor: 'leicht' } as const;
    const foot = { base: 'fuss', weapon: 'axt', armor: 'schwer' } as const;
    const r = simulate({ seed: 3, sides: [[{ unit: archers, cx: 5, cy: 10, orders: { move: 'halten', wait: 10 } }], [{ unit: foot, cx: 5, cy: 1 }]] });
    let shots = 0, melee = 0;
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
    const { migrateLoadout, isValidLoadout } = await import('../src/sim/units');
    const m = migrateLoadout({ base: 'fuss', weapon: 'langbogen', armor: 'leicht' });
    expect(m).toEqual({ base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' });
    expect(isValidLoadout(m)).toBe(true);
  });
});

describe('Leibwache', () => {
  const foot = { base: 'fuss', weapon: 'schwert', armor: 'leicht' } as const;
  const hold = { move: 'halten', wait: 10 } as const;

  // Spieler: Trupp A (id 1) wird angegriffen, Trupp B (id 2) steht weit weg. Beide halten.
  const scene = (guard = false): BattleSetup => {
    return {
      seed: 5,
      sides: [
        [
          { unit: foot, cx: 2, cy: 9, orders: hold, id: 1 },
          { unit: foot, cx: 10, cy: 11, orders: hold, id: 2, ...(guard ? { guard: 1 } : {}) },
        ],
        [{ unit: foot, cx: 2, cy: 2, id: 1 }],
      ],
    };
  };

  it('Leibwache rückt zum Schützling', () => {
    const r = simulate(scene(true));
    const n = r.units.length;
    const xAt = (q: number, t: number) => {
      let s = 0; let c = 0;
      for (let i = 0; i < n; i++) if (r.units[i].squad === q) { s += r.frames[(t * n + i) * 3]; c++; }
      return s / c;
    };
    const t = Math.min(200, r.ticks);
    // B (rechts) bewegt sich nach links zu A
    expect(xAt(2, 0) - xAt(2, t)).toBeGreaterThan(4000);
  });

  it('sind deterministisch', () => {
    const a = simulate(scene(true));
    const b = simulate(scene(true));
    expect(a.checksum).toBe(b.checksum);
  });
});

describe('Schild und Zweitwaffe', () => {
  it('Schild gibt +1 Rüstung und −25 % Fernkampfschaden, Zweitwaffe +50 % ihres Schadens', async () => {
    const u = await import('../src/sim/units');
    const plain = u.unitDef({ base: 'fuss', weapon: 'schwert', armor: 'mittel' });
    const sh = u.unitDef({ base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true });
    expect(sh.armor).toBe(plain.armor + 1);
    expect(sh.rangedTakenPct).toBe(75);
    const dual = u.unitDef({ base: 'fuss', weapon: 'axt', offhand: 'schwert', armor: 'leicht' });
    expect(dual.damage).toBe(17 + 6);
    expect(u.unitDef({ base: 'fuss', weapon: 'axt', offhand: 'axt', armor: 'leicht' }).bonusVs).toEqual({ fuss: 150 });
    expect(dual.bonusVs).toEqual({ fuss: 125 });
    expect(u.unitDef({ base: 'fuss', weapon: 'schwert', offhand: 'schwert', armor: 'leicht' }).bonusVs).toEqual({});
    expect(u.unitDef({ base: 'fuss', weapon: 'speer', offhand: 'speer', armor: 'leicht' }).bonusVs).toEqual({ reiter: 150 });
    expect(u.loadoutCost({ base: 'fuss', weapon: 'axt', offhand: 'schwert', armor: 'leicht' }))
      .toBe(u.loadoutCost({ base: 'fuss', weapon: 'axt', armor: 'leicht' }) + 30);
    expect(u.isValidLoadout({ base: 'reiter', weapon: 'saebel', ranged: 'reiterbogen', armor: 'leicht', shield: true })).toBe(false);
    expect(u.isValidLoadout({ base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht', shield: true })).toBe(false);
    expect(u.isValidLoadout({ base: 'fuss', weapon: 'schwert', ranged: 'schleuder', armor: 'leicht', shield: true })).toBe(true);
    expect(u.isValidLoadout({ base: 'fuss', weapon: 'schwert', offhand: 'axt', armor: 'leicht', shield: true })).toBe(false);
  });
});
