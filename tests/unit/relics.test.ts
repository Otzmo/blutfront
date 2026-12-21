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
import { RELIC_NODE_STR, RELIC_WAVE_EVERY, RELICS } from '../../src/content/relics';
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

  it('Werte: Relikte wirken je Rolle, in Kampagne und Wellen-Modus', () => {
    const wave = newRun('menschen', 3);
    wave.relics = ['blutkelch', 'kettenhemd', 'himmelspfeil'];
    expect(relicBonus(wave, A('schildwall'))).toEqual({ dmgPct: 6, armorAdd: 1 });
    expect(relicBonus(wave, A('bogen'))).toEqual({ dmgPct: 21 });
    wave.squads.push({ id: 1, unit: A('bogen'), cx: 4, cy: 10 });
    expect(battlePlacements(wave)[0].dmgPct).toBe(21);

    const camp = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['schaden', 'leben'] }, 9, NAMES);
    const base = campaignPlacements({ ...camp, squads: camp.squads.map((q) => ({ ...q, cx: 4, cy: 10 })) })[0];
    camp.relics = ['blutkelch', 'knochenamulett'];
    const withRelic = campaignPlacements({ ...camp, squads: camp.squads.map((q) => ({ ...q, cx: 4, cy: 10 })) })[0];
    expect(withRelic.dmgPct).toBe((base.dmgPct ?? 0) + 6);
    expect(withRelic.hpPct).toBe((base.hpPct ?? 0) + 8);
  });

  it('Wellen-Modus: nach jeder fünften Welle Relikte zur Wahl, Münzbeutel bringt mehr Gold', () => {
    const run = newRun('menschen', 5);
    for (let w = 1; w < RELIC_WAVE_EVERY; w++) {
      const out = applyWaveWin(run);
      expect(out.gold).toBe(GOLD_PER_WIN);
      expect(out.relicChoice).toBeUndefined();
    }
    const out = applyWaveWin(run);
    expect(out.relicChoice).toHaveLength(2);
    expect(run.wave).toBe(RELIC_WAVE_EVERY + 1);
    run.relicChoice = undefined;
    run.relics = ['muenzbeutel'];
    expect(applyWaveWin(run).gold).toBe(Math.floor((GOLD_PER_WIN * 115) / 100));
  });

  it('Wellen-Modus bietet keine Heil-Relikte an', () => {
    saveProfile({ ...emptyProfile(), relics: { menschen: ['salbentopf'], orks: [] } });
    expect(relicPool(newRun('menschen', 1))).not.toContain('salbentopf');
    const camp = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['schaden', 'leben'] }, 9, NAMES);
    expect(relicPool(camp)).toContain('salbentopf');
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
