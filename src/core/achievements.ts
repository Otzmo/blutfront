// Statistik über alle Schlachten und Erfolge. Läuft nach jeder Schlacht; der Aufrufer speichert das Profil.
import { ACHIEVEMENTS, type AchievementDef } from '../content/achievements';
import { archetypeOf } from './archetypes';
import { difficultyOf, rankOf, type CampaignOutcome } from './campaign';
import type { BattleResult } from './types';
import type { Profile, ProfileStats, RunState } from './run';

export function emptyStats(): ProfileStats {
  return { battles: 0, won: 0, lost: 0, kills: 0, fallen: 0, dealt: 0, byArch: {} };
}

/** Was eine Schlacht für die Erfolge bedeutet. */
interface Facts {
  win: boolean;
  /** Im Wellen-Modus gewonnene Welle. */
  waveWon?: number;
  r: BattleResult;
  run: RunState;
  outcome?: CampaignOutcome;
}

const CHECKS: Record<string, (a: AchievementDef, f: Facts, s: ProfileStats) => boolean> = {
  erster_sieg: (_a, f) => f.win,
  feinde_100: (a, _f, s) => s.kills >= a.n!,
  feinde_1000: (a, _f, s) => s.kills >= a.n!,
  schlachten_50: (a, _f, s) => s.battles >= a.n!,
  ohne_verluste: (_a, f) => f.win && f.r.squads.every((q) => q.side !== 0 || q.lost === 0),
  knapp: (a, f) => f.win && f.r.survivors[0] <= a.n!,
  unterzahl: (_a, f) => {
    const size = (side: number) => f.r.squads.filter((q) => q.side === side).reduce((n, q) => n + q.size, 0);
    return f.win && size(1) >= 2 * size(0);
  },
  eine_art: (a, f) => {
    if (!f.win) return false;
    const mine = f.r.squads.filter((q) => q.side === 0);
    const kinds = new Set(mine.map((q) => archetypeOf(q.unit)?.id ?? '?'));
    return mine.length >= a.n! && kinds.size === 1;
  },
  volles_heer: (a, f) => f.win && f.r.squads.filter((q) => q.side === 0).length >= a.n!,
  elite: (_a, f) => !!f.run.campaign && f.run.squads.some((q) => !q.leader && rankOf(q) >= 2),
  welle_10: (a, f) => (f.waveWon ?? 0) >= a.n!,
  welle_20: (a, f) => (f.waveWon ?? 0) >= a.n!,
  festung: (_a, f) => !!f.outcome?.regionDone,
  rivale_faellt: (_a, f) => !!f.run.campaign && f.r.leaderEnd?.side === 1 && f.r.leaderEnd.how === 'fallen',
  sieg_knappe: (_a, f) => !!f.outcome?.campaignWon && difficultyOf(f.run.campaign!).id === 'knappe',
  sieg_kriegsherr: (_a, f) => !!f.outcome?.campaignWon && difficultyOf(f.run.campaign!).id === 'kriegsherr',
  sieg_blutfront: (_a, f) => !!f.outcome?.campaignWon && difficultyOf(f.run.campaign!).id === 'blutfront',
};

/**
 * Zählt die Schlacht in die Statistik und schaltet Erfolge frei.
 * Gibt die neu freigeschalteten Erfolge zurück (für Anzeige und Steam).
 */
export function recordBattle(p: Profile, f: Facts): string[] {
  const s = p.stats ?? emptyStats();
  s.battles++;
  if (f.win) s.won++;
  else s.lost++;
  for (const q of f.r.squads) {
    if (q.side !== 0) continue;
    s.kills += q.kills;
    s.fallen += q.lost;
    s.dealt += q.dealt;
    const id = archetypeOf(q.unit)?.id;
    if (id) s.byArch[id] = (s.byArch[id] ?? 0) + q.dealt;
  }
  p.stats = s;
  const have = new Set(p.achievements ?? []);
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (have.has(a.id)) continue;
    const check = CHECKS[a.id];
    if (!check) throw new Error(`Erfolg ohne Prüfung: ${a.id}`);
    if (check(a, f, s)) fresh.push(a.id);
  }
  if (fresh.length) p.achievements = [...(p.achievements ?? []), ...fresh];
  return fresh;
}

/** Truppart mit dem meisten Schaden über alle Schlachten. */
export function favoriteArch(s: ProfileStats): string | null {
  let best: string | null = null;
  for (const [id, n] of Object.entries(s.byArch)) if (!best || n > s.byArch[best]) best = id;
  return best;
}
