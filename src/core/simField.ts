// Schlachtfeld der Simulation: Gelände unter den Figuren, Sperren (Fluss, Schlucht, Palisade) und Wege durch ihre Lücken.
import { clamp, idiv } from './intMath';
import { isBlocked, isWall, PALISADE_HP, T_FIRE, T_PLAIN, type TerrainId } from './terrain';
import { CELL, FIELD, GRID, SCALE } from './types';

/** Kantenlänge des Felds und einer Rasterzelle in Milli-Feldern. */
export const FIELD_MAX = FIELD * SCALE;
export const CELL_MILLI = CELL * SCALE;
const HALF_CELL = CELL_MILLI >> 1;

export interface BattleField {
  /** Geländeart je Zelle (eigene Kopie, zerstörte Palisaden werden zu Ebene); fehlt sie, ist alles Ebene. */
  terrain: TerrainId[] | undefined;
  /** Zeilen, in denen mindestens eine Zelle gesperrt ist bzw. eine Palisade steht. */
  barrierRows: number[];
  wallRows: number[];
  /** Haltbarkeit der Palisade je Zelle. */
  wallHp: number[];
  hasFire: boolean;
}

export function createField(source: TerrainId[] | undefined): BattleField {
  const terrain = source ? [...source] : undefined;
  const rowsWith = (test: (t: TerrainId) => boolean) => {
    const rows: number[] = [];
    if (terrain) for (let row = 0; row < GRID; row++) if (terrain.slice(row * GRID, (row + 1) * GRID).some(test)) rows.push(row);
    return rows;
  };
  return {
    terrain,
    barrierRows: rowsWith(isBlocked),
    wallRows: rowsWith(isWall),
    wallHp: new Array<number>(GRID * GRID).fill(PALISADE_HP),
    hasFire: !!terrain && terrain.includes(T_FIRE),
  };
}

const gridIndex = (v: number) => clamp(idiv(v, CELL_MILLI), 0, GRID - 1);
const cellAt = (x: number, y: number) => gridIndex(y) * GRID + gridIndex(x);

export function terrainAt(field: BattleField, x: number, y: number): TerrainId {
  return field.terrain ? field.terrain[cellAt(x, y)] : T_PLAIN;
}

export function isBlockedAt(field: BattleField, x: number, y: number): boolean {
  return field.terrain !== undefined && isBlocked(field.terrain[cellAt(x, y)]);
}

/** Mittelpunkt einer Zelle in Milli-Feldern. */
export function cellCenter(cell: number): [number, number] {
  return [(cell % GRID) * CELL_MILLI + HALF_CELL, idiv(cell, GRID) * CELL_MILLI + HALF_CELL];
}

interface Point {
  x: number;
  y: number;
}

/** Steht das Ziel für den Schützen hinter einer heilen Palisade? Gibt deren Zelle zurück, sonst -1. */
export function coveringWall(field: BattleField, shooter: Point, target: Point): number {
  for (const row of field.wallRows) {
    if (gridIndex(target.y) < row && gridIndex(shooter.y) > row) {
      const cell = row * GRID + gridIndex(target.x);
      if (isWall(field.terrain![cell])) return cell;
    }
  }
  return -1;
}

/** Trifft eine Palisade; gibt an, ob sie dabei zerbricht (die Zelle wird dann zu Ebene). */
export function damageWall(field: BattleField, cell: number, damage: number): boolean {
  if (!field.terrain || !isWall(field.terrain[cell])) return false;
  field.wallHp[cell] -= damage;
  if (field.wallHp[cell] > 0) return false;
  field.terrain[cell] = T_PLAIN;
  return true;
}

/** Mitte der Lücke einer Sperre mit dem kürzesten Weg vom Trupp zum Ziel; -1, wenn es keine gibt. */
function bestGap(field: BattleField, row: number, fromX: number, toX: number): number {
  let gap = -1;
  let shortest = Infinity;
  for (let col = 0; col < GRID; col++) {
    if (isBlocked(field.terrain![row * GRID + col])) continue;
    const center = col * CELL_MILLI + HALF_CELL;
    const detour = Math.abs(center - fromX) + Math.abs(center - toX);
    if (detour < shortest) {
      shortest = detour;
      gap = center;
    }
  }
  return gap;
}

/** Seite einer Zeile, auf der `y` liegt: -1 davor, 1 dahinter, 0 mittendrin. */
const sideOfRow = (y: number, top: number, bottom: number) => (y < top ? -1 : y >= bottom ? 1 : 0);

/**
 * Wegpunkt durch die nächste Lücke, wenn der gerade Weg eine Sperre kreuzt; sonst null.
 * `need`: so weit muss die Figur noch gehen, `dist`: Abstand zum Ziel.
 */
export function routeAround(field: BattleField, from: Point, to: Point, need: number, dist: number): [number, number] | null {
  const { x, y } = from;
  let waypoint: [number, number] | null = null;
  let nearest = Infinity;
  for (const row of field.barrierRows) {
    const top = row * CELL_MILLI;
    const bottom = top + CELL_MILLI;
    const before = sideOfRow(y, top, bottom);
    const after = sideOfRow(to.y, top, bottom) || -before;
    if (before === after || after === 0) continue;
    const rowDist = before === 0 ? 0 : Math.abs((before < 0 ? top : bottom) - y);
    if (rowDist >= nearest) continue;
    if (before !== 0) {
      // Kommt der Trupp gar nicht bis an die Sperre (Schützen), braucht er keinen Umweg.
      const distToEdge = idiv(dist * rowDist, Math.max(1, Math.abs(to.y - y)));
      if (need < distToEdge) continue;
      // Kreuzt der gerade Weg die Reihe in einer Lücke, geht er direkt.
      const mid = top + HALF_CELL;
      const crossX = x + idiv((to.x - x) * (mid - y), to.y - y || 1);
      if (!isBlockedAt(field, crossX - 350, mid) && !isBlockedAt(field, crossX + 350, mid) && !isBlockedAt(field, crossX, mid)) continue;
    }
    const gap = bestGap(field, row, x, to.x);
    if (gap < 0) continue;
    const beyond = after < 0 ? top - 700 : bottom + 700;
    const approach = before < 0 ? top - 700 : bottom + 700;
    // Erst vor die Lücke, dann hindurch.
    waypoint = before === 0 || Math.abs(x - gap) <= 450 ? [gap, beyond] : [gap, approach];
    nearest = rowDist;
  }
  return waypoint;
}
