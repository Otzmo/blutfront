// Kleine Abzeichen über einem Trupp: Bewegungsbefehl und Zielbefehl als Bildzeichen.
import Phaser from 'phaser';
import { DEFAULT_ORDERS, type Orders } from '../sim/types';

const GOLD = 0xe0c27a;
const RED = 0xe0705f;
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
    case 'stellung': // Schild mit Pfeil hinaus und zurück
      shield(); g.fillPath();
      g.lineStyle(1.4, DARK, 1); g.lineBetween(0, 2, 0, -3); g.lineBetween(-2, -1, 0, -3); g.lineBetween(2, -1, 0, -3);
      break;
    case 'warten': // Sanduhr
      g.fillTriangle(-4, -5, 4, -5, 0, 0);
      g.fillTriangle(-4, 5, 4, 5, 0, 0);
      break;
    case 'hinterhalt': // Sanduhr mit Auge
      g.lineBetween(-4, -5, 4, -5); g.lineBetween(-4, 5, 4, 5);
      g.lineBetween(-4, -5, 4, 5); g.lineBetween(4, -5, -4, 5);
      g.fillCircle(0, 0, 1.8);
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

/** Zielzeichen: Schwert (Fußtruppen), Hufeisen (Reiter), Rad (Kriegsgerät), Bogen (Schützen), Tropfen (Verwundete). */
function drawTarget(g: Phaser.GameObjects.Graphics, o: Orders) {
  const col = o.strict ? RED : GOLD;
  g.lineStyle(1.6, col, 1);
  g.fillStyle(col, 1);
  switch (o.target) {
    case 'fuss':
      g.lineBetween(0, -6, 0, 4); g.lineBetween(-3.5, 1.5, 3.5, 1.5); g.lineBetween(0, 4, 0, 6);
      g.fillTriangle(0, -7, -1.4, -4, 1.4, -4);
      break;
    case 'reiter':
      g.beginPath(); g.arc(0, -1, 4.5, Math.PI * 0.85, Math.PI * 0.15, false); g.strokePath();
      g.fillRect(-5.5, 2, 2.4, 3); g.fillRect(3.1, 2, 2.4, 3);
      break;
    case 'geraet':
      g.strokeCircle(0, 0, 5);
      g.lineBetween(-5, 0, 5, 0); g.lineBetween(0, -5, 0, 5);
      g.fillCircle(0, 0, 1.6);
      break;
    case 'schuetzen':
      g.beginPath(); g.arc(-3, 0, 6, -Math.PI / 2.6, Math.PI / 2.6, false); g.strokePath();
      g.lineStyle(1, col, 1); g.lineBetween(-0.7, -5.5, -0.7, 5.5);
      g.lineStyle(1.4, col, 1); g.lineBetween(-5, 0, 5, 0); g.fillTriangle(6, 0, 3, -2, 3, 2);
      break;
    case 'verwundet':
      g.fillStyle(0xc83a2a, 1);
      g.fillCircle(0, 2, 3.6); g.fillTriangle(0, -6, -3.3, 0.8, 3.3, 0.8);
      if (o.strict) { g.lineStyle(1.2, RED, 1); g.strokeCircle(0, 2, 4.4); }
      break;
    default:
  }
}

/** Abzeichen für die Befehle eines Trupps; bei Standardbefehlen null. */
export function orderBadge(scene: Phaser.Scene, x: number, y: number, o: Orders | undefined): Phaser.GameObjects.Container | null {
  const ord = o ?? DEFAULT_ORDERS;
  const hasTarget = ord.target !== 'naechster';
  if (ord.move === 'vorruecken' && !hasTarget) return null;
  const c = scene.add.container(x, y).setDepth(9000).setScale(0.8).setAlpha(0.92);
  const parts: Phaser.GameObjects.GameObject[] = [];
  const w = hasTarget ? 34 : 18;
  const bg = scene.add.graphics();
  bg.fillStyle(DARK, 0.85).fillRoundedRect(-w / 2, -9, w, 18, 5);
  bg.lineStyle(1, ord.strict && hasTarget ? 0xd0483a : 0x8a7246, 1).strokeRoundedRect(-w / 2, -9, w, 18, 5);
  if (hasTarget) bg.lineStyle(1, 0x8a7246, 0.6).lineBetween(0, -6, 0, 6);
  parts.push(bg);
  const icon = scene.add.graphics();
  icon.setPosition(hasTarget ? -8 : 0, 0);
  drawMove(icon, ord);
  parts.push(icon);
  if (ord.move === 'warten') {
    parts.push(scene.add.text(hasTarget ? -8 : 0, 9, `${ord.wait}`, { fontFamily: '"EB Garamond", serif', fontSize: '10px', color: '#e0c27a' }).setOrigin(0.5, 0.2));
  }
  if (hasTarget) {
    const t = scene.add.graphics();
    t.setPosition(8, 0);
    drawTarget(t, ord);
    parts.push(t);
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

export const GROUP_COLORS = [0xd8b45a, 0x4a8ad8, 0x5aa04a, 0xa060d8, 0x3ab0a8, 0xd8802a, 0xd8d8d8];

/** Kleine Fahne mit der Nummer des Verbands. */
export function groupBanner(scene: Phaser.Scene, x: number, y: number, g: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setDepth(9001);
  const col = GROUP_COLORS[g % GROUP_COLORS.length];
  const gr = scene.add.graphics();
  gr.lineStyle(1.5, 0x1a1412, 1).lineBetween(-5, -9, -5, 9);
  gr.fillStyle(col, 1).fillRect(-5, -9, 12, 9);
  gr.lineStyle(1, 0x1a1412, 0.9).strokeRect(-5, -9, 12, 9);
  const t = scene.add.text(1, -4.5, `${g}`, { fontFamily: 'Cinzel, serif', fontSize: '9px', fontStyle: '700', color: '#140e0c' }).setOrigin(0.5);
  c.add([gr, t]);
  return c;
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
