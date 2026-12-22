import Phaser from 'phaser';
import { setUnitLight } from './units';
import { CELL, ENEMY_ROWS, FIELD, PLAYER_ROWS } from '../core/types';
import type { TerrainId } from '../core/terrain';
import { drawTerrain } from './terrainView';
import { H, ORIGIN_X, ORIGIN_Y, W, toScreen } from './iso';
import { ensureTrees, paintCliff, paintGround, treeKeys, type GroundStyle } from './groundArt';
import { addAmbience } from './atmosphere';

// Niemandsland in Feldern (y-Achse)
const NML_Y0 = (Math.max(...ENEMY_ROWS) + 1) * CELL;
const NML_Y1 = Math.min(...PLAYER_ROWS) * CELL;

export const DEPTH_BG = -40000;
export const DEPTH_GROUND = -30000;
export const DEPTH_DECAL = -20000;
export const DEPTH_CORPSE = -10000;
export const DEPTH_FX = 20000;
export const DEPTH_UI = 50000;

function hash(x: number, y: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  return h;
}

export function drawField(scene: Phaser.Scene, opts: { ambient?: boolean; dim?: number; terrain?: TerrainId[]; style?: GroundStyle } = {}) {
  const style = opts.style ?? 3;
  setUnitLight(scene, style);
  ensureTrees(scene);
  scene.add.image(0, 0, 'bg').setOrigin(0).setDepth(DEPTH_BG).setScrollFactor(0);
  scene.add
    .image(0, 0, 'surround')
    .setOrigin(0)
    .setDepth(DEPTH_BG + 1);
  drawSides(scene, style);
  drawCliffs(scene, style);

  // direkt als Bild (nicht über eine Zwischenfläche), damit der Boden auch vergrößert seine volle Auflösung zeigt
  scene.add
    .image(ORIGIN_X, ORIGIN_Y, paintGround(scene, style, opts.terrain))
    .setOrigin(0)
    .setDepth(DEPTH_GROUND);
  drawTerrain(scene, opts.terrain, style);

  const g = scene.add.graphics().setDepth(DEPTH_GROUND + 1);
  const c = [toScreen(0, 0), toScreen(FIELD, 0), toScreen(FIELD, FIELD), toScreen(0, FIELD)];
  g.lineStyle(3, 0x050404, 0.9);
  g.strokePoints(c, true);
  // Trennlinie zum Niemandsland
  g.lineStyle(1, 0x8a2a1a, 0.25);
  for (const wy of [NML_Y0, NML_Y1]) {
    const a = toScreen(0, wy);
    const b = toScreen(FIELD, wy);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }

  if (opts.ambient !== false) addAmbience(scene, style);
  if (opts.dim)
    scene.add
      .rectangle(0, 0, W, H, 0x000000, opts.dim)
      .setOrigin(0)
      .setDepth(DEPTH_FX + 50);
}

/** Vorderwand unter der Karte: Erdschichten, Steine, Wurzeln und Graskante. */
function drawCliffs(scene: Phaser.Scene, style: GroundStyle) {
  const L = toScreen(FIELD, FIELD); // vorn links
  const TL = toScreen(0, FIELD);
  const TR = toScreen(0, 0);
  const g = scene.add.graphics().setDepth(DEPTH_GROUND - 2);
  g.fillStyle(0x000000, 0.4).fillRoundedRect(TL.x - 12, TL.y - 8, TR.x - TL.x + 24, L.y - TL.y + 34 + 22, 12);
  scene.add
    .image(L.x, L.y, paintCliff(scene, style))
    .setOrigin(0)
    .setDepth(DEPTH_GROUND - 1);
}

/** Dunkle Bäume und Felsen links und rechts neben dem Feld, im Dunst. */
function drawSides(scene: Phaser.Scene, style: GroundStyle) {
  const keys = treeKeys(style);
  const L = toScreen(0, FIELD).x;
  const R = toScreen(0, 0).x;
  for (let i = 0; i < 26; i++) {
    const h = hash(i, 4242);
    const left = i % 2 === 0;
    const x = left ? L - 12 - (h % 70) : R + 12 + (h % 70);
    const y = 40 + ((h >>> 8) % 600);
    const k = 0.9 + ((h >>> 16) % 60) / 100;
    scene.add
      .image(x, y, keys[(h >>> 4) % keys.length])
      .setOrigin(0.5, 0.95)
      .setScale(k)
      .setTint(0x3a3430)
      .setAlpha(0.85)
      .setDepth(DEPTH_BG + 2 + y / 1000);
  }
}
