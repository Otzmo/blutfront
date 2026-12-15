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
