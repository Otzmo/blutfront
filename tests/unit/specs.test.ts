import { beforeEach, describe, expect, it } from 'vitest';
import { battlePlacements, buyPromotion, campaignPlacements, newCampaign, promote } from '../../src/core/campaign';
import { loadProfile, saveProfile } from '../../src/core/profile';
import { armyValue, dismiss, dismissValue, newRun, recruitArchetype, squadValue } from '../../src/core/run';
import { emptyProfile, parseProfile, parseRun } from '../../src/core/save';
import { availableSpecs, canChooseSpec, chooseSpec, specBonus, specsOf, unlockedSpecs, unlockSpec } from '../../src/core/specs';
import { ARCHETYPES } from '../../src/core/archetypes';
import { SPECS } from '../../src/content/specs';
import { BAL, RANK_PCT } from '../../src/content/campaign';

const arch = (id: string) => ARCHETYPES.find((a) => a.id === id)!;
const NAMES = ['Rivale A', 'Rivale B'];

describe('Spezialisierungen (Richtungen)', () => {
  beforeEach(() => saveProfile(emptyProfile()));

  it('jede Truppart hat genau zwei Richtungen', () => {
    for (const a of ARCHETYPES) expect(specsOf(a.id).length).toBe(2);
    expect(SPECS.length).toBe(ARCHETYPES.length * 2);
  });

  it('freischalten kostet Ruhm, nichts ist von Anfang an frei', () => {
    const s = SPECS[0];
    expect(unlockedSpecs('menschen')).toEqual([]);
    expect(unlockSpec('menschen', s.id)).toBe(false);
    saveProfile({ ...emptyProfile(), fame: { menschen: s.fame + 1, orks: 0 } });
    expect(unlockSpec('menschen', s.id)).toBe(true);
    expect(loadProfile().fame!.menschen).toBe(1);
    expect(unlockedSpecs('menschen')).toEqual([s.id]);
    expect(unlockSpec('menschen', s.id)).toBe(false);
  });

  it('Wellen-Modus: alle Richtungen sofort wählbar; Kampagne: nur freigeschaltete', () => {
    const wave = newRun('menschen', 1);
    expect(availableSpecs(wave).length).toBe(SPECS.length);
    const camp = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] }, 7, NAMES);
    expect(availableSpecs(camp)).toEqual([]);
    saveProfile({ ...emptyProfile(), specs: { menschen: ['bollwerk'], orks: [] } });
    expect(availableSpecs(camp)).toEqual(['bollwerk']);
  });

  it('wählen erst ab Veteran, nur passende Truppart, nur einmal, nie der Anführer', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const sq = recruitArchetype(run, arch('schildwall'))!;
    expect(canChooseSpec(sq)).toBe(false);
    expect(chooseSpec(run, sq, 'bollwerk')).toBe(false); // Rekrut
    promote(sq);
    expect(chooseSpec(run, sq, 'berserker')).toBe(false); // falsche Truppart
    expect(chooseSpec(run, sq, 'bollwerk')).toBe(true);
    expect(chooseSpec(run, sq, 'sturmschild')).toBe(false); // bleibt für immer
    expect(sq.spec).toBe('bollwerk');
    const camp = newCampaign('menschen', { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'leben'] }, 7, NAMES);
    saveProfile({ ...emptyProfile(), specs: { menschen: ['bollwerk'], orks: [] } });
    const hero = camp.squads.find((q) => q.leader)!;
    expect(canChooseSpec(hero)).toBe(false);
    expect(chooseSpec(camp, hero, 'bollwerk')).toBe(false);
  });

  it('Wirkung als Veteran einfach, als Elite doppelt', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const sq = recruitArchetype(run, arch('schildwall'))!;
    promote(sq);
    chooseSpec(run, sq, 'bollwerk');
    expect(specBonus(sq)).toEqual({ armorAdd: 2, speedPct: -10 });
    promote(sq);
    expect(specBonus(sq)).toEqual({ armorAdd: 4, speedPct: -20 });
  });

  it('Wellen-Modus: Rang kaufbar, Schlacht bekommt Veteranenbonus und Richtung', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const sq = recruitArchetype(run, arch('bogen'))!;
    sq.cx = 10;
    sq.cy = 5;
    expect(buyPromotion(run, sq)).toBe(true);
    chooseSpec(run, sq, 'weitschuetze');
    const p = battlePlacements(run).find((x) => x.id === sq.id)!;
    expect(p.vet).toBe(RANK_PCT[1]);
    expect(p.rangeAdd).toBe(2000);
  });

  it('Kampagne: Richtung wirkt in der Aufstellung', () => {
    const camp = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] }, 7, NAMES);
    saveProfile({ ...emptyProfile(), specs: { menschen: ['eisenreiter'], orks: [] } });
    camp.gold = 10000;
    const sq = recruitArchetype(camp, arch('ritter'))!;
    sq.cx = 10;
    sq.cy = 3;
    promote(sq);
    expect(chooseSpec(camp, sq, 'eisenreiter')).toBe(true);
    const p = campaignPlacements(camp).find((x) => x.id === sq.id)!;
    expect(p.armorAdd).toBeGreaterThanOrEqual(2);
  });

  it('Heereswert zählt gekaufte Ränge mit', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const sq = recruitArchetype(run, arch('bogen'))!;
    const before = armyValue(run);
    expect(before).toBe(squadValue(sq));
    promote(sq);
    expect(armyValue(run)).toBe(Math.floor((squadValue(sq) * (100 + BAL.promotePct)) / 100));
  });

  it('Entlassen erstattet auch das Gold der gekauften Ränge (Wellen-Modus voll)', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const start = run.gold;
    const sq = recruitArchetype(run, arch('ritter'))!;
    expect(buyPromotion(run, sq)).toBe(true);
    expect(buyPromotion(run, sq)).toBe(true);
    dismiss(run, sq);
    expect(run.gold).toBe(start);
  });

  it('Kampagne: Entlassen bringt die Hälfte, Ränge eingerechnet', () => {
    const camp = newCampaign('menschen', { name: 'Test', arch: 'bogen', bonuses: ['ruestung', 'leben'] }, 7, NAMES);
    camp.gold = 10000;
    const sq = recruitArchetype(camp, arch('ritter'))!;
    const plain = dismissValue(sq, camp);
    promote(sq);
    expect(dismissValue(sq, camp)).toBe(Math.floor(((squadValue(sq) + Math.floor((squadValue(sq) * BAL.promotePct) / 100)) * 50) / 100));
    expect(dismissValue(sq, camp)).toBeGreaterThan(plain);
  });

  it('Richtung und Freischaltungen überstehen Speichern und Laden', () => {
    const run = newRun('menschen', 1);
    run.gold = 10000;
    const sq = recruitArchetype(run, arch('ritter'))!;
    promote(sq);
    chooseSpec(run, sq, 'schwere_lanze');
    const back = parseRun(JSON.parse(JSON.stringify(run)))!;
    expect(back.squads[0].spec).toBe('schwere_lanze');
    const prof = parseProfile(JSON.parse(JSON.stringify({ ...emptyProfile(), specs: { menschen: ['henker'], orks: [] } })))!;
    expect(prof.specs!.menschen).toEqual(['henker']);
  });
});
