import { CELL, FIELD, SCALE } from '../sim/types';

export const W = 1280;
export const H = 720;
export const TILE_W = 40;
export const TILE_H = 20;
export const ORIGIN_X = 700;
export const ORIGIN_Y = 140;

/** Weltkoordinaten in Feldern -> Bildschirm. */
export function toScreen(wx: number, wy: number): { x: number; y: number } {
  return {
    x: ORIGIN_X + (wx - wy) * (TILE_W / 2),
    y: ORIGIN_Y + (wx + wy) * (TILE_H / 2),
  };
}

/** Weltkoordinaten in Milli-Feldern -> Bildschirm. */
export function milliToScreen(x: number, y: number) {
  return toScreen(x / SCALE, y / SCALE);
}

/** Bildschirm -> Weltkoordinaten in Feldern. */
export function toWorld(sx: number, sy: number): { x: number; y: number } {
  const a = (sx - ORIGIN_X) / (TILE_W / 2);
  const b = (sy - ORIGIN_Y) / (TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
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
