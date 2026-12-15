// Kleine Abzeichen über einem Trupp: Bewegungsbefehl als Bild, Zielbefehl als Buchstabe.
import Phaser from 'phaser';
import { DEFAULT_ORDERS, type Orders } from '../sim/types';

const TARGET_LETTER: Record<Orders['target'], string> = {
  naechster: '', fuss: 'F', reiter: 'R', geraet: 'G', schuetzen: 'S', verwundet: 'V',
};

const GOLD = 0xe0c27a;
const DARK = 0x1a1412;

function drawMove(g: Phaser.GameObjects.Graphics, o: Orders) {
  g.lineStyle(1.6, GOLD, 1);
  g.fillStyle(GOLD, 1);
  switch (o.move) {
    case 'halten': // Schild
      g.beginPath();
      g.moveTo(-4, -5); g.lineTo(4, -5); g.lineTo(4, 0); g.lineTo(0, 5); g.lineTo(-4, 0); g.closePath();
      g.strokePath();
      break;
    case 'warten': // Sanduhr
      g.fillTriangle(-4, -5, 4, -5, 0, 0);
      g.fillTriangle(-4, 5, 4, 5, 0, 0);
      break;
    case 'hinterhalt': // geschlossenes Auge
      g.beginPath(); g.arc(0, -2, 5, 0.25, Math.PI - 0.25, false); g.strokePath();
      g.lineBetween(-3, 3, -4, 5); g.lineBetween(0, 3.5, 0, 6); g.lineBetween(3, 3, 4, 5);
      break;
    case 'abstand': // Doppelpfeil
      g.lineBetween(-5, 0, 5, 0);
      g.fillTriangle(-6, 0, -3, -3, -3, 3);
      g.fillTriangle(6, 0, 3, -3, 3, 3);
      break;
    case 'flanke': // Hakenpfeil: zur Seite, dann nach vorn
      g.lineBetween(-5, 5, 3, 5); g.lineBetween(3, 5, 3, -2);
      g.fillTriangle(3, -6, 0, -2, 6, -2);
      break;
    case 'stellung': // Fahne
      g.lineBetween(-3, -6, -3, 6);
      g.fillTriangle(-3, -6, 5, -3, -3, 0);
      break;
    default: // Vorrücken: Pfeil nach vorn
      g.lineBetween(0, 5, 0, -2);
      g.fillTriangle(0, -6, -4, -1, 4, -1);
  }
}

/** Abzeichen für die Befehle eines Trupps; bei Standardbefehlen null. */
export function orderBadge(scene: Phaser.Scene, x: number, y: number, o: Orders | undefined): Phaser.GameObjects.Container | null {
  const ord = o ?? DEFAULT_ORDERS;
  const letter = TARGET_LETTER[ord.target];
  if (ord.move === 'vorruecken' && !letter) return null;
  const c = scene.add.container(x, y).setDepth(9000).setScale(0.8).setAlpha(0.92);
  const parts: Phaser.GameObjects.GameObject[] = [];
  const w = letter ? 32 : 18;
  const bg = scene.add.graphics();
  bg.fillStyle(DARK, 0.85).fillRoundedRect(-w / 2, -9, w, 18, 5);
  bg.lineStyle(1, ord.strict && letter ? 0xd0483a : 0x8a7246, 1).strokeRoundedRect(-w / 2, -9, w, 18, 5);
  parts.push(bg);
  const icon = scene.add.graphics();
  icon.setPosition(letter ? -7 : 0, 0);
  drawMove(icon, ord);
  parts.push(icon);
  if (ord.move === 'warten') {
    parts.push(scene.add.text(letter ? -7 : 0, 9, `${ord.wait}`, { fontFamily: '"EB Garamond", serif', fontSize: '10px', color: '#e0c27a' }).setOrigin(0.5, 0.2));
  }
  if (letter) {
    parts.push(scene.add.text(7, 0, letter, {
      fontFamily: 'Cinzel, serif', fontSize: '12px', fontStyle: '700', color: ord.strict ? '#e0705f' : '#e0c27a',
    }).setOrigin(0.5));
  }
  c.add(parts);
  return c;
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
