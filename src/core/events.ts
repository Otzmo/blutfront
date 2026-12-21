// Ereignisse: auswählen, Wahl auflösen (fester Zufall aus dem Lauf) und Wirkung anwenden. Beide Spielmodi.
import {
  EVENT_BY_ID,
  EVENT_ENEMY_MAX,
  EVENT_ENEMY_MIN,
  EVENT_FALLBACK_GOLD,
  EVENTS,
  type EventChoice,
  type EventDef,
  type EventEffect,
} from '../content/events';
import { RANK_XP } from '../content/campaign';
import { ARCHETYPES, archetypeOf } from './archetypes';
import { autoPlace } from './autoplace';
import { bannerPool, healAll, squadSize } from './campaign';
import { relicPool } from './relics';
import { hashInts, Rng } from './rng';
import { archFull, maxSquads, rankOf, type RunState, type Squad } from './run';

/** Was eine Wirkung tatsächlich bewirkt hat (für die Anzeige). `id` = Truppart, Relikt oder Banner. */
export type EventLine =
  | { k: 'gold' | 'fame' | 'wound' | 'enemy'; n: number }
  | { k: 'heal' | 'nothing' }
  | { k: 'xp' | 'lose'; id: string; rank: number }
  | { k: 'recruit'; id: string; rank: number }
  | { k: 'relic' | 'banner'; id: string }
  | { k: 'fallback'; n: number };

export interface EventResult {
  /** Index des eingetretenen Ausgangs. */
  outcome: number;
  /** Hatte die Wahl mehrere mögliche Ausgänge? */
  risky: boolean;
  lines: EventLine[];
}

/** Ereignisse, die im Modus des Laufs vorkommen. */
export function eventPool(run: RunState): EventDef[] {
  // Ereignisse gibt es nur in der Kampagne (Wunsch des Nutzers Dezember 2026).
  return run.campaign ? EVENTS : [];
}

/** Wählbare Möglichkeiten eines Ereignisses mit ihrem Index im Ereignis (Kampagnen-Wahlen nur in der Kampagne). */
export function eventChoices(run: RunState, ev: EventDef): { i: number; c: EventChoice }[] {
  return ev.choices.map((c, i) => ({ i, c })).filter(({ c }) => !c.campaign || !!run.campaign);
}

/** Ein neues Ereignis vormerken: keins doppelt, bis alle einmal dran waren. */
export function pickEvent(run: RunState, salt: number): string {
  const pool = eventPool(run);
  if (!pool.length) throw new Error('Ereignisse gibt es nur in der Kampagne');
  let seen = new Set(run.seenEvents ?? []);
  let open = pool.filter((e) => !seen.has(e.id));
  if (!open.length) {
    seen = new Set();
    open = pool;
  }
  const id = open[new Rng(hashInts(run.seed, salt, seen.size, 0xe7e47)).int(open.length)].id;
  run.seenEvents = [...seen, id];
  run.event = id;
  return id;
}

/** Kann die Möglichkeit `i` des offenen Ereignisses gewählt werden (Gold reicht, im Modus erlaubt)? */
export function canChooseEvent(run: RunState, i: number): boolean {
  const ev = run.event ? EVENT_BY_ID.get(run.event) : undefined;
  const c = ev?.choices[i];
  return !!c && !!run.campaign && run.gold >= c.cost;
}

/** Wahl treffen: Kosten zahlen, Ausgang auswürfeln, Wirkung anwenden, Ereignis schließen. */
export function chooseEvent(run: RunState, i: number): EventResult | null {
  if (!canChooseEvent(run, i)) return null;
  const ev = EVENT_BY_ID.get(run.event!)!;
  const c = ev.choices[i];
  const rng = new Rng(hashInts(run.seed, run.battles, i, (run.seenEvents ?? []).length, 0x5e1ec7));
  run.gold -= c.cost;
  let roll = rng.int(100);
  let outcome = 0;
  while (outcome < c.outcomes.length - 1 && roll >= c.outcomes[outcome].pct) roll -= c.outcomes[outcome++].pct;
  const lines: EventLine[] = [];
  for (const fx of c.outcomes[outcome].fx) applyEffect(run, fx, rng, lines);
  if (!lines.length) lines.push({ k: 'nothing' });
  delete run.event;
  return { outcome, risky: c.outcomes.length > 1, lines };
}

