import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyCampaignResult,
  battlePlacements,
  campaignPlacements,
  generateRegion,
  healCost,
  isBattle,
  newCampaign,
} from '../../src/core/campaign';
import { loadProfile, saveProfile } from '../../src/core/profile';
import { chooseRelic, relicBonus, relicPool, unlockedRelics, unlockRelic } from '../../src/core/relics';
import { GOLD_PER_WIN, newRun } from '../../src/core/run';
import { emptyProfile, parseProfile, parseRun } from '../../src/core/save';
import { applyWaveWin } from '../../src/core/waves';
import { ARCHETYPES } from '../../src/core/archetypes';
import { RELIC_NODE_STR, RELICS } from '../../src/content/relics';
import type { BattleResult } from '../../src/core/types';

const A = (id: string) => ARCHETYPES.find((a) => a.id === id)!.unit;
const NAMES = ['Rivale A', 'Rivale B'];
const WIN = { winner: 0, timeout: false, ticks: 1, units: [], squads: [], survivors: [1, 0] } as unknown as BattleResult;

describe('Relikte', () => {
  beforeEach(() => saveProfile(emptyProfile()));

  it('drei Relikte sind von Anfang an frei, die übrigen kosten Ruhm', () => {
    const free = RELICS.filter((r) => r.fame === 0).map((r) => r.id);
    expect(free.length).toBe(3);
    expect(unlockedRelics('menschen')).toEqual(free);
    const r = RELICS.find((x) => x.fame > 0)!;
    expect(unlockRelic('menschen', r.id)).toBe(false); // kein Ruhm
    saveProfile({ ...emptyProfile(), fame: { menschen: r.fame + 2, orks: 0 } });
    expect(unlockRelic('menschen', r.id)).toBe(true);
    expect(loadProfile().fame!.menschen).toBe(2);
    expect(unlockedRelics('menschen')).toContain(r.id);
    expect(unlockRelic('menschen', r.id)).toBe(false); // schon frei
  });

  it('jede Region hat mindestens einen Relikt-Ort, er ist eine Schlacht mit Auftrag', () => {
    for (const seed of [1, 7, 99, 12345, 4242])
      for (let r = 0; r < 3; r++) {
        const nodes = generateRegion(seed, r).flat();
        const rel = nodes.filter((n) => n.t === 'relikt');
        expect(rel.length).toBeGreaterThan(0);
        for (const n of rel) {
          expect(isBattle(n.t)).toBe(true);
          expect(n.str).toBe(RELIC_NODE_STR);
          expect(n.task).toBeDefined();
        }
      }
  });

  it('Sieg am Relikt-Ort: zwei Relikte zur Wahl, das gewählte wirkt auf passende Trupps', () => {
    const run = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] }, 7, NAMES);
    const c = run.campaign!;
    const stage = c.map[0].findIndex((nodes) => nodes.some((n) => n.t === 'relikt'));
    const node = c.map[0][stage].findIndex((n) => n.t === 'relikt');
    c.target = [stage, node];
    const oc = applyCampaignResult(run, WIN);
    expect(oc.relicChoice).toHaveLength(2);
    expect(run.relicChoice).toEqual(oc.relicChoice);
    expect(chooseRelic(run, 'gibt-es-nicht')).toBe(false);
    const pick = oc.relicChoice![0];
    expect(chooseRelic(run, pick)).toBe(true);
    expect(run.relics).toEqual([pick]);
    expect(run.relicChoice).toBeUndefined();
    expect(relicPool(run)).not.toContain(pick);
  });

  it('Werte: Relikte wirken je Rolle (nur Kampagne)', () => {
    const roles = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['schaden', 'leben'] }, 3, NAMES);
    roles.relics = ['goldhufeisen', 'russzahnrad'];
    expect(relicBonus(roles, A('ritter'))).toEqual({ speedPct: 10 });
    expect(relicBonus(roles, A('belagerung'))).toEqual({ dmgPct: 20 });
    expect(relicBonus(roles, A('bogen'))).toEqual({});
    const wave = newRun('menschen', 3);
    wave.relics = ['blutkelch'];
    wave.squads.push({ id: 1, unit: A('bogen'), cx: 4, cy: 10 });
    expect(battlePlacements(wave)[0].perks).toBeUndefined();

    const camp = newCampaign('menschen', { name: 'Test', arch: 'belagerung', bonuses: ['schaden', 'leben'] }, 9, NAMES);
    const base = campaignPlacements({ ...camp, squads: camp.squads.map((q) => ({ ...q, cx: 4, cy: 10 })) })[0];
    camp.relics = ['russzahnrad'];
    const withRelic = campaignPlacements({ ...camp, squads: camp.squads.map((q) => ({ ...q, cx: 4, cy: 10 })) })[0];
    expect(withRelic.dmgPct).toBe((base.dmgPct ?? 0) + 20);
    expect(withRelic.perks).toEqual({ slow: 50 });
  });

  it('Wellen-Modus: keine Relikte, alte Relikte im Spielstand wirken nicht', () => {
    const run = newRun('menschen', 5);
    saveProfile({ ...emptyProfile(), relics: { menschen: RELICS.map((r) => r.id), orks: [] } });
    expect(relicPool(run)).toEqual([]);
    for (let w = 1; w <= 10; w++) {
      const out = applyWaveWin(run);
      expect(out).toEqual({ gold: GOLD_PER_WIN });
      expect(run.relicChoice).toBeUndefined();
    }
    run.relics = ['muenzbeutel', 'blutkelch'];
    expect(applyWaveWin(run).gold).toBe(GOLD_PER_WIN);
    expect(relicBonus(run, A('schildwall'))).toEqual({});
  });

  it('Salbentopf macht Heilen billiger', () => {
    const sq = { id: 1, unit: A('schildwall'), cx: null, cy: null, hp: [1000, 1000, 1000, 1000, 500] };
    expect(healCost(sq, undefined, 30)).toBeLessThan(healCost(sq));
  });

  it('Spielstand und Profil behalten Relikte; alte Stände ohne Relikte laden weiter', () => {
    const run = newRun('menschen', 2);
    expect(parseRun(JSON.parse(JSON.stringify(run))).relics).toBeUndefined();
    run.relics = ['blutkelch'];
    run.relicChoice = ['pilgerstab', 'wolfszahn'];
    const back = parseRun(JSON.parse(JSON.stringify(run)));
    expect(back.relics).toEqual(['blutkelch']);
    expect(back.relicChoice).toEqual(['pilgerstab', 'wolfszahn']);
    const p = { ...emptyProfile(), relics: { menschen: ['wolfszahn'], orks: [] } };
    expect(parseProfile(JSON.parse(JSON.stringify(p))).relics).toEqual(p.relics);
  });
});
