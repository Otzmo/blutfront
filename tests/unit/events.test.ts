import { beforeEach, describe, expect, it } from 'vitest';
import { enemyGold, enterNode, generateRegion, isBattle, newCampaign, nodeAt } from '../../src/core/campaign';
import { saveProfile } from '../../src/core/profile';
import { canChooseEvent, chooseEvent, eventChoices, eventPool, pickEvent } from '../../src/core/events';
import { newRun, recruitArchetype, rankOf } from '../../src/core/run';
import { emptyProfile, parseRun } from '../../src/core/save';
import { applyWaveWin, currentWave } from '../../src/core/waves';
import { ARCHETYPES } from '../../src/core/archetypes';
import { EVENT_BY_ID, EVENT_WAVE_EVERY, EVENTS } from '../../src/content/events';
import { RELIC_WAVE_EVERY } from '../../src/content/relics';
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

  it('Wellen-Modus: keine Kampagnen-Ereignisse, jedes hat mindestens zwei Wahlen', () => {
    const run = newRun('menschen', 1);
    const pool = eventPool(run);
    expect(pool.some((e) => e.campaign)).toBe(false);
    expect(pool.length).toBeGreaterThanOrEqual(10);
    for (const e of pool) {
      const ch = eventChoices(run, e);
      expect(ch.length).toBeGreaterThanOrEqual(2);
      expect(ch.some(({ c }) => c.campaign)).toBe(false);
    }
    expect(eventPool(camp()).length).toBe(EVENTS.length);
  });

  it('kein Ereignis doppelt, bis alle dran waren', () => {
    const run = newRun('menschen', 1);
    const n = eventPool(run).length;
    const ids = new Set<string>();
    for (let k = 0; k < n; k++) ids.add(pickEvent(run, k));
    expect(ids.size).toBe(n);
    pickEvent(run, 99);
    expect(run.seenEvents!.length).toBe(1);
  });

  it('Wellen-Modus: nach jeder dritten Welle ein Ereignis, aber nicht bei Relikt-Wellen', () => {
    const run = newRun('menschen', 1);
    for (let w = 1; w <= 15; w++) {
      run.wave = w;
      delete run.event;
      delete run.relicChoice;
      const res = applyWaveWin(run);
      const expected = w % RELIC_WAVE_EVERY !== 0 && w % EVENT_WAVE_EVERY === 0;
      expect(!!res.event, `Welle ${w}`).toBe(expected);
      expect(!!run.event).toBe(expected);
    }
  });

  it('Wahl kostet Gold, ist ohne Gold gesperrt und schließt das Ereignis', () => {
    const run = newRun('menschen', 1);
    run.event = 'soeldner';
    run.gold = 100;
    expect(canChooseEvent(run, 0)).toBe(false);
    expect(chooseEvent(run, 0)).toBeNull();
    run.gold = 1000;
    const res = chooseEvent(run, 0)!;
    expect(res.lines[0]).toMatchObject({ k: 'recruit', rank: 2 });
    expect(run.gold).toBe(750);
    expect(run.squads.length).toBe(1);
    expect(rankOf(run.squads[0])).toBe(2);
    expect(run.event).toBeUndefined();
    expect(chooseEvent(run, 0)).toBeNull();
  });

  it('Kampagnen-Wahl ist im Wellen-Modus gesperrt', () => {
    const run = newRun('menschen', 1);
    run.event = 'deserteure';
    expect(canChooseEvent(run, 1)).toBe(false);
    expect(canChooseEvent(run, 2)).toBe(true);
  });

  it('gleicher Lauf, gleiche Wahl = gleicher Ausgang (fester Zufall)', () => {
    const a = newRun('menschen', 5);
    const b = newRun('menschen', 5);
    for (const r of [a, b]) {
      r.gold = 500;
      r.event = 'wuerfel';
    }
    expect(chooseEvent(a, 0)).toEqual(chooseEvent(b, 0));
    expect(a.gold).toBe(b.gold);
  });

  it('Änderung des Gegnergolds wirkt auf die nächste Welle und gilt nur einmal', () => {
    const run = newRun('menschen', 1);
    const before = currentWave(run);
    const gold = (w: typeof before) => w.squads.length;
    run.event = 'spaeher';
    chooseEvent(run, 0);
    expect(run.nextEnemyPct).toBe(-15);
    expect(gold(currentWave(run))).toBeLessThanOrEqual(gold(before));
    applyWaveWin(run);
    expect(run.nextEnemyPct).toBeUndefined();
  });

  it('Kampagne: Gegnergold mit Ereignis-Änderung', () => {
    const c = camp().campaign!;
    const nd = c.map[0][0][0];
    expect(enemyGold(c, nd, 0, -20)).toBe(Math.floor((enemyGold(c, nd, 0) * 80) / 100));
  });

  it('Ausbildung: ein Trupp steigt auf; ohne passenden Trupp gibt es Gold', () => {
    const run = newRun('menschen', 1);
    run.gold = 1000;
    run.event = 'heilerin';
    expect(canChooseEvent(run, 1)).toBe(false); // nur Kampagne
    const c = camp();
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
