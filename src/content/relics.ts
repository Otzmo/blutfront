// Relikte: dauerhafte Wirkungen für das ganze Heer eines Kampagnen-Laufs (im Wellen-Modus keine Relikte,
// Wunsch des Nutzers Dezember 2026). Freischalten mit Ruhm in der Ruhmeshalle, erhalten nach einer Schlacht
// an einem Relikt-Ort. Namen und Texte: Sprachdateien (`relic.<id>.name/text`).
import { z } from 'zod';
import { RoleSchema } from './ids';

const int = z.number().int();

const PerksSchema = z.object({
  lifesteal: int.optional(),
  revive: int.optional(),
  lastStand: int.optional(),
  pack: int.optional(),
  firstStrike: int.optional(),
  thorns: int.optional(),
  slow: int.optional(),
  openSpeed: int.optional(),
  openArrow: int.optional(),
  lateHaste: int.optional(),
});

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
  /** Mehr Gold (Prozent), wenn in der gewonnenen Schlacht kein eigener Trupp fiel; zusätzlich zu `goldPct`. */
  flawlessPct: int.optional(),
  /** Nach jedem Sieg sind alle überlebenden Figuren voll geheilt. */
  healWounded: z.boolean().optional(),
  /** Fähigkeiten in der Schlacht (`Perks` in `core/types.ts`). */
  perks: PerksSchema.optional(),
  /** Heilen billiger (Prozent); nur in der Kampagne, dort bleiben Verluste. */
  healOffPct: int.optional(),
});
export type RelicDef = z.infer<typeof RelicSchema>;

export const RELICS: RelicDef[] = z
  .array(RelicSchema)
  .min(1)
  .parse([
    { id: 'blutkelch', fame: 0, glyph: '♆', color: 0xa02020, perks: { lifesteal: 8 } },
    { id: 'knochenamulett', fame: 0, glyph: '☥', color: 0xd8ccb0, perks: { revive: 25 } },
    { id: 'muenzbeutel', fame: 0, glyph: '⚖', color: 0xd0a040, goldPct: 10, flawlessPct: 25 },
    { id: 'kettenhemd', fame: 8, glyph: '✠', color: 0x8a96a6, role: 'nahkampf', perks: { lastStand: 3 } },
    { id: 'wolfszahn', fame: 8, glyph: '⚔', color: 0x7a7a84, role: 'nahkampf', perks: { pack: 12 } },
    { id: 'himmelspfeil', fame: 6, glyph: '➹', color: 0x5aa0d0, role: 'fernkampf', perks: { firstStrike: 300 } },
    { id: 'ahnenschild', fame: 6, glyph: '⛨', color: 0x4a7a4a, role: 'fernkampf', perks: { thorns: 100 } },
    { id: 'goldhufeisen', fame: 8, glyph: '∩', color: 0xe0c060, role: 'kavallerie', speedPct: 10, perks: { firstStrike: 100 } },
    { id: 'russzahnrad', fame: 8, glyph: '⚙', color: 0x6a5a4a, role: 'schwer', dmgPct: 20, perks: { slow: 50 } },
    { id: 'pilgerstab', fame: 10, glyph: '⚚', color: 0x9a7a4a, perks: { openSpeed: 40, openArrow: 30 } },
    { id: 'kriegssanduhr', fame: 12, glyph: '⧗', color: 0xc08a3a, perks: { lateHaste: 25 } },
    { id: 'salbentopf', fame: 6, glyph: '⚱', color: 0x6aa080, healOffPct: 25, healWounded: true },
  ]);
export const RELIC_BY_ID = new Map(RELICS.map((r) => [r.id, r]));

/** So viele Relikte stehen nach der Schlacht zur Wahl. */
export const RELIC_CHOICES = 2;
/** Stärke eines Relikt-Orts der Kampagne (Prozent, wie `str` einer Schlacht). */
export const RELIC_NODE_STR = 110;
