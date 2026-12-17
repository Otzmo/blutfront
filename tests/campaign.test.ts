import { describe, expect, it } from 'vitest';
import { simulate } from '../src/sim/simulate';
import { applyCampaignResult, campaignPlacements, campaignWave, enterNode, generateRegion, newCampaign, reachable } from '../src/game/campaign';
import { autoPlace } from '../src/game/autoplace';
import type { BattleSetup, SquadPlacement } from '../src/sim/types';

const sw = { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true } as const;

describe('Kampagne', () => {
  it('Karte: Stufe 1 Schlacht, Stufe 6 Rast, Boss am Ende, jeder Ort erreichbar', () => {
    for (const seed of [1, 7, 99, 12345]) for (let r = 0; r < 3; r++) {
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
    const strong: SquadPlacement[] = [0, 1, 2, 3, 4, 6].map((cx) => ({ unit: { base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' }, cx, cy: 1, id: cx + 1 }));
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
    const run = newCampaign('anselm', 'murgash');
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
});
