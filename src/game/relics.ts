// Relikte: dauerhafte Boni für den laufenden Feldzug.
import { UNITS, type UnitKind } from '../sim/units';
import type { UnitMods } from '../sim/types';

export type RelicId =
  | 'banner' | 'schwur' | 'trommeln' | 'feldscher' | 'spitzen'
  | 'adler' | 'sturmhorn' | 'veteranen' | 'kasse' | 'bollwerk';

export interface Relic {
  id: RelicId;
  name: string;
  desc: string;
}

export const RELICS: Record<RelicId, Relic> = {
  banner: { id: 'banner', name: 'Blutbanner', desc: 'Alle Einheiten verursachen +10% Schaden.' },
  schwur: { id: 'schwur', name: 'Eiserner Schwur', desc: 'Alle Einheiten erhalten +1 Rüstung.' },
  trommeln: { id: 'trommeln', name: 'Kriegstrommeln', desc: 'Alle Einheiten bewegen sich 12% schneller.' },
  feldscher: { id: 'feldscher', name: 'Feldscher', desc: 'Alle Einheiten haben +15% Lebenspunkte.' },
  spitzen: { id: 'spitzen', name: 'Geschärfte Spitzen', desc: 'Fernkämpfer verursachen +20% Schaden.' },
  adler: { id: 'adler', name: 'Adlerauge', desc: 'Fernkämpfer und Geschütze: +20% Reichweite.' },
  sturmhorn: { id: 'sturmhorn', name: 'Sturmhorn', desc: 'Reiterei: Ansturm deutlich stärker, +10% Tempo.' },
  veteranen: { id: 'veteranen', name: 'Veteranenkompanie', desc: 'Trupps mit 5 oder mehr Kriegern erhalten +1 Krieger.' },
  kasse: { id: 'kasse', name: 'Kriegskasse', desc: 'Nach jedem Sieg stehen 4 statt 3 Belohnungen zur Wahl.' },
  bollwerk: { id: 'bollwerk', name: 'Bollwerk', desc: 'Nahkämpfer haben +20% Lebenspunkte.' },
};

export const RELIC_IDS = Object.keys(RELICS) as RelicId[];

/** Wendet alle Relikte auf die Modifikatoren einer Einheitenart an. */
export function applyRelics(relics: readonly RelicId[], kind: UnitKind, base: UnitMods): UnitMods {
  const m: UnitMods = { rangePct: 100, chargePct: 0, ...base };
  const d = UNITS[kind];
  const ranged = d.projectile !== 'none';
  for (const r of relics) {
    switch (r) {
      case 'banner': m.dmgPct += 10; break;
      case 'schwur': m.armor += 1; break;
      case 'trommeln': m.speedPct += 12; break;
      case 'feldscher': m.hpPct += 15; break;
      case 'spitzen': if (ranged) m.dmgPct += 20; break;
      case 'adler': if (ranged) m.rangePct = (m.rangePct ?? 100) + 20; break;
      case 'sturmhorn': if (d.role === 'kavallerie') { m.chargePct = (m.chargePct ?? 0) + 100; m.speedPct += 10; } break;
      case 'veteranen': if (d.squadSize >= 5) m.extra += 1; break;
      case 'bollwerk': if (d.role === 'nahkampf') m.hpPct += 20; break;
      case 'kasse': break;
    }
  }
  return m;
}
