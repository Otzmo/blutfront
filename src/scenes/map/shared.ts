// Weltkarte: gemeinsame Typen, Maße und Hilfsfunktionen.
import Phaser from 'phaser';
import { W } from '../../gfx/iso';
import { BOSS_STAGE, type RegionDef } from '../../core/campaign';
import { type RunState } from '../../core/run';
import { t } from '../../i18n';

/** Landschaftsstil: 0 Grenzmark (Wald), 1 Schwarzmoor (Sumpf), 2 Aschberge (Berge). */
export const styleOf = (R: RegionDef) => (R.id === 'grenzmark' ? 0 : R.id === 'schwarzmoor' ? 1 : 2);
export const STYLE_COLOR = [0x2c3a22, 0x1c2c2a, 0x3a2620];
export const MAP_TOP = 64;
/** Flaggenfarbe des eigenen Helden. */
export const HERO_FLAG = 0xc8a040;
export const MAP_BOTTOM = 600;
export const MX = 30;
export const MW = W - 60;
export const MH = MAP_BOTTOM - MAP_TOP;
export const ROMAN = ['I', 'II', 'III'];
/** Heerfigur steht neben dem Ort, nicht darauf. */
export const TOK = { x: -30, y: 18 };

export type Pt = { x: number; y: number };
export type Curve = (t: number) => Pt;
export interface Link {
  pts: Pt[];
  walked: boolean;
  opt: boolean;
}

/** Erzähltext zum Kapitelbeginn. */
export function story(run: RunState, r: number): string {
  const c = run.campaign!;
  const L = c.leader.name;
  const R = c.rival.name;
  return t(`map.story.${run.faction}.${r}`, { leader: L, rival: R });
}

/** Gestrichelte Linie entlang einer Punktfolge. */
export function dashed(g: Phaser.GameObjects.Graphics, pts: Pt[], on: number, gap: number, phase: number) {
  const per = on + gap;
  let acc = ((phase % per) + per) % per;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1],
      b = pts[k];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    let s = 0;
    while (s < L - 0.01) {
      const inOn = acc < on;
      const step = Math.min(inOn ? on - acc : per - acc, L - s);
      if (inOn)
        g.lineBetween(
          a.x + ((b.x - a.x) * s) / L,
          a.y + ((b.y - a.y) * s) / L,
          a.x + ((b.x - a.x) * (s + step)) / L,
          a.y + ((b.y - a.y) * (s + step)) / L,
        );
      s += step;
      acc = (acc + step) % per;
    }
  }
}

export const STAGES_LAST = BOSS_STAGE - 1;

export function skulls(str: number): number {
  return str >= 130 ? 3 : str > 100 ? 2 : 1;
}

/** Grober Hinweis auf das Gegnerheer. */
export function armyHint(units: { base: string; ranged?: string }[]): string {
  let foot = 0,
    shoot = 0,
    ride = 0,
    mach = 0;
  for (const u of units) {
    if (u.base === 'reiter') ride++;
    else if (u.base === 'geraet') mach++;
    else if (u.ranged) shoot++;
    else foot++;
  }
  const n = Math.max(1, units.length);
  const parts: string[] = [];
  if (foot * 2 >= n) parts.push(t('map.scout.foot'));
  if (shoot * 3 >= n) parts.push(t('map.scout.shoot'));
  if (ride * 4 >= n) parts.push(t('map.scout.ride'));
  if (mach) parts.push(t('map.scout.mach'));
  return t('map.scout.report', { list: parts.length ? parts.join(', ') : t('map.scout.mixed') });
}
