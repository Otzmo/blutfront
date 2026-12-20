// Spielstände: Formate, Prüfung mit Zod und Migrationen. Gelesen und geschrieben wird in `src/platform/save.ts`.
// Regel: Formatänderung = neue Version + Migrationsfunktion + Beispiel-Spielstand in tests/fixtures/savegames.
import { z } from 'zod';
import { BannerIdSchema, ConditionIdSchema } from '../content/effects';
import { FactionSchema, LoadoutSchema } from '../content/ids';
import { isArchetype } from './archetypes';
import { isPlayerCell, type Profile, type RunState } from './run';
import { MOVE_ORDERS, type Orders } from './types';
import { isValidLoadout, migrateLoadout, removedRefund, type Loadout } from './units';

const int = z.number().int();

const OrdersSchema: z.ZodType<Orders> = z.object({
  move: z.enum(MOVE_ORDERS as [Orders['move'], ...Orders['move'][]]),
  wait: z.union([z.literal(5), z.literal(10), z.literal(15)]),
  path: z.array(int).optional(),
  pathHold: z.boolean().optional(),
});

const SquadSchema = z.object({
  id: int,
  unit: LoadoutSchema,
  cx: int.nullable(),
  cy: int.nullable(),
  orders: OrdersSchema.optional(),
  paid: int.optional(),
  hp: z.array(int).optional(),
  xp: int.optional(),
  leader: z.boolean().optional(),
  banner: BannerIdSchema.optional(),
});

const HeroSchema = z.object({ name: z.string(), arch: z.string(), bonuses: z.array(z.string()) });
const RivalSchema = HeroSchema.extend({ banner: BannerIdSchema, weather: ConditionIdSchema, doctrine: z.string().optional() });
const MapNodeSchema = z.object({
  t: z.enum(['schlacht', 'schwer', 'dorf', 'lager', 'schmiede', 'boss']),
  links: z.array(int),
  str: int.optional(),
  cond: ConditionIdSchema.optional(),
  task: z.string().optional(),
});
const CampaignSchema = z.object({
  leader: HeroSchema,
  rival: RivalSchema,
  rivalKnown: int.optional(),
  map: z.array(z.array(z.array(MapNodeSchema))),
  region: int,
  stage: int,
  node: int,
  path: z.array(z.tuple([int, int, int])),
  target: z.tuple([int, int]).optional(),
  battleNo: int,
  discount: z.boolean().optional(),
  fame: int,
  won: z.boolean().optional(),
  banners: z.array(BannerIdSchema).optional(),
  bannerChoice: z.array(BannerIdSchema).optional(),
  cheap: z.object({ arch: z.string(), pct: int }).optional(),
});

export const RUN_VERSION = 3;

/** Im Dezember 2026 gestrichene Banner mit ihrem Ruhmpreis (für die Erstattung beim Laden alter Profile). */
export const REMOVED_BANNERS: Record<string, number> = {
  ahnenbanner: 12,
  ansturmstandarte: 12,
  pfeilregen: 14,
  baerenbanner: 14,
  schattenbanner: 14,
  glutbanner: 16,
};
const isRemoved = (id: unknown) => typeof id === 'string' && id in REMOVED_BANNERS;

/** Version 2 → 3: gestrichene Banner fallen aus Trupps, Besitz und Auswahl; der Rivale trägt statt dessen das Blutbanner. */
export function migrateRun_v2_to_v3(raw: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone(raw);
  out.version = 3;
  if (Array.isArray(out.squads)) for (const q of out.squads as Record<string, unknown>[]) if (isRemoved(q.banner)) delete q.banner;
  const c = out.campaign as Record<string, unknown> | undefined;
  if (c && typeof c === 'object') {
    for (const k of ['banners', 'bannerChoice'] as const)
      if (Array.isArray(c[k])) c[k] = (c[k] as unknown[]).filter((id) => !isRemoved(id));
    const rival = c.rival as Record<string, unknown> | undefined;
    if (rival && isRemoved(rival.banner)) rival.banner = 'blutbanner';
  }
  return out;
}
export const RunStateSchema: z.ZodType<RunState> = z.object({
  version: z.literal(RUN_VERSION),
  faction: FactionSchema,
  enemyFaction: FactionSchema,
  seed: int,
  wave: int,
  gold: int,
  squads: z.array(SquadSchema),
  nextId: int,
  battles: int,
  scouted: z.array(LoadoutSchema).optional(),
  campaign: CampaignSchema.optional(),
});

/** Spielstand prüfen und auf die aktuelle Version bringen. Wirft bei unlesbaren Daten (die Plattform lädt dann die Sicherung). */
export function parseRun(raw: unknown): RunState {
  // Stufe 1: grobe Form, damit die Umstellung alter Trupps darauf arbeiten kann.
  let obj = z.looseObject({}).parse(raw) as Record<string, unknown>;
  if (obj.version === 2) obj = migrateRun_v2_to_v3(obj);
  const loose = z.looseObject({ version: z.literal(RUN_VERSION), squads: z.array(z.looseObject({ unit: z.looseObject({}) })) }).parse(obj);
  const run = structuredClone(loose) as unknown as RunState & { gold: number; scouted?: Loadout[] };
  for (const q of run.squads) {
    run.gold += removedRefund(q.unit);
    q.unit = migrateLoadout(q.unit);
  }
  if (run.scouted) run.scouted = run.scouted.map(migrateLoadout).filter((l) => isValidLoadout(l));
  // Es gibt nur noch Archetypen: Trupps mit eigener Ausrüstung fallen aus alten Spielständen heraus.
  run.squads = run.squads.filter((q) => isValidLoadout(q.unit) && isArchetype(q.unit));
  // Felder außerhalb der eigenen Reihen (z. B. nach geänderter Kartenaufteilung) neu aufstellen lassen
  const seen = new Set<string>();
  for (const q of run.squads) {
    const key = `${q.cx},${q.cy}`;
    if (q.cx === null || q.cy === null || !isPlayerCell(q.cx, q.cy) || seen.has(key)) {
      q.cx = null;
      q.cy = null;
    } else seen.add(key);
  }
  // Stufe 2: vollständige Prüfung (unbekannte Felder fallen weg).
  return RunStateSchema.parse(run);
}

