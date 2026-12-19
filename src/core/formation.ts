import { CELL, SCALE } from './types';

/** Startpositionen (Milli-Felder) der Mitglieder eines Trupps in Zelle (cx, cy). */
export function formation(n: number, cx: number, cy: number): [number, number][] {
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const cellSize = CELL * SCALE;
  const sx = Math.trunc(cellSize / cols);
  const sy = Math.trunc(cellSize / rows);
  const out: [number, number][] = [];
  for (let m = 0; m < n; m++) {
    const c = m % cols;
    const r = Math.trunc(m / cols);
    out.push([cx * cellSize + c * sx + Math.trunc(sx / 2), cy * cellSize + r * sy + Math.trunc(sy / 2)]);
  }
  return out;
}
