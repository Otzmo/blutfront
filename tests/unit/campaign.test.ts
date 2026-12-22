import { generateWave } from '../../src/core/waves';
import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/core/simulate';
import {
  buyPromotion,
  promoteCost,
  applyCampaignResult,
  campaignPlacements,
  campaignWave,
  enterNode,
  generateRegion,
  bannerPool,
  difficultyOf,
  enemyGold,
  playerWorth,
  BAL,
  RIVAL_ID,
  archetypeById,
  bonusAllowed,
  healCost,
  heroSquadBonus,
  newCampaign,
  rankOf,
  randomRival,
  reachable,
} from '../../src/core/campaign';
import { saveProfile } from '../../src/core/profile';
import { archetypeOf } from '../../src/core/archetypes';
import { CAMPAIGN_MAX_SQUADS, duplicate, maxSquads, newRun, recruitArchetype } from '../../src/core/run';
import { emptyProfile } from '../../src/core/save';
import { BANNERS } from '../../src/content/effects';
import { autoPlace } from '../../src/core/autoplace';
import { EV_STRIDE, EV_WALL, GRID, type BattleSetup, type SquadPlacement } from '../../src/core/types';
import { addPalisade, addRiver, emptyTerrain, isBlocked } from '../../src/core/terrain';
import { ARCHETYPES } from '../../src/core/archetypes';

const A = (id: string) => ARCHETYPES.find((a) => a.id === id)!.unit;
const hold = { move: 'halten', wait: 10 } as const;
/** Steht je eine lebende Figur in einer gesperrten Zelle? */
function entersWall(r: ReturnType<typeof simulate>, terrain: number[]): boolean {
  const n = r.units.length;
  for (let t = 0; t <= r.ticks; t++)
    for (let i = 0; i < n; i++) {
      const o = (t * n + i) * 3;
      if (r.frames[o + 2] <= 0) continue;
      if (isBlocked(terrain[Math.floor(r.frames[o + 1] / 2000) * GRID + Math.floor(r.frames[o] / 2000)] as 0)) return true;
    }
  return false;
}

const sw = { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true } as const;

const NAMES = ['Rivale A', 'Rivale B', 'Rivale C'];