const fallback = (run: RunState, lines: EventLine[]) => {
  run.gold += EVENT_FALLBACK_GOLD;
  lines.push({ k: 'fallback', n: EVENT_FALLBACK_GOLD });
};
const archId = (sq: Squad) => archetypeOf(sq.unit)?.id ?? '';

function applyEffect(run: RunState, fx: EventEffect, rng: Rng, lines: EventLine[]) {
  switch (fx.k) {
    case 'gold': {
      const n = Math.max(fx.n, -run.gold);
      run.gold += n;
      if (n) lines.push({ k: 'gold', n });
      return;
    }
    case 'fame': {
      const c = run.campaign;
      if (!c) return;
      const n = Math.max(fx.n, -c.fame);
      c.fame += n;
      if (n) lines.push({ k: 'fame', n });
      return;
    }
    case 'heal':
      if (!run.campaign) return;
      healAll(run);
      lines.push({ k: 'heal' });
      return;
    case 'wound':
      if (!run.campaign) return;
      for (const sq of run.squads) {
        if (sq.leader) continue;
        const hp = sq.hp ?? Array.from({ length: squadSize(sq) }, () => 1000);
        sq.hp = hp.map((v) => Math.max(1, Math.floor((v * (100 - fx.n)) / 100)));
      }
      lines.push({ k: 'wound', n: fx.n });
      return;
    case 'xp': {
      const cand = run.squads.filter((q) => !q.leader && rankOf(q) < 2);
      if (!cand.length) return fallback(run, lines);
      for (let k = 0; k < fx.n && cand.length; k++) {
        const sq = cand.splice(rng.int(cand.length), 1)[0];
        sq.xp = RANK_XP[rankOf(sq) + 1];
        lines.push({ k: 'xp', id: archId(sq), rank: rankOf(sq) });
      }
      return;
    }
    case 'recruit': {
      const open = ARCHETYPES.filter((a) => !archFull(run, a.unit));
      if (!open.length || run.squads.length >= maxSquads(run)) return fallback(run, lines);
      const a = open[rng.int(open.length)];
      run.squads.push({ id: run.nextId++, unit: { ...a.unit }, cx: null, cy: null, ...(fx.rank ? { xp: RANK_XP[fx.rank] } : {}) });
      autoPlace(run);
      lines.push({ k: 'recruit', id: a.id, rank: fx.rank });
      return;
    }
    case 'lose': {
      const cand = run.squads.filter((q) => !q.leader);
      if (!cand.length) return;
      const sq = cand[rng.int(cand.length)];
      run.squads = run.squads.filter((q) => q !== sq);
      lines.push({ k: 'lose', id: archId(sq), rank: rankOf(sq) });
      return;
    }
    case 'relic': {
      const pool = relicPool(run);
      if (!pool.length) return fallback(run, lines);
      const id = pool[rng.int(pool.length)];
      run.relics = [...(run.relics ?? []), id];
      lines.push({ k: 'relic', id });
      return;
    }
    case 'banner': {
      const c = run.campaign;
      if (!c) return;
      const pool = bannerPool(run);
      if (!pool.length) return fallback(run, lines);
      const id = pool[rng.int(pool.length)];
      c.banners = [...(c.banners ?? []), id];
      lines.push({ k: 'banner', id });
      return;
    }
    case 'enemy': {
      const now = run.nextEnemyPct ?? 0;
      const next = Math.min(EVENT_ENEMY_MAX, Math.max(EVENT_ENEMY_MIN, now + fx.n));
      if (next) run.nextEnemyPct = next;
      else delete run.nextEnemyPct;
      lines.push({ k: 'enemy', n: fx.n });
      return;
    }
  }
}

/** Gegnergold der nächsten Schlacht mit der Änderung aus Ereignissen. */
export function withEventPct(gold: number, run: RunState): number {
  return Math.floor((gold * (100 + (run.nextEnemyPct ?? 0))) / 100);
}
