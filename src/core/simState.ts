// Zustand einer laufenden Schlacht: Figuren, Trupps, Geschosse. Aufgebaut aus der Aufstellung (`createBattle`).
import type { BannerId, ConditionId } from '../content/effects';
import { archetypeOf } from './archetypes';
import { formation } from './formation';
import { clamp, idiv } from './intMath';
import { Rng } from './rng';
import type { GroundEffect } from './terrain';
import { createField, FIELD_MAX, type BattleField } from './simField';
import {
  GRID,
  MAX_TICKS,
  MOVE_ORDERS,
  PATH_MAX_POINTS,
  TICK_RATE,
  type BattleResult,
  type BattleSetup,
  type MoveOrder,
  type Orders,
  type Perks,
  type Side,
  type SquadPlacement,
  type SquadStats,
} from './types';
import { unitDef, type Attack, type UnitDef } from './units';

/** Flanke: so nah am Rand gilt die Seitwärtsbewegung als beendet. */
const FLANK_EDGE = 1200;

/** Werte eines Trupps durch Banner, Held und Wetter; jeden Tick neu berechnet (`simModifiers.ts`). */
export interface Modifiers {
  /** Zuschlag auf den Schaden in Prozent: immer, nur Fernkampf, nur Nahkampf, nur gegen Reiter. */
  damage: number;
  rangedDamage: number;
  meleeDamage: number;
  damageVsRiders: number;
  /** So viel Prozent des Schadens kommen an: von allem bzw. zusätzlich vom Fernkampf. */
  taken: number;
  rangedTaken: number;
  armor: number;
  /** Prozent des normalen Tempos bzw. der normalen Pause zwischen zwei Angriffen. */
  speed: number;
  cooldown: number;
  /** Zusätzliche Reichweite in Milli-Feldern und Obergrenze der Sicht (0 = keine). */
  range: number;
  maxRange: number;
  charge: number;
  noCharge: boolean;
  heals: boolean;
  /** Wetterfahne: Das Wetter wirkt nicht. */
  ignoresWeather: boolean;
}

export function resetModifiers(m: Modifiers, damage: number): void {
  m.damage = damage;
  m.rangedDamage = 0;
  m.meleeDamage = 0;
  m.damageVsRiders = 0;
  m.taken = 100;
  m.rangedTaken = 100;
  m.armor = 0;
  m.speed = 100;
  m.cooldown = 100;
  m.range = 0;
  m.maxRange = 0;
  m.charge = 0;
  m.noCharge = false;
  m.heals = false;
  m.ignoresWeather = false;
}

export interface BattleSquad {
  index: number;
  side: Side;
  def: UnitDef;
  /** Kennung der Truppart (für Banner einzelner Trupparten). */
  archetype: string;
  heavyArmor: boolean;
  figures: Figure[];
  /** Zahlen für die Auswertung (Teil des Ergebnisses). */
  stats: SquadStats;

  // Befehl
  move: MoveOrder;
  /** Abwarten: bis zu diesem Tick. */
  waitUntil: number;
  /** Flanke: Seitenrand (x), zu dem ausgewichen wird. */
  flankX: number;
  /** Gezeichneter Flankenweg (Versatz zum Startplatz als x, y, x, y, …) oder null. */
  path: number[] | null;
  /** Am Ende des gezeichneten Wegs stehen bleiben und halten. */
  holdAfterPath: boolean;
  /** Verstärkung: erscheint in diesem Tick (0 = von Anfang an da). */
  arrive: number;

  // Anführer und Banner
  /** 'hold' = darf nicht fallen, 'flee' = flieht bei halbem Leben. */
  leader: 'hold' | 'flee' | null;
  startHp: number;
  banner: BannerId | null;
  /** Heldentrupp: Mehrschaden in Prozent für eigene Trupps in der Nähe. */
  auraDamage: number;
  /** Heldentrupp: zusätzliche Rüstung für eigene Trupps in der Nähe. */
  auraArmor: number;
  /** So viel Prozent weniger Fernkampfschaden. */
  arrowPct: number;
  perks: Perks;
  /** Tick, in dem der gefallene Trupp wieder aufsteht (0 = gar nicht). */
  reviveAt: number;

  // Laufender Zustand
  modifiers: Modifiers;
  centerX: number;
  centerY: number;
  /** Figuren auf dem Feld zu Beginn des Ticks. */
  present: number;
  /** Nicht gefallene Figuren, auch solche, die erst noch als Verstärkung kommen. */
  remaining: number;
  /** Schützen: kämpfen gerade mit der Nahkampfwaffe. */
  inMelee: boolean;
  /** Schützen: hatten in diesem Tick Feindkontakt. */
  engaged: boolean;
  /** Banner der Rache wurde ausgelöst. */
  avenging: boolean;
}

export enum FlankPhase {
  Sideways,
  Forward,
  Done,
}

