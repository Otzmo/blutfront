import { describe, expect, it } from 'vitest';
import { applyCampaignResult, campaignPlacements, heroSquadBonus, newCampaign } from '../../src/core/campaign';
import { ARCHETYPES } from '../../src/core/archetypes';
import { relicPerks } from '../../src/core/relics';
import { newRun } from '../../src/core/run';
import { simulate } from '../../src/core/simulate';
import { BAL } from '../../src/content/campaign';
import type { BattleResult, Perks, SquadPlacement } from '../../src/core/types';

const A = (id: string) => ARCHETYPES.find((a) => a.id === id)!.unit;
const FIELD_SEED = 11;
const line = (id: string, n: number, cy: number, perks?: Perks): SquadPlacement[] =>
  Array.from({ length: n }, (_, i) => ({ id: i, unit: A(id), cx: 4 + i, cy, ...(perks ? { perks } : {}) }));
/** Spieler (mit Fähigkeiten) gegen Gegner. */
const fight = (mine: string, foe: string, perks?: Perks, n = 2) =>
  simulate({ seed: FIELD_SEED, sides: [line(mine, n, 9, perks), line(foe, 2, 2)] });
const dealt = (r: BattleResult, side: 0 | 1) => r.squads.filter((q) => q.side === side).reduce((sum, q) => sum + q.dealt, 0);
/** Tick, in dem Figur `i` zuerst fällt bzw. wieder Leben hat. */
const hpOf = (r: BattleResult, tick: number, i: number) => r.frames[(tick * r.units.length + i) * 3 + 2];

describe('Fähigkeiten durch Relikte', () => {
  it('ohne Fähigkeiten ändert ein leeres Feld nichts', () => {
    expect(fight('schildwall', 'schlaechter', {}).checksum).toBe(fight('schildwall', 'schlaechter').checksum);
  });

  it('jede Fähigkeit wirkt auf passende Trupps', () => {
    const cases: [string, string, Perks][] = [
      ['schlaechter', 'schildwall', { lifesteal: 30 }],
      ['schildwall', 'schlaechter', { lastStand: 5 }],
      ['schlaechter', 'schildwall', { pack: 20 }],
      ['bogen', 'schildwall', { firstStrike: 300 }],
      ['bogen', 'schlaechter', { thorns: 100 }],
      ['belagerung', 'schlaechter', { slow: 50 }],
      ['schlaechter', 'bogen', { openSpeed: 40 }],
      ['schlaechter', 'bogen', { openArrow: 30 }],
      ['bogen', 'schildwall', { lateHaste: 25 }],
    ];
    for (const [mine, foe, perks] of cases)
      expect(fight(mine, foe, perks).checksum, Object.keys(perks)[0]).not.toBe(fight(mine, foe).checksum);
  });

  it('Dornen: der Angreifer erleidet Schaden, auch wenn der Schütze selbst nicht zuschlägt', () => {
    expect(dealt(fight('bogen', 'schlaechter', { thorns: 100 }), 0)).toBeGreaterThan(dealt(fight('bogen', 'schlaechter'), 0));
  });

  it('der erste gefallene Trupp steht genau einmal wieder auf', () => {
    const r = simulate({ seed: FIELD_SEED, sides: [line('bogen', 2, 9, { revive: 25 }), line('ritter', 6, 2)] });
    expect(r.winner).toBe(1);
    const risen = new Set<number>();
    let times = 0;
    for (let i = 0; i < r.units.length; i++)
      for (let k = 1; k <= r.ticks; k++)
        if (hpOf(r, k - 1, i) === 0 && hpOf(r, k, i) > 0) {
          risen.add(r.units[i].squad);
          times++;
        }
    expect(risen.size).toBe(1);
    const [squad] = risen;
    expect(times).toBe(r.squads[squad].size);
    expect(r.squads[squad].lost).toBeLessThanOrEqual(r.squads[squad].size);
  });

  it('der Held steht nicht wieder auf: Fällt er, ist die Schlacht verloren', () => {
    const [hero] = line('bogen', 1, 9, { revive: 25 });
    const r = simulate({ seed: FIELD_SEED, sides: [[{ ...hero, leader: 'hold' }], line('ritter', 4, 2)] });
    expect(r.winner).toBe(1);
    expect(r.leaderEnd).toEqual({ side: 0, how: 'fallen' });
  });

  it('Relikte geben nur passenden Trupps Fähigkeiten, im Wellen-Modus nie', () => {
    const run = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['schaden', 'leben'] }, 3, ['Rivale']);
    expect(relicPerks(run, A('bogen'))).toBeUndefined();
    run.relics = ['blutkelch', 'wolfszahn', 'ahnenschild'];
    expect(relicPerks(run, A('schildwall'))).toEqual({ lifesteal: 8, pack: 12 });
    expect(relicPerks(run, A('bogen'))).toEqual({ lifesteal: 8, thorns: 100 });
    run.squads = run.squads.map((q) => ({ ...q, cx: 4, cy: 10 }));
    expect(campaignPlacements(run)[0].perks).toEqual({ lifesteal: 8, thorns: 100 });
    const wave = newRun('menschen', 3);
    wave.relics = ['blutkelch'];
    expect(relicPerks(wave, A('bogen'))).toBeUndefined();
  });
});

