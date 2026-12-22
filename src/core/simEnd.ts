// Ende einer Schlacht: Siegprüfung, Entscheidung nach Ablauf der Zeit, Ergebnis für Darstellung und Auswertung.
import { idiv } from './intMath';
import type { Battle, BattleSquad } from './simState';
import type { BattleResult, Side } from './types';

/** Hält Position und Leben aller Figuren für diesen Tick fest. */
export function recordFrame(battle: Battle): void {
  const { figures, frames } = battle;
  let pos = battle.tick * figures.length * 3;
  for (const f of figures) {
    frames[pos++] = f.x;
    frames[pos++] = f.y;
    frames[pos++] = f.hp;
  }
}

function leaderLost(squad: BattleSquad): boolean {
  let hp = 0;
  for (const f of squad.figures) if (f.alive) hp += f.hp;
  return squad.leader === 'hold' ? hp <= 0 : hp * 2 <= squad.startHp;
}

/** Anführer: gefallen oder geflohen entscheidet die Schlacht. */
function checkLeaders(battle: Battle): boolean {
  const lost = [false, false];
  for (const squad of battle.squads) {
    if (!squad.leader || !leaderLost(squad)) continue;
    lost[squad.side] = true;
    battle.leaderEnd = { side: squad.side, how: squad.leader === 'hold' ? 'fallen' : 'fled' };
  }
  if (!lost[0] && !lost[1]) return false;
  battle.winner = lost[0] && lost[1] ? -1 : lost[0] ? 1 : 0;
  if (lost[0]) battle.leaderEnd = { side: 0, how: 'fallen' };
  return true;
}

/** Prüft, ob die Schlacht entschieden ist, und setzt den Sieger. */
export function checkVictory(battle: Battle): boolean {
  // Verstärkung, die noch kommt, zählt mit.
  const fighting = (side: Side) => battle.sides[side].some((f) => f.alive || f.squad.arrive > battle.tick);
  const [first, second] = [fighting(0), fighting(1)];
  if (first && second) return checkLeaders(battle);
  battle.winner = first ? 0 : second ? 1 : -1;
  // Fiel der Anführer der Verlierer als Letzter, gehört auch das zum Ergebnis (Text am Ende, Erfolg „Kopf der Schlange“).
  const loser = first ? 1 : 0;
  const leader = battle.squads.find((squad) => squad.side === loser && squad.leader && leaderLost(squad));
  if (leader) battle.leaderEnd = { side: loser, how: leader.leader === 'hold' ? 'fallen' : 'fled' };
  return true;
}

/** Zeit abgelaufen: Es gewinnt die Seite mit dem größeren verbliebenen Heereswert. */
export function decideByValue(battle: Battle): void {
  const [mine, theirs] = battle.sides.map((figures) =>
    figures.reduce((sum, f) => {
      const value = idiv(f.def.cost * 1000, f.def.squadSize);
      return f.alive ? sum + idiv(value * f.hp, f.maxHp) : sum;
    }, 0),
  );
  battle.winner = mine > theirs ? 0 : theirs > mine ? 1 : -1;
}

/** Prüfsumme über den ganzen Verlauf: Gleiche Schlachten haben dieselbe, verschiedene praktisch nie. */
function checksum(frames: Int32Array, events: Int32Array, winner: number): number {
  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h = Math.imul(h ^ (v | 0), 0x01000193);
  };
  for (const v of frames) mix(v);
  for (const v of events) mix(v);
  mix(winner);
  return h >>> 0;
}

export function battleResult(battle: Battle, timeout: boolean): BattleResult {
  const { figures, squads, tick, winner, leaderEnd } = battle;
  for (const squad of squads) squad.stats.endHp = squad.figures.map((f) => (f.alive ? Math.max(1, idiv(f.hp * 1000, f.maxHp)) : 0));
  const frames = battle.frames.slice(0, (tick + 1) * figures.length * 3);
  const events = Int32Array.from(battle.events);
  const survivors = (side: Side) => battle.sides[side].filter((f) => f.alive).length;
  return {
    winner,
    timeout,
    ticks: tick,
    units: figures.map((f) => ({ unit: f.squad.stats.unit, side: f.side, maxHp: f.maxHp, squad: f.squad.index })),
    frames,
    events,
    survivors: [survivors(0), survivors(1)],
    squads: squads.map((squad) => squad.stats),
    ...(leaderEnd ? { leaderEnd } : {}),
    checksum: checksum(frames, events, winner),
  };
}
