// Archetypen: die festen Trupps des Spiels. Freies Ausrüsten gibt es nicht mehr.
import type { Orders } from '../sim/types';
import { ARCH_STATS } from '../sim/archStats';
import { loadoutCost, type Faction, type Loadout } from '../sim/units';

export interface ArchetypeDef {
  id: string;
  name: Record<Faction, string>;
  unit: Loadout;
  orders?: Orders;
  desc: string;
  strong: string;
  weak: string;
}

type Text = Omit<ArchetypeDef, 'unit'>;

// Namen und Texte; Ausrüstung, Werte und Preis stehen in `src/sim/archStats.ts` (Tabelle des Nutzers).
const TEXTS: Text[] = [
  {
    id: 'schildwall',
    name: { menschen: 'Schildwall', orks: 'Eisenhaut' },
    desc: 'Rüstung und Schild: hält die Front und schluckt Pfeile.',
    strong: 'Schützen, Reiter',
    weak: 'Äxte, Kriegsgerät',
  },
  {
    id: 'schlaechter',
    name: { menschen: 'Schlächter', orks: 'Schädelspalter' },
    desc: 'Zwei Äxte, zerhacken Fußvolk, aber ohne Rüstung.',
    strong: 'Fußtruppen',
    weak: 'Schützen, Reiter',
  },
  {
    id: 'pikeniere',
    name: { menschen: 'Speerträger', orks: 'Spießrotte' },
    desc: 'Speer und Schild, stoppen Reiter.',
    strong: 'Reiter',
    weak: 'Schützen, Äxte',
  },
  {
    id: 'bogen',
    name: { menschen: 'Bogenschützen', orks: 'Pfeilrotte' },
    desc: 'Größte Reichweite der Schützen, Pfeilhagel gegen Fußvolk.',
    strong: 'Fußtruppen',
    weak: 'Reiter',
  },
  {
    id: 'armbrust',
    name: { menschen: 'Armbrustschützen', orks: 'Bolzenwerfer' },
    desc: 'Harte Bolzen, die auch durch Rüstung kommen.',
    strong: 'Reiter, Schwere',
    weak: 'Fußtruppen im Nahkampf',
  },
  {
    id: 'jaeger',
    name: { menschen: 'Jäger', orks: 'Wolfshetzer' },
    desc: 'Schnelle, billige Säbelreiter.',
    strong: 'Schützen, Kriegsgerät',
    weak: 'Speere, Armbrust',
  },
  {
    id: 'ritter',
    name: { menschen: 'Ritter', orks: 'Panzerwölfe' },
    desc: 'Schwer gepanzerte Lanzenreiter, kaum zu verwunden.',
    strong: 'Fußtruppen',
    weak: 'Speere, Armbrust',
  },
  {
    id: 'reiterschuetzen',
    name: { menschen: 'Reiterschützen', orks: 'Wolfsschützen' },
    desc: 'Schießen aus dem Sattel und weichen Nahkämpfern aus.',
    strong: 'Langsame Fußtruppen',
    weak: 'Armbrust, Jäger',
  },
  {
    id: 'belagerung',
    name: { menschen: 'Steinschleuder', orks: 'Felsschleuder' },
    desc: 'Felsbrocken mit großem Flächenschaden, aus 15 Feldern Entfernung.',
    strong: 'Fußtruppen in Masse',
    weak: 'Reiter an der Flanke',
  },
];

export const ARCHETYPES: ArchetypeDef[] = TEXTS.map((t) => {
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
