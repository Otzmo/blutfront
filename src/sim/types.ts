import type { BannerId, ConditionId } from './effects';
import type { TerrainId } from './terrain';
import type { Loadout } from './units';

export const TICK_RATE = 20;
export const MAX_TICKS = 90 * TICK_RATE;
export const SCALE = 1000; // Milli-Felder pro Feld
export const FIELD = 24; // Felder pro Achse
export const CELL = 2; // Felder pro Rasterzelle
export const GRID = FIELD / CELL; // 12 Zellen pro Achse
export const PLAYER_ROWS = [9, 10, 11]; // Zeile 9 = vorderste
export const ENEMY_ROWS = [0, 1, 2]; // Zeile 2 = vorderste; dazwischen 6 Reihen Niemandsland

export type Side = 0 | 1; // 0 = Spieler (unten), 1 = Gegner (oben)

export interface SquadPlacement {
  unit: Loadout;
  cx: number;
  cy: number;
  /** Veteranenbonus in Prozent auf Lebenspunkte und Schaden (nur Gegner, wenn er mehr Gold hat, als er ausgeben kann). */
  vet?: number;
  /** Befehle. Fehlt das Feld, gilt „Nächster Feind“ und „Vorrücken“. */
  orders?: Orders;
  /** Kennung des Trupps innerhalb seiner Seite (für die Leibwache). */
  id?: number;
  /** Verband 1–6 und dessen Verhalten. */
  group?: number;
  groupOrders?: GroupOrders;
  /** Leibwache: Kennung des Trupps, den dieser Trupp schützt. */
  guard?: number;
  /** Kampagne: Leben je lebender Figur in Promille (fehlt: volle Stärke). Nur so viele Figuren treten an. */
  hp?: number[];
  /** Zusätzliche Rüstung (Anführer-Bonus). */
  armorAdd?: number;
  /** Zusätzlicher Schaden in Prozent (nur Schaden, nicht Leben). */
  dmgPct?: number;
  /** Anführer: 'hold' = fällt der Trupp ganz, verliert seine Seite; 'flee' = sinkt sein Leben auf die Hälfte, flieht er und seine Seite verliert. */
  leader?: 'hold' | 'flee';
  /** Weitere Boni (Anführer/Rivale): Leben, Tempo, Ansturm, Flächenradius und Nachladen in Prozent, Reichweite in Milli-Feldern. */
  hpPct?: number;
  speedPct?: number;
  chargePct?: number;
  splashPct?: number;
  /** Nachladezeit in Prozent kürzer. */
  cdPct?: number;
  rangeAdd?: number;
  /** Getragenes Banner (Wirkung im Umkreis, verloren, wenn der Trupp fällt). */
  banner?: BannerId;
  /** Verstärkung: erscheint erst in diesem Tick. */
  arrive?: number;
}

/** Verhalten eines Verbands; beliebig kombinierbar. In jedem Verband enden Warten und Hinterhalt für alle, sobald einer kämpft. */
export interface GroupOrders {
  /** Wird ein Trupp angegriffen (auch beschossen), greifen alle den Angreifer an. */
  beistand: boolean;
  /** Alle rücken im Tempo des langsamsten Trupps vor und bleiben auf einer Höhe, bis der Kampf beginnt. */
  geschlossen: boolean;
  /** Alle greifen den Feind an, der der Mitte des Verbands am nächsten ist. */
  ziel: boolean;
}
export const GROUP_FLAGS: readonly (keyof GroupOrders)[] = ['beistand', 'geschlossen', 'ziel'];
export const DEFAULT_GROUP: GroupOrders = { beistand: true, geschlossen: false, ziel: false };
export const MAX_GROUPS = 6;

/** Zielbefehl: welche Feinde ein Trupp zuerst angreift. */
export type TargetOrder = 'naechster' | 'fuss' | 'reiter' | 'geraet' | 'schuetzen' | 'verwundet';
/** Bewegungsbefehl. */
export type MoveOrder = 'vorruecken' | 'halten' | 'warten' | 'hinterhalt' | 'abstand' | 'flanke' | 'stellung';

