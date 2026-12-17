// Kampagnen-Kennzeichen über einem Trupp: Anführer (Krone), Veteranenrang (Winkel), Kraft (Balken).
import Phaser from 'phaser';

export function squadMarks(scene: Phaser.Scene, x: number, y: number, o: { leader?: boolean; rival?: boolean; rank?: number; strength?: number }): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  const g = scene.add.graphics().setDepth(9000 + y / 10);
  out.push(g);
  if (o.leader || o.rival) {
    const c = o.rival ? 0xd0483a : 0xe0c27a;
    // kleine Krone
    g.fillStyle(0x000000, 0.6).fillRect(x - 10, y - 5, 20, 9);
    g.fillStyle(c, 1);
    g.fillPoints([
      new Phaser.Math.Vector2(x - 9, y + 3), new Phaser.Math.Vector2(x - 9, y - 4), new Phaser.Math.Vector2(x - 5, y),
      new Phaser.Math.Vector2(x, y - 6), new Phaser.Math.Vector2(x + 5, y), new Phaser.Math.Vector2(x + 9, y - 4), new Phaser.Math.Vector2(x + 9, y + 3),
    ], true);
  }
  const rank = o.rank ?? 0;
  for (let k = 0; k < rank && !o.leader && !o.rival; k++) {
    const yy = y + 2 - k * 5;
    g.lineStyle(4, 0x000000, 0.7);
    g.beginPath(); g.moveTo(x - 7, yy); g.lineTo(x, yy - 4); g.lineTo(x + 7, yy); g.strokePath();
    g.lineStyle(2, 0xe0c27a, 1);
    g.beginPath(); g.moveTo(x - 7, yy); g.lineTo(x, yy - 4); g.lineTo(x + 7, yy); g.strokePath();
  }
  if (o.strength !== undefined && o.strength < 1000) {
    const w = 30;
    g.fillStyle(0x000000, 0.75).fillRect(x - w / 2 - 1, y + 7, w + 2, 5);
    const k = Math.max(0, Math.min(1, o.strength / 1000));
    g.fillStyle(k > 0.6 ? 0x7fb04a : k > 0.3 ? 0xd0a040 : 0xc0392b, 1).fillRect(x - w / 2, y + 8, w * k, 3);
  }
  return out;
}

/** Kleine Fahne: Stange mit Schwalbenschwanz-Tuch in der Farbe des Banners. `s` = Größe (Höhe der Stange). */
export function drawFlag(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, s = 24, enemy = false) {
  const w = s * 0.62;
  const h = s * 0.42;
  g.lineStyle(Math.max(2, s / 12), 0x2a1c10, 1);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s); g.strokePath();
  g.fillStyle(0x000000, 0.5).fillRect(x + 1, y - s + 1, w + 1, h + 1);
  g.fillStyle(color, 1);
  g.fillPoints([
    new Phaser.Math.Vector2(x, y - s), new Phaser.Math.Vector2(x + w, y - s), new Phaser.Math.Vector2(x + w * 0.72, y - s + h / 2),
    new Phaser.Math.Vector2(x + w, y - s + h), new Phaser.Math.Vector2(x, y - s + h),
  ], true);
  g.lineStyle(1.5, enemy ? 0xd0483a : 0xe0c27a, 1);
  g.strokePoints([
    new Phaser.Math.Vector2(x, y - s), new Phaser.Math.Vector2(x + w, y - s), new Phaser.Math.Vector2(x + w * 0.72, y - s + h / 2),
    new Phaser.Math.Vector2(x + w, y - s + h), new Phaser.Math.Vector2(x, y - s + h),
  ], true);
  g.fillStyle(enemy ? 0xd0483a : 0xe0c27a, 1).fillCircle(x, y - s, Math.max(1.5, s / 14));
}

/** Krone über Anführer und Rivale. */
export function drawCrown(g: Phaser.GameObjects.Graphics, x: number, y: number, c: number) {
  g.fillStyle(0x000000, 0.6).fillRect(x - 10, y - 5, 20, 9);
  g.fillStyle(c, 1);
  g.fillPoints([
    new Phaser.Math.Vector2(x - 9, y + 3), new Phaser.Math.Vector2(x - 9, y - 4), new Phaser.Math.Vector2(x - 5, y),
    new Phaser.Math.Vector2(x, y - 6), new Phaser.Math.Vector2(x + 5, y), new Phaser.Math.Vector2(x + 9, y - 4), new Phaser.Math.Vector2(x + 9, y + 3),
  ], true);
}
