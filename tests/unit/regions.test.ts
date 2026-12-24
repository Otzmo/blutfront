// Regionen: Vorrat, Zufallswahl je Kampagne, Festungen der neuen Regionen, Feuer und Staubsturm.
import { describe, expect, it } from 'vitest';
import { campaignRegions, campaignWave, CAMPAIGN_REGIONS, newCampaign, pickRegions, REGIONS_BY, regionsOf } from '../../src/core/campaign';
import { REGION_POOL } from '../../src/core/regions';
import { simulate } from '../../src/core/simulate';
import {
  addBarrows,
  addCanyon,
  addFire,
  addTwoRivers,
  addWagons,
  emptyTerrain,
  FIRE_PCT,
  isBlocked,
  T_BARROW,
  T_CLIFF,
  T_FIRE,
  T_FORD,
  T_RIVER,
  T_WAGON,
  type TerrainId,
} from '../../src/core/terrain';
import { ARCHETYPES } from '../../src/core/archetypes';
import { EV_STRIDE, EV_WALL, GRID } from '../../src/core/types';

const A = (id: string) => ARCHETYPES.find((a) => a.id === id)!.unit;
const hold = { move: 'halten', wait: 10 } as const;
const NAMES = ['Rivale A', 'Rivale B'];
const hero = { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] };
const row = (t: TerrainId[], r: number) => t.slice(r * GRID, (r + 1) * GRID);

function entersBlocked(r: ReturnType<typeof simulate>, terrain: TerrainId[]): boolean {
  const n = r.units.length;
  for (let t = 0; t <= r.ticks; t++)
    for (let i = 0; i < n; i++) {
      const o = (t * n + i) * 3;
      if (r.frames[o + 2] <= 0) continue;
      if (isBlocked(terrain[Math.floor(r.frames[o + 1] / 2000) * GRID + Math.floor(r.frames[o] / 2000)])) return true;
    }
  return false;
}

