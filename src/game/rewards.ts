import { hashInts, Rng } from '../sim/rng';
import { NO_MODS } from '../sim/types';
import { FACTION_UNITS, UNITS, type UnitKind } from '../sim/units';
import { addSquad, isBoss, type RunState } from './run';

export type UpgradeStat = 'hp' | 'dmg' | 'armor' | 'speed' | 'extra';

export type Reward =
  | { type: 'squad'; kind: UnitKind; count: number }
  | { type: 'upgrade'; kind: UnitKind; stat: UpgradeStat; amount: number };

const STAT_LABEL: Record<UpgradeStat, string> = {
  hp: 'Gestählte Leiber',
  dmg: 'Geschärfte Klingen',
  armor: 'Verstärkte Rüstung',
  speed: 'Gewaltmarsch',
  extra: 'Verstärkung',
};

export function rewardTitle(r: Reward): string {
  if (r.type === 'squad') return r.count > 1 ? `${r.count}× ${UNITS[r.kind].name}` : UNITS[r.kind].name;
  return STAT_LABEL[r.stat];
}

export function rewardText(r: Reward): string {
  const name = UNITS[r.kind].name;
  if (r.type === 'squad') {
    return `${r.count > 1 ? `${r.count} neue Trupps` : 'Ein neuer Trupp'} ${name} schließt sich deinem Heer an.\n\n${UNITS[r.kind].desc}`;
  }
  switch (r.stat) {
    case 'hp': return `Alle ${name}: +${r.amount}% Lebenspunkte.`;
    case 'dmg': return `Alle ${name}: +${r.amount}% Schaden.`;
    case 'armor': return `Alle ${name}: +${r.amount} Rüstung.`;
    case 'speed': return `Alle ${name}: +${r.amount}% Tempo.`;
    case 'extra': return `Alle Trupps ${name}: +${r.amount} Krieger pro Trupp.`;
  }
}

export function rollRewards(run: RunState): Reward[] {
  const rng = new Rng(hashInts(run.seed, run.wave, 0x7e3a));
  const kinds = FACTION_UNITS[run.faction];
  const owned = new Set(run.squads.map((s) => s.kind));
  const boss = isBoss(run.wave - 1); // Belohnung gilt für die gerade geschlagene Welle
  const mult = boss ? 2 : 1;
  const out: Reward[] = [];
  const seen = new Set<string>();

  const addUnique = (r: Reward) => {
    const key = JSON.stringify(r);
    if (seen.has(key)) return false;
    seen.add(key);
    out.push(r);
    return true;
  };

  // Mindestens ein neuer Trupp in der Auswahl.
  const squadWeights = kinds.map((k) => (UNITS[k].role === 'schwer' ? (run.wave >= 3 ? 2 : 0) : UNITS[k].role === 'kavallerie' ? 3 : 4));
  addUnique({ type: 'squad', kind: rng.weighted(kinds, squadWeights), count: mult });

  let guard = 0;
  while (out.length < 3 && guard++ < 50) {
    if (rng.int(100) < 40) {
      addUnique({ type: 'squad', kind: rng.weighted(kinds, squadWeights), count: mult });
      continue;
    }
    const pool = kinds.filter((k) => owned.has(k));
    const kind = rng.pick(pool.length ? pool : kinds);
    const stats: UpgradeStat[] = ['hp', 'dmg', 'armor', 'speed'];
    if (UNITS[kind].squadSize > 1) stats.push('extra');
    const stat = rng.pick(stats);
    const amount = { hp: 20, dmg: 20, armor: 1, speed: 15, extra: UNITS[kind].squadSize >= 6 ? 2 : 1 }[stat] * mult;
    addUnique({ type: 'upgrade', kind, stat, amount });
  }
  return out;
}

export function applyReward(run: RunState, r: Reward) {
  if (r.type === 'squad') {
    for (let i = 0; i < r.count; i++) addSquad(run, r.kind);
    return;
  }
  const m = { ...(run.upgrades[r.kind] ?? NO_MODS) };
  switch (r.stat) {
    case 'hp': m.hpPct += r.amount; break;
    case 'dmg': m.dmgPct += r.amount; break;
    case 'armor': m.armor += r.amount; break;
    case 'speed': m.speedPct += r.amount; break;
    case 'extra': m.extra += r.amount; break;
  }
  run.upgrades[r.kind] = m;
}
