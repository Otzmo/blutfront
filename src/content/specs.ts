// Spezialisierungen: Ein Trupp, der Veteran wird, kann eine von zwei Richtungen seiner Truppart einschlagen.
// Als Elite wirkt die Richtung doppelt. In der Kampagne muss jede Richtung in der Ruhmeshalle mit Ruhm freigeschaltet
// werden, im Wellen-Modus sind alle sofort wählbar.
// Gegner und Bots bekommen nie eine Richtung (Wunsch des Nutzers Dezember 2026).
// Namen und Texte: Sprachdateien (`spec.<id>.name/text`).
import { z } from 'zod';

const int = z.number().int();

const SpecSchema = z.object({
  id: z.string().min(1),
  /** Truppart (Archetyp-Kennung). */
  arch: z.string().min(1),
  /** Ruhm zum Freischalten, gestaffelt nach gemessener Stärke (docs/kampagne-konzept.md). */
  fame: int.positive(),
  /** Wirkung als Veteran (als Elite doppelt). Reichweite in Milli-Feldern. */
  armorAdd: int.optional(),
  dmgPct: int.optional(),
  hpPct: int.optional(),
  speedPct: int.optional(),
  cdPct: int.optional(),
  rangeAdd: int.optional(),
  splashPct: int.optional(),
});
export type SpecDef = z.infer<typeof SpecSchema>;
export const SPEC_KEYS = ['armorAdd', 'dmgPct', 'hpPct', 'speedPct', 'cdPct', 'rangeAdd', 'splashPct'] as const;

export const SPECS: SpecDef[] = z
  .array(SpecSchema)
  .min(1)
  .parse([
    { id: 'bollwerk', arch: 'schildwall', fame: 9, armorAdd: 2, speedPct: -10 },
    { id: 'sturmschild', arch: 'schildwall', fame: 6, dmgPct: 25, speedPct: 10 },
    { id: 'berserker', arch: 'schlaechter', fame: 4, dmgPct: 35, hpPct: -10 },
    { id: 'henker', arch: 'schlaechter', fame: 6, hpPct: 20, armorAdd: 1 },
    { id: 'speerwall', arch: 'pikeniere', fame: 9, armorAdd: 1, hpPct: 15 },
    { id: 'speerlaeufer', arch: 'pikeniere', fame: 6, speedPct: 15, cdPct: 20 },
    { id: 'weitschuetze', arch: 'bogen', fame: 9, rangeAdd: 2000, dmgPct: 10 },
    { id: 'schnellschuetze', arch: 'bogen', fame: 6, cdPct: 20 },
    { id: 'panzerbrecher', arch: 'armbrust', fame: 6, dmgPct: 30 },
    { id: 'setzschild', arch: 'armbrust', fame: 9, armorAdd: 2, hpPct: 15 },
    { id: 'pluenderer', arch: 'jaeger', fame: 6, speedPct: 15, dmgPct: 25 },
    { id: 'leibreiter', arch: 'jaeger', fame: 9, armorAdd: 1, hpPct: 15 },
    { id: 'schwere_lanze', arch: 'ritter', fame: 6, dmgPct: 20 },
    { id: 'eisenreiter', arch: 'ritter', fame: 14, armorAdd: 1, hpPct: 10 },
    { id: 'steppenauge', arch: 'reiterschuetzen', fame: 6, rangeAdd: 1500, dmgPct: 10 },
    { id: 'sattelkrieger', arch: 'reiterschuetzen', fame: 6, hpPct: 20, armorAdd: 1 },
    { id: 'brandschleuder', arch: 'belagerung', fame: 10, splashPct: 30 },
    { id: 'schnelllader', arch: 'belagerung', fame: 10, cdPct: 20 },
  ]);
export const SPEC_BY_ID = new Map(SPECS.map((s) => [s.id, s]));
