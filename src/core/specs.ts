// Spezialisierungen: freischalten (Profil, nur für die Kampagne nötig), wählen ab dem Veteranenrang und ihre Wirkung (als Elite doppelt).
// Nur eigene Trupps; Gegner und Bots haben nie eine Richtung.
import { SPEC_BY_ID, SPEC_KEYS, SPECS, type SpecDef } from '../content/specs';
import { archetypeOf } from './archetypes';
import { loadProfile, saveProfile } from './profile';
import { rankOf, type RunState, type Squad } from './run';
import type { SquadPlacement } from './types';
import { UNLOCK_ALL } from './unlockAll';
import type { Faction } from './units';

export type SpecBonus = Pick<SquadPlacement, (typeof SPEC_KEYS)[number]>;

/** Die Richtungen einer Truppart. */
export function specsOf(arch: string): SpecDef[] {
  return SPECS.filter((s) => s.arch === arch);
}

/** In der Ruhmeshalle freigeschaltete Richtungen der Fraktion. */
export function unlockedSpecs(f: Faction): string[] {
  const have = new Set(loadProfile().specs?.[f] ?? []);
  return SPECS.filter((s) => UNLOCK_ALL || have.has(s.id)).map((s) => s.id);
}

/** Ruhmeshalle: Richtung mit Ruhm freischalten. */
export function unlockSpec(f: Faction, id: string): boolean {
  const s = SPEC_BY_ID.get(id);
  const p = loadProfile();
  const fame = p.fame?.[f] ?? 0;
  const have = p.specs?.[f] ?? [];
  if (!s || have.includes(id) || fame < s.fame) return false;
  p.fame = { menschen: 0, orks: 0, ...(p.fame ?? {}) };
  p.fame[f] -= s.fame;
  p.specs = { menschen: [], orks: [], ...(p.specs ?? {}) };
  p.specs[f] = [...have, id];
  saveProfile(p);
  return true;
}

/** Kann der Trupp jetzt eine Richtung wählen? Veteran oder Elite, noch keine Richtung, nicht der Anführer. */
export function canChooseSpec(sq: Squad): boolean {
  return !sq.leader && !sq.spec && rankOf(sq) >= 1;
}

/** Wählbare Richtungen im Lauf: im Wellen-Modus alle, in der Kampagne nur freigeschaltete (Wunsch des Nutzers). */
export function availableSpecs(run: RunState): string[] {
  return run.campaign ? unlockedSpecs(run.faction) : SPECS.map((s) => s.id);
}

/** Richtung wählen: nur eine wählbare Richtung der eigenen Truppart. */
export function chooseSpec(run: RunState, sq: Squad, id: string): boolean {
  const s = SPEC_BY_ID.get(id);
  if (!s || !canChooseSpec(sq) || s.arch !== archetypeOf(sq.unit)?.id || !availableSpecs(run).includes(id)) return false;
  sq.spec = id;
  return true;
}

/** Wirkung der Richtung eines Trupps: als Veteran einfach, als Elite doppelt. */
export function specBonus(sq: Squad): SpecBonus {
  const s = sq.spec ? SPEC_BY_ID.get(sq.spec) : undefined;
  const k = rankOf(sq);
  const out: SpecBonus = {};
  if (!s || sq.leader || k < 1) return out;
  for (const key of SPEC_KEYS) if (s[key]) out[key] = s[key]! * k;
  return out;
}
