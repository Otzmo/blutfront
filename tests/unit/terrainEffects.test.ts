import { describe, expect, it } from 'vitest';
import { ARCHETYPES } from '../../src/core/archetypes';
import { Rng } from '../../src/core/rng';
import { computeDamage } from '../../src/core/simDamage';
import { createBattle } from '../../src/core/simState';
import {
  emptyTerrain,
  groundOn,
  T_BARROW,
  T_FIRE,
  T_FORD,
  T_FOREST,
  T_HILL,
  T_PLAIN,
  T_RUINS,
  T_SWAMP,
  TERRAIN_EFFECTS,
  troopGroups,
  type GroundEffect,
  type TerrainId,
} from '../../src/core/terrain';
import { GRID } from '../../src/core/types';
import { unitDef } from '../../src/core/units';

const unit = (id: string) => ARCHETYPES.find((a) => a.id === id)!.unit;
const on = (t: TerrainId, id: string) => groundOn(t, unitDef(unit(id)));
/** Normale Werte mit einzelnen Änderungen. */
const only = (e: Partial<GroundEffect>) => ({ speed: 100, rangedTaken: 100, range: 100, vsRiders: 100, ...e });

/** Schaden von `attacker` (unten) an `victim` (oben), je nach Gelände unter beiden; immer mit demselben Zufall. */
function damage(attacker: string, victim: string, ranged: boolean, under: TerrainId, victimUnder: TerrainId = T_PLAIN): number {
  const terrain = emptyTerrain();
  terrain[9 * GRID + 5] = under;
  terrain[2 * GRID + 5] = victimUnder;
  const battle = createBattle({
    seed: 1,
    sides: [[{ unit: unit(attacker), cx: 5, cy: 9 }], [{ unit: unit(victim), cx: 5, cy: 2 }]],
    terrain,
  });
  battle.rng = new Rng(1);
  // genau in die Mitte der Zelle, damit das Gelände sicher gilt
  const [a, v] = [battle.sides[0][0], battle.sides[1][0]];
  [a.x, a.y, v.x, v.y] = [11000, 19000, 11000, 5000];
  return computeDamage(battle, a, v, 100, ranged);
}

describe('Gelände wirkt je Truppenart (Wunsch des Nutzers, 24. Dezember 2026)', () => {
  it('teilt die Trupps in vier Kategorien, im Gelände zählt die Steinschleuder wie Reiter mit Fernkampf', () => {
    const groups = Object.fromEntries(ARCHETYPES.map((a) => [a.id, troopGroups(unitDef(a.unit)).join('+')]));
    expect(groups).toEqual({
      schildwall: 'infanterie+nahkampf',
      schlaechter: 'infanterie+nahkampf',
      pikeniere: 'infanterie+nahkampf',
      bogen: 'infanterie+fernkampf',
      armbrust: 'infanterie+fernkampf',
      jaeger: 'reiter+nahkampf',
      ritter: 'reiter+nahkampf',
      reiterschuetzen: 'reiter+fernkampf',
      belagerung: 'reiter+fernkampf',
    });
  });

  it.each([
    [T_PLAIN, {}, {}, {}, {}],
    [T_FIRE, {}, {}, {}, {}],
    [T_FOREST, { rangedTaken: 60 }, { rangedTaken: 60 }, { speed: 50 }, { speed: 50 }],
    [T_SWAMP, { vsRiders: 120 }, { vsRiders: 120 }, { speed: 40 }, { speed: 40 }],
    [T_HILL, { speed: 70 }, { speed: 70, range: 125 }, {}, { range: 125 }],
    [T_RUINS, { rangedTaken: 50 }, {}, { speed: 35, rangedTaken: 50 }, { speed: 35 }],
    [T_BARROW, { rangedTaken: 50 }, {}, { speed: 35, rangedTaken: 50 }, { speed: 35 }],
    [T_FORD, { speed: 50 }, { speed: 50 }, { speed: 70 }, { speed: 70 }],
  ] as const)('Gelände %i: Schildwall, Bogenschützen, Ritter, Reiterschützen', (t, shield, bow, knight, horseBow) => {
    expect(on(t, 'schildwall')).toEqual(only(shield));
    expect(on(t, 'bogen')).toEqual(only(bow));
    expect(on(t, 'ritter')).toEqual(only(knight));
    expect(on(t, 'reiterschuetzen')).toEqual(only(horseBow));
  });

  it('die Steinschleuder zählt im Gelände wie Reiterschützen, ist aber selbst kein Reiter', () => {
    for (const t of [T_PLAIN, T_FOREST, T_SWAMP, T_HILL, T_RUINS, T_BARROW, T_FORD, T_FIRE] as TerrainId[])
      expect(on(t, 'belagerung')).toEqual(on(t, 'reiterschuetzen'));
    // kein Zuschlag der Infanterie im Sumpf gegen sie
    expect(damage('schildwall', 'belagerung', false, T_SWAMP)).toBe(damage('schildwall', 'belagerung', false, T_PLAIN));
  });

  it('zwei Kategorien eines Trupps ändern nie denselben Wert', () => {
    for (const effects of Object.values(TERRAIN_EFFECTS))
      for (const a of ARCHETYPES) {
        const keys = troopGroups(unitDef(a.unit)).flatMap((g) => Object.keys(effects[g] ?? {}));
        expect(new Set(keys).size).toBe(keys.length);
      }
  });

  it('Schaden in der Schlacht: Deckung nur für die genannten Trupps, im Sumpf mehr Schaden gegen Reiter', () => {
    const pct = (part: number, full: number) => Math.round((part * 100) / full);
    // Deckung zählt für den Getroffenen
    const shot = (victim: string, t: TerrainId) => pct(damage('bogen', victim, true, T_PLAIN, t), damage('bogen', victim, true, T_PLAIN));
    expect(shot('schlaechter', T_FOREST)).toBeCloseTo(60, -1);
    expect(shot('jaeger', T_FOREST)).toBe(100);
    expect(shot('jaeger', T_RUINS)).toBeCloseTo(50, -1);
    expect(shot('bogen', T_RUINS)).toBe(100);
    // Der Sumpf zählt für den Angreifer
    const swamp = (attacker: string, victim: string) =>
      pct(damage(attacker, victim, false, T_SWAMP), damage(attacker, victim, false, T_PLAIN));
    expect(swamp('schildwall', 'jaeger')).toBeCloseTo(120, -1);
    expect(swamp('schildwall', 'schlaechter')).toBe(100);
    expect(swamp('jaeger', 'jaeger')).toBe(100);
  });
});
