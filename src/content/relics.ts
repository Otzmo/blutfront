// Relikte: dauerhafte Wirkungen für das ganze Heer eines Laufs (Kampagne und Wellen-Modus).
// Freischalten mit Ruhm in der Ruhmeshalle, erhalten nach einer Schlacht an einem Relikt-Ort (Kampagne)
// bzw. nach jeder fünften Welle (Wellen-Modus). Namen und Texte: Sprachdateien (`relic.<id>.name/text`).
import { z } from 'zod';
import { RoleSchema } from './ids';

const int = z.number().int();

const RelicSchema = z.object({
  id: z.string().min(1),
  /** Ruhm zum Freischalten (0 = von Anfang an frei). */
  fame: int.nonnegative(),
  /** Zeichen und Farbe des Bildes. */
  glyph: z.string().min(1),
  color: int.nonnegative(),
  /** Nur Trupps dieser Rolle; sonst alle eigenen Trupps. */
  role: RoleSchema.optional(),
  armorAdd: int.optional(),
  dmgPct: int.optional(),
  hpPct: int.optional(),
  speedPct: int.optional(),
  cdPct: int.optional(),
  /** Mehr Gold aus gewonnenen Schlachten (Prozent). */
  goldPct: int.optional(),
  /** Heilen billiger (Prozent); nur in der Kampagne, dort bleiben Verluste. */
  healOffPct: int.optional(),
});
export type RelicDef = z.infer<typeof RelicSchema>;

export const RELICS: RelicDef[] = z
  .array(RelicSchema)
  .min(1)
  .parse([
    { id: 'blutkelch', fame: 0, glyph: '♆', color: 0xa02020, dmgPct: 6 },
    { id: 'knochenamulett', fame: 0, glyph: '☥', color: 0xd8ccb0, hpPct: 8 },
    { id: 'muenzbeutel', fame: 0, glyph: '⚖', color: 0xd0a040, goldPct: 15 },
    { id: 'kettenhemd', fame: 6, glyph: '✠', color: 0x8a96a6, role: 'nahkampf', armorAdd: 1 },
    { id: 'wolfszahn', fame: 8, glyph: '⚔', color: 0x7a7a84, role: 'nahkampf', dmgPct: 12 },
    { id: 'himmelspfeil', fame: 6, glyph: '➹', color: 0x5aa0d0, role: 'fernkampf', dmgPct: 15 },
    { id: 'ahnenschild', fame: 8, glyph: '⛨', color: 0x4a7a4a, role: 'fernkampf', hpPct: 15 },
    { id: 'goldhufeisen', fame: 8, glyph: '∩', color: 0xe0c060, role: 'kavallerie', speedPct: 15, dmgPct: 10 },
    { id: 'russzahnrad', fame: 8, glyph: '⚙', color: 0x6a5a4a, role: 'schwer', dmgPct: 20 },
    { id: 'pilgerstab', fame: 6, glyph: '⚚', color: 0x9a7a4a, speedPct: 8 },
    { id: 'kriegssanduhr', fame: 10, glyph: '⧗', color: 0xc08a3a, cdPct: 8 },
    { id: 'salbentopf', fame: 6, glyph: '⚱', color: 0x6aa080, healOffPct: 30 },
  ]);
export const RELIC_BY_ID = new Map(RELICS.map((r) => [r.id, r]));

/** Wellen-Modus: nach jeder so vielten gewonnenen Welle ein Relikt zur Wahl. */
export const RELIC_WAVE_EVERY = 5;
/** So viele Relikte stehen nach der Schlacht zur Wahl. */
export const RELIC_CHOICES = 2;
/** Stärke eines Relikt-Orts der Kampagne (Prozent, wie `str` einer Schlacht). */
export const RELIC_NODE_STR = 110;