describe('Relikte zwischen den Schlachten', () => {
  const campaign = (relics: string[], bonuses = ['schaden', 'leben']) => {
    const run = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses }, 7, ['Rivale']);
    const reg = run.campaign!.map[0];
    const stage = reg.findIndex((nodes) => nodes.some((n) => n.t === 'schlacht'));
    run.campaign!.target = [stage, reg[stage].findIndex((n) => n.t === 'schlacht')];
    run.relics = relics;
    run.squads.push({ id: 50, unit: A('schildwall'), cx: 5, cy: 9 });
    run.squads.push({ id: 51, unit: A('bogen'), cx: 6, cy: 9 });
    return run;
  };
  const win = (endHp: number[]) =>
    ({
      winner: 0,
      timeout: false,
      ticks: 1,
      units: [],
      squads: [{ side: 0, id: 50, endHp }],
      survivors: [1, 0],
    }) as unknown as BattleResult;

  it('Münzbeutel: mehr Gold, noch mehr ohne verlorenen Trupp', () => {
    expect(applyCampaignResult(campaign(['muenzbeutel']), win([500])).gold).toBe(Math.floor(BAL.goldBattle * 1.35));
    expect(applyCampaignResult(campaign(['muenzbeutel']), win([0])).gold).toBe(Math.floor(BAL.goldBattle * 1.1));
  });

  it('Salbentopf: Überlebende sind nach dem Sieg geheilt, Gefallene fehlen weiter', () => {
    const run = campaign(['salbentopf']);
    applyCampaignResult(run, win([300, 0, 700]));
    expect(run.squads.find((q) => q.id === 50)!.hp).toEqual([1000, 1000]);
    const without = campaign([]);
    applyCampaignResult(without, win([300, 0, 700]));
    expect(without.squads.find((q) => q.id === 50)!.hp).toEqual([300, 700]);
  });

  it('Festung der ersten Region: ein Relikt zur Wahl', () => {
    const run = campaign([]);
    run.campaign!.target = [run.campaign!.map[0].length - 1, 0];
    const out = applyCampaignResult(run, win([1000]));
    expect(out.regionDone).toBe(true);
    expect(run.relicChoice).toHaveLength(2);
  });

  it('Heldenboni: Tempo schützt vor Pfeilen, Nähe des Helden gibt Rüstung, Heldentruppart steigt schneller auf', () => {
    const hero = { name: 'Test', arch: 'schildwall', bonuses: ['tempo', 'heldennah'] };
    expect(heroSquadBonus(hero, A('bogen'), false)).toEqual({ speedPct: 15, arrowPct: 20 });
    expect(heroSquadBonus(hero, A('schildwall'), true)).toMatchObject({ auraDmgPct: 20, auraArmor: 2 });
    const run = campaign([], ['heldenart', 'leben']);
    const r = win([1000]);
    (r.squads as unknown[]).push({ side: 0, id: 51, endHp: [1000] });
    applyCampaignResult(run, r);
    expect(run.squads.find((q) => q.id === 51)!.xp).toBe(2);
    expect(run.squads.find((q) => q.id === 50)!.xp).toBe(1);
  });
});
