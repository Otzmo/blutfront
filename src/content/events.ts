// Ereignisse zwischen den Schlachten (Wunsch des Nutzers Dezember 2026): ein kurzer Text und 2–3 Wahlmöglichkeiten.
// Jede Wahl hat einen oder mehrere Ausgänge mit Wahrscheinlichkeit (Summe 100). Wirkungen nutzen nur vorhandene Systeme.
// Kampagne: Ort „Ereignis“ auf der Karte; Wellen-Modus: nach jeder `EVENT_WAVE_EVERY`-ten Welle.
// Wirkungen nur für die Kampagne (Ruhm, Heilen, Verwunden, Banner): Ereignis bzw. Wahl mit `campaign: true`.
// Namen und Texte: Sprachdateien (`event.<id>.name/text`, Wahl `event.<id>.c<i>`).
import { z } from 'zod';

const int = z.number().int();

const EffectSchema = z.discriminatedUnion('k', [
  /** Gold (negativ = Verlust, nie unter 0). */
  z.object({ k: z.literal('gold'), n: int }),
  /** Ruhm (nur Kampagne). */
  z.object({ k: z.literal('fame'), n: int }),
  /** Alle Trupps heilen (nur Kampagne). */
  z.object({ k: z.literal('heal') }),
  /** Alle Trupps außer dem Anführer verlieren `n` % Leben je Figur (nur Kampagne). */
  z.object({ k: z.literal('wound'), n: int.min(1).max(90) }),
  /** `n` zufällige Trupps steigen einen Rang auf. */
  z.object({ k: z.literal('xp'), n: int.min(1) }),
  /** Ein zufälliger Trupp kommt gratis dazu, mit Rang `rank`. */
  z.object({ k: z.literal('recruit'), rank: int.min(0).max(2) }),
  /** Ein zufälliger Trupp (nicht der Anführer) geht verloren. */
  z.object({ k: z.literal('lose') }),
  /** Ein zufälliges freigeschaltetes Relikt. */
  z.object({ k: z.literal('relic') }),
  /** Ein zufälliges freigeschaltetes Banner (nur Kampagne). */
  z.object({ k: z.literal('banner') }),
  /** Nächste Schlacht: Gegnergold um `n` % ändern. */
  z.object({ k: z.literal('enemy'), n: int }),
]);
export type EventEffect = z.infer<typeof EffectSchema>;

const OutcomeSchema = z.object({ pct: int.min(1).max(100), fx: z.array(EffectSchema) });
const ChoiceSchema = z.object({
  /** Kosten in Gold vor dem Ausgang (Wahl gesperrt, wenn das Gold fehlt). */
  cost: int.min(0).default(0),
  /** Nur in der Kampagne wählbar. */
  campaign: z.boolean().default(false),
  outcomes: z.array(OutcomeSchema).min(1),
});
export type EventChoice = z.infer<typeof ChoiceSchema>;

const EventSchema = z
  .object({
    id: z.string().min(1),
    /** Bildzeichen im Fenster. */
    glyph: z.string().min(1),
    /** Nur in der Kampagne. */
    campaign: z.boolean().default(false),
    choices: z.array(ChoiceSchema).min(2).max(3),
  })
  .refine((e) => e.choices.every((c) => c.outcomes.reduce((s, o) => s + o.pct, 0) === 100), 'Wahrscheinlichkeiten ergeben nicht 100');
export type EventDef = z.infer<typeof EventSchema>;

/** Wellen-Modus: nach jeder dritten gewonnenen Welle ein Ereignis (nicht, wenn es Relikte gibt). */
export const EVENT_WAVE_EVERY = 3;
/** Ersatz, wenn eine Wirkung nicht möglich ist (kein Relikt/Banner mehr frei, kein Platz im Heer, kein Trupp zum Aufsteigen). */
export const EVENT_FALLBACK_GOLD = 100;
/** Grenzen für die Änderung des Gegnergolds der nächsten Schlacht. */
export const EVENT_ENEMY_MIN = -30;
export const EVENT_ENEMY_MAX = 40;

const sure = (...fx: EventEffect[]) => [{ pct: 100, fx }];
const nothing = () => sure();

