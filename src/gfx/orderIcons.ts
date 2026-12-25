// Kleine Abzeichen über einem Trupp: Bewegungsbefehl als Bildzeichen, darüber die Startzeit.
import Phaser from 'phaser';
import { DEFAULT_ORDERS, startOf, type Orders } from '../core/types';

const GOLD = 0xe0c27a;
const DARK = 0x1a1412;

function drawMove(g: Phaser.GameObjects.Graphics, o: Orders) {
  g.lineStyle(1.6, GOLD, 1);
  g.fillStyle(GOLD, 1);
  const shield = () => {
    g.beginPath();
    g.moveTo(-4, -5);
    g.lineTo(4, -5);
    g.lineTo(4, 0);
    g.lineTo(0, 5);
    g.lineTo(-4, 0);
    g.closePath();
  };
  switch (o.move) {
    case 'halten': // Schild
      shield();
      g.strokePath();
      break;
    case 'abstand': // Pfeil mit Sperrbalken: bis auf Reichweite
      g.lineBetween(0, 6, 0, -1);
      g.fillTriangle(0, -4, -3, 0, 3, 0);
      g.lineStyle(2, GOLD, 1);
      g.lineBetween(-5, -6, 5, -6);
      break;
    case 'flanke': // Hakenpfeil: zur Seite, dann nach vorn
      g.lineBetween(-5, 5, 3, 5);
      g.lineBetween(3, 5, 3, -2);
      g.fillTriangle(3, -6, 0, -2, 6, -2);
      break;
    default: // Vorrücken: Pfeil nach vorn
      g.lineBetween(0, 5, 0, -2);
      g.fillTriangle(0, -6, -4, -1, 4, -1);
  }
}

/** Abzeichen für die Befehle eines Trupps: Bewegung, darüber Sanduhr mit Sekunden oder Auge (Feind nah). „Sofort vorrücken“ hat keins. */
export function orderBadge(scene: Phaser.Scene, x: number, y: number, o: Orders | undefined): Phaser.GameObjects.Container | null {
  const ord = o ?? DEFAULT_ORDERS;
  const start = startOf(ord);
  if (ord.move === 'vorruecken' && start === 0) return null;
  const c = scene.add.container(x, y).setDepth(9000).setScale(0.8).setAlpha(0.92);
  const parts: Phaser.GameObjects.GameObject[] = [];
  const bg = scene.add.graphics();
  bg.fillStyle(DARK, 0.85).fillRoundedRect(-9, -9, 18, 18, 5);
  bg.lineStyle(1, 0x8a7246, 1).strokeRoundedRect(-9, -9, 18, 18, 5);
  parts.push(bg);
  const icon = scene.add.graphics();
  drawMove(icon, ord);
  parts.push(icon);
  if (start !== 0) {
    const tag = scene.add.graphics();
    tag.fillStyle(DARK, 0.85).fillRoundedRect(-14, -25, 28, 15, 5);
    tag.lineStyle(1, 0x8a7246, 1).strokeRoundedRect(-14, -25, 28, 15, 5);
    tag.fillStyle(GOLD, 1);
    parts.push(tag);
    if (start === 'nah') {
      // Auge: hält nach dem Feind Ausschau
      tag.lineStyle(1.5, GOLD, 1).strokeEllipse(0, -17.5, 17, 9);
      tag.fillCircle(0, -17.5, 2.6);
    } else {
      tag.fillTriangle(-11, -22.5, -4, -22.5, -7.5, -17.5);
      tag.fillTriangle(-11, -12.5, -4, -12.5, -7.5, -17.5);
      parts.push(
        scene.add
          .text(5, -17.5, `${start}`, { fontFamily: '"EB Garamond", serif', fontSize: '13px', fontStyle: '700', color: '#e0c27a' })
          .setOrigin(0.5),
      );
    }
  }
  c.add(parts);
  return c;
}

/** Bildzeichen einer Bewegung (ohne Hintergrund), z. B. auf den Befehlsknöpfen im Feldlager. */
export function moveIcon(scene: Phaser.Scene, x: number, y: number, move: Orders['move'], scale = 1): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }).setScale(scale);
  drawMove(g, { ...DEFAULT_ORDERS, move });
  return g;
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