describe('Regionen', () => {
  it('acht Regionen, jede Kampagne zieht drei verschiedene; über viele Kampagnen kommt jede vor', () => {
    expect(REGION_POOL.length).toBe(8);
    const seen = new Set<string>();
    for (let seed = 1; seed < 200; seed++) {
      const ids = pickRegions(seed);
      expect(ids.length).toBe(CAMPAIGN_REGIONS);
      expect(new Set(ids).size).toBe(CAMPAIGN_REGIONS);
      expect(pickRegions(seed)).toEqual(ids);
      ids.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(8);
  });

  it('neue Kampagne merkt sich ihre Regionen; Karte und Wetter passen dazu', () => {
    const run = newCampaign('menschen', hero, 77, NAMES);
    const c = run.campaign!;
    expect(c.regions).toEqual(pickRegions(77));
    const R = regionsOf(run);
    expect(R.map((r) => r.id)).toEqual(c.regions);
    c.map.forEach((reg, r) =>
      reg.flat().forEach((nd) => {
        // Festungswetter kommt vom Rivalen, sonst aus der Region
        if (nd.cond && nd.t !== 'boss') expect(R[r].conds).toContain(nd.cond);
      }),
    );
  });

  it('alte Spielstände ohne Regionen behalten die feste Reihenfolge; ungültige Angaben ebenso', () => {
    const run = newCampaign('menschen', hero, 77, NAMES);
    delete run.campaign!.regions;
    expect(regionsOf(run)).toEqual(REGIONS_BY.menschen);
    run.campaign!.regions = ['grenzmark', 'gibtsnicht', 'aschberge'];
    expect(campaignRegions('menschen', run.campaign)).toEqual(REGIONS_BY.menschen);
  });

  it('Festungen: Schlucht, zwei Flüsse, Wagenburg, Grabhügel, Feuer', () => {
    for (let seed = 1; seed < 40; seed++) {
      const canyon = addCanyon(emptyTerrain(), seed);
      for (const r of [5, 6]) {
        const open = row(canyon, r).filter((t) => t !== T_CLIFF).length;
        expect(open === 3 || open === 4).toBe(true);
      }
      const rivers = addTwoRivers(emptyTerrain(), seed);
      for (const r of [4, 7]) {
        expect(row(rivers, r).filter((t) => t === T_FORD).length).toBe(4);
        expect(row(rivers, r).filter((t) => t === T_RIVER).length).toBe(GRID - 4);
      }
      const wagons = row(addWagons(emptyTerrain(), seed), 3);
      expect(wagons[0]).not.toBe(T_WAGON);
      expect(wagons[GRID - 1]).not.toBe(T_WAGON);
      expect(wagons.slice(2, GRID - 2).every((t) => t === T_WAGON)).toBe(true);
      const barrows = addBarrows(emptyTerrain(), seed);
      const cells = barrows.flatMap((t, i) => (t === T_BARROW ? [[i % GRID, Math.floor(i / GRID)]] : []));
      expect(cells.length).toBe(6);
      for (const [, y] of cells) expect(y >= 3 && y <= 8).toBe(true);
      for (const [x, y] of cells) expect(cells.filter(([a, b]) => Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1).length).toBe(1);
      const fire = addFire(emptyTerrain(), seed);
      expect(fire.filter((t) => t === T_FIRE).length).toBe(9);
      // die Aufstellungszonen brennen nie
      for (const r of [0, 1, 2, 9, 10, 11]) expect(row(fire, r).includes(T_FIRE)).toBe(false);
    }
  });

  it('jede Region baut ihre Festung', () => {
    const run = newCampaign('menschen', hero, 5, NAMES);
    const c = run.campaign!;
    const has = (t: TerrainId[], x: TerrainId) => t.includes(x);
    for (const R of REGION_POOL) {
      c.regions = [
        R.id,
        ...REGION_POOL.filter((x) => x.id !== R.id)
          .slice(0, 2)
          .map((x) => x.id),
      ];
      c.region = 0;
      c.battleNo = 5;
      c.target = [6, 0];
      const w = campaignWave(run);
      const expected: Record<string, () => boolean> = {
        verstaerkung: () => w.squads.some((q) => q.arrive),
        fluss: () => has(w.terrain, T_RIVER),
        palisade: () => w.terrain.includes(7),
        schlucht: () => has(w.terrain, T_CLIFF),
        grabhuegel: () => has(w.terrain, T_BARROW),
        wagenburg: () => has(w.terrain, T_WAGON),
        zweifluss: () => w.terrain.filter((t) => t === T_FORD).length === 8,
        feuer: () => has(w.terrain, T_FIRE),
      };
      expect(expected[R.boss](), R.id).toBe(true);
      // Gegner stehen nie auf gesperrtem oder brennendem Boden
      for (const q of w.squads) {
        const t = w.terrain[q.cy * GRID + q.cx];
        expect(isBlocked(t) || t === T_FIRE).toBe(false);
      }
    }
  });

  it('Schlucht und Wagenburg: niemand geht durch Fels oder Wagen; Steinschleudern zerschlagen Wagen', () => {
    const canyon = addCanyon(emptyTerrain(), 3);
    const r = simulate({
      seed: 7,
      terrain: canyon,
      sides: [
        [
          { unit: A('schlaechter'), cx: 1, cy: 9 },
          { unit: A('ritter'), cx: 10, cy: 10 },
        ],
        [{ unit: A('schildwall'), cx: 5, cy: 2, orders: hold }],
      ],
    });
    expect(entersBlocked(r, canyon)).toBe(false);
    expect(r.winner).toBe(0);
    const wagons = addWagons(emptyTerrain(), 3);
    const r2 = simulate({
      seed: 5,
      terrain: wagons,
      sides: [
        [
          { unit: A('belagerung'), cx: 4, cy: 11 },
          { unit: A('belagerung'), cx: 8, cy: 11 },
          { unit: A('schildwall'), cx: 6, cy: 11, orders: hold },
        ],
        [
          { unit: A('bogen'), cx: 5, cy: 1, orders: hold },
          { unit: A('bogen'), cx: 8, cy: 1, orders: hold },
        ],
      ],
    });
    let walls = 0;
    for (let k = 0; k < r2.events.length; k += EV_STRIDE) if (r2.events[k + 2] === EV_WALL) walls++;
    expect(walls).toBeGreaterThan(0);
    const r3 = simulate({
      seed: 5,
      terrain: wagons,
      sides: [[{ unit: A('schlaechter'), cx: 5, cy: 9 }], [{ unit: A('bogen'), cx: 5, cy: 1, orders: hold }]],
    });
    expect(entersBlocked(r3, wagons)).toBe(false);
  });

  it(`Feuer kostet jede Sekunde ${FIRE_PCT} % Leben`, () => {
    const setup = (terrain?: TerrainId[]) =>
      simulate({
        seed: 3,
        terrain,
        sides: [[{ unit: A('schildwall'), cx: 5, cy: 10, orders: hold }], [{ unit: A('bogen'), cx: 5, cy: 0, orders: hold }]],
      });
    const burning = emptyTerrain();
    burning[10 * GRID + 5] = T_FIRE;
    const cold = setup(emptyTerrain());
    const hot = setup(burning);
    const own = (r: ReturnType<typeof simulate>) => r.squads.find((s) => s.side === 0)!;
    expect(own(hot).taken).toBeGreaterThan(own(cold).taken);
  });

  it('Staubsturm: Schützen machen weniger Schaden', () => {
    const fight = (condition?: 'staubsturm') =>
      simulate({
        seed: 4,
        condition,
        sides: [[{ unit: A('bogen'), cx: 5, cy: 9, orders: hold }], [{ unit: A('schildwall'), cx: 5, cy: 2 }]],
      });
    const dealt = (r: ReturnType<typeof simulate>) => r.squads.find((s) => s.side === 0)!.dealt;
    expect(dealt(fight('staubsturm'))).toBeLessThan(dealt(fight()));
  });
});