export const EVENTS: EventDef[] = z.array(EventSchema).parse([
  {
    id: 'deserteure',
    glyph: '⚐',
    choices: [
      { outcomes: sure({ k: 'recruit', rank: 0 }) },
      { campaign: true, outcomes: sure({ k: 'fame', n: 2 }) },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'schrein',
    glyph: '✠',
    choices: [
      {
        cost: 100,
        outcomes: [
          { pct: 60, fx: [{ k: 'relic' }] },
          { pct: 40, fx: [] },
        ],
      },
      { outcomes: sure({ k: 'gold', n: 150 }, { k: 'enemy', n: 15 }) },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'soeldner',
    glyph: '⚔',
    choices: [{ cost: 250, outcomes: sure({ k: 'recruit', rank: 2 }) }, { outcomes: nothing() }],
  },
  {
    id: 'spaeher',
    glyph: '⛓',
    choices: [
      { outcomes: sure({ k: 'enemy', n: -15 }) },
      { campaign: true, outcomes: sure({ k: 'fame', n: 2 }) },
      {
        outcomes: [
          { pct: 50, fx: [{ k: 'gold', n: 120 }] },
          { pct: 50, fx: [{ k: 'enemy', n: 10 }] },
        ],
      },
    ],
  },
  {
    id: 'fieber',
    glyph: '☣',
    campaign: true,
    choices: [{ cost: 120, outcomes: sure({ k: 'heal' }) }, { outcomes: sure({ k: 'wound', n: 25 }) }],
  },
  {
    id: 'schlachtfeld',
    glyph: '☠',
    choices: [
      {
        outcomes: [
          { pct: 70, fx: [{ k: 'gold', n: 160 }] },
          { pct: 30, fx: [{ k: 'enemy', n: 15 }] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'heilerin',
    glyph: '✚',
    campaign: true,
    choices: [{ cost: 80, outcomes: sure({ k: 'heal' }) }, { outcomes: sure({ k: 'xp', n: 1 }) }],
  },
  {
    id: 'turnier',
    glyph: '♞',
    choices: [
      {
        cost: 40,
        outcomes: [
          {
            pct: 60,
            fx: [
              { k: 'xp', n: 1 },
              { k: 'gold', n: 60 },
            ],
          },
          { pct: 40, fx: [] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'schmuggler',
    glyph: '⚖',
    choices: [
      { cost: 180, outcomes: sure({ k: 'relic' }) },
      {
        outcomes: [
          { pct: 50, fx: [{ k: 'gold', n: 200 }] },
          { pct: 50, fx: [{ k: 'enemy', n: 20 }] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'woelfe',
    glyph: '☾',
    choices: [
      {
        outcomes: [
          { pct: 60, fx: [{ k: 'xp', n: 1 }] },
          { pct: 40, fx: [{ k: 'gold', n: -80 }] },
        ],
      },
      { cost: 60, outcomes: nothing() },
    ],
  },
  {
    id: 'bruecke',
    glyph: '≈',
    choices: [{ outcomes: sure({ k: 'enemy', n: 10 }) }, { cost: 100, outcomes: sure({ k: 'enemy', n: -10 }) }],
  },
  {
    id: 'pilger',
    glyph: '✝',
    choices: [
      {
        outcomes: [
          { pct: 50, fx: [{ k: 'gold', n: 150 }] },
          { pct: 50, fx: [] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'ruestkammer',
    glyph: '⚒',
    choices: [
      {
        outcomes: [
          { pct: 75, fx: [{ k: 'xp', n: 2 }] },
          { pct: 25, fx: [{ k: 'enemy', n: 15 }] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'wuerfel',
    glyph: '⚂',
    choices: [
      {
        cost: 100,
        outcomes: [
          { pct: 50, fx: [{ k: 'gold', n: 220 }] },
          { pct: 50, fx: [] },
        ],
      },
      { outcomes: nothing() },
    ],
  },
  {
    id: 'bote',
    glyph: '✉',
    campaign: true,
    choices: [
      { outcomes: sure({ k: 'gold', n: 200 }, { k: 'fame', n: -2 }) },
      { outcomes: sure({ k: 'fame', n: 2 }, { k: 'enemy', n: 10 }) },
    ],
  },
  {
    id: 'bannertraeger',
    glyph: '⚑',
    campaign: true,
    choices: [
      {
        outcomes: [
          { pct: 70, fx: [{ k: 'banner' }] },
          { pct: 30, fx: [{ k: 'wound', n: 20 }] },
        ],
      },
      { outcomes: sure({ k: 'fame', n: 1 }) },
    ],
  },
  {
    id: 'bauern',
    glyph: '⌂',
    choices: [{ cost: 80, outcomes: sure({ k: 'recruit', rank: 0 }) }, { outcomes: sure({ k: 'gold', n: 100 }, { k: 'enemy', n: 5 }) }],
  },
]);

export const EVENT_BY_ID = new Map(EVENTS.map((e) => [e.id, e]));
