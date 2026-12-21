// Requisiten der neuen Festungen: Felszacken (Schlucht), Wagen (Wagenburg), Grabstein (Grabhügel), Flammen (Feuer).
// Nur Darstellung; die Regeln stehen in `src/core/terrain.ts`.
import Phaser from 'phaser';

type Ctx = CanvasRenderingContext2D;
const INK = '#0c0806';

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx);
  tex.refresh();
}

function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 1.4) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function ensureRegionProps(scene: Phaser.Scene) {
  // Felszacke: kantiger Fels mit Licht links oben, Schnee auf der Spitze
  for (const [key, h, snow] of [
    ['prop_crag0', 46, false],
    ['prop_crag1', 38, false],
    ['prop_crag_snow0', 46, true],
    ['prop_crag_snow1', 38, true],
  ] as const) {
    make(scene, key, 40, h + 4, (ctx) => {
      shadow(ctx, 21, h, 17, 4);
      const g = ctx.createLinearGradient(4, 0, 36, 0);
      g.addColorStop(0, '#8a8680');
      g.addColorStop(0.45, '#5e5a56');
      g.addColorStop(1, '#2e2c2a');
      poly(ctx, [3, h, 8, h * 0.45, 15, h * 0.2, 20, 2, 26, h * 0.3, 33, h * 0.5, 37, h], g);
      // Kanten und Risse
      ctx.strokeStyle = 'rgba(20,18,16,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(20, 4);
      ctx.lineTo(18, h * 0.5);
      ctx.lineTo(22, h - 2);
      ctx.moveTo(11, h * 0.4);
      ctx.lineTo(14, h * 0.7);
      ctx.stroke();
      poly(ctx, [8, h * 0.45, 15, h * 0.2, 20, 2, 18, h * 0.5, 10, h * 0.75], 'rgba(255,250,240,0.16)', 0);
      if (snow) poly(ctx, [12, h * 0.3, 15, h * 0.2, 20, 2, 25, h * 0.28, 20, h * 0.26, 16, h * 0.34], 'rgba(236,244,252,0.95)', 0);
    });
  }
  // Wagen der Wagenburg: Kasten, zwei Räder, Plane
  make(scene, 'prop_wagon', 60, 44, (ctx) => {
    shadow(ctx, 30, 40, 27, 4);
    // Kasten
    const g = ctx.createLinearGradient(0, 14, 0, 32);
    g.addColorStop(0, '#8a6238');
    g.addColorStop(1, '#4a3018');
    poly(ctx, [6, 18, 54, 18, 52, 32, 8, 32], g);
    ctx.strokeStyle = 'rgba(30,18,8,0.8)';
    ctx.lineWidth = 1;
    for (const y of [22, 26, 30]) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(52, y);
      ctx.stroke();
    }
    // Plane
    const p = ctx.createLinearGradient(0, 2, 0, 18);
    p.addColorStop(0, '#c8b894');
    p.addColorStop(1, '#7a6c50');
    ctx.beginPath();
    ctx.moveTo(10, 18);
    ctx.bezierCurveTo(10, 2, 50, 2, 50, 18);
    ctx.closePath();
    ctx.fillStyle = p;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,46,30,0.6)';
    ctx.lineWidth = 1;
    for (const x of [20, 30, 40]) {
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.quadraticCurveTo(x, 6, x + (x - 30) * 0.2, 6);
      ctx.stroke();
    }
    // Räder
    for (const x of [16, 44]) {
      ctx.fillStyle = '#2a1a0c';
      ctx.beginPath();
      ctx.arc(x, 34, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6a4a28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, 34, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let a = 0; a < 4; a++) {
        ctx.beginPath();
        ctx.moveTo(x, 34);
        ctx.lineTo(x + Math.cos((a * Math.PI) / 4) * 5, 34 + Math.sin((a * Math.PI) / 4) * 5);
        ctx.moveTo(x, 34);
        ctx.lineTo(x - Math.cos((a * Math.PI) / 4) * 5, 34 - Math.sin((a * Math.PI) / 4) * 5);
        ctx.stroke();
      }
    }
  });
  // Grabstein auf dem Hügel: schiefer Menhir mit Moos
  make(scene, 'prop_menhir', 22, 36, (ctx) => {
    shadow(ctx, 12, 32, 9, 3);
    const g = ctx.createLinearGradient(4, 0, 18, 0);
    g.addColorStop(0, '#8e8a7e');
    g.addColorStop(1, '#4a4840');
    poly(ctx, [5, 32, 6, 10, 10, 3, 15, 5, 17, 32], g);
    ctx.fillStyle = 'rgba(70,90,40,0.7)';
    ctx.fillRect(6, 24, 4, 7);
    ctx.strokeStyle = 'rgba(30,26,22,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(9, 12);
    ctx.lineTo(13, 12);
    ctx.moveTo(11, 10);
    ctx.lineTo(11, 18);
    ctx.stroke();
  });
  // Verkohlter Stamm im Feuer
  make(scene, 'prop_charlog', 30, 12, (ctx) => {
    shadow(ctx, 15, 9, 13, 3);
    ctx.save();
    ctx.translate(15, 6);
    ctx.rotate(-0.15);
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(-12, -3, 24, 6);
    ctx.fillStyle = 'rgba(255,110,30,0.8)';
    ctx.fillRect(-8, -1, 3, 1.5);
    ctx.fillRect(2, 0, 4, 1.5);
    ctx.restore();
  });
}
