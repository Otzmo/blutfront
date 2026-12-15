import Phaser from 'phaser';
import { CELL, ENEMY_ROWS, FIELD, GRID, PLAYER_ROWS } from '../sim/types';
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
  scene.add.image(0, 0, 'bg').setOrigin(0).setDepth(DEPTH_BG);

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
  // Blutflecken und verbrannte Erde im Niemandsland
  for (let i = 0; i < 14; i++) {
    const h = hash(i, 991);
    const wx = (h % ((FIELD - 2) * 100)) / 100 + 1;
    const wy = NML_Y0 + ((h >>> 12) % ((NML_Y1 - NML_Y0) * 100)) / 100;
    const p = toScreen(wx, wy);
    rt.draw(i % 3 === 0 ? 'scorch' : 'blood', p.x - 16, p.y - 8, 0.55);
  }

  drawTerrain(scene, opts.terrain, rt);
  const plainAt = (wx: number, wy: number) => {
    if (!opts.terrain) return true;
    const cx = Math.floor(wx / CELL);
    const cy = Math.floor(wy / CELL);
    return opts.terrain[cy * GRID + cx] === 0;
  };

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

  // Deko im Niemandsland: Steine, Schädel, Pfähle
  const decoKeys = ['rock', 'skull', 'stake', 'skull', 'rock'];
  for (let i = 0; i < 18; i++) {
    const h = hash(i, 4242);
    const wx = 0.5 + (h % ((FIELD - 1) * 100)) / 100;
    const wy = NML_Y0 + 0.3 + ((h >>> 11) % ((NML_Y1 - NML_Y0) * 100 - 60)) / 100;
    if (!plainAt(wx, wy)) continue;
    const p = toScreen(wx, wy);
    const key = decoKeys[h % decoKeys.length];
    scene.add.image(p.x, p.y, key).setOrigin(0.5, 0.9).setDepth(p.y - 0.5).setAlpha(0.9);
  }
  // Tote Bäume und Banner außerhalb des Felds
  const outside: [number, number, string][] = [
    [-1.5, 4, 'deadtree'], [-1.2, 10, 'banner'], [-1.6, 18, 'deadtree'], [4, -1.4, 'deadtree'],
    [12, -1.2, 'banner'], [20, -1.6, 'deadtree'], [25.3, 7, 'deadtree'], [25.2, 15, 'banner'],
    [25.6, 22, 'deadtree'], [7, 25.4, 'deadtree'], [15, 25.3, 'banner'], [22, 25.6, 'deadtree'],
  ];
  for (const [wx, wy, key] of outside) {
    const p = toScreen(wx, wy);
    scene.add.image(p.x, p.y, key).setOrigin(0.5, 0.95).setDepth(p.y).setAlpha(0.85);
  }

  if (opts.ambient !== false) addAmbience(scene);
  if (opts.dim) scene.add.rectangle(0, 0, W, H, 0x000000, opts.dim).setOrigin(0).setDepth(DEPTH_FX + 50);
  return rt;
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
  scene.add.image(0, 0, 'vignette').setOrigin(0).setDepth(DEPTH_FX + 20);
}
