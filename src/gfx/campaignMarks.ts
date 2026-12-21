// Kampagnen-Kennzeichen über einem Trupp: Anführer (Krone), Veteranenrang (Winkel), Kraft (Balken).
import Phaser from 'phaser';

export function squadMarks(
  scene: Phaser.Scene,
  x: number,
  y: number,
  o: { leader?: boolean; rival?: boolean; rank?: number; strength?: number; spec?: boolean },
): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  const g = scene.add.graphics().setDepth(9000 + y / 10);
  out.push(g);
  if (o.leader || o.rival) {
    const c = o.rival ? 0xd0483a : 0xe0c27a;
    // kleine Krone
    g.fillStyle(0x000000, 0.6).fillRect(x - 10, y - 5, 20, 9);
    g.fillStyle(c, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(x - 9, y + 3),
        new Phaser.Math.Vector2(x - 9, y - 4),
        new Phaser.Math.Vector2(x - 5, y),
        new Phaser.Math.Vector2(x, y - 6),
        new Phaser.Math.Vector2(x + 5, y),
        new Phaser.Math.Vector2(x + 9, y - 4),
        new Phaser.Math.Vector2(x + 9, y + 3),
      ],
      true,
    );
  }
  const rank = o.rank ?? 0;
  for (let k = 0; k < rank && !o.leader && !o.rival; k++) {
    const yy = y + 2 - k * 5;
    g.lineStyle(4, 0x000000, 0.7);
    g.beginPath();
    g.moveTo(x - 7, yy);
    g.lineTo(x, yy - 4);
    g.lineTo(x + 7, yy);
    g.strokePath();
    g.lineStyle(2, 0xe0c27a, 1);
    g.beginPath();
    g.moveTo(x - 7, yy);
    g.lineTo(x, yy - 4);
    g.lineTo(x + 7, yy);
    g.strokePath();
  }
  // Gewählte Richtung: kleine goldene Raute neben den Winkeln
  if (o.spec && rank > 0 && !o.leader && !o.rival) {
    const V = Phaser.Math.Vector2;
    const dx = x + 13;
    const dy = y - 1;
    g.fillStyle(0x000000, 0.7).fillPoints([new V(dx, dy - 6), new V(dx + 5, dy), new V(dx, dy + 6), new V(dx - 5, dy)], true);
    g.fillStyle(0xf0d080, 1).fillPoints([new V(dx, dy - 4), new V(dx + 3, dy), new V(dx, dy + 4), new V(dx - 3, dy)], true);
  }
  if (o.strength !== undefined && o.strength < 1000) {
    const w = 30;
    g.fillStyle(0x000000, 0.75).fillRect(x - w / 2 - 1, y + 7, w + 2, 5);
    const k = Math.max(0, Math.min(1, o.strength / 1000));
    g.fillStyle(k > 0.6 ? 0x7fb04a : k > 0.3 ? 0xd0a040 : 0xc0392b, 1).fillRect(x - w / 2, y + 8, w * k, 3);
  }
  return out;
}

/** Kleine Fahne: Stange mit Schwalbenschwanz-Tuch in der Farbe des Banners. `s` = Größe (Höhe der Stange).
 *  Mit `t` (Zeit in ms) weht das Tuch im Wind: Wellen laufen von der Stange zum Ende, Falten werden schattiert. */
export function drawFlag(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, s = 24, enemy = false, t?: number) {
  const w = s * 0.62;
  const h = s * 0.42;
  const edge = enemy ? 0xd0483a : 0xe0c27a;
  g.lineStyle(Math.max(2, s / 12), 0x2a1c10, 1);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - s);
  g.strokePath();
  const N = t === undefined ? 1 : 6;
  const V = Phaser.Math.Vector2;
  // Wellenversatz an der Stelle k (0 = Stange)
  const wave = (k: number) => (t === undefined ? 0 : Math.sin(t / 170 - k * 1.1) * h * 0.22 * (k / N));
  const top: Phaser.Math.Vector2[] = [];
  const bot: Phaser.Math.Vector2[] = [];
  for (let k = 0; k <= N; k++) {
    const xx = x + (w * k) / N - (t === undefined ? 0 : (1 - Math.cos(t / 170 - k * 1.1)) * w * 0.03 * (k / N));
    top.push(new V(xx, y - s + wave(k)));
    bot.push(new V(xx, y - s + h + wave(k)));
  }
  const tip = new V(x + w * 0.72, y - s + h / 2 + wave(N * 0.85));
  const outline = [...top, tip, ...bot.slice().reverse()];
  g.fillStyle(0x000000, 0.5).fillPoints(
    outline.map((p) => new V(p.x + 1.2, p.y + 1.2)),
    true,
  );
  g.fillStyle(color, 1).fillPoints(outline, true);
  if (t !== undefined) {
    // Falten: Streifen je nach Neigung heller oder dunkler
    for (let k = 0; k < N; k++) {
      const slope = wave(k + 1) - wave(k);
      const a = Math.min(0.35, (Math.abs(slope) / (h * 0.12)) * 0.18);
      const last = k === N - 1;
      const quad = last ? [top[k], top[k + 1], tip, bot[k + 1], bot[k]] : [top[k], top[k + 1], bot[k + 1], bot[k]];
      g.fillStyle(slope > 0 ? 0x000000 : 0xffffff, slope > 0 ? a : a * 0.5).fillPoints(quad, true);
    }
  }
  g.lineStyle(1.5, edge, 1).strokePoints(outline, true);
  g.fillStyle(edge, 1).fillCircle(x, y - s, Math.max(1.5, s / 14));
}

/** Krone über Anführer und Rivale. */
export function drawCrown(g: Phaser.GameObjects.Graphics, x: number, y: number, c: number) {
  g.fillStyle(0x000000, 0.6).fillRect(x - 10, y - 5, 20, 9);
  g.fillStyle(c, 1);
  g.fillPoints(
    [
      new Phaser.Math.Vector2(x - 9, y + 3),
      new Phaser.Math.Vector2(x - 9, y - 4),
      new Phaser.Math.Vector2(x - 5, y),
      new Phaser.Math.Vector2(x, y - 6),
      new Phaser.Math.Vector2(x + 5, y),
      new Phaser.Math.Vector2(x + 9, y - 4),
      new Phaser.Math.Vector2(x + 9, y + 3),
    ],
    true,
  );
}

/** Leuchtfarbe eines Banners: das Tuch aufgehellt, damit auch dunkle Banner auf dem Boden zu sehen sind. */
export function glowColor(color: number): number {
  const mix = (c: number) => Math.round(c + (255 - c) * 0.45);
  return (mix((color >> 16) & 255) << 16) | (mix((color >> 8) & 255) << 8) | mix(color & 255);
}
