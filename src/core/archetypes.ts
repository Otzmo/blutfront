// Archetypen: die festen Trupps des Spiels. Freies Ausrüsten gibt es nicht mehr.
import type { Orders } from './types';
import { ARCH_STATS, ARCHETYPE_TEXTS } from '../content/archetypes';
import { loadoutCost, type Faction, type Loadout } from './units';

export interface ArchetypeDef {
  id: string;
  name: Record<Faction, string>;
  unit: Loadout;
  orders?: Orders;
  desc: string;
  strong: string;
  weak: string;
}

export const ARCHETYPES: ArchetypeDef[] = ARCHETYPE_TEXTS.map((t) => {
  const s = ARCH_STATS.find((a) => a.id === t.id);
  if (!s) throw new Error(`Archetyp ohne Werte: ${t.id}`);
  return { ...t, unit: s.unit };
});

export const ARCHETYPE_LOADOUTS: Loadout[] = ARCHETYPES.map((a) => a.unit);

const key = (l: Loadout) => `${l.base}|${l.weapon}|${l.ranged ?? ''}|${l.armor}|${l.shield ? 1 : 0}|${l.offhand ?? ''}`;
const BY_KEY = new Map(ARCHETYPES.map((a) => [key(a.unit), a]));

/** Archetyp zu einer Ausrüstung, falls sie einem entspricht. */
export function archetypeOf(l: Loadout): ArchetypeDef | undefined {
  return BY_KEY.get(key(l));
}

/** Ist die Ausrüstung ein Archetyp? Andere Trupps gibt es im Spiel nicht mehr. */
export function isArchetype(l: Loadout): boolean {
  return BY_KEY.has(key(l));
}

/** Preis eines Archetyps (aus der Tabelle). */
export function archetypeCost(a: ArchetypeDef): number {
  return loadoutCost(a.unit);
}

export function archetypePrice(l: Loadout): number {
  return loadoutCost(l);
}