export interface Figure {
  index: number;
  squad: BattleSquad;
  side: Side;
  def: UnitDef;
  maxHp: number;
  /** Prozent des Grundschadens (Veteran und Boni). */
  damagePct: number;
  /** Startplatz. */
  homeX: number;
  homeY: number;

  x: number;
  y: number;
  hp: number;
  /** Lebt und steht auf dem Feld. */
  alive: boolean;
  /** Position zu Beginn des Ticks (nur auf Karten mit Sperren). */
  prevX: number;
  prevY: number;
  /** Verschiebung durch Gedränge in diesem Tick. */
  pushX: number;
  pushY: number;

  target: Figure | null;
  /** Ticks bis zur nächsten Zielwahl bzw. bis zum nächsten Angriff. */
  retargetIn: number;
  cooldown: number;
  /** Ticks in Bewegung seit dem letzten Angriff (Anlauf für den Ansturm). */
  moveTicks: number;
  /** Kämpfte im letzten Tick mit der Nahkampfwaffe. */
  wasInMelee: boolean;
  /** Hat in dieser Schlacht schon angegriffen (Relikte mit starkem erstem Angriff). */
  hasStruck: boolean;
  /** Verlangsamt bis zu diesem Tick, um so viel Prozent. */
  slowUntil: number;
  slowPct: number;

  flankPhase: FlankPhase;
  flankTicks: number;
  /** Nächster Wegpunkt des gezeichneten Wegs (Index in `path`). */
  pathIndex: number;

  /** In diesem Tick gesammelter Schaden (wird für alle gleichzeitig angewendet). */
  pendingDamage: number;
  lastAttacker: Figure | null;
}

/** Lage einer Figur zu ihrem Ziel in diesem Tick. */
export interface Situation {
  target: Figure;
  /** Weg zum Ziel (dx, dy) und seine Länge. */
  dx: number;
  dy: number;
  dist: number;
  /** Kämpft als Schütze gerade mit der Nahkampfwaffe. */
  inMelee: boolean;
  weapon: Attack | UnitDef;
  ranged: boolean;
  reach: number;
  minRange: number;
  inRange: boolean;
  ground: GroundEffect;
}

interface ProjectileBase {
  /** Tick des Aufschlags. */
  arrive: number;
  attacker: Figure;
  damage: number;
}
/** Schaden, der noch unterwegs ist (oder als Rundumschlag im selben Tick wirkt). */
export type Projectile =
  | (ProjectileBase & { kind: 'single'; target: Figure })
  /** Durchschlag: Linie der Länge `pierce` ab dem Zielpunkt, Richtung (dx, dy) mit Länge `len`. */
  | (ProjectileBase & { kind: 'pierce'; x: number; y: number; dx: number; dy: number; len: number; pierce: number })
  /** Flächenschaden; `wall`: Palisadenzelle, auf die gezielt wird (-1 = keine). */
  | (ProjectileBase & { kind: 'area'; x: number; y: number; radius: number; ranged: boolean; wall: number });

export interface Battle {
  rng: Rng;
  field: BattleField;
  condition: ConditionId | undefined;
  tick: number;
  figures: Figure[];
  /** Figuren je Seite, in derselben Reihenfolge wie `figures`. */
  sides: [Figure[], Figure[]];
  squads: BattleSquad[];
  /** Je Seite: Das Wiederaufstehen ist verbraucht. */
  reviveUsed: [boolean, boolean];
  projectiles: Projectile[];
  /** Ereignisse für die Darstellung (Aufbau: `types.ts`). */
  events: number[];
  /** Position und Leben jeder Figur je Tick für die Darstellung. */
  frames: Int32Array;
  winner: BattleResult['winner'];
  leaderEnd: BattleResult['leaderEnd'];
}

/** Feste Boni eines Trupps (Anführer, Rivale) in die Werte einrechnen. */
function withFixedBonuses(d: UnitDef, sq: SquadPlacement): UnitDef {
  if (!sq.armorAdd && !sq.speedPct && !sq.rangeAdd && !sq.cdPct && !sq.chargePct && !sq.splashPct) return d;
  const ranged = d.projectile !== 'none';
  return {
    ...d,
    armor: d.armor + (sq.armorAdd ?? 0),
    speed: idiv(d.speed * (100 + (sq.speedPct ?? 0)), 100),
    range: ranged ? d.range + (sq.rangeAdd ?? 0) : d.range,
    cooldown: Math.max(1, idiv(d.cooldown * (100 - (sq.cdPct ?? 0)), 100)),
    charge: d.charge ? idiv(d.charge * (100 + (sq.chargePct ?? 0)), 100) : 0,
    splash: idiv(d.splash * (100 + (sq.splashPct ?? 0)), 100),
  };
}

/** Gezeichneter Flankenweg: höchstens `PATH_MAX_POINTS` ganze Wegpunkte, Werte auf die Feldgröße begrenzt. */
function drawnPath(orders: Orders | undefined): number[] | null {
  if (orders?.move !== 'flanke' || !orders.path) return null;
  const length = Math.min(orders.path.length, PATH_MAX_POINTS * 2) & ~1;
  if (length < 2) return null;
  return orders.path.slice(0, length).map((v) => clamp(Math.trunc(v) || 0, -FIELD_MAX, FIELD_MAX));
}

