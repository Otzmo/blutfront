// Fokus-Navigation: welches Element liegt in einer Richtung am nächsten? Reine Geometrie.

export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * Index des nächsten Elements in Richtung `dir` von `from` aus, oder -1.
 * Bevorzugt Elemente, die sich in der Querrichtung überlappen (gleiche Zeile bzw. Spalte),
 * sonst zählt die Querabweichung doppelt.
 */
export function pickNext(from: Rect, items: Rect[], dir: Dir): number {
  const a = center(from);
  let best = -1;
  let bestScore = Infinity;
  items.forEach((r, i) => {
    const b = center(r);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const main = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    if (main <= 1) return;
    const horizontal = dir === 'left' || dir === 'right';
    const overlap = horizontal ? r.y < from.y + from.h && r.y + r.h > from.y : r.x < from.x + from.w && r.x + r.w > from.x;
    const cross = horizontal ? Math.abs(dy) : Math.abs(dx);
    const score = overlap ? main : main + cross * 2 + 10000;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Startelement ohne Fokus: das oberste, bei Gleichstand das linke. */
export function pickFirst(items: Rect[]): number {
  let best = -1;
  items.forEach((r, i) => {
    if (best < 0) best = i;
    else {
      const b = items[best];
      if (r.y < b.y - 4 || (Math.abs(r.y - b.y) <= 4 && r.x < b.x)) best = i;
    }
  });
  return best;
}
