import type { BannerId, ConditionId } from '../content/effects';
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

/** Besondere Fähigkeiten eines Trupps (Relikte). Alle Angaben ganze Zahlen; fehlt eine, gibt es sie nicht. */
export interface Perks {
  /** So viel Prozent des Nahkampfschadens heilt die Figur bei sich selbst. */
  lifesteal?: number;
  /** Der erste gefallene Trupp der Seite steht einmal mit so viel Prozent Leben wieder auf (nie der Anführer). */
  revive?: number;
  /** Zusätzliche Rüstung, sobald mindestens die Hälfte des Trupps gefallen ist. */
  lastStand?: number;
  /** Mehr Schaden in Prozent je eigenem Trupp in der Nähe (höchstens drei zählen). */
  pack?: number;
  /** Mehr Schaden in Prozent beim ersten Angriff jeder Figur. */
  firstStrike?: number;
  /** So viel Prozent des erlittenen Nahkampfschadens erleidet auch der Angreifer. */
  thorns?: number;
  /** Getroffene Feinde bewegen sich 3 Sekunden lang so viel Prozent langsamer. */
  slow?: number;
  /** Mehr Tempo in Prozent in den ersten 10 Sekunden. */
  openSpeed?: number;
  /** Weniger Fernkampfschaden in Prozent in den ersten 10 Sekunden. */
  openArrow?: number;
  /** Schnellere Angriffe in Prozent ab Sekunde 20. */
  lateHaste?: number;
}

export interface SquadPlacement {
  unit: Loadout;
  cx: number;
  cy: number;
  /** Veteranenbonus in Prozent auf Lebenspunkte und Schaden (nur Gegner, wenn er mehr Gold hat, als er ausgeben kann). */
  vet?: number;
  /** Befehle. Fehlt das Feld, gilt „Vorrücken“. */
  orders?: Orders;
  /** Kennung des Trupps innerhalb seiner Seite. */
  id?: number;
  /** Kampagne: Leben je lebender Figur in Promille (fehlt: volle Stärke). Nur so viele Figuren treten an. */
  hp?: number[];
  /** Zusätzliche Rüstung (Anführer-Bonus). */
  armorAdd?: number;
  /** Zusätzlicher Schaden in Prozent (nur Schaden, nicht Leben). */
  dmgPct?: number;
  /** Anführer: 'hold' = fällt der Trupp ganz, verliert seine Seite; 'flee' = sinkt sein Leben auf die Hälfte, flieht er und seine Seite verliert. */
  leader?: 'hold' | 'flee';
  /** Weitere Boni (Anführer/Rivale): Leben, Tempo, Flächenradius und Nachladen in Prozent, Reichweite in Milli-Feldern. */
  hpPct?: number;
  speedPct?: number;
  splashPct?: number;
  /** Nachladezeit in Prozent kürzer. */
  cdPct?: number;
  rangeAdd?: number;
  /** Getragenes Banner (Wirkung im Umkreis, verloren, wenn der Trupp fällt). */
  banner?: BannerId;
  /** Heldentrupp: eigene Trupps im Banner-Umkreis machen so viel Prozent mehr Schaden, solange er lebt. */
  auraDmgPct?: number;
  /** Heldentrupp: zusätzliche Rüstung für eigene Trupps im Banner-Umkreis. */
  auraArmor?: number;
  /** So viel Prozent weniger Fernkampfschaden. */
  arrowPct?: number;
  /** Fähigkeiten durch Relikte. */
  perks?: Perks;
  /** Verstärkung: erscheint erst in diesem Tick. */
  arrive?: number;
}

/** Bewegungsbefehl. Ziel ist immer der nächste Feind. */
export type MoveOrder = 'vorruecken' | 'halten' | 'abstand' | 'flanke';

/** Wann ein Trupp losgeht: 0 = sofort, 5/10/15 = nach so vielen Sekunden, 'nah' = wenn ein Feind nah ist (`NEAR_START`). */
export type OrderStart = 0 | 5 | 10 | 15 | 'nah';

export interface Orders {
  move: MoveOrder;
  /** Startzeit; bei „Halten“ ohne Wirkung, weil der Trupp nie losgeht. */
  start: OrderStart;
  /** Flanke mit gezeichnetem Weg: Wegpunkte als [x, y, x, y, …] in Milli-Feldern, relativ zur Mitte der Startzelle (höchstens 8 Punkte). */
  path?: number[];
  /** Am Ende des gezeichneten Wegs stehen bleiben und halten (sonst danach angreifen). */
  pathHold?: boolean;
}
export const PATH_MAX_POINTS = 8;

export const MOVE_ORDERS: readonly MoveOrder[] = ['vorruecken', 'halten', 'abstand', 'flanke'];
export const ORDER_STARTS: readonly OrderStart[] = [0, 5, 10, 15, 'nah'];
export const DEFAULT_ORDERS: Orders = { move: 'vorruecken', start: 0 };
/** Startzeit „Feind nah“: Ein Feind ist höchstens so weit von der Truppmitte entfernt (Milli-Felder, 3 Rasterzellen). */
export const NEAR_START = 6000;

/** Wirksame Startzeit: Wer hält, geht nie los und wartet deshalb auf nichts. */
export const startOf = (o: Orders): OrderStart => (o.move === 'halten' ? 0 : o.start);

/** Höchstzahl an Trupps je Seite im Feld. */
export const MAX_SQUADS = 12;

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
