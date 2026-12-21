// Schlacht: gemeinsame Hilfsfunktionen und Konstanten.
import Phaser from 'phaser';
import { PROJ_CODES } from '../../core/types';
import { type Faction, type Loadout } from '../../core/units';
import { unitName } from '../../gfx/names';

export type ProjName = (typeof PROJ_CODES)[number];
/** Grundtempo der Wiedergabe: 1× zeigt die Schlacht doppelt so schnell wie in Echtzeit. */
export const PLAY_SPEED = 2;
/** Dauer einer Nahkampfbewegung (Ausholen und Stoß) in ms. */
export const LUNGE_MS = 230;
/** Dauer der Schussbewegung (Spannen, Abschuss, Nachladen) in der Darstellung. */
export const SHOT_MS = 260;
export const PROJ_KEY: Record<ProjName, string> = {
  none: 'p_stone',
  arrow: 'p_arrow',
  bolt: 'p_bolt',
  spear: 'p_spear',
  stone: 'p_stone',
  boulder: 'p_boulder',
  ballbolt: 'p_ballbolt',
};
export const PROJ_ARC: Record<ProjName, number> = { none: 0, arrow: 34, bolt: 8, spear: 24, stone: 16, boulder: 130, ballbolt: 10 };

export interface Proj {
  img: Phaser.GameObjects.Image;
  kind: ProjName;
  start: number;
  arrive: number;
  sx: number;
  sy: number;
  target: number; // Einheit oder -1
  tx: number;
  ty: number;
  arc: number;
  shadow: Phaser.GameObjects.Image | null;
}

export function shortName(l: Loadout, f: Faction): string {
  const n = unitName(l, f);
  return n.length > 34 ? `${n.slice(0, 33)}…` : n;
}
