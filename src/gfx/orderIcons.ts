// Kleine Abzeichen über einem Trupp: Bewegungsbefehl als Bildzeichen.
import Phaser from 'phaser';
import { DEFAULT_ORDERS, type Orders } from '../sim/types';

const GOLD = 0xe0c27a;
const DARK = 0x1a1412;

function drawMove(g: Phaser.GameObjects.Graphics, o: Orders) {
  g.lineStyle(1.6, GOLD, 1);
  g.fillStyle(GOLD, 1);
  const shield = () => {
    g.beginPath();
    g.moveTo(-4, -5); g.lineTo(4, -5); g.lineTo(4, 0); g.lineTo(0, 5); g.lineTo(-4, 0); g.closePath();
  };
  switch (o.move) {
    case 'halten': // Schild
      shield(); g.strokePath();
      break;
    case 'warten': // Sanduhr
      g.fillTriangle(-4, -5, 4, -5, 0, 0);
      g.fillTriangle(-4, 5, 4, 5, 0, 0);
      break;
    case 'abstand': // Pfeil mit Sperrbalken: bis auf Reichweite
      g.lineBetween(0, 6, 0, -1);
      g.fillTriangle(0, -4, -3, 0, 3, 0);
      g.lineStyle(2, GOLD, 1); g.lineBetween(-5, -6, 5, -6);
      break;
    case 'flanke': // Hakenpfeil: zur Seite, dann nach vorn
      g.lineBetween(-5, 5, 3, 5); g.lineBetween(3, 5, 3, -2);
      g.fillTriangle(3, -6, 0, -2, 6, -2);
      break;
    default: // Vorrücken: Pfeil nach vorn
      g.lineBetween(0, 5, 0, -2);
      g.fillTriangle(0, -6, -4, -1, 4, -1);
  }
}

/** Abzeichen für den Bewegungsbefehl eines Trupps; bei „Vorrücken“ null. */
export function orderBadge(scene: Phaser.Scene, x: number, y: number, o: Orders | undefined): Phaser.GameObjects.Container | null {
  const ord = o ?? DEFAULT_ORDERS;
  if (ord.move === 'vorruecken') return null;
  const c = scene.add.container(x, y).setDepth(9000).setScale(0.8).setAlpha(0.92);
  const parts: Phaser.GameObjects.GameObject[] = [];
  const bg = scene.add.graphics();
  bg.fillStyle(DARK, 0.85).fillRoundedRect(-9, -9, 18, 18, 5);
  bg.lineStyle(1, 0x8a7246, 1).strokeRoundedRect(-9, -9, 18, 18, 5);
  parts.push(bg);
  const icon = scene.add.graphics();
  drawMove(icon, ord);
  parts.push(icon);
  if (ord.move === 'warten') {
    parts.push(scene.add.text(0, 9, `${ord.wait}`, { fontFamily: '"EB Garamond", serif', fontSize: '10px', color: '#e0c27a' }).setOrigin(0.5, 0.2));
  }
  c.add(parts);
  return c;
}

/** Gestrichelte Linie. */
export function dashLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, dash = 6) {
  const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / dash));
  for (let k = 0; k < n; k += 2) {
    const a = k / n;
    const b = Math.min(1, (k + 1) / n);
    g.lineBetween(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b);
  }
}

/** Linie von der Leibwache zum Schützling mit kleinem Schild. */
export function drawGuardLink(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, color = 0xe0c27a) {
  const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 8));
  g.lineStyle(1.5, color, 0.7);
  for (let k = 0; k < n; k += 2) {
    const a = k / n;
    const b = Math.min(1, (k + 1) / n);
    g.lineBetween(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b);
  }
  // Schild am Schützling
  g.fillStyle(color, 0.9);
  g.beginPath();
  g.moveTo(x1 - 4, y1 - 5); g.lineTo(x1 + 4, y1 - 5); g.lineTo(x1 + 4, y1); g.lineTo(x1, y1 + 5); g.lineTo(x1 - 4, y1); g.closePath();
  g.fillPath();
}
