import Phaser from 'phaser';
import { formation } from '../core/formation';
import { BASES, type Faction, type Loadout } from '../core/units';
import { CELL, type Side } from '../core/types';
import { milliToScreen, PX } from './iso';
import { ensureUnitTexture, UNIT_ORIGIN_Y, UNIT_SCALE } from './unitArt';

/**
 * Licht der Region auf den Figuren (Farbton, multipliziert): Grenzmark warmes Abendlicht, Schwarzmoor kühles Zwielicht,
 * Aschberge rote Glut, Wellen-Modus neutral. Gesetzt von `drawField`, genutzt von `unitImage` und nach Trefferblitzen.
 */
// Frosthang kühl, Totenfelder fahl, Ebene warm-hell, Flussland weich, Brennender Forst Feuerschein.
const LIGHT = [0xfff0dc, 0xdce4f4, 0xfff0e8, 0xffffff, 0xe4ecff, 0xe2e6d4, 0xfff4dc, 0xf4f8ec, 0xffece0];
const sceneLight = new WeakMap<Phaser.Scene, number>();
export function setUnitLight(scene: Phaser.Scene, style: number) {
  sceneLight.set(scene, LIGHT[style] ?? 0xffffff);
}
export const unitLight = (scene: Phaser.Scene) => sceneLight.get(scene) ?? 0xffffff;

export function unitImage(scene: Phaser.Scene, faction: Faction, l: Loadout, x: number, y: number, side: Side, scaleMul = 1, variant = 0) {
  const key = ensureUnitTexture(scene, faction, l, variant);
  return scene.add
    .image(x, y, key)
    .setOrigin(0.5, UNIT_ORIGIN_Y[l.base])
    .setScale(UNIT_SCALE[l.base] * scaleMul)
    .setFlipX(side === 1)
    .setTint(unitLight(scene))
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

/**
 * Nur Darstellung: Die Glieder eines Trupps stehen versetzt (wie eine echte Schlachtreihe), damit die Krieger in der
 * Schrägansicht nicht als senkrechte Säulen hintereinander verschwinden. Verschiebt Glied m eines Trupps mit n Figuren
 * waagrecht um einige Bildpunkte; die Simulation kennt diesen Versatz nicht.
 */
export function rankShift(n: number, m: number): number {
  if (n < 4) return 0;
  const cols = Math.ceil(Math.sqrt(n));
  const q = (PX * CELL) / cols / 4;
  return (m % cols) % 2 ? q : -q;
}

/** Zeigt einen Trupp in seiner Startformation. */
export function squadImages(scene: Phaser.Scene, faction: Faction, l: Loadout, cx: number, cy: number, side: Side, count?: number) {
  const n = Math.min(BASES[l.base].squadSize, count ?? BASES[l.base].squadSize);
  const out: Phaser.GameObjects.Image[] = [];
  formation(n, cx, cy).forEach(([x, y], i) => {
    const p = milliToScreen(x, y);
    const sx = p.x + rankShift(n, i);
    out.push(teamRing(scene, l, sx, p.y, side));
    out.push(unitImage(scene, faction, l, sx, p.y, side, 1, i));
  });
  return out;
}
