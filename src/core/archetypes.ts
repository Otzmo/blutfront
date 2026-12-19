// Archetypen: die festen Trupps des Spiels. Freies Ausrüsten gibt es nicht mehr.
import { ARCH_STATS } from '../content/archetypes';
import { loadoutCost, type Loadout } from './units';

/** Ein Archetyp; Namen und Texte stehen in den Sprachdateien (`arch.<id>`). */
export interface ArchetypeDef {
  id: string;
  unit: Loadout;
}

export const ARCHETYPES: ArchetypeDef[] = ARCH_STATS.map((s) => ({ id: s.id, unit: s.unit }));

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
