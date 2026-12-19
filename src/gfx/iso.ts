import { CELL, FIELD, SCALE } from '../core/types';
import { MOBILE } from './mobile';

export const W = 1280;
export const H = 720;
/**
 * Ansicht „schräg von vorn“: das Feld liegt als Rechteck vor dem Betrachter, leicht nach hinten geneigt.
 * Die Spielerseite (große y-Weltwerte) ist links, der Gegner rechts; die Welt-x-Achse läuft in die Tiefe
 * (x = 0 hinten oben, x = FIELD vorn unten).
 */
/** Bildpunkte je Feld waagrecht (Welt-y) und in der Tiefe (Welt-x). */
export const PX = 46;
export const PY = 24;
/** Halbachsen eines Kreises mit Radius 1 Feld auf dem Bildschirm. */
export const RX = PX;
export const RY = PY;
export const ORIGIN_X = (W - FIELD * PX) / 2;
/** Etwas Luft oben, damit Figuren in der hintersten Reihe nicht über den Bildrand ragen. */
export const ORIGIN_Y = 32;
/** Oberkante der Bedienleiste unten (Feldlager und Schlacht); auf dem Handy etwas höher. */
export const PANEL_TOP = H - (MOBILE ? 80 : 68);
/** Unterkante des Spielfelds (ohne Felswand). */
export const FIELD_BOTTOM = ORIGIN_Y + FIELD * PY;

/** Weltkoordinaten in Feldern -> Bildschirm. */
export function toScreen(wx: number, wy: number): { x: number; y: number } {
  return { x: ORIGIN_X + (FIELD - wy) * PX, y: ORIGIN_Y + wx * PY };
}

/** Weltkoordinaten in Milli-Feldern -> Bildschirm. */
export function milliToScreen(x: number, y: number) {
  return toScreen(x / SCALE, y / SCALE);
}

/** Bildschirm -> Weltkoordinaten in Feldern. */
export function toWorld(sx: number, sy: number): { x: number; y: number } {
  return { x: (sy - ORIGIN_Y) / PY, y: FIELD - (sx - ORIGIN_X) / PX };
}

export function screenToCell(sx: number, sy: number): { cx: number; cy: number } | null {
  const w = toWorld(sx, sy);
  if (w.x < 0 || w.y < 0 || w.x >= FIELD || w.y >= FIELD) return null;
  return { cx: Math.floor(w.x / CELL), cy: Math.floor(w.y / CELL) };
}

/** Eckpunkte (Bildschirm) einer Rasterzelle. */
export function cellCorners(cx: number, cy: number) {
  const x0 = cx * CELL;
  const y0 = cy * CELL;
  return [toScreen(x0, y0), toScreen(x0 + CELL, y0), toScreen(x0 + CELL, y0 + CELL), toScreen(x0, y0 + CELL)];
}

export function cellCenter(cx: number, cy: number) {
  return toScreen(cx * CELL + CELL / 2, cy * CELL + CELL / 2);
}
