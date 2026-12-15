import Phaser from 'phaser';
import { CELL, ENEMY_ROWS, FIELD, PLAYER_ROWS } from '../sim/types';
import type { TerrainId } from '../sim/terrain';
import { drawTerrain } from './terrainView';
import { H, W, toScreen } from './iso';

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

export function drawField(scene: Phaser.Scene, opts: { ambient?: boolean; dim?: number; terrain?: TerrainId[] } = {}) {
  scene.add.image(0, 0, 'bg').setOrigin(0).setDepth(DEPTH_BG).setScrollFactor(0);
  scene.add.image(0, 0, 'surround').setOrigin(0).setDepth(DEPTH_BG + 1);
  drawCliffs(scene);

  const rt = scene.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(DEPTH_GROUND);
  for (let y = 0; y < FIELD; y++) {
    for (let x = 0; x < FIELD; x++) {
      const h = hash(x, y);
      const noMansLand = y >= NML_Y0 && y < NML_Y1;
      const variant = noMansLand ? (h % 2 === 0 ? 2 : 4) : h % 5;
      const p = toScreen(x, y);
      // Ränder leicht abdunkeln
      const edge = Math.min(x, y, FIELD - 1 - x, FIELD - 1 - y);
      const shade = edge === 0 ? 0x8a8a8a : edge === 1 ? 0xb0b0b0 : 0xffffff;
      rt.draw(`tile${variant}`, p.x - 21, p.y, 1, shade);
    }
  }
  drawTerrain(scene, opts.terrain, rt);

  const g = scene.add.graphics().setDepth(DEPTH_GROUND + 1);
  const c = [toScreen(0, 0), toScreen(FIELD, 0), toScreen(FIELD, FIELD), toScreen(0, FIELD)];
  g.lineStyle(3, 0x050404, 0.9);
  g.strokePoints(c, true);
  // Trennlinie zum Niemandsland
  g.lineStyle(1, 0x6a1a12, 0.35);
  for (const wy of [NML_Y0, NML_Y1]) {
    const a = toScreen(0, wy);
    const b = toScreen(FIELD, wy);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }

  if (opts.ambient !== false) addAmbience(scene);
  if (opts.dim) scene.add.rectangle(0, 0, W, H, 0x000000, opts.dim).setOrigin(0).setDepth(DEPTH_FX + 50);
  return rt;
}

/** Seitenwände unter der Karte: Erde und Fels, damit das Feld wie eine Platte im Land liegt. */
function drawCliffs(scene: Phaser.Scene) {
  const g = scene.add.graphics().setDepth(DEPTH_GROUND - 1);
  const L = toScreen(0, FIELD);
  const B = toScreen(FIELD, FIELD);
  const R = toScreen(FIELD, 0);
  const D = 30;
  // Bodenschatten
  g.fillStyle(0x000000, 0.35).fillPoints([{ x: L.x - 6, y: L.y + 4 }, { x: B.x, y: B.y + D + 10 }, { x: R.x + 6, y: R.y + 4 }, { x: B.x, y: B.y }], true);
  g.fillStyle(0x2c2119, 1).fillPoints([L, B, { x: B.x, y: B.y + D }, { x: L.x, y: L.y + D }], true);
  g.fillStyle(0x1a130e, 1).fillPoints([B, R, { x: R.x, y: R.y + D }, { x: B.x, y: B.y + D }], true);
  // Schichten
  for (const [k, a] of [[0.33, 0.5], [0.66, 0.35]] as const) {
    g.lineStyle(1, 0x0a0705, a);
    g.lineBetween(L.x, L.y + D * k, B.x, B.y + D * k);
    g.lineBetween(B.x, B.y + D * k, R.x, R.y + D * k);
  }
  // Steine in der Wand
  for (let i = 0; i < 70; i++) {
    const h = hash(i, 77);
    const t = (h % 1000) / 1000;
    const left = i % 2 === 0;
    const a = left ? L : B;
    const b = left ? B : R;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t + 4 + ((h >>> 10) % (D - 8));
    g.fillStyle(left ? 0x4a3a2c : 0x30251c, 0.8).fillEllipse(x, y, 4 + (h >>> 20) % 5, 2 + (h >>> 24) % 3);
  }
  // Kanten
  g.lineStyle(1, 0x6a5440, 0.35).lineBetween(L.x, L.y, B.x, B.y).lineBetween(B.x, B.y, R.x, R.y);
  g.lineStyle(2, 0x050404, 0.9).lineBetween(L.x, L.y + D, B.x, B.y + D).lineBetween(B.x, B.y + D, R.x, R.y + D);
}

export function addAmbience(scene: Phaser.Scene) {
  // Treibender Nebel
  for (let i = 0; i < 7; i++) {
    const fog = scene.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(120, H), 'fog')
      .setDepth(DEPTH_FX + 10).setScale(Phaser.Math.FloatBetween(1.5, 3)).setAlpha(Phaser.Math.FloatBetween(0.4, 0.8));
    scene.tweens.add({
      targets: fog,
      x: fog.x + Phaser.Math.Between(-260, 260),
      duration: Phaser.Math.Between(18000, 32000),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
  // Glut steigt auf
  scene.add.particles(0, 0, 'ember', {
    x: { min: 0, max: W },
    y: H + 10,
    lifespan: { min: 6000, max: 11000 },
    speedY: { min: -60, max: -25 },
    speedX: { min: -12, max: 18 },
    scale: { start: 1, end: 0.2 },
    alpha: { start: 0.9, end: 0 },
    frequency: 160,
    blendMode: 'ADD',
  }).setDepth(DEPTH_FX + 11);
  scene.add.image(0, 0, 'light').setOrigin(0).setDepth(DEPTH_FX + 12);
  scene.add.image(0, 0, 'vignette').setOrigin(0).setDepth(DEPTH_FX + 20);
}
