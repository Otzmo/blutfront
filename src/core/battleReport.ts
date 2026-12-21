// Auswertung einer Schlacht aus dem Ergebnis der Simulation (nur Ganzzahlen).
import { TICK_RATE, type BattleResult, type Side, type SquadStats } from './types';
import { loadoutCost } from './units';

export interface SideTotals {
  squads: number;
  size: number;
  lost: number;
  dealt: number;
  taken: number;
  kills: number;
  /** Gold, das die Seite ins Feld geführt hat (Preis der Trupps). */
  value: number;
}

export interface SquadLine extends SquadStats {
  /** Preis des Trupps. */
  value: number;
  /** Schaden je 100 Gold Truppenpreis. */
  dealtPer100: number;
}

export interface BattleReport {
  /** Dauer in Sekunden. */
  seconds: number;
  totals: [SideTotals, SideTotals];
  /** Kraft je Seite in Prozent (Leben aller Figuren), gleichmäßig über die Schlacht verteilt. */
  timeline: [number[], number[]];
  /** Zeitpunkt (Sekunde), ab dem der spätere Sieger dauerhaft vorn lag; undefiniert bei Unentschieden. */
  turnSecond?: number;
  squads: [SquadLine[], SquadLine[]];
}

/** Zahl der Messpunkte im Verlauf. */
export const TIMELINE_POINTS = 40;

export function battleReport(r: BattleResult): BattleReport {
  const n = r.units.length;
  const frames = r.ticks + 1;
  const max: [number, number] = [0, 0];
  for (const u of r.units) max[u.side] += u.maxHp;
  const strengthAt = (f: number): [number, number] => {
    const hp: [number, number] = [0, 0];
    for (let i = 0; i < n; i++) hp[r.units[i].side] += Math.max(0, r.frames[(f * n + i) * 3 + 2]);
    return [Math.round((hp[0] * 100) / Math.max(1, max[0])), Math.round((hp[1] * 100) / Math.max(1, max[1]))];
  };
  const timeline: [number[], number[]] = [[], []];
  for (let k = 0; k < TIMELINE_POINTS; k++) {
    const f = Math.floor((k * (frames - 1)) / (TIMELINE_POINTS - 1));
    const [a, b] = strengthAt(f);
    timeline[0].push(a);
    timeline[1].push(b);
  }
  // Wendepunkt: letzter Messpunkt, ab dem der Sieger nie mehr hinten lag
  let turnSecond: number | undefined;
  if (r.winner !== -1) {
    const w = r.winner;
    const l = (1 - w) as Side;
    let k = TIMELINE_POINTS - 1;
    while (k > 0 && timeline[w][k - 1] >= timeline[l][k - 1]) k--;
    turnSecond = Math.floor((Math.floor((k * (frames - 1)) / (TIMELINE_POINTS - 1)) + TICK_RATE - 1) / TICK_RATE);
  }
  const empty = (): SideTotals => ({ squads: 0, size: 0, lost: 0, dealt: 0, taken: 0, kills: 0, value: 0 });
  const totals: [SideTotals, SideTotals] = [empty(), empty()];
  const squads: [SquadLine[], SquadLine[]] = [[], []];
  for (const q of r.squads) {
    const value = loadoutCost(q.unit);
    const t = totals[q.side];
    t.squads++;
    t.size += q.size;
    t.lost += q.lost;
    t.dealt += q.dealt;
    t.taken += q.taken;
    t.kills += q.kills;
    t.value += value;
    squads[q.side].push({ ...q, value, dealtPer100: Math.floor((q.dealt * 100) / Math.max(1, value)) });
  }
  for (const s of squads) s.sort((a, b) => b.dealt - a.dealt);
  return { seconds: Math.ceil(r.ticks / TICK_RATE), totals, timeline, ...(turnSecond !== undefined ? { turnSecond } : {}), squads };
}
