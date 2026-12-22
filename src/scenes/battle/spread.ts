// Nur Darstellung: Figuren rücken im Gedränge auseinander, damit man die einzelnen Krieger sieht.
// Die Schlacht selbst (Reichweiten, Treffer, Wege) kennt diesen Versatz nicht.

/** Mindestabstand auf dem Bildschirm (Halbachsen in Bildpunkten) je Größe der Figur. */
const RX = 15;
const RY = 9;
/** So weit darf eine Figur höchstens von ihrem wirklichen Platz abweichen. */
export const SPREAD_MAX_X = 13;
export const SPREAD_MAX_Y = 7;

export interface SpreadState {
  /** Grundposition (ohne Versatz) und aktueller Versatz je Figur. */
  x: Float32Array;
  y: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  /** 1 = Fußkrieger, größer für Reiter und Kriegsgerät. */
  size: Float32Array;
  /** Reihenfolge der Figuren nach x, bleibt von Bild zu Bild fast sortiert. */
  order: Uint16Array;
}

export function createSpread(n: number): SpreadState {
  return {
    x: new Float32Array(n),
    y: new Float32Array(n),
    ox: new Float32Array(n),
    oy: new Float32Array(n),
    size: new Float32Array(n).fill(1),
    order: Uint16Array.from({ length: n }, (_, i) => i),
  };
}

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

/** Ein Schritt: überlappende Figuren schieben sich auseinander, der Rest zieht zum wirklichen Platz zurück. `k` = Bildzeit / 16 ms. */
export function stepSpread(s: SpreadState, active: (i: number) => boolean, k: number): void {
  const { x, y, ox, oy, size, order } = s;
  const n = order.length;
  // fast sortiert: Einfügesortieren ist hier am schnellsten
  for (let a = 1; a < n; a++) {
    const v = order[a];
    let b = a - 1;
    while (b >= 0 && x[order[b]] > x[v]) {
      order[b + 1] = order[b];
      b--;
    }
    order[b + 1] = v;
  }
  const reach = RX * 2.2 + SPREAD_MAX_X * 2;
  const rate = Math.min(0.5, 0.16 * k);
  const pull = 1 - Math.min(0.5, 0.05 * k);
  for (let i = 0; i < n; i++) {
    ox[i] *= pull;
    oy[i] *= pull;
  }
  for (let a = 0; a < n; a++) {
    const i = order[a];
    if (!active(i)) continue;
    for (let b = a + 1; b < n; b++) {
      const j = order[b];
      if (x[j] - x[i] > reach) break;
      if (!active(j)) continue;
      const m = (size[i] + size[j]) / 2;
      let dx = (x[j] + ox[j] - x[i] - ox[i]) / (RX * m);
      let dy = (y[j] + oy[j] - y[i] - oy[i]) / (RY * m);
      let d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      if (d < 0.01) {
        // genau aufeinander: feste Richtung je Paar
        const w = (i * 7 + j * 13) % 6;
        dx = Math.cos(w);
        dy = Math.sin(w);
        d = 1;
      }
      const f = ((1 - Math.min(1, d)) * rate) / d + (d === 1 ? rate * 0.5 : 0);
      ox[i] = clamp(ox[i] - dx * f * RX * m, SPREAD_MAX_X);
      ox[j] = clamp(ox[j] + dx * f * RX * m, SPREAD_MAX_X);
      oy[i] = clamp(oy[i] - dy * f * RY * m, SPREAD_MAX_Y);
      oy[j] = clamp(oy[j] + dy * f * RY * m, SPREAD_MAX_Y);
    }
  }
}