describe('Kampagne', () => {
  it('Karte: Stufe 1 Schlacht, Stufe 6 Rast, Boss am Ende, jeder Ort erreichbar', () => {
    for (const seed of [1, 7, 99, 12345])
      for (let r = 0; r < 3; r++) {
        const reg = generateRegion(seed, r);
        expect(reg.length).toBe(7);
        expect(reg[0].every((n) => n.t === 'schlacht')).toBe(true);
        expect(reg[5].every((n) => n.t === 'lager' || n.t === 'schmiede')).toBe(true);
        expect(reg[4].every((n) => n.t === 'schlacht')).toBe(true);
        expect(reg[6][0].t).toBe('boss');
        for (let s = 0; s < 5; s++) for (let j = 0; j < reg[s + 1].length; j++) expect(reg[s].some((n) => n.links.includes(j))).toBe(true);
      }
  });

  it('Verwundete treten mit weniger Figuren und Leben an', () => {
    const p: SquadPlacement = { unit: sw, cx: 5, cy: 10, id: 1, hp: [1000, 500, 0] };
    const r = simulate({ seed: 3, sides: [[{ ...p, hp: [1000, 500] }], [{ unit: sw, cx: 5, cy: 1, id: 1 }]] });
    const mine = r.squads.find((q) => q.side === 0)!;
    expect(mine.size).toBe(2);
    expect(mine.endHp!.length).toBe(2);
  });

  it('Fällt der Anführer, verliert seine Seite; flieht der Rivale, gewinnt der Spieler', () => {
    const lone: SquadPlacement = { unit: sw, cx: 5, cy: 10, id: 1, leader: 'hold', hp: [50] };
    const strong: SquadPlacement[] = [0, 1, 2, 3, 4, 6].map((cx) => ({
      unit: { base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' },
      cx,
      cy: 1,
      id: cx + 1,
    }));
    const helpers: SquadPlacement[] = [0, 1, 2].map((cx) => ({ unit: sw, cx, cy: 11, id: 10 + cx }));
    const setup: BattleSetup = { seed: 5, sides: [[lone, ...helpers], strong] };
    const r = simulate(setup);
    expect(r.winner).toBe(1);
    const rival: SquadPlacement = { unit: sw, cx: 5, cy: 1, id: 999, leader: 'flee' };
    const r2 = simulate({ seed: 6, sides: [strong.map((q) => ({ ...q, cy: 10 })), [rival]] });
    expect(r2.winner).toBe(0);
    expect(r2.leaderEnd).toEqual({ side: 1, how: 'fled' });
    expect(r2.survivors[1]).toBeGreaterThan(0);
  });

  it('Ein Lauf: Schlacht schlagen, Verluste bleiben, Gold und Ruhm kommen', () => {
    const run = newCampaign('menschen', { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'schaden'] }, 7, NAMES);
    expect(run.squads.length).toBe(1);
    expect(run.squads[0].leader).toBe(true);
    const [s, i] = reachable(run.campaign!)[0];
    enterNode(run, s, i);
    expect(run.campaign!.target).toEqual([s, i]);
    autoPlace(run);
    const w = campaignWave(run);
    expect(w.squads.length).toBeGreaterThan(0);
    const r = simulate({ seed: 1, sides: [campaignPlacements(run), w.squads], terrain: w.terrain });
    const gold = run.gold;
    const oc = applyCampaignResult(run, r);
    if (oc.win) {
      expect(run.gold).toBe(gold + oc.gold);
      expect(run.campaign!.stage).toBe(0);
      expect(run.campaign!.fame).toBe(1);
    } else {
      expect(oc.leaderFell || r.winner !== 0).toBe(true);
    }
  });

  it('Fluss: niemand betritt das Wasser, die Nahkämpfer kommen über die Furten', () => {
    const terrain = addRiver(emptyTerrain(), 3);
    const r = simulate({
      seed: 7,
      terrain,
      sides: [
        [
          { unit: A('schlaechter'), cx: 5, cy: 9 },
          { unit: A('ritter'), cx: 1, cy: 10 },
        ],
        [{ unit: A('schildwall'), cx: 5, cy: 2, orders: hold }],
      ],
    });
    expect(entersWall(r, terrain)).toBe(false);
    expect(r.winner).toBe(0);
  });

  it('Palisade: Steinschleudern zerschlagen sie, sonst bleibt sie zu', () => {
    const terrain = addPalisade(emptyTerrain(), 3);
    const r = simulate({
      seed: 5,
      terrain,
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
    for (let k = 0; k < r.events.length; k += EV_STRIDE) if (r.events[k + 2] === EV_WALL) walls++;
    expect(walls).toBeGreaterThan(0);
    const r2 = simulate({
      seed: 5,
      terrain,
      sides: [[{ unit: A('schlaechter'), cx: 5, cy: 9 }], [{ unit: A('bogen'), cx: 5, cy: 1, orders: hold }]],
    });
    expect(entersWall(r2, terrain)).toBe(false);
  });

  it('Verstärkung erscheint erst später und zählt bis dahin mit', () => {
    const r = simulate({
      seed: 2,
      sides: [
        [{ unit: A('ritter'), cx: 5, cy: 10 }],
        [
          { unit: A('bogen'), cx: 5, cy: 2 },
          { unit: A('schlaechter'), cx: 0, cy: 0, arrive: 400 },
        ],
      ],
    });
    const q = r.squads.findIndex((s) => s.arrive === 400);
    const n = r.units.length;
    const i = r.units.findIndex((u) => u.squad === q);
    // vor der Ankunft unbewegt
    expect(r.frames[(Math.min(399, r.ticks) * n + i) * 3]).toBe(r.frames[i * 3]);
    expect(r.ticks).toBeGreaterThan(400);
  });

  it('Banner und Bedingungen ändern den Verlauf', () => {
    const sides: BattleSetup['sides'] = [
      [
        { unit: A('schildwall'), cx: 5, cy: 9 },
        { unit: A('bogen'), cx: 5, cy: 10 },
      ],
      [
        { unit: A('schlaechter'), cx: 5, cy: 2 },
        { unit: A('armbrust'), cx: 6, cy: 1 },
      ],
    ];
    const base = simulate({ seed: 4, sides });
    const banner = simulate({ seed: 4, sides: [[{ ...sides[0][0], banner: 'blutbanner' }, sides[0][1]], sides[1]] });
    const rain = simulate({ seed: 4, sides, condition: 'regen' });
    expect(banner.checksum).not.toBe(base.checksum);
    expect(rain.checksum).not.toBe(base.checksum);
    expect(simulate({ seed: 4, sides, condition: 'regen' }).checksum).toBe(rain.checksum);
  });

  it('Banner einer Truppart wirken nur auf diese Truppart', () => {
    const foe = [
      { unit: A('ritter'), cx: 5, cy: 2 },
      { unit: A('armbrust'), cx: 6, cy: 1 },
      { unit: A('schildwall'), cx: 4, cy: 2 },
    ];
    const pairs = [
      ['bollwerk', 'schildwall'],
      ['hackbeil', 'schlaechter'],
      ['speerwald', 'pikeniere'],
      ['langbogen', 'bogen'],
      ['bolzenbanner', 'armbrust'],
      ['jagdbanner', 'jaeger'],
      ['lanzenbanner', 'ritter'],
      ['steppenbanner', 'reiterschuetzen'],
      ['belagerungsbanner', 'belagerung'],
    ] as const;
    for (const [id, arch] of pairs) {
      const own = [{ unit: A(arch), cx: 5, cy: 9 }];
      const base = simulate({ seed: 3, sides: [own, foe] }).checksum;
      expect(simulate({ seed: 3, sides: [[{ ...own[0], banner: id }], foe] }).checksum, id).not.toBe(base);
      // Eine andere Truppart mit demselben Banner bleibt unverändert
      const other = [{ unit: A(arch === 'schlaechter' ? 'schildwall' : 'schlaechter'), cx: 5, cy: 9 }];
      const otherBase = simulate({ seed: 3, sides: [other, foe] }).checksum;
      expect(simulate({ seed: 3, sides: [[{ ...other[0], banner: id }], foe] }).checksum, `${id} fremd`).toBe(otherBase);
    }
  });

  it('jedes neue Banner wirkt im Kampf', () => {
    const own = [
      { unit: A('schildwall'), cx: 5, cy: 9 },
      { unit: A('bogen'), cx: 5, cy: 10 },
      { unit: A('jaeger'), cx: 6, cy: 9 },
    ];
    const foe = [
      { unit: A('schildwall'), cx: 5, cy: 2 },
      { unit: A('armbrust'), cx: 6, cy: 1 },
      { unit: A('bogen'), cx: 4, cy: 1 },
    ];
    const base = simulate({ seed: 7, sides: [own, foe] }).checksum;
    const fresh = ['rostbanner', 'wolfsbanner', 'mauerbanner', 'fluchbanner'] as const;
    for (const id of fresh) {
      const r = simulate({ seed: 7, sides: [[{ ...own[0], banner: id }, own[1], own[2]], foe] });
      expect(r.checksum, id).not.toBe(base);
    }
  });

  it('Ork-Kampagne: Ork-Held, zufälliger Menschen-Rivale, Bossschlacht mit Rivalenbanner', () => {
    const run = newCampaign('orks', { name: 'Test', arch: 'pikeniere', bonuses: ['tempo', 'leben'] }, 42, NAMES);
    expect(run.faction).toBe('orks');
    expect(run.enemyFaction).toBe('menschen');
    const c = run.campaign!;
    expect(c.map[0][6][0].cond).toBe(c.rival.weather);
    c.regions = ['grenzmark', 'schwarzmoor', 'aschberge']; // Region mit Verstärkung in der Festung
    c.target = [6, 0];
    c.battleNo = 5; // wie bei einem echten Lauf, sonst reicht das Gold nicht für Verstärkung
    const w = campaignWave(run);
    const rival = w.squads.find((q) => q.id === 999)!;
    expect(rival.banner).toBe(c.rival.banner);
    expect(w.squads.some((q) => q.arrive)).toBe(true);
  });

  it('Banner einer Truppart gibt es nur als Beute, wenn sie im Heer ist', () => {
    saveProfile({ ...emptyProfile(), banners: { menschen: ['blutbanner', 'bollwerk', 'langbogen'], orks: [] } });
    const run = newCampaign('menschen', { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'schaden'] }, 7, NAMES);
    expect(bannerPool(run).sort()).toEqual(['blutbanner', 'bollwerk']);
    saveProfile(emptyProfile());
  });
  it('der Rivale trägt ein allgemeines Banner oder das seiner Truppart', () => {
    for (let seed = 1; seed < 200; seed++) {
      const r = randomRival(NAMES, seed);
      const a = BANNERS[r.banner].arch;
      expect(!a || a === r.arch, `${seed}: ${r.banner} bei ${r.arch}`).toBe(true);
    }
  });

  it('Heldenboni: kein Wert doppelt, Rivale ohne Feldzug-Boni', () => {
    expect(bonusAllowed(['schaden'], 'berserker')).toBe(false);
    expect(bonusAllowed(['leben'], 'berserker')).toBe(true);
    for (let seed = 1; seed < 100; seed++) {
      const r = randomRival(NAMES, seed);
      expect(r.bonuses.length).toBe(2);
      expect(bonusAllowed([r.bonuses[0]], r.bonuses[1])).toBe(true);
      for (const id of r.bonuses) expect(['beute', 'wundarzt', 'feldherr']).not.toContain(id);
    }
  });
  it('Heldenboni wirken: Truppart des Helden, Nähe, Gold, Heilen, Truppzahl', () => {
    const hero = { name: 'Test', arch: 'schildwall', bonuses: ['heldenart', 'heldennah'] };
    expect(heroSquadBonus(hero, A('schildwall'), false)).toMatchObject({ dmgPct: 30, armorAdd: 1 });
    expect(heroSquadBonus(hero, A('bogen'), false)).toEqual({});
    expect(heroSquadBonus(hero, A('schildwall'), true).auraDmgPct).toBe(20);
    const run = newCampaign('menschen', { name: 'Test', arch: 'schildwall', bonuses: ['feldherr', 'wundarzt'] }, 7, NAMES);
    expect(maxSquads(run)).toBe(CAMPAIGN_MAX_SQUADS + 1);
    const sq = { ...run.squads[0], hp: [500, 500, 500, 500, 500, 500, 500, 500, 500] };
    expect(healCost(sq, run.campaign!.leader)).toBeLessThan(healCost(sq));
    // Nähe-Bonus verändert die Schlacht
    const own: SquadPlacement[] = [
      { unit: A('schildwall'), cx: 5, cy: 10, orders: hold },
      { unit: A('schlaechter'), cx: 6, cy: 10, orders: hold },
    ];
    const foe: SquadPlacement[] = [{ unit: A('schlaechter'), cx: 5, cy: 1 }];
    const base = simulate({ seed: 3, sides: [own, foe] }).checksum;
    const aura = simulate({ seed: 3, sides: [[{ ...own[0], auraDmgPct: 10 }, own[1]], foe] }).checksum;
    expect(aura).not.toBe(base);
  });

  it('Kampagne: höchstens 3 Trupps je Truppart, der Held zählt nicht mit; Gegner ebenso', () => {
    const hero = { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'schaden'] };
    const run = newCampaign('menschen', hero, 7, NAMES);
    run.gold = 100000;
    const a = archetypeById('schildwall')!;
    for (let i = 0; i < 3; i++) expect(recruitArchetype(run, a)).not.toBeNull();
    expect(recruitArchetype(run, a)).toBeNull();
    expect(
      duplicate(
        run,
        run.squads.find((q) => !q.leader)!,
      ),
    ).toBeNull();
    // Held + 3 Schildwälle
    expect(run.squads.filter((q) => q.unit.weapon === a.unit.weapon && q.unit.armor === a.unit.armor).length).toBe(4);
    // andere Truppart geht weiter
    expect(recruitArchetype(run, archetypeById('bogen')!)).not.toBeNull();
    // Gegner: in jeder Schlacht der ersten Region höchstens 3 je Truppart (ohne Rivalen selbst), höchstens 12 Trupps im Hauptheer
    const c = run.campaign!;
    run.gold = 0;
    for (const [si, st] of c.map[0].entries())
      for (const [ni, n] of st.entries()) {
        if (n.t !== 'schlacht' && n.t !== 'schwer' && n.t !== 'boss') continue;
        c.target = [si, ni];
        const w = campaignWave(run);
        const ids = w.squads.filter((q) => q.id !== RIVAL_ID).map((q) => archetypeOf(q.unit)?.id);
        for (const id of new Set(ids)) expect(ids.filter((x) => x === id).length).toBeLessThanOrEqual(3);
      }
    delete c.target;
  });

  it('Gegnergold: nie weniger als der Wert des eigenen Heeres × Stufe, festgehalten beim Vormerken', () => {
    const hero = { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'schaden'] };
    for (const d of ['knappe', 'kriegsherr', 'blutfront']) {
      const run = newCampaign('menschen', hero, 7, NAMES, d);
      const c = run.campaign!;
      const [stage, node] = c.map[0].flatMap((st, si) => st.map((n, ni) => [si, ni, n] as const)).find(([, , n]) => n.t === 'schlacht')!;
      const nd = c.map[0][stage][node];
      const pct = difficultyOf(c).enemyPct;
      // Startgold 600, alle 12 Gegner-Plätze auch in Festungen
      expect(BAL.startGold).toBe(600);
      expect(BAL.bossMax).toEqual([12, 12, 12]);
      // reiches Heer: die Untergrenze greift
      run.gold += 50000;
      const worth = playerWorth(run);
      expect(worth).toBeGreaterThan(50000);
      expect(enemyGold(c, nd, worth)).toBe(Math.floor((worth * BAL.floorPct * pct) / 10000));
      // armes Heer: die Formel bleibt
      expect(enemyGold(c, nd, 0)).toBe(enemyGold(c, nd));
      // Vormerken hält den Wert fest; Gold danach ausgeben ändert den Gegner nicht
      enterNode(run, stage, node);
      expect(c.targetWorth).toBe(worth);
      const before = campaignWave(run);
      run.gold -= 30000;
      expect(campaignWave(run)).toEqual(before);
    }
  });

  it('Schwierigkeit: nur das Gegnergold ändert sich, alte Kampagnen sind Knappe', () => {
    const hero = { name: 'Test', arch: 'schildwall', bonuses: ['ruestung', 'schaden'] };
    const easy = newCampaign('menschen', hero, 7, NAMES).campaign!;
    const hard = newCampaign('menschen', hero, 7, NAMES, 'blutfront').campaign!;
    expect(easy.difficulty).toBe('knappe');
    const nd = easy.map[0][0][0];
    // bis auf Rundung genau der Stufenaufschlag
    expect(
      Math.abs(enemyGold(hard, nd) - Math.floor((enemyGold(easy, nd) * difficultyOf(hard).enemyPct) / difficultyOf(easy).enemyPct)),
    ).toBeLessThanOrEqual(1);
    const old = { ...easy };
    delete old.difficulty;
    expect(difficultyOf(old).id).toBe('knappe');
    expect(enemyGold(old, nd)).toBe(enemyGold(easy, nd));
    // die Karte ist dieselbe, nur die Gegner sind reicher
    expect(hard.map).toEqual(easy.map);
  });

  it('Veteranenrang kaufen: kostet Gold, zwei Stufen bis Elite, nicht für den Helden', () => {
    const run = newCampaign('menschen', { name: 'Test', arch: 'schildwall', bonuses: [] }, 11, NAMES);
    const hero = run.squads.find((q) => q.leader)!;
    expect(promoteCost(hero)).toBe(0);
    const sq = recruitArchetype(run, ARCHETYPES[0])!;
    const price = promoteCost(sq);
    expect(price).toBeGreaterThan(0);
    run.gold = price - 1;
    expect(buyPromotion(run, sq)).toBe(false);
    expect(rankOf(sq)).toBe(0);
    run.gold = 10000;
    expect(buyPromotion(run, sq)).toBe(true);
    expect(rankOf(sq)).toBe(1);
    expect(run.gold).toBe(10000 - price);
    expect(buyPromotion(run, sq)).toBe(true);
    expect(rankOf(sq)).toBe(2);
    expect(promoteCost(sq)).toBe(0);
    expect(buyPromotion(run, sq)).toBe(false);
  });
});

describe('Wellen-Modus', () => {
  it('auch hier höchstens 12 eigene Trupps', () => {
    const run = newRun('menschen', 3);
    run.gold = 100000;
    expect(maxSquads(run)).toBe(12);
    for (let i = 0; i < 20; i++) recruitArchetype(run, ARCHETYPES[i % ARCHETYPES.length]);
    expect(run.squads).toHaveLength(12);
    expect(duplicate(run, run.squads[0])).toBeNull();
  });
  it('Gegner haben auch höchstens 12 Trupps, übriges Gold macht sie zu Veteranen', () => {
    const w = generateWave(5, 30, 'orks');
    expect(w.squads.length).toBeLessThanOrEqual(12);
    expect(w.squads).toHaveLength(12);
    expect(w.vet).toBeGreaterThan(0);
  });
});
