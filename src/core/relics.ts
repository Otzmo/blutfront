// Relikte: freischalten (Profil), anbieten, wählen und ihre Wirkung auf die eigenen Trupps.
// Nur Kampagne; die Relikte eines Laufs stehen in `RunState.relics`.
import { RELIC_BY_ID, RELIC_CHOICES, RELICS, type RelicDef } from '../content/relics';
import { SPEC_KEYS } from '../content/specs';
import { loadProfile, saveProfile } from './profile';
import { hashInts, Rng } from './rng';
import type { RunState } from './run';
import type { Perks, SquadPlacement } from './types';
import { UNLOCK_ALL } from './unlockAll';
import { unitDef, type Faction, type Loadout } from './units';

export type RelicBonus = Pick<SquadPlacement, 'armorAdd' | 'dmgPct' | 'hpPct' | 'speedPct' | 'cdPct'>;
const KEYS = ['armorAdd', 'dmgPct', 'hpPct', 'speedPct', 'cdPct'] as const;

/** Relikte als Liste (unbekannte Kennungen fallen weg). */
export function relicDefs(ids: readonly string[] | undefined): RelicDef[] {
  return (ids ?? []).map((id) => RELIC_BY_ID.get(id)).filter((r): r is RelicDef => !!r);
}

/** In der Ruhmeshalle freigeschaltete Relikte der Fraktion (die freien immer dabei). */
export function unlockedRelics(f: Faction): string[] {
  const have = new Set(loadProfile().relics?.[f] ?? []);
  return RELICS.filter((r) => UNLOCK_ALL || r.fame === 0 || have.has(r.id)).map((r) => r.id);
}

/** Ruhmeshalle: Relikt mit Ruhm freischalten. */
export function unlockRelic(f: Faction, id: string): boolean {
  const r = RELIC_BY_ID.get(id);
  const p = loadProfile();
  const fame = p.fame?.[f] ?? 0;
  const have = p.relics?.[f] ?? [];
  if (!r || r.fame === 0 || have.includes(id) || fame < r.fame) return false;
  p.fame = { menschen: 0, orks: 0, ...(p.fame ?? {}) };
  p.fame[f] -= r.fame;
  p.relics = { menschen: [], orks: [], ...(p.relics ?? {}) };
  p.relics[f] = [...have, id];
  saveProfile(p);
  return true;
}

/** Relikte, die man in diesem Lauf noch erhalten kann: freigeschaltet und noch nicht im Besitz. Im Wellen-Modus keine. */
export function relicPool(run: RunState): string[] {
  const own = new Set(run.relics ?? []);
  if (!run.campaign) return [];
  return unlockedRelics(run.faction).filter((id) => !own.has(id));
}

/** Nach einer Schlacht: Relikte anbieten. Zwei zur Wahl, eines gleich in den Besitz, keines = leer. */
export function offerRelics(run: RunState, salt: number): { relic?: string; relicChoice?: string[] } {
  const pool = relicPool(run);
  const rng = new Rng(hashInts(run.seed, salt, 0x4e11c));
  const pick: string[] = [];
  while (pick.length < RELIC_CHOICES && pool.length) pick.push(pool.splice(rng.int(pool.length), 1)[0]);
  if (pick.length === 1) {
    run.relics = [...(run.relics ?? []), pick[0]];
    return { relic: pick[0] };
  }
  if (pick.length > 1) {
    run.relicChoice = pick;
    return { relicChoice: pick };
  }
  return {};
}

/** Ein angebotenes Relikt nehmen. */
export function chooseRelic(run: RunState, id: string): boolean {
  if (!run.relicChoice?.includes(id)) return false;
  run.relics = [...(run.relics ?? []), id];
  delete run.relicChoice;
  return true;
}

/** Werte-Boni der Relikte für einen eigenen Trupp. */
export function relicBonus(run: RunState, unit: Loadout): RelicBonus {
  const out: RelicBonus = {};
  // Relikte gibt es nur in der Kampagne (Wunsch des Nutzers Dezember 2026); alte Wellen-Spielstände behalten sie ohne Wirkung.
  if (!run.campaign) return out;
  const role = unitDef(unit).role;
  for (const r of relicDefs(run.relics)) {
    if (r.role && r.role !== role) continue;
    for (const k of KEYS) if (r[k]) out[k] = (out[k] ?? 0) + r[k]!;
  }
  return out;
}

/** Fähigkeiten der Relikte für einen eigenen Trupp (nichts = undefined). Jede Fähigkeit kommt je Truppart höchstens einmal vor. */
export function relicPerks(run: RunState, unit: Loadout): Perks | undefined {
  if (!run.campaign) return undefined;
  const { role } = unitDef(unit);
  const out: Perks = {};
  for (const r of relicDefs(run.relics)) if (r.perks && (!r.role || r.role === role)) Object.assign(out, r.perks);
  return Object.keys(out).length ? out : undefined;
}

/** Heilt ein Relikt nach jedem Sieg die Verwundeten? */
export function healsWounded(run: RunState): boolean {
  return !!run.campaign && relicDefs(run.relics).some((r) => r.healWounded);
}

/** Summe eines Feldzug-Werts über die Relikte des Laufs. */
export function relicSum(run: RunState, key: 'goldPct' | 'healOffPct' | 'flawlessPct'): number {
  if (!run.campaign) return 0;
  return relicDefs(run.relics).reduce((sum, r) => sum + (r[key] ?? 0), 0);
}

type AnyBonus = Pick<SquadPlacement, (typeof SPEC_KEYS)[number]>;
/** Zwei Sätze Werte-Boni zusammenzählen (Held, Relikte, Spezialisierung). */
export function addBonus<T extends AnyBonus>(a: T, b: AnyBonus): T {
  const out = { ...a };
  for (const k of SPEC_KEYS) if (b[k]) out[k] = ((out[k] ?? 0) + b[k]!) as T[typeof k];
  return out;
}