function createSquad(index: number, side: Side, sq: SquadPlacement, def: UnitDef, size: number): BattleSquad {
  const orders = sq.orders;
  const path = drawnPath(orders);
  const modifiers = {} as Modifiers;
  resetModifiers(modifiers, 0);
  return {
    index,
    side,
    def,
    archetype: archetypeOf(sq.unit)?.id ?? '',
    heavyArmor: sq.unit.armor === 'schwer',
    figures: [],
    stats: {
      side,
      unit: sq.unit,
      size,
      lost: 0,
      dealt: 0,
      taken: 0,
      kills: 0,
      ...(sq.id !== undefined ? { id: sq.id } : {}),
      ...(sq.banner ? { banner: sq.banner } : {}),
      ...(sq.arrive ? { arrive: sq.arrive } : {}),
      ...(orders ? { orders } : {}),
    },
    move: orders && MOVE_ORDERS.includes(orders.move) ? orders.move : 'vorruecken',
    waitUntil: orders ? clamp(orders.wait | 0, 0, 15) * TICK_RATE : 0,
    // Zum näheren Seitenrand ausweichen.
    flankX: sq.cx * 2 + 1 < GRID ? FLANK_EDGE : FIELD_MAX - FLANK_EDGE,
    path,
    holdAfterPath: path !== null && !!orders?.pathHold,
    arrive: sq.arrive ?? 0,
    leader: sq.leader ?? null,
    startHp: 0,
    banner: sq.banner ?? null,
    auraDamage: Math.max(0, Math.trunc(sq.auraDmgPct ?? 0)),
    auraArmor: Math.max(0, Math.trunc(sq.auraArmor ?? 0)),
    arrowPct: clamp(Math.trunc(sq.arrowPct ?? 0), 0, 90),
    perks: sq.perks ?? {},
    reviveAt: 0,
    modifiers,
    centerX: 0,
    centerY: 0,
    present: 0,
    remaining: size,
    inMelee: false,
    engaged: false,
    avenging: false,
  };
}

function addSquad(battle: Battle, side: Side, sq: SquadPlacement): void {
  const def = withFixedBonuses(unitDef(sq.unit), sq);
  const size = sq.hp ? Math.min(def.squadSize, sq.hp.length) : def.squadSize;
  if (size <= 0) return;
  const squad = createSquad(battle.squads.length, side, sq, def, size);
  battle.squads.push(squad);
  const veteranPct = 100 + (sq.vet ?? 0);
  const maxHp = idiv(def.hp * (veteranPct + (sq.hpPct ?? 0)), 100);
  formation(size, sq.cx, sq.cy).forEach(([x, y], m) => {
    const figure: Figure = {
      index: battle.figures.length,
      squad,
      side,
      def,
      maxHp,
      damagePct: veteranPct + (sq.dmgPct ?? 0),
      homeX: x,
      homeY: y,
      x,
      y,
      hp: sq.hp ? clamp(idiv(maxHp * sq.hp[m], 1000), 1, maxHp) : maxHp,
      alive: squad.arrive <= 0,
      prevX: x,
      prevY: y,
      pushX: 0,
      pushY: 0,
      target: null,
      retargetIn: 0,
      cooldown: battle.rng.int(Math.max(1, def.cooldown >> 1)), // leicht versetzte erste Angriffe
      moveTicks: 0,
      wasInMelee: false,
      hasStruck: false,
      slowUntil: 0,
      slowPct: 0,
      flankPhase: FlankPhase.Sideways,
      flankTicks: 0,
      pathIndex: 0,
      pendingDamage: 0,
      lastAttacker: null,
    };
    squad.figures.push(figure);
    squad.startHp += figure.hp;
    battle.figures.push(figure);
    battle.sides[side].push(figure);
  });
}

export function createBattle(setup: BattleSetup): Battle {
  const battle: Battle = {
    rng: new Rng(setup.seed),
    field: createField(setup.terrain),
    condition: setup.condition,
    tick: 0,
    figures: [],
    sides: [[], []],
    squads: [],
    reviveUsed: [false, false],
    projectiles: [],
    events: [],
    frames: new Int32Array(0),
    winner: -1,
    leaderEnd: undefined,
  };
  // Trupps beider Seiten abwechselnd anlegen, damit keine Seite systematisch zuerst handelt.
  const rows = Math.max(setup.sides[0].length, setup.sides[1].length);
  for (let s = 0; s < rows; s++) {
    for (const side of [0, 1] as Side[]) {
      const sq = setup.sides[side][s];
      if (sq) addSquad(battle, side, sq);
    }
  }
  battle.frames = new Int32Array((MAX_TICKS + 1) * battle.figures.length * 3);
  return battle;
}
