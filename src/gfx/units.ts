import Phaser from 'phaser';
import { formation } from '../sim/formation';
import { UNITS, type UnitKind } from '../sim/units';
import type { Side } from '../sim/types';
import { milliToScreen } from './iso';
import { UNIT_ORIGIN_Y, UNIT_SCALE } from './textures';

export function unitImage(scene: Phaser.Scene, kind: UnitKind, x: number, y: number, side: Side, scaleMul = 1) {
  return scene.add.image(x, y, kind)
    .setOrigin(0.5, UNIT_ORIGIN_Y[kind])
    .setScale(UNIT_SCALE[kind] * scaleMul)
    .setFlipX(side === 1)
    .setDepth(y);
}

/** Zeigt einen Trupp in seiner Startformation. */
export function squadImages(scene: Phaser.Scene, kind: UnitKind, cx: number, cy: number, extra: number, side: Side) {
  const n = UNITS[kind].squadSize + extra;
  return formation(n, cx, cy).map(([x, y]) => {
    const p = milliToScreen(x, y);
    return unitImage(scene, kind, p.x, p.y, side);
  });
}
