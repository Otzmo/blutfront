import { beforeEach, describe, expect, it } from 'vitest';
import { applyCampaignResult, enemyGold, enterNode, generateRegion, isBattle, newCampaign, nodeAt } from '../../src/core/campaign';
import { saveProfile } from '../../src/core/profile';
import { canChooseEvent, chooseEvent, eventPool, pickEvent } from '../../src/core/events';
import { newRun, recruitArchetype, rankOf } from '../../src/core/run';
import { emptyProfile, parseRun } from '../../src/core/save';
import { applyWaveWin } from '../../src/core/waves';
import type { BattleResult } from '../../src/core/types';
import { ARCHETYPES } from '../../src/core/archetypes';
import { EVENT_BY_ID, EVENTS } from '../../src/content/events';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';

const NAMES = ['Rivale A', 'Rivale B'];
const camp = () => newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] }, 7, NAMES);

describe('Ereignisse', () => {
  beforeEach(() => saveProfile(emptyProfile()));

  it('jedes Ereignis hat Texte für Name, Text und jede Wahl in beiden Sprachen', () => {
    for (const lang of [de, en] as unknown as Record<string, Record<string, Record<string, string>>>[]) {
      for (const e of EVENTS) {
        const tx = lang.event[e.id];
        expect(tx?.name, e.id).toBeTruthy();
        expect(tx?.text, e.id).toBeTruthy();
        e.choices.forEach((_, i) => expect(tx[`c${i}`], `${e.id}.c${i}`).toBeTruthy());
      }
    }
  });

  it('Wellen-Modus: keine Ereignisse', () => {
    const run = newRun('menschen', 1);
    expect(eventPool(run)).toEqual([]);
    expect(() => pickEvent(run, 1)).toThrow();
    run.event = 'bruecke';
    expect(canChooseEvent(run, 0)).toBe(false);
    for (let w = 1; w <= 15; w++) {
      applyWaveWin(run);
      expect(run.relicChoice).toBeUndefined();
    }
    expect(eventPool(camp()).length).toBe(EVENTS.length);
  });

  it('kein Ereignis doppelt, bis alle dran waren', () => {
    const run = camp();
    const n = eventPool(run).length;
    const ids = new Set<string>();
    for (let k = 0; k < n; k++) ids.add(pickEvent(run, k));
    expect(ids.size).toBe(n);
    pickEvent(run, 99);
    expect(run.seenEvents!.length).toBe(1);
  });

  it('Wahl kostet Gold, ist ohne Gold gesperrt und schließt das Ereignis', () => {
    const run = camp();
    run.event = 'soeldner';
    run.gold = 100;
    expect(canChooseEvent(run, 0)).toBe(false);
    expect(chooseEvent(run, 0)).toBeNull();
    run.gold = 1000;
    const res = chooseEvent(run, 0)!;
    expect(res.lines[0]).toMatchObject({ k: 'recruit', rank: 2 });
    expect(run.gold).toBe(750);
    expect(run.squads.length).toBe(2);
    expect(rankOf(run.squads[1])).toBe(2);
    expect(run.event).toBeUndefined();
    expect(chooseEvent(run, 0)).toBeNull();
  });

  it('gleicher Lauf, gleiche Wahl = gleicher Ausgang (fester Zufall)', () => {
    const a = camp();
    const b = camp();
    for (const r of [a, b]) {
      r.gold = 500;
      r.event = 'wuerfel';
    }
    expect(chooseEvent(a, 0)).toEqual(chooseEvent(b, 0));
    expect(a.gold).toBe(b.gold);
  });

  it('Änderung des Gegnergolds gilt nur für die nächste Schlacht', () => {
    const run = camp();
    run.event = 'spaeher';
    chooseEvent(run, 0);
    expect(run.nextEnemyPct).toBe(-15);
    applyCampaignResult(run, { winner: 0, timeout: false, ticks: 1, units: [], squads: [], survivors: [1, 0] } as unknown as BattleResult);
    expect(run.nextEnemyPct).toBeUndefined();
  });

  it('Kampagne: Gegnergold mit Ereignis-Änderung', () => {
    const c = camp().campaign!;
    const nd = c.map[0][0][0];
    expect(enemyGold(c, nd, 0, -20)).toBe(Math.floor((enemyGold(c, nd, 0) * 80) / 100));
  });

  it('Ausbildung: ein Trupp steigt auf; ohne passenden Trupp gibt es Gold', () => {
    const c = camp();
    c.gold = 1000;
    c.event = 'heilerin';
    const sq = recruitArchetype(c, ARCHETYPES[0])!;
    chooseEvent(c, 1);
    expect(rankOf(sq)).toBe(1);
    c.squads = c.squads.filter((q) => q.leader);
    c.event = 'heilerin';
    const g = c.gold;
    const res = chooseEvent(c, 1)!;
    expect(res.lines[0].k).toBe('fallback');
    expect(c.gold).toBeGreaterThan(g);
  });

  it('Kampagne: Fieber verwundet alle außer dem Anführer, Ruhm nie unter 0', () => {
    const c = camp();
    recruitArchetype(c, ARCHETYPES[0]);
    c.event = 'fieber';
    chooseEvent(c, 1);
    for (const q of c.squads) {
      if (q.leader) expect(q.hp).toBeUndefined();
      else expect(q.hp!.every((v) => v === 750)).toBe(true);
    }
    c.campaign!.fame = 1;
    c.event = 'bote';
    chooseEvent(c, 0);
    expect(c.campaign!.fame).toBe(0);
  });

  it('jede Region hat mindestens einen Ereignis-Ort; er ist keine Schlacht', () => {
    for (const seed of [1, 7, 99, 12345, 4242, 31337])
      for (let r = 0; r < 3; r++) {
        const nodes = generateRegion(seed, r).flat();
        const ev = nodes.filter((n) => n.t === 'ereignis');
        expect(ev.length, `seed ${seed} region ${r}`).toBeGreaterThan(0);
        for (const n of ev) {
          expect(isBattle(n.t)).toBe(false);
          expect(n.str).toBeUndefined();
        }
      }
  });

  it('Kampagne: Ereignis-Ort betreten öffnet ein Ereignis, das gespeichert und geladen werden kann', () => {
    const run = camp();
    const c = run.campaign!;
    let at: [number, number] | null = null;
    c.map[0].forEach((nodes, s) => nodes.forEach((nd, n) => nd.t === 'ereignis' && !at && (at = [s, n])));
    expect(at).not.toBeNull();
    expect(enterNode(run, at![0], at![1])).toBe('ereignis');
    expect(nodeAt(c, at![0], at![1]).t).toBe('ereignis');
    expect(EVENT_BY_ID.has(run.event!)).toBe(true);
    run.nextEnemyPct = 10;
    const back = parseRun(JSON.parse(JSON.stringify(run)))!;
    expect(back.event).toBe(run.event);
    expect(back.seenEvents).toEqual(run.seenEvents);
    expect(back.nextEnemyPct).toBe(10);
  });
});
