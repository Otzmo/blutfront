// Bedingungen (Wetter, Tageszeit, Boden) und Banner der Kampagne. Namen und Texte: Sprachdateien (`cond.<id>`, `banner.<id>`).
// Beim Laden mit Zod geprüft.
import { z } from 'zod';

export const ConditionIdSchema = z.enum(['regen', 'nebel', 'nacht', 'glutsommer', 'frost', 'schlamm', 'glatteis', 'staubsturm']);
export type ConditionId = z.infer<typeof ConditionIdSchema>;

const ConditionDefSchema = z.object({
  id: ConditionIdSchema,
  icon: z.string().min(1),
});
export type ConditionDef = z.infer<typeof ConditionDefSchema>;

export const CONDITIONS: Record<ConditionId, ConditionDef> = z.record(ConditionIdSchema, ConditionDefSchema).parse({
  regen: { id: 'regen', icon: '☂' },
  nebel: { id: 'nebel', icon: '≋' },
  nacht: { id: 'nacht', icon: '☾' },
  glutsommer: { id: 'glutsommer', icon: '☀' },
  frost: { id: 'frost', icon: '❄' },
  schlamm: { id: 'schlamm', icon: '≈' },
  glatteis: { id: 'glatteis', icon: '✱' },
  staubsturm: { id: 'staubsturm', icon: '≀' },
});
export const CONDITION_IDS = Object.keys(CONDITIONS) as ConditionId[];

export const BannerIdSchema = z.enum([
  'wolkenschild',
  'eiserne_linie',
  'pfahlwall',
  'falkenauge',
  'sturmbanner',
  'blutbanner',
  'rabenbanner',
  'wetterfahne',
  'kriegstrommel',
  'schreckensbanner',
  'rache',
  'feldscher',
  'rostbanner',
  'wolfsbanner',
  'mauerbanner',
  'fluchbanner',
  'bollwerk',
  'hackbeil',
  'speerwald',
  'langbogen',
  'bolzenbanner',
  'jagdbanner',
  'lanzenbanner',
  'steppenbanner',
  'belagerungsbanner',
]);
export type BannerId = z.infer<typeof BannerIdSchema>;

const BannerDefSchema = z.object({
  id: BannerIdSchema,
  /** Ruhm zum Freischalten. */
  fame: z.number().int().nonnegative(),
  /** Farbe des Tuchs. */
  color: z.number().int().nonnegative(),
  /** Nur für diese Truppart (Archetyp-Kennung); sonst für alle. */
  arch: z.string().optional(),
});
export type BannerDef = z.infer<typeof BannerDefSchema>;

export const BANNERS: Record<BannerId, BannerDef> = z.record(BannerIdSchema, BannerDefSchema).parse({
  eiserne_linie: { id: 'eiserne_linie', fame: 8, color: 0x8a96a6 },
  blutbanner: { id: 'blutbanner', fame: 8, color: 0xa02020 },
  sturmbanner: {
    id: 'sturmbanner',
    fame: 8,
    color: 0x3a7ab8,
  },
  wolkenschild: {
    id: 'wolkenschild',
    fame: 8,
    color: 0xc8d0dc,
  },
  pfahlwall: {
    id: 'pfahlwall',
    fame: 12,
    color: 0x7a5a30,
  },
  falkenauge: {
    id: 'falkenauge',
    fame: 12,
    color: 0xc8a040,
  },
  rabenbanner: { id: 'rabenbanner', fame: 12, color: 0x202028 },
  wetterfahne: {
    id: 'wetterfahne',
    fame: 12,
    color: 0x60a0a0,
  },
  kriegstrommel: {
    id: 'kriegstrommel',
    fame: 12,
    color: 0xb06030,
  },
  schreckensbanner: {
    id: 'schreckensbanner',
    fame: 12,
    color: 0x502060,
  },
  rache: {
    id: 'rache',
    fame: 12,
    color: 0x601010,
  },
  feldscher: {
    id: 'feldscher',
    fame: 12,
    color: 0xe8e8e0,
  },
  rostbanner: { id: 'rostbanner', fame: 14, color: 0x9a5020 },
  wolfsbanner: { id: 'wolfsbanner', fame: 14, color: 0x6a6a74 },
  mauerbanner: { id: 'mauerbanner', fame: 14, color: 0xa89a78 },
  fluchbanner: { id: 'fluchbanner', fame: 16, color: 0x8a2a5a },
  bollwerk: { id: 'bollwerk', fame: 10, color: 0x7a8494, arch: 'schildwall' },
  hackbeil: { id: 'hackbeil', fame: 10, color: 0x8a1a1a, arch: 'schlaechter' },
  speerwald: { id: 'speerwald', fame: 10, color: 0x5a6a2a, arch: 'pikeniere' },
  langbogen: { id: 'langbogen', fame: 10, color: 0x2e6a3a, arch: 'bogen' },
  bolzenbanner: { id: 'bolzenbanner', fame: 10, color: 0x4a4a5a, arch: 'armbrust' },
  jagdbanner: { id: 'jagdbanner', fame: 10, color: 0x8a6a2a, arch: 'jaeger' },
  lanzenbanner: { id: 'lanzenbanner', fame: 10, color: 0xc8c0a0, arch: 'ritter' },
  steppenbanner: { id: 'steppenbanner', fame: 10, color: 0xc09040, arch: 'reiterschuetzen' },
  belagerungsbanner: { id: 'belagerungsbanner', fame: 10, color: 0x5a3a2a, arch: 'belagerung' },
});
export const BANNER_IDS = Object.keys(BANNERS) as BannerId[];

/** Passt das Banner zu einem Heer mit diesen Trupparten? Allgemeine Banner immer, Banner einer Truppart nur, wenn sie dabei ist. */
export function bannerFits(id: BannerId, archs: Iterable<string>): boolean {
  const a = BANNERS[id].arch;
  return !a || [...archs].includes(a);
}
/** Umkreis eines Banners in Milli-Feldern: Trupps, die höchstens 2 Felder vom Träger entfernt stehen
 *  (gemessen von Truppmitte zu Truppmitte, plus die halbe Breite beider Trupps). */
export const BANNER_RADIUS = 3500;
