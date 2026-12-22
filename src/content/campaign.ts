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
    /** Preis eines Veteranenrangs im Feldlager, in Prozent des Truppenpreises. */
    promotePct: int,
    enemyBase: int,
    enemyPer: int,
    hardStr: int,
    bossStr: z.array(int).length(3),
    leaderHp: int,
    /** Untergrenze fürs Gegnergold: Prozent des eigenen Heereswerts (vor dem Stufenaufschlag). */
    floorPct: int,
    enemyMax: int,
    bossMax: z.array(int).length(3),
  })
  .parse({
    startGold: 600,
    goldBattle: 250,
    goldHard: 400,
    goldHardBanner: 250,
    goldBoss: 450,
    healPct: 40,
    promotePct: 60,
    enemyBase: 350,
    enemyPer: 38,
    hardStr: 130,
    bossStr: [130, 140, 145],
    /** Zusätzliches Leben des Anführer-Trupps in Prozent (seine Garde). */
    leaderHp: 40,
    floorPct: 25,
    /** Höchstzahl gegnerischer Trupps (normal, Boss Region 1/2, Boss Region 3). */
    enemyMax: 12,
    bossMax: [12, 12, 12],
  });

/** Wert eines Banners; Verkauf bringt die Hälfte. */
export const BANNER_VALUE = 200;
export const MAX_CARRIED = 3;
export const STAGES = 6;
export const FAME = { schlacht: 1, schwer: 2, boss: 5, sieg: 10 };
/** Veteranenränge: Bonus auf Leben und Schaden. */
export const RANK_PCT = [0, 10, 20];
export const RANK_XP = [0, 2, 5];

/** Ein Heldenbonus. Freigeschaltet mit Ruhm (0 = von Anfang an frei). Werte ohne Zusatz gelten für alle eigenen Trupps. */
const BonusSchema = z.object({
  id: z.string().min(1),
  fame: int.nonnegative(),
  /** Boni derselben Gruppe kann ein Held nicht zusammen wählen (kein Wert doppelt). */
  group: z.string().optional(),
  armorAdd: int.optional(),
  dmgPct: int.optional(),
  hpPct: int.optional(),
  speedPct: int.optional(),
  cdPct: int.optional(),
  /** Preisnachlass in Prozent. */
  pricePct: int.optional(),
  /** Nur die Truppart des Helden: mehr Schaden in Prozent und Rüstung. */
  archDmgPct: int.optional(),
  archArmor: int.optional(),
  /** Eigene Trupps im Umkreis des Heldentrupps: mehr Schaden in Prozent. */
  auraDmgPct: int.optional(),
  auraArmor: int.optional(),
  /** Alle eigenen Trupps: weniger Fernkampfschaden in Prozent. */
  arrowPct: int.optional(),
  /** Truppart des Helden: so viele Erfahrungspunkte zusätzlich je Sieg. */
  archXp: int.optional(),
  /** Feldzug: mehr Gold aus Schlachten, billigeres Heilen (Prozent), mehr Trupps im Heer. */
  goldPct: int.optional(),
  healOffPct: int.optional(),
  squadsAdd: int.optional(),
});
export type Bonus = z.infer<typeof BonusSchema>;

/** Vorrat der Heldenboni (eigener Held und Rivale ziehen daraus). */
export const HERO_BONUSES: Bonus[] = z.array(BonusSchema).parse([
  { id: 'ruestung', fame: 0, group: 'ruestung', armorAdd: 1 },
  { id: 'leben', fame: 0, group: 'leben', hpPct: 15 },
  { id: 'schaden', fame: 0, group: 'schaden', dmgPct: 15 },
  { id: 'tempo', fame: 6, speedPct: 15, arrowPct: 20 },
  { id: 'eifer', fame: 10, cdPct: 20 },
  { id: 'berserker', fame: 12, group: 'schaden', dmgPct: 30, hpPct: -10 },
  { id: 'heldenart', fame: 10, archDmgPct: 30, archArmor: 1, archXp: 1 },
  { id: 'heldennah', fame: 6, auraDmgPct: 20, auraArmor: 2 },
  { id: 'sold', fame: 8, pricePct: 15 },
  { id: 'beute', fame: 8, goldPct: 20 },
  { id: 'wundarzt', fame: 6, healOffPct: 30 },
  { id: 'feldherr', fame: 12, squadsAdd: 1 },
]);

/** Im Dezember 2026 gestrichene Heldenboni mit Ruhmpreis und Ersatz (für alte Spielstände). */
export const REMOVED_BONUSES: Record<string, { fame: number; replace: string }> = {
  zaeh: { fame: 10, replace: 'leben' },
  wut: { fame: 10, replace: 'schaden' },
  panzer: { fame: 12, replace: 'ruestung' },
};

/** Schwierigkeitsstufen der Kampagne: nur das Gold der Gegner ändert sich (Prozent). Knappe = Stand vor Dezember 2026. */
const DifficultySchema = z.object({ id: z.string().min(1), enemyPct: int.positive() });
export type Difficulty = z.infer<typeof DifficultySchema>;
export const DIFFICULTIES: Difficulty[] = z.array(DifficultySchema).parse([
  { id: 'knappe', enemyPct: 120 },
  { id: 'kriegsherr', enemyPct: 128 },
  { id: 'blutfront', enemyPct: 136 },
]);
export const DEFAULT_DIFFICULTY = 'knappe';

/** Höchstzahl der Boni eines Helden. */
export const HERO_BONUS_SLOTS = 2;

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
