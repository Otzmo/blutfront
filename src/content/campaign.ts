// Zahlen und Daten der Kampagne (Balancing, Heldenboni, Namen, Kriegsordnungen, Aufträge). Beim Laden mit Zod geprüft.
// Die Regeln dazu stehen in `src/core/campaign.ts`.
import { z } from 'zod';
import { RoleSchema, type Role } from './ids';

const int = z.number().int();

/** Alle Stellschrauben der Kampagne an einer Stelle (Balancing). */
export const BAL = z
  .object({
    startGold: int,
    goldBattle: int,
    goldHard: int,
    goldHardBanner: int,
    goldBoss: int,
    healPct: int,
    enemyBase: int,
    enemyPer: int,
    hardStr: int,
    bossStr: z.array(int).length(3),
    leaderHp: int,
    enemyMax: int,
    bossMax: z.array(int).length(3),
  })
  .parse({
    startGold: 700,
    goldBattle: 250,
    goldHard: 400,
    goldHardBanner: 250,
    goldBoss: 450,
    healPct: 40,
    enemyBase: 350,
    enemyPer: 80,
    hardStr: 130,
    bossStr: [130, 140, 145],
    /** Zusätzliches Leben des Anführer-Trupps in Prozent (seine Garde). */
    leaderHp: 40,
    /** Höchstzahl gegnerischer Trupps (normal, Boss Region 1/2, Boss Region 3). */
    enemyMax: 12,
    bossMax: [10, 10, 12],
  });

/** Wert eines Banners; Verkauf bringt die Hälfte. */
export const BANNER_VALUE = 200;
export const MAX_CARRIED = 3;
export const STAGES = 6;
export const FAME = { schlacht: 1, schwer: 2, boss: 5, sieg: 10 };
/** Veteranenränge: Bonus auf Leben und Schaden. */
export const RANK_PCT = [0, 10, 20];
export const RANK_XP = [0, 2, 5];

/** Ein Heldenbonus: gilt für alle eigenen Trupps. Freigeschaltet mit Ruhm (0 = von Anfang an frei). */
const BonusSchema = z.object({
  id: z.string().min(1),
  fame: int.nonnegative(),
  armorAdd: int.optional(),
  dmgPct: int.optional(),
  hpPct: int.optional(),
  speedPct: int.optional(),
  cdPct: int.optional(),
  /** Preisnachlass in Prozent. */
  pricePct: int.optional(),
});
export type Bonus = z.infer<typeof BonusSchema>;

/** Vorrat der Heldenboni (eigener Held und Rivale ziehen daraus). */
export const HERO_BONUSES: Bonus[] = z.array(BonusSchema).parse([
  { id: 'ruestung', fame: 0, armorAdd: 1 },
  { id: 'leben', fame: 0, hpPct: 15 },
  { id: 'schaden', fame: 0, dmgPct: 15 },
  { id: 'tempo', fame: 6, speedPct: 15 },
  { id: 'eifer', fame: 8, cdPct: 15 },
  { id: 'sold', fame: 8, pricePct: 15 },
  { id: 'zaeh', fame: 10, hpPct: 25 },
  { id: 'wut', fame: 10, dmgPct: 20 },
  { id: 'panzer', fame: 12, armorAdd: 2 },
]);

/** Höchstzahl der Boni eines Helden. */
export const HERO_BONUS_SLOTS = 2;
/** Anzahl Heldennamen je Fraktion (Namen: Sprachdateien `heroNames.<fraktion>`). */
export const HERO_NAME_COUNT = 12;

/** Kriegsordnung des Rivalen: Anteile der Rollen (in Prozent der Trupps) für alle seine Heere. */
const DoctrineSchema = z.object({
  id: z.string().min(1),
  share: z.record(RoleSchema, int.nonnegative()),
});
export type Doctrine = z.infer<typeof DoctrineSchema>;
export const DOCTRINES: Doctrine[] = z
  .array(DoctrineSchema)
  .min(1)
  .parse([
    {
      id: 'schildmauer',
      share: { nahkampf: 60, fernkampf: 25, kavallerie: 10, schwer: 5 },
    },
    {
      id: 'schuetzenwall',
      share: { nahkampf: 30, fernkampf: 50, kavallerie: 10, schwer: 10 },
    },
    {
      id: 'reiterei',
      share: { nahkampf: 30, fernkampf: 20, kavallerie: 45, schwer: 5 },
    },
    {
      id: 'belagerung',
      share: { nahkampf: 45, fernkampf: 25, kavallerie: 10, schwer: 20 },
    },
    {
      id: 'gemischt',
      share: { nahkampf: 40, fernkampf: 30, kavallerie: 20, schwer: 10 },
    },
  ]);
/** Auftrag eines Feindheers: verschiebt die Kriegsordnung für diese eine Schlacht. Steht vorher auf der Karte. */
const TaskSchema = z.object({
  id: z.string().min(1),
  icon: z.string().min(1),
  shift: z.partialRecord(RoleSchema, int),
  machines: int.positive().optional(),
});
export type Task = z.infer<typeof TaskSchema>;
export const TASKS: Task[] = z
  .array(TaskSchema)
  .min(1)
  .parse([
    { id: 'hauptheer', icon: '⚔', shift: {} },
    { id: 'vorhut', icon: '🐎', shift: { kavallerie: 60 } },
    { id: 'posten', icon: '🏹', shift: { fernkampf: 60 } },
    { id: 'tross', icon: '⚙', shift: { schwer: 50 }, machines: 3 },
  ]);

/** Höchstens so viele Trupps einer Truppart in einem Heer. */
export const MAX_SAME_ARCH = 3;

/** Anteil an Schlachten mit Bedingung je Kapitel (schwere Schlachten und Bosse immer). */
export const COND_PCT = [30, 60, 70];
/** Verstärkung: Anteil des Gegnergolds und Ankunft in Ticks. */
export const REINF_PCT = 30;
export const REINF_TICK = 20 * 20;

export type { Role };
