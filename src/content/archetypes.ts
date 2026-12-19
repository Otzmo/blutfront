// Feste Werte der Archetypen, so wie der Nutzer sie in der Tabelle „Blutfront Archetypen“ festgelegt hat.
// Menschen und Orks haben exakt dieselben Werte. Beim Laden mit Zod geprüft.
// Einheiten: Schaden je Treffer, Abklingzeit in Ticks (20 je Sekunde), Reichweite und Fläche in Milli-Feldern,
// Tempo in Milli-Feldern je Tick (Felder/s × 50).
import { z } from 'zod';
import { BaseTypeSchema, LoadoutSchema } from './ids';

const ArchAttackSchema = z.object({
  damage: z.number().int().positive(),
  cooldown: z.number().int().positive(),
  range: z.number().int().positive(),
  minRange: z.number().int().nonnegative().optional(),
  splash: z.number().int().positive().optional(),
  bonusVs: z.partialRecord(BaseTypeSchema, z.number().int()).optional(),
});
export type ArchAttack = z.infer<typeof ArchAttackSchema>;

const ArchStatsSchema = z.object({
  id: z.string().min(1),
  unit: LoadoutSchema,
  /** Anwerbepreis in Gold (Balancing nur hierüber). */
  price: z.number().int().positive(),
  hp: z.number().int().positive(),
  armor: z.number().int().nonnegative(),
  speed: z.number().int().positive(),
  /** Nahkampf (bei Kriegsgerät: die Mannschaft). */
  melee: ArchAttackSchema,
  /** Fernkampf bzw. die Maschine. */
  ranged: ArchAttackSchema.optional(),
});
export type ArchStats = z.infer<typeof ArchStatsSchema>;

const sec = (s: number) => Math.round(s * 20);
const fld = (f: number) => Math.round(f * 1000);
const tempo = (f: number) => Math.round(f * 50);

export const ARCH_STATS: ArchStats[] = z.array(ArchStatsSchema).parse([
  {
    id: 'schildwall',
    unit: { base: 'fuss', weapon: 'schwert', armor: 'mittel', shield: true },
    price: 95,
    hp: 90,
    armor: 3,
    speed: tempo(1.14),
    melee: { damage: 15, cooldown: sec(1), range: fld(0.2) },
  },
  {
    id: 'schlaechter',
    unit: { base: 'fuss', weapon: 'axt', armor: 'leicht', offhand: 'axt' },
    price: 100,
    hp: 90,
    armor: 0,
    speed: tempo(1.26),
    melee: { damage: 25, cooldown: sec(1), range: fld(0.2), bonusVs: { fuss: 150 } },
  },
  {
    id: 'pikeniere',
    unit: { base: 'fuss', weapon: 'speer', armor: 'mittel', shield: true },
    price: 100,
    hp: 90,
    armor: 3,
    speed: tempo(1.14),
    melee: { damage: 15, cooldown: sec(1), range: fld(0.2), bonusVs: { reiter: 150 } },
  },
  {
    id: 'bogen',
    unit: { base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' },
    price: 135,
    hp: 90,
    armor: 0,
    speed: tempo(1.26),
    melee: { damage: 10, cooldown: sec(1), range: fld(0.2) },
    ranged: { damage: 15, cooldown: sec(1.5), range: fld(9), bonusVs: { fuss: 125 } },
  },
  {
    id: 'armbrust',
    unit: { base: 'fuss', weapon: 'schwert', ranged: 'armbrust', armor: 'leicht' },
    price: 195,
    hp: 90,
    armor: 0,
    speed: tempo(1.26),
    melee: { damage: 10, cooldown: sec(1), range: fld(0.2) },
    ranged: { damage: 25, cooldown: sec(1.5), range: fld(7), bonusVs: { reiter: 125 } },
  },
  {
    id: 'jaeger',
    unit: { base: 'reiter', weapon: 'saebel', armor: 'leicht' },
    price: 80,
    hp: 270,
    armor: 0,
    speed: tempo(2.94),
    melee: { damage: 45, cooldown: sec(1), range: fld(0.2) },
  },
  {
    id: 'ritter',
    unit: { base: 'reiter', weapon: 'lanze', armor: 'schwer', shield: true },
    price: 185,
    hp: 270,
    armor: 5,
    speed: tempo(2.2),
    melee: { damage: 45, cooldown: sec(1), range: fld(0.2) },
  },
  {
    id: 'reiterschuetzen',
    unit: { base: 'reiter', weapon: 'saebel', ranged: 'reiterbogen', armor: 'leicht' },
    price: 115,
    hp: 270,
    armor: 0,
    speed: tempo(2.94),
    melee: { damage: 15, cooldown: sec(1), range: fld(0.2) },
    ranged: { damage: 30, cooldown: sec(1.5), range: fld(7) },
  },
  {
    id: 'belagerung',
    unit: { base: 'geraet', weapon: 'steinschleuder', armor: 'leicht' },
    price: 125,
    hp: 270,
    armor: 3,
    speed: tempo(0.5),
    melee: { damage: 10, cooldown: sec(1), range: fld(0.2) },
    ranged: { damage: 75, cooldown: sec(5.5), range: fld(15), minRange: fld(3), splash: fld(2) },
  },
]);