export interface Orders {
  target: TargetOrder;
  /** true: nur passende Ziele (solange es welche gibt); false: passende Ziele bevorzugt. */
  strict: boolean;
  move: MoveOrder;
  /** Wartezeit in Sekunden für „Warten, dann vorrücken“. */
  wait: 5 | 10 | 15;
  /** Flanke mit gezeichnetem Weg: Wegpunkte als [x, y, x, y, …] in Milli-Feldern, relativ zur Mitte der Startzelle (höchstens 8 Punkte). */
  path?: number[];
}
export const PATH_MAX_POINTS = 8;

export const TARGET_ORDERS: readonly TargetOrder[] = ['naechster', 'fuss', 'reiter', 'geraet', 'schuetzen', 'verwundet'];
export const MOVE_ORDERS: readonly MoveOrder[] = ['vorruecken', 'halten', 'warten', 'hinterhalt', 'abstand', 'flanke', 'stellung'];
export const DEFAULT_ORDERS: Orders = { target: 'naechster', strict: false, move: 'vorruecken', wait: 10 };

/** Höchstzahl an Trupps je Seite im Feld. */
export const MAX_SQUADS = 36;

export interface BattleSetup {
  seed: number;
  sides: [SquadPlacement[], SquadPlacement[]];
  /** GRID × GRID Geländearten; fehlt es, ist alles Ebene. */
  terrain?: TerrainId[];
  /** Bedingung der Schlacht (gilt für beide Seiten). */
  condition?: ConditionId;
}

export interface UnitMeta {
  unit: Loadout;
  side: Side;
  maxHp: number;
  squad: number;
}

// Ereignisstrom: je Ereignis EV_STRIDE Ganzzahlen: tick, attacker, type, a, b, arriveTick
// EV_MELEE / EV_CLEAVE: a, b = Zielpunkt
// EV_SHOT + Geschoss-Code: a = Zieleinheit, b = -1
// EV_LOB + Geschoss-Code: a, b = Zielpunkt (Flächenschaden, Durchschlag)
export const EV_MELEE = 0;
export const EV_CLEAVE = 1;
export const EV_SHOT = 10;
export const EV_LOB = 20;
/** Palisadenstück zerstört: a = Zelle. */
export const EV_WALL = 30;
export const EV_STRIDE = 6;
export const PROJ_CODES = ['none', 'arrow', 'bolt', 'spear', 'stone', 'boulder', 'ballbolt'] as const;

export interface SquadStats {
  side: Side;
  unit: Loadout;
  size: number;
  lost: number;
  dealt: number;
  taken: number;
  kills: number;
  /** Befehle des Trupps (nur Spieler), zur Anzeige. */
  orders?: Orders;
  group?: number;
  groupOrders?: GroupOrders;
  /** Index (in squads) des geschützten Trupps. */
  guards?: number;
  /** Kennung aus der Aufstellung. */
  id?: number;
  /** Leben je Figur am Ende in Promille (0 = gefallen), in Reihenfolge der angetretenen Figuren. */
  endHp?: number[];
  banner?: BannerId;
  /** Tick, in dem der Trupp erscheint (Verstärkung). */
  arrive?: number;
}

export interface BattleResult {
  winner: -1 | 0 | 1;
  timeout: boolean;
  ticks: number;
  units: UnitMeta[];
  frames: Int32Array; // (ticks + 1) * units.length * 3 : x, y, hp
  events: Int32Array;
  survivors: [number, number];
  squads: SquadStats[];
  /** Grund für das Ende, wenn ein Anführer entschied: 'fallen' = Anführer gefallen, 'fled' = Anführer geflohen. */
  leaderEnd?: { side: Side; how: 'fallen' | 'fled' };
  checksum: number;
}
