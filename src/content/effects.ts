// Bedingungen (Wetter, Tageszeit, Boden) und Banner der Kampagne. Gilt für Simulation und Oberfläche.
// Beim Laden mit Zod geprüft.
import { z } from 'zod';

export const ConditionIdSchema = z.enum(['regen', 'nebel', 'nacht', 'glutsommer', 'frost', 'schlamm', 'glatteis']);
export type ConditionId = z.infer<typeof ConditionIdSchema>;

const ConditionDefSchema = z.object({
  id: ConditionIdSchema,
  name: z.string().min(1),
  icon: z.string().min(1),
  text: z.string().min(1),
});
export type ConditionDef = z.infer<typeof ConditionDefSchema>;

export const CONDITIONS: Record<ConditionId, ConditionDef> = z.record(ConditionIdSchema, ConditionDefSchema).parse({
  regen: { id: 'regen', name: 'Regen', icon: '☂', text: 'Nasse Sehnen: Fernkampf −25 % Schaden.' },
  nebel: { id: 'nebel', name: 'Nebel', icon: '≋', text: 'Schützen sehen nur 4 Felder weit.' },
  nacht: { id: 'nacht', name: 'Nacht', icon: '☾', text: 'Schützen −2 Felder Reichweite.' },
  glutsommer: { id: 'glutsommer', name: 'Glutsommer', icon: '☀', text: 'Fußtruppen −15 % Tempo, in schwerer Rüstung −25 %.' },
  frost: { id: 'frost', name: 'Frost', icon: '❄', text: 'Fußtruppen −15 % Tempo und −10 % Schaden.' },
  schlamm: { id: 'schlamm', name: 'Schlamm', icon: '≈', text: 'Reiter −30 % Tempo.' },
  glatteis: { id: 'glatteis', name: 'Glatteis', icon: '✱', text: 'Reiter −15 % Nahkampfschaden.' },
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
  'ahnenbanner',
  'ansturmstandarte',
  'rache',
  'feldscher',
]);
export type BannerId = z.infer<typeof BannerIdSchema>;

const BannerDefSchema = z.object({
  id: BannerIdSchema,
  name: z.string().min(1),
  text: z.string().min(1),
  /** Ruhm zum Freischalten. */
  fame: z.number().int().nonnegative(),
  /** Farbe des Tuchs. */
  color: z.number().int().nonnegative(),
});
export type BannerDef = z.infer<typeof BannerDefSchema>;

export const BANNERS: Record<BannerId, BannerDef> = z.record(BannerIdSchema, BannerDefSchema).parse({
  eiserne_linie: { id: 'eiserne_linie', name: 'Eiserne Linie', text: 'Eigene Trupps im Umkreis +2 Rüstung.', fame: 8, color: 0x8a96a6 },
  blutbanner: { id: 'blutbanner', name: 'Blutbanner', text: 'Eigene Trupps im Umkreis +20 % Schaden.', fame: 8, color: 0xa02020 },
  sturmbanner: {
    id: 'sturmbanner',
    name: 'Sturmbanner',
    text: 'Eigene Trupps im Umkreis +20 % Tempo und +10 % Nahkampfschaden.',
    fame: 8,
    color: 0x3a7ab8,
  },
  wolkenschild: {
    id: 'wolkenschild',
    name: 'Wolkenschild',
    text: 'Eigene Trupps im Umkreis −35 % Fernkampfschaden.',
    fame: 8,
    color: 0xc8d0dc,
  },
  pfahlwall: {
    id: 'pfahlwall',
    name: 'Pfahlwall',
    text: 'Eigene Trupps im Umkreis +75 % Schaden gegen Reiter.',
    fame: 12,
    color: 0x7a5a30,
  },
  falkenauge: {
    id: 'falkenauge',
    name: 'Falkenauge',
    text: 'Eigene Trupps im Umkreis +10 % Schaden, Schützen dazu +1,5 Felder Reichweite.',
    fame: 12,
    color: 0xc8a040,
  },
  rabenbanner: { id: 'rabenbanner', name: 'Rabenbanner', text: 'Feinde im Umkreis −30 % Schaden.', fame: 12, color: 0x202028 },
  wetterfahne: {
    id: 'wetterfahne',
    name: 'Wetterfahne',
    text: 'Bedingungen wirken nicht auf eigene Trupps im Umkreis.',
    fame: 12,
    color: 0x60a0a0,
  },
  kriegstrommel: {
    id: 'kriegstrommel',
    name: 'Kriegstrommel',
    text: 'Eigene Trupps im Umkreis greifen 20 % schneller an.',
    fame: 12,
    color: 0xb06030,
  },
  schreckensbanner: {
    id: 'schreckensbanner',
    name: 'Schreckensbanner',
    text: 'Feinde im Umkreis −30 % Tempo und greifen 15 % langsamer an.',
    fame: 12,
    color: 0x502060,
  },
  ahnenbanner: {
    id: 'ahnenbanner',
    name: 'Ahnenbanner',
    text: 'Eigene Trupps im Umkreis kämpfen wie ein Rang höher (+10 % Schaden, −10 % Schaden erlitten); Elite +15 % Schaden.',
    fame: 12,
    color: 0xe0c060,
  },
  ansturmstandarte: {
    id: 'ansturmstandarte',
    name: 'Ansturmstandarte',
    text: 'Eigene Trupps im Umkreis +15 % Schaden und +10 % Tempo.',
    fame: 12,
    color: 0xd08020,
  },
  rache: {
    id: 'rache',
    name: 'Banner der Rache',
    text: 'Fällt ein eigener Trupp im Umkreis, machen alle im Umkreis bis zum Ende +35 % Schaden.',
    fame: 12,
    color: 0x601010,
  },
  feldscher: {
    id: 'feldscher',
    name: 'Feldscherbanner',
    text: 'Eigene Trupps im Umkreis heilen 5 % ihres Lebens je Sekunde.',
    fame: 12,
    color: 0xe8e8e0,
  },
});
export const BANNER_IDS = Object.keys(BANNERS) as BannerId[];
/** Umkreis eines Banners in Milli-Feldern: Trupps, die höchstens 2 Felder vom Träger entfernt stehen
 *  (gemessen von Truppmitte zu Truppmitte, plus die halbe Breite beider Trupps). */
export const BANNER_RADIUS = 3500;
