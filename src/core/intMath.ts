// Ganzzahl-Rechnung der Simulation (gleiche Ergebnisse auf jedem Gerät).

/** Ganzzahlige Wurzel (abgerundet). */
export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let x = Math.floor(Math.sqrt(n)); // nur Startwert, wird exakt korrigiert
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}

/** Division ohne Nachkommastellen (zur Null hin abgeschnitten). */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Länge der Strecke (dx, dy). */
export function distance(dx: number, dy: number): number {
  return isqrt(dx * dx + dy * dy);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
