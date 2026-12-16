// Archetypen: feste Trupps mit klarer Aufgabe. Im Archetypen-Modus gibt es nur diese, ohne freies Ausrüsten.
import type { Orders } from '../sim/types';
import { isValidLoadout, loadoutCost, type Faction, type Loadout } from '../sim/units';

export interface ArchetypeDef {
  id: string;
  name: Record<Faction, string>;
  unit: Loadout;
  orders?: Orders;
  /** Auf- oder Abschlag auf den Ausrüstungspreis, damit alle Archetypen ihr Gold wert sind. */
  extra?: number;
  desc: string;
  strong: string;
  weak: string;
}

const o = (target: Orders['target'], move: Orders['move']): Orders => ({ target, strict: false, move, wait: 10 });

const LIST: ArchetypeDef[] = [
  {
    id: 'schildwall', name: { menschen: 'Schildwall', orks: 'Eisenhaut' },
    unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true }, extra: 10,
    desc: 'Hält die Front und schluckt Pfeile.', strong: 'Schützen, Reiter', weak: 'Äxte, Kriegsgerät',
  },
  {
    id: 'schlaechter', name: { menschen: 'Schlächter', orks: 'Schädelspalter' },
    unit: { base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' }, extra: -30,
    desc: 'Zwei Äxte, zerhackt Fußvolk.', strong: 'Fußtruppen', weak: 'Schützen, Reiter',
  },
  {
    id: 'pikeniere', name: { menschen: 'Pikeniere', orks: 'Spießrotte' },
    unit: { base: 'fuss', weapon: 'speer', armor: 'mittel', offhand: 'speer' },
    orders: o('reiter', 'vorruecken'),
    desc: 'Zwei Speere, stoppen Reiter.', strong: 'Reiter', weak: 'Schützen, Äxte',
  },
  {
    id: 'bogen', name: { menschen: 'Bogenschützen', orks: 'Pfeilrotte' },
    unit: { base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' }, extra: 25,
    orders: o('naechster', 'abstand'),
    desc: 'Größte Reichweite, Pfeilhagel von hinten.', strong: 'Fußtruppen', weak: 'Reiter',
  },
  {
    id: 'armbrust', name: { menschen: 'Armbrustschützen', orks: 'Bolzenwerfer' },
    unit: { base: 'fuss', weapon: 'schwert', ranged: 'armbrust', armor: 'leicht' }, extra: 40,
    desc: 'Harte Schüsse gegen schwere Ziele.', strong: 'Reiter, Schwere', weak: 'Fußtruppen im Nahkampf',
  },
  {
    id: 'plaenkler', name: { menschen: 'Plänkler', orks: 'Steinwerfer' },
    unit: { base: 'fuss', weapon: 'schwert', ranged: 'schleuder', armor: 'leicht' }, extra: 5,
    desc: 'Billiges Sperrfeuer.', strong: 'Leicht Gerüstete', weak: 'Gepanzerte, Reiter',
  },
  {
    id: 'jaeger', name: { menschen: 'Jäger', orks: 'Wolfshetzer' },
    unit: { base: 'reiter', weapon: 'saebel', armor: 'leicht' }, extra: -10,
    orders: o('schuetzen', 'flanke'),
    desc: 'Umgeht die Front und jagt Schützen.', strong: 'Schützen, Kriegsgerät', weak: 'Speere, Armbrust',
  },
  {
    id: 'ritter', name: { menschen: 'Ritter', orks: 'Panzerwölfe' },
    unit: { base: 'reiter', weapon: 'lanze', armor: 'schwer', shield: true }, extra: -15,
    desc: 'Schwerer Stoß durch die Mitte.', strong: 'Fußtruppen', weak: 'Speere, Armbrust',
  },
  {
    id: 'reiterschuetzen', name: { menschen: 'Reiterschützen', orks: 'Wolfsschützen' },
    unit: { base: 'reiter', weapon: 'saebel', ranged: 'reiterbogen', armor: 'leicht' }, extra: -15,
    desc: 'Schießt aus der Bewegung und weicht aus.', strong: 'Langsame Fußtruppen', weak: 'Armbrust, Jäger',
  },
  {
    id: 'belagerung', name: { menschen: 'Steinschleuder', orks: 'Felsschleuder' },
    unit: { base: 'geraet', weapon: 'steinschleuder', armor: 'leicht' }, extra: -50,
    desc: 'Felsbrocken auf Massen, von weit hinten.', strong: 'Fußtruppen in Masse', weak: 'Reiter an der Flanke',
  },
];
export const ARCHETYPES: ArchetypeDef[] = LIST.filter((a) => isValidLoadout(a.unit));

export const ARCHETYPE_LOADOUTS: Loadout[] = ARCHETYPES.map((a) => a.unit);

const key = (l: Loadout) => `${l.base}|${l.weapon}|${l.ranged ?? ''}|${l.armor}|${l.shield ? 1 : 0}|${l.offhand ?? ''}`;
const BY_KEY = new Map(ARCHETYPES.map((a) => [key(a.unit), a]));

/** Archetyp zu einer Ausrüstung, falls sie einem entspricht. */
export function archetypeOf(l: Loadout): ArchetypeDef | undefined {
  return BY_KEY.get(key(l));
}

export function archetypeCost(a: ArchetypeDef): number {
  return loadoutCost(a.unit) + (a.extra ?? 0);
}

/** Preis einer Ausrüstung im Archetypen-Modus (mit Auf- oder Abschlag). */
export function archetypePrice(l: Loadout): number {
  const a = archetypeOf(l);
  return a ? archetypeCost(a) : loadoutCost(l);
}
