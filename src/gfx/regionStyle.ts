// Bildstil je Region: eine Nummer für Boden, Licht, Wetter und Kartenlandschaft.
// 0 Grenzmark, 1 Schwarzmoor, 2 Aschberge, 3 Dämmerung (nur Schlachtfeld, ohne Spielstand), 4 Frosthang, 5 Totenfelder,
// 6 Sengende Ebene, 7 Flussland, 8 Brennender Forst.
import type { RegionDef, RegionId } from '../core/regions';

export type RegionStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const REGION_STYLE: Record<RegionId, RegionStyle> = {
  grenzmark: 0,
  schwarzmoor: 1,
  aschberge: 2,
  frosthang: 4,
  totenfelder: 5,
  steppe: 6,
  flussland: 7,
  brandforst: 8,
};
export const styleOfRegion = (R: RegionDef): RegionStyle => REGION_STYLE[R.id];

/** Grundfarbe der Region in der Übersicht oben auf der Karte. */
export const STYLE_COLOR: Record<RegionStyle, number> = {
  0: 0x2c3a22,
  1: 0x1c2c2a,
  2: 0x3a2620,
  3: 0x342c1e,
  4: 0x3a4a5a,
  5: 0x34322a,
  6: 0x5a4a24,
  7: 0x24402c,
  8: 0x2a1610,
};

/** Wasser und Sumpf prägen die Landschaft (mehr Pfützen, Nebel). */
export const isWet = (s: number) => s === 1 || s === 7;
/** Glut und Asche (Risse im Boden, Ascheregen). */
export const isAsh = (s: number) => s === 2 || s === 8;
