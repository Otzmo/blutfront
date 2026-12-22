// Erste Zeile des Ergebnisfensters: warum die Schlacht so ausging. Nur Textschlüssel, damit es ohne Grafik prüfbar ist.
import type { CampaignOutcome } from '../../core/campaign';
import type { BattleResult } from '../../core/types';

/** Der Rivale lebt noch, obwohl die Schlacht gewonnen ist: Die Zeit lief ab. */
export const wonByTime = (r: Pick<BattleResult, 'winner' | 'timeout'>) => r.winner === 0 && r.timeout;

/** Schlüssel unter `battle.result.` für den Grund des Ausgangs in der Kampagne. */
export function campaignReason(
  r: Pick<BattleResult, 'winner' | 'timeout'>,
  oc: Pick<CampaignOutcome, 'campaignWon' | 'regionDone' | 'rivalFled' | 'leaderFell'>,
): string[] {
  if (r.winner !== 0) return [oc.leaderFell ? 'leaderLost' : r.timeout ? 'timeLost' : 'armyLost'];
  if (oc.campaignWon) return [r.timeout ? 'campaignWonTime' : 'campaignWon'];
  const time = r.timeout ? ['timeWon'] : [];
  if (oc.regionDone) return [...time, oc.rivalFled ? 'rivalFled' : 'fortressFell'];
  return r.timeout ? time : ['survivors'];
}

/** Dasselbe für den Wellen-Modus. */
export function waveReason(r: Pick<BattleResult, 'winner' | 'timeout'>): string[] {
  if (r.winner === 0) return r.timeout ? ['timeWon'] : ['survivors'];
  if (r.timeout) return ['timeLost'];
  return [r.winner === -1 ? 'draw' : 'waveLost'];
}
