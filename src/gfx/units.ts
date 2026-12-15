import Phaser from 'phaser';
import { formation } from '../sim/formation';
import { BASES, type Faction, type Loadout } from '../sim/units';
import type { Side } from '../sim/types';
import { milliToScreen } from './iso';
import { ensureUnitTexture, UNIT_ORIGIN_Y, UNIT_SCALE } from './unitArt';

export function unitImage(scene: Phaser.Scene, faction: Faction, l: Loadout, x: number, y: number, side: Side, scaleMul = 1) {
  const key = ensureUnitTexture(scene, faction, l);
  return scene.add.image(x, y, key)
    .setOrigin(0.5, UNIT_ORIGIN_Y[l.base])
    .setScale(UNIT_SCALE[l.base] * scaleMul)
    .setFlipX(side === 1)
    .setDepth(y);
}

/** Zeigt einen Trupp in seiner Startformation. */
export function squadImages(scene: Phaser.Scene, faction: Faction, l: Loadout, cx: number, cy: number, side: Side) {
  const n = BASES[l.base].squadSize;
  return formation(n, cx, cy).map(([x, y]) => {
    const p = milliToScreen(x, y);
    return unitImage(scene, faction, l, p.x, p.y, side);
  });
}
