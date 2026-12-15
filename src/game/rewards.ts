import { hashInts, Rng } from '../sim/rng';
import { NO_MODS } from '../sim/types';
import { FACTION_UNITS, UNITS, type UnitKind } from '../sim/units';
import { RELIC_IDS, RELICS, type RelicId } from './relics';
import { addSquad, isBoss, type RunState } from './run';

export type UpgradeStat = 'hp' | 'dmg' | 'armor' | 'speed' | 'extra';

export type Reward =
  | { type: 'squad'; kind: UnitKind; count: number }
  | { type: 'upgrade'; kind: UnitKind; stat: UpgradeStat; amount: number }
  | { type: 'relic'; relic: RelicId };

const STAT_LABEL: Record<UpgradeStat, string> = {
  hp: 'Gestählte Leiber',
  dmg: 'Geschärfte Klingen',
  armor: 'Verstärkte Rüstung',
  speed: 'Gewaltmarsch',
  extra: 'Verstärkung',
};

export function rewardTitle(r: Reward): string {
  if (r.type === 'relic') return RELICS[r.relic].name;
  if (r.type === 'squad') return r.count > 1 ? `${r.count}× ${UNITS[r.kind].name}` : UNITS[r.kind].name;
  return STAT_LABEL[r.stat];
}

export function rewardText(r: Reward): string {
  if (r.type === 'relic') return `${RELICS[r.relic].desc}\n\nGilt für den Rest des Feldzugs.`;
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

export function squadWeight(kind: UnitKind, wave: number): number {
  const d = UNITS[kind];
  if (d.role === 'schwer') return wave >= 3 ? 2 : 0;
  if (d.role === 'kavallerie') return 3;
  if (d.cost >= 150) return wave >= 2 ? 3 : 0;
  return 4;
}

export function randomRelic(run: RunState, rng: Rng, exclude: RelicId[] = []): RelicId | null {
  const owned = new Set([...(run.relics ?? []), ...exclude]);
  const free = RELIC_IDS.filter((r) => !owned.has(r));
  return free.length ? rng.pick(free) : null;
}

export function rollRewards(run: RunState): Reward[] {
  const rng = new Rng(hashInts(run.seed, run.wave, 0x7e3a));
  const kinds = FACTION_UNITS[run.faction];
  const owned = new Set(run.squads.map((s) => s.kind));
  const boss = isBoss(run.wave - 1); // Belohnung gilt für die gerade geschlagene Welle
  const mult = boss ? 2 : 1;
  const count = (run.relics ?? []).includes('kasse') ? 4 : 3;
  const out: Reward[] = [];
  const seen = new Set<string>();

  const addUnique = (r: Reward) => {
    const key = JSON.stringify(r);
    if (seen.has(key)) return false;
    seen.add(key);
    out.push(r);
    return true;
  };

  const weights = kinds.map((k) => squadWeight(k, run.wave));
  // Mindestens ein neuer Trupp in der Auswahl.
  addUnique({ type: 'squad', kind: rng.weighted(kinds, weights), count: mult });
  // Nach einem Boss immer ein Relikt, sonst mit etwas Glück.
  if (boss || rng.int(100) < 30) {
    const relic = randomRelic(run, rng);
    if (relic) addUnique({ type: 'relic', relic });
  }

  let guard = 0;
  while (out.length < count && guard++ < 60) {
    if (rng.int(100) < 40) {
      addUnique({ type: 'squad', kind: rng.weighted(kinds, weights), count: mult });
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
  if (r.type === 'relic') {
    run.relics = [...(run.relics ?? []), r.relic];
    return;
  }
  if (r.type === 'squad') {
    for (let i = 0; i < r.count; i++) addSquad(run, r.kind);
    return;
  }
  addUpgrade(run, r.kind, r.stat, r.amount);
}

export function addUpgrade(run: RunState, kind: UnitKind, stat: UpgradeStat, amount: number) {
  const m = { ...NO_MODS, ...(run.upgrades[kind] ?? {}) };
  switch (stat) {
    case 'hp': m.hpPct += amount; break;
    case 'dmg': m.dmgPct += amount; break;
    case 'armor': m.armor += amount; break;
    case 'speed': m.speedPct += amount; break;
    case 'extra': m.extra += amount; break;
  }
  run.upgrades[kind] = m;
}