export const PROFILE_VERSION = 2;
const perFaction = <T extends z.ZodType>(t: T) => z.object({ menschen: t, orks: t });
export const ProfileSchema: z.ZodType<Profile> = z.object({
  version: z.literal(PROFILE_VERSION),
  best: perFaction(int),
  campaigns: int,
  fame: perFaction(int).optional(),
  wins: perFaction(int).optional(),
  banners: perFaction(z.array(BannerIdSchema)).optional(),
  heroBonuses: perFaction(z.array(z.string())).optional(),
  lastHero: z.partialRecord(FactionSchema, HeroSchema).optional(),
});

export function emptyProfile(): Profile {
  return { version: PROFILE_VERSION, best: { menschen: 0, orks: 0 }, campaigns: 0 };
}

/** Version 0 (bis Dezember 2026): Profil ohne Feld `version`, Einträge je Fraktion konnten fehlen. */
export function migrateProfile_v0_to_v1(raw: Record<string, unknown>): Record<string, unknown> {
  const fill = (v: unknown, empty: unknown) =>
    v && typeof v === 'object' ? { menschen: empty, orks: empty, ...(v as object) } : undefined;
  const out: Record<string, unknown> = {
    ...raw,
    version: 1,
    best: fill(raw.best, 0) ?? { menschen: 0, orks: 0 },
    campaigns: raw.campaigns ?? 0,
  };
  for (const k of ['fame', 'wins'] as const) if (raw[k] !== undefined) out[k] = fill(raw[k], 0);
  for (const k of ['banners', 'heroBonuses'] as const) if (raw[k] !== undefined) out[k] = fill(raw[k], []);
  return out;
}

/** Version 1 → 2: gestrichene Banner fallen aus den freigeschalteten; ihr Ruhm wird erstattet. */
export function migrateProfile_v1_to_v2(raw: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone(raw);
  out.version = 2;
  const banners = out.banners as Record<string, unknown> | undefined;
  if (banners && typeof banners === 'object') {
    const fame = (out.fame ?? { menschen: 0, orks: 0 }) as Record<string, number>;
    for (const [f, list] of Object.entries(banners)) {
      if (!Array.isArray(list)) continue;
      const refund = list.filter(isRemoved).reduce((sum: number, id) => sum + REMOVED_BANNERS[id as string], 0);
      banners[f] = list.filter((id) => !isRemoved(id));
      if (refund) fame[f] = (typeof fame[f] === 'number' ? fame[f] : 0) + refund;
    }
    if (out.fame || Object.values(fame).some((v) => v)) out.fame = fame;
  }
  return out;
}

export function parseProfile(raw: unknown): Profile {
  let p = z.looseObject({}).parse(raw) as Record<string, unknown>;
  if (p.version === undefined) p = migrateProfile_v0_to_v1(p);
  if (p.version === 1) p = migrateProfile_v1_to_v2(p);
  return ProfileSchema.parse(p);
}

export const SETTINGS_VERSION = 1;
export const SettingsSchema = z.object({
  version: z.literal(SETTINGS_VERSION),
  muted: z.boolean(),
  /** Zuletzt gespielter Modus. */
  mode: z.enum(['wellen', 'kampagne']),
  /** Zuletzt gezeigter Kapitelbeginn: `<seed>:<region>`. */
  chapterSeen: z.string().optional(),
  /** Sprache; fehlt sie, gilt die Sprache des Systems. */
  language: z.enum(['de', 'en']).optional(),
  /** Abweichende Tastenbelegung je Aktion (KeyboardEvent.code); fehlt sie, gilt die Standardbelegung. */
  keys: z.record(z.string(), z.array(z.string()).max(2)).optional(),
  /** Vollbild beim Start der Desktop-App (im Browser nur per Knopf möglich). */
  fullscreen: z.boolean().optional(),
  /** Lautstärken 0–10 (fehlt sie, gilt 10). */
  volume: z.object({ master: z.int().min(0).max(10), music: z.int().min(0).max(10), sfx: z.int().min(0).max(10) }).optional(),
  /** Kamerawackeln in der Schlacht (fehlt es, ist es an). */
  shake: z.boolean().optional(),
  /** Schriftgröße in Prozent (100, 115, 130). */
  textSize: z.union([z.literal(100), z.literal(115), z.literal(130)]).optional(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = { version: SETTINGS_VERSION, muted: false, mode: 'wellen' };

export function parseSettings(raw: unknown): Settings {
  return SettingsSchema.parse(raw);
}
