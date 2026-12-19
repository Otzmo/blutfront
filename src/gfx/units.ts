import Phaser from 'phaser';
import { formation } from '../core/formation';
import { BASES, type Faction, type Loadout } from '../core/units';
import type { Side } from '../core/types';
import { milliToScreen } from './iso';
import { ensureUnitTexture, UNIT_ORIGIN_Y, UNIT_SCALE } from './unitArt';

export function unitImage(scene: Phaser.Scene, faction: Faction, l: Loadout, x: number, y: number, side: Side, scaleMul = 1, variant = 0) {
  const key = ensureUnitTexture(scene, faction, l, variant);
  return scene.add
    .image(x, y, key)
    .setOrigin(0.5, UNIT_ORIGIN_Y[l.base])
    .setScale(UNIT_SCALE[l.base] * scaleMul)
    .setFlipX(side === 1)
    .setDepth(y);
}

/** Ring in Heerfarbe unter einer Figur (über Leichen, unter lebenden Figuren). */
export const RING_SCALE: Record<Loadout['base'], number> = { fuss: 0.75, reiter: 1.15, geraet: 1.5 };
export function teamRing(scene: Phaser.Scene, l: Loadout, x: number, y: number, side: Side) {
  return scene.add
    .image(x, y, `teamring${side}`)
    .setScale(RING_SCALE[l.base])
    .setDepth(RING_DEPTH + y);
}
export const RING_DEPTH = -9000;

/** Zeigt einen Trupp in seiner Startformation. */
export function squadImages(scene: Phaser.Scene, faction: Faction, l: Loadout, cx: number, cy: number, side: Side, count?: number) {
  const n = Math.min(BASES[l.base].squadSize, count ?? BASES[l.base].squadSize);
  const out: Phaser.GameObjects.Image[] = [];
  formation(n, cx, cy).forEach(([x, y], i) => {
    const p = milliToScreen(x, y);
    out.push(teamRing(scene, l, p.x, p.y, side));
    out.push(unitImage(scene, faction, l, p.x, p.y, side, 1, i));
  });
  return out;
}
