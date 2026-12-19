// Gemeinsame Kennungen der Spieldaten als Zod-Schemas. Die Typen dazu nutzt der Core.
import { z } from 'zod';

export const FactionSchema = z.enum(['menschen', 'orks']);
export const BaseTypeSchema = z.enum(['fuss', 'reiter', 'geraet']);
/** Rolle: steuert Aufstellung, Zielwahl und Kriegsordnung. */
export const RoleSchema = z.enum(['nahkampf', 'fernkampf', 'kavallerie', 'schwer']);
export const WeaponIdSchema = z.enum([
  // Fußtruppen, Nahkampf
  'schwert',
  'axt',
  'speer',
  // Fußtruppen, Fernkampf
  'schleuder',
  'langbogen',
  'armbrust',
  // Reiter
  'lanze',
  'saebel',
  'reiterbogen',
  'reiterarmbrust',
  // Kriegsgerät
  'steinschleuder',
  'speerschleuder',
  'kriegswagen',
  'streitwagen',
]);
export const ArmorIdSchema = z.enum(['leicht', 'mittel', 'schwer']);

export type Faction = z.infer<typeof FactionSchema>;
export type BaseType = z.infer<typeof BaseTypeSchema>;
export type Role = z.infer<typeof RoleSchema>;
export type WeaponId = z.infer<typeof WeaponIdSchema>;
export type ArmorId = z.infer<typeof ArmorIdSchema>;

/**
 * Ausrüstung eines Trupps. Fußtruppen und Reiter tragen immer eine Nahkampfwaffe (`weapon`) und
 * optional eine Fernkampfwaffe (`ranged`). Beim Kriegsgerät ist `weapon` die Maschine.
 */
export const LoadoutSchema = z.object({
  base: BaseTypeSchema,
  weapon: WeaponIdSchema,
  ranged: WeaponIdSchema.optional(),
  armor: ArmorIdSchema,
  /** Schild (nur mit einhändiger Nahkampfwaffe und ohne zweihändige Fernkampfwaffe): +1 Rüstung, −25 % Fernkampfschaden. */
  shield: z.boolean().optional(),
  /** Zweitwaffe (nur ohne Schild, einhändig): jeder Nahkampftreffer +50 % ihres Schadens. */
  offhand: WeaponIdSchema.optional(),
});
export type Loadout = z.infer<typeof LoadoutSchema>;
