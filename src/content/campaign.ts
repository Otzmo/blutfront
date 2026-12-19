// Zahlen und Daten der Kampagne (Balancing, Heldenboni, Namen, Kriegsordnungen, Aufträge). Beim Laden mit Zod geprüft.
// Die Regeln dazu stehen in `src/core/campaign.ts`.
import { z } from 'zod';
import { FactionSchema, RoleSchema, type Role } from './ids';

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
export const RANK_NAMES = ['Rekrut', 'Veteran', 'Elite'];
export const RANK_XP = [0, 2, 5];

/** Ein Heldenbonus: gilt für alle eigenen Trupps. Freigeschaltet mit Ruhm (0 = von Anfang an frei). */
const BonusSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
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
  { id: 'ruestung', text: 'Alle Trupps +1 Rüstung', fame: 0, armorAdd: 1 },
  { id: 'leben', text: 'Alle Trupps +15 % Leben', fame: 0, hpPct: 15 },
  { id: 'schaden', text: 'Alle Trupps +15 % Schaden', fame: 0, dmgPct: 15 },
  { id: 'tempo', text: 'Alle Trupps +15 % Tempo', fame: 6, speedPct: 15 },
  { id: 'eifer', text: 'Alle Trupps greifen 15 % schneller an', fame: 8, cdPct: 15 },
  { id: 'sold', text: 'Alle Trupps kosten 15 % weniger', fame: 8, pricePct: 15 },
  { id: 'zaeh', text: 'Alle Trupps +25 % Leben', fame: 10, hpPct: 25 },
  { id: 'wut', text: 'Alle Trupps +20 % Schaden', fame: 10, dmgPct: 20 },
  { id: 'panzer', text: 'Alle Trupps +2 Rüstung', fame: 12, armorAdd: 2 },
]);

/** Höchstzahl der Boni eines Helden. */
export const HERO_BONUS_SLOTS = 2;
export const HERO_NAMES = z.record(FactionSchema, z.array(z.string().min(1)).min(2)).parse({
  menschen: [
    'Bruder Anselm',
    'Markgraf Ulrich',
    'Hauptfrau Mechthild',
    'Ritter Konrad',
    'Gräfin Adelheid',
    'Hauptmann Gerold',
    'Vogt Eberhard',
    'Schwester Irmgard',
    'Bannerherr Wolfram',
    'Freiherr Dietmar',
    'Hauptfrau Kunigunde',
    'Ritter Rupprecht',
  ],
  orks: [
    'Murgash Schädelsammler',
    'Vrakka Wolfsmutter',
    'Dhurok Steinrufer',
    'Gorzak Eisenzahn',
    'Skarra Blutauge',
    'Uthrak der Graue',
    'Brogha Knochenbrecher',
    'Nazgra Aschfaust',
    'Krull Spaltschädel',
    'Yrga Rabenkralle',
    'Thokk der Lange',
    'Grishna Feuermaul',
  ],
});

/** Kriegsordnung des Rivalen: Anteile der Rollen (in Prozent der Trupps) für alle seine Heere. */
const DoctrineSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  text: z.string(),
  share: z.record(RoleSchema, int.nonnegative()),
});
export type Doctrine = z.infer<typeof DoctrineSchema>;
export const DOCTRINES: Doctrine[] = z
  .array(DoctrineSchema)
  .min(1)
  .parse([
    {
      id: 'schildmauer',
      name: 'Schildmauer',
      text: 'viel Fußvolk, wenig Schützen',
      share: { nahkampf: 60, fernkampf: 25, kavallerie: 10, schwer: 5 },
    },
    {
      id: 'schuetzenwall',
      name: 'Schützenwall',
      text: 'viele Schützen hinter dünner Front',
      share: { nahkampf: 30, fernkampf: 50, kavallerie: 10, schwer: 10 },
    },
    {
      id: 'reiterei',
      name: 'Reiterei',
      text: 'viele Reiter, wenig Fußvolk',
      share: { nahkampf: 30, fernkampf: 20, kavallerie: 45, schwer: 5 },
    },
    {
      id: 'belagerung',
      name: 'Belagerung',
      text: 'Steinschleudern hinter starker Front',
      share: { nahkampf: 45, fernkampf: 25, kavallerie: 10, schwer: 20 },
    },
    {
      id: 'gemischt',
      name: 'Gemischte Ordnung',
      text: 'von allem etwas',
      share: { nahkampf: 40, fernkampf: 30, kavallerie: 20, schwer: 10 },
    },
  ]);
/** Auftrag eines Feindheers: verschiebt die Kriegsordnung für diese eine Schlacht. Steht vorher auf der Karte. */
const TaskSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string().min(1),
  text: z.string(),
  shift: z.partialRecord(RoleSchema, int),
  machines: int.positive().optional(),
});
export type Task = z.infer<typeof TaskSchema>;
export const TASKS: Task[] = z
  .array(TaskSchema)
  .min(1)
  .parse([
    { id: 'hauptheer', name: 'Hauptheer', icon: '⚔', text: 'genau nach seiner Kriegsordnung', shift: {} },
    { id: 'vorhut', name: 'Vorhut', icon: '🐎', text: 'viele Reiter', shift: { kavallerie: 60 } },
    { id: 'posten', name: 'Schützenposten', icon: '🏹', text: 'viele Schützen, die ihre Stellung halten', shift: { fernkampf: 60 } },
    { id: 'tross', name: 'Tross', icon: '⚙', text: 'Steinschleudern mit Bedeckung', shift: { schwer: 50 }, machines: 3 },
  ]);

/** Höchstens so viele Trupps einer Truppart in einem Heer. */
export const MAX_SAME_ARCH = 3;

/** Anteil an Schlachten mit Bedingung je Kapitel (schwere Schlachten und Bosse immer). */
export const COND_PCT = [30, 60, 70];
/** Verstärkung: Anteil des Gegnergolds und Ankunft in Ticks. */
export const REINF_PCT = 30;
export const REINF_TICK = 20 * 20;

export type { Role };
