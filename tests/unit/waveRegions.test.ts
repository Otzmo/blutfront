// Wellen-Modus: jede Welle eine andere Region mit ihrem Gelände, ab und zu ein Fluss in der Mitte.
import { describe, expect, it } from 'vitest';
import { REGION_POOL, waveHasRiver, waveRegion } from '../../src/core/regions';
import { newRun } from '../../src/core/run';
import { simulate } from '../../src/core/simulate';
import { isBlocked, T_FORD, T_PLAIN, T_RIVER, type TerrainId } from '../../src/core/terrain';
import { GRID } from '../../src/core/types';
import { currentWave, placeAsPlayer } from '../../src/core/waves';
import { Rng } from '../../src/core/rng';

const waveOf = (seed: number, wave: number) => currentWave({ ...newRun('menschen', seed), wave });
const count = (list: TerrainId[]) => {
  const n: Record<number, number> = {};
  for (const x of list) n[x] = (n[x] ?? 0) + 1;
  return n;
};

describe('Regionen im Wellen-Modus', () => {
  it('nie zweimal dieselbe Region hintereinander; in je acht Wellen kommt jede einmal vor', () => {
    const first = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const ids = Array.from({ length: 40 }, (_, i) => waveRegion(seed, i + 1).id);
      for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
      for (let r = 0; r < 5; r++) expect(new Set(ids.slice(r * 8, r * 8 + 8)).size).toBe(REGION_POOL.length);
      first.add(ids[0]);
    }
    expect(first.size).toBe(REGION_POOL.length);
  });

  it('das Gelände der Region ist vollständig da, auch neben einem Fluss', () => {
    for (let seed = 1; seed <= 40; seed++)
      for (let wave = 1; wave <= 16; wave++) {
        const w = waveOf(seed, wave);
        const pieces = w.terrain.filter((x) => x !== T_PLAIN && x !== T_RIVER && x !== T_FORD);
        const planned = waveRegion(seed, wave).terrain.flatMap((k) => new Array<TerrainId>(9).fill(k));
        expect(count(pieces)).toEqual(count(planned));
      }
  });

  it('Fluss in der Mitte mit zwei Furten: im Flussland immer, sonst manchmal', () => {
    let rivers = 0;
    let waves = 0;
    const rows = new Set<number>();
    for (let seed = 1; seed <= 100; seed++)
      for (let wave = 1; wave <= 16; wave++) {
        const w = waveOf(seed, wave);
        const river = waveHasRiver(seed, wave);
        if (waveRegion(seed, wave).id === 'flussland') expect(river).toBe(true);
        const wet = w.terrain.flatMap((x, i) => (x === T_RIVER || x === T_FORD ? [Math.floor(i / GRID)] : []));
        if (river) rows.add(wet[0]);
        expect(wet).toEqual(river ? new Array(GRID).fill(wet[0]) : []);
        if (river) expect(w.terrain.filter((x) => x === T_FORD).length).toBe(4);
        for (const q of w.squads) expect(isBlocked(w.terrain[q.cy * GRID + q.cx])).toBe(false);
        waves++;
        if (river) rivers++;
      }
    expect([...rows].sort()).toEqual([5, 6]);
    expect(rivers / waves).toBeGreaterThan(0.2);
    expect(rivers / waves).toBeLessThan(0.4);
  });

  it('die Heere finden über die Furten ans andere Ufer', () => {
    let fought = 0;
    for (let seed = 1; fought < 12; seed++) {
      if (!waveHasRiver(seed, 4)) continue;
      const w = waveOf(seed, 4);
      const own = placeAsPlayer(
        new Rng(seed),
        w.squads.map((q) => q.unit),
        w.terrain,
        4,
      ).map((q, i) => ({ ...q, unit: w.squads[i].unit, id: i + 1 }));
      const r = simulate({ seed, sides: [own, w.squads], terrain: w.terrain });
      const river = Math.floor(w.terrain.indexOf(T_RIVER) / GRID);
      const n = r.units.length;
      let crossed = false;
      for (let o = 0; o < (r.ticks + 1) * n && !crossed; o++) {
        if (r.frames[o * 3 + 2] <= 0) continue;
        const cy = Math.floor(r.frames[o * 3 + 1] / 2000);
        crossed = r.units[o % n].side === 0 ? cy < river : cy > river;
      }
      expect(crossed, `Seed ${seed}`).toBe(true);
      fought++;
    }
  });
});
