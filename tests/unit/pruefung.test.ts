// Fehler aus der großen Prüfung im Dezember 2026: Jeder Fall war einmal falsch und darf nicht wiederkommen.
import { beforeEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../src/content/achievements';
import { MAX_SAME_ARCH } from '../../src/content/campaign';
import { recordBattle } from '../../src/core/achievements';
import { archetypeById, applyCampaignResult, BOSS_STAGE, enterNode, generateRegion, newCampaign, useForge } from '../../src/core/campaign';
import { emptyProfile, loadProfile, memoryProfileStore, raiseBest, useProfileStore } from '../../src/core/profile';
import { parseRun } from '../../src/core/save';
import { simulate } from '../../src/core/simulate';
import type { BattleResult, SquadPlacement } from '../../src/core/types';
import type { Squad } from '../../src/core/run';
import { keyOf } from '../../src/input/actions';
import { campaignReason, waveReason } from '../../src/scenes/battle/resultText';

const unit = archetypeById('ritter')!.unit;
const army = (cy: number): SquadPlacement[] => [3, 5, 7].map((cx, i) => ({ unit, cx, cy, id: i + 1 }));
const fight = (mine: SquadPlacement[], foes: SquadPlacement[]) => simulate({ seed: 3, sides: [mine, foes] });
const campaign = (seed = 5) => newCampaign('menschen', { name: 'Test', arch: 'ritter', bonuses: ['schaden', 'leben'] }, seed, ['Gorzak']);

beforeEach(() => useProfileStore(memoryProfileStore()));

describe('Anführer fällt als Letzter', () => {
  const rival: SquadPlacement = { unit, cx: 5, cy: 1, id: 999, leader: 'hold', hp: [300] };
  it('Rivale: gemeldet, und „Kopf der Schlange“ wird vergeben', () => {
    const r = fight(army(10), [rival]);
    expect(r.winner).toBe(0);
    expect(r.leaderEnd).toEqual({ side: 1, how: 'fallen' });
    const run = campaign();
    const c = run.campaign!;
    c.region = 2;
    c.stage = BOSS_STAGE - 1;
    c.target = [BOSS_STAGE, 0];
    const outcome = applyCampaignResult(run, r);
    expect(outcome.campaignWon).toBe(true);
    expect(recordBattle(loadProfile(), { win: true, r, run, outcome })).toContain('rivale_faellt');
  });
  it('eigener Held: die Niederlage nennt ihn', () => {
    const r: BattleResult = fight([{ ...rival, cy: 10, id: 1 }], army(1));
    expect(r.winner).toBe(1);
    expect(r.leaderEnd).toEqual({ side: 0, how: 'fallen' });
  });
});

describe('Karte', () => {
  it('jede Region hat einen Relikt-Ort und ein Ereignis, auch in seltenen Fällen', () => {
    for (let seed = 1; seed <= 12_000; seed++) {
      const types = new Set(generateRegion(seed, seed % 3).flatMap((nodes) => nodes.map((nd) => nd.t)));
      if (!types.has('relikt') || !types.has('ereignis')) throw new Error(`Seed ${seed}: ${[...types].join(', ')}`);
    }
  }, 30_000);
});

describe('Schmiede', () => {
  it('die offene Wahl übersteht Speichern und Laden und ist danach erledigt', () => {
    const run = campaign();
    const c = run.campaign!;
    c.map[0][1][0] = { ...c.map[0][1][0], t: 'schmiede' };
    const sq: Squad = { id: run.nextId++, unit: { ...archetypeById('bogen')!.unit }, cx: null, cy: null };
    run.squads.push(sq);
    enterNode(run, 1, 0);
    const again = parseRun(JSON.parse(JSON.stringify(run)));
    expect(again.campaign!.forge).toBe(true);
    expect(useForge(again, again.squads[1])).toBe(true);
    expect(again.campaign!.forge).toBeUndefined();
  });
  it('ohne möglichen Aufstieg bleibt keine Wahl offen', () => {
    const run = campaign();
    run.campaign!.map[0][1][0].t = 'schmiede';
    enterNode(run, 1, 0);
    expect(run.campaign!.forge).toBeUndefined();
  });
});

it('Enter am Ziffernblock gilt wie Enter', () => {
  expect(keyOf({ code: 'NumpadEnter', ctrlKey: false, metaKey: false })).toBe('Enter');
});

it('Rekord: nur übertreffen zählt, einstellen nicht', () => {
  const p = emptyProfile();
  expect(raiseBest(p, 'menschen', 4)).toBe(true);
  expect(raiseBest(p, 'menschen', 3)).toBe(false);
  expect(raiseBest(p, 'menschen', 4)).toBe(false);
  expect(p.best.menschen).toBe(4);
  expect(raiseBest(p, 'menschen', 5)).toBe(true);
  expect(p.best.menschen).toBe(5);
});

describe('Ende nach 90 Sekunden', () => {
  const oc = { campaignWon: false, regionDone: false, rivalFled: false, leaderFell: false };
  const won = { winner: 0, timeout: true } as const;
  it('behauptet nicht, der Rivale sei gefallen oder das Heer vernichtet', () => {
    expect(campaignReason(won, { ...oc, regionDone: true, campaignWon: true })).toEqual(['campaignWonTime']);
    expect(campaignReason(won, { ...oc, regionDone: true })).toEqual(['timeWon', 'fortressFell']);
    expect(campaignReason(won, oc)).toEqual(['timeWon']);
    expect(campaignReason({ winner: 1, timeout: true }, oc)).toEqual(['timeLost']);
    expect(waveReason({ winner: 1, timeout: true })).toEqual(['timeLost']);
    expect(waveReason(won)).toEqual(['timeWon']);
  });
  it('ohne Zeitablauf bleiben die bisherigen Texte', () => {
    expect(campaignReason({ winner: 0, timeout: false }, { ...oc, campaignWon: true })).toEqual(['campaignWon']);
    expect(campaignReason({ winner: 1, timeout: false }, { ...oc, leaderFell: true })).toEqual(['leaderLost']);
    expect(waveReason({ winner: -1, timeout: false })).toEqual(['draw']);
  });
});

describe('Erfolge', () => {
  it('„Ein Banner, eine Art“ ist mit der Obergrenze je Truppart erreichbar', () => {
    expect(ACHIEVEMENTS.find((a) => a.id === 'eine_art')!.n).toBeLessThanOrEqual(MAX_SAME_ARCH);
  });
});
