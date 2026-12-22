// Texturen für Schlachteffekte: steckende Pfeile, Krater, fallengelassene Waffen, Splitter,
// Wrackteile, Leuchten der Anführer, Schatten der Geschosse und die Banner des Schlussbilds.
import Phaser from 'phaser';
import type { Faction, Loadout } from '../core/units';

type Ctx = CanvasRenderingContext2D;
const OUT = '#0b090a';

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx);
  tex.refresh();
}

function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function stroke(ctx: Ctx, pts: number[], color: string, w: number, outline = true) {
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  };
  if (outline) {
    path();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = w + 1.6;
    ctx.stroke();
  }
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function fillPoly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 1.2) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function createBattleFxTextures(scene: Phaser.Scene) {
  // Pfeil, schräg im Boden steckend (Ursprung unten Mitte)
  make(scene, 'fx_stuck_arrow', 12, 14, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(5, 12.5, 3, 1.2, 0, 0, 7);
    ctx.fill();
    stroke(ctx, [5, 13, 9, 3], '#8a6a44', 1.2);
    fillPoly(ctx, [8.2, 3.6, 11.5, 0.5, 10.6, 4.4], '#d8d0c0', 0.6);
    fillPoly(ctx, [8.6, 2.6, 11, 1.2, 9.6, 4.2], '#e8e0d0', 0);
  });
  make(scene, 'fx_stuck_bolt', 10, 12, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(4, 10.5, 2.5, 1, 0, 0, 7);
    ctx.fill();
    stroke(ctx, [4, 11, 6.5, 3.5], '#6a5038', 1.6);
    fillPoly(ctx, [5.2, 4.4, 8.8, 1.2, 7.4, 5.2], '#5a6068', 0.6);
  });
  // Fackelstiel (Ursprung oben)
  make(scene, 'fx_torch', 6, 14, (ctx) => {
    stroke(ctx, [3, 1.5, 3, 13], '#5a3c22', 1.6);
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(1.5, 0.5, 3, 3);
  });
  // Krater des Felsbrockens
  make(scene, 'fx_crater', 56, 26, (ctx) => {
    const r = rnd(41);
    ctx.save();
    ctx.translate(28, 13);
    ctx.scale(1, 0.46);
    ctx.fillStyle = radial(ctx, 0, 0, 27, [
      [0, 'rgba(12,9,8,0.9)'],
      [0.55, 'rgba(32,24,18,0.75)'],
      [0.8, 'rgba(90,72,54,0.55)'],
      [1, 'rgba(40,30,22,0)'],
    ]);
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, 7);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      const d = 15 + r() * 10;
      ctx.fillStyle = `rgba(${70 + r() * 40},${58 + r() * 30},${44 + r() * 20},0.8)`;
      ctx.fillRect(28 + Math.cos(a) * d, 13 + Math.sin(a) * d * 0.46, 1.5 + r() * 2.5, 1 + r() * 1.5);
    }
    ctx.fillStyle = '#4a4440';
    ctx.beginPath();
    ctx.ellipse(30, 13, 5, 3, 0.2, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#6a625a';
    ctx.beginPath();
    ctx.ellipse(29, 12, 3, 1.6, 0.2, 0, 7);
    ctx.fill();
  });
  // kleine Blutspritzer am Boden
  for (let v = 0; v < 3; v++) {
    make(scene, `fx_splat${v}`, 20, 10, (ctx) => {
      const r = rnd(100 + v * 37);
      ctx.fillStyle = 'rgba(80,6,6,0.75)';
      ctx.beginPath();
      ctx.ellipse(10, 5, 4 + r() * 2, 2 + r(), 0, 0, 7);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = `rgba(${70 + r() * 40},4,4,${0.5 + r() * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(2 + r() * 16, 1.5 + r() * 7, 0.6 + r() * 1.6, 0.4 + r() * 0.9, 0, 0, 7);
        ctx.fill();
      }
    });
  }
  // Holzsplitter (Partikel) und Wrackteile
  make(scene, 'fx_splinter', 8, 3, (ctx) => {
    ctx.fillStyle = '#7a5a36';
    ctx.fillRect(0, 0, 8, 3);
    ctx.fillStyle = '#a07a4a';
    ctx.fillRect(0, 0, 8, 1);
  });
  // Erdbrocken beim Einschlag eines Felsens
  make(scene, 'fx_clod', 7, 6, (ctx) => {
    ctx.fillStyle = '#2a1e14';
    ctx.beginPath();
    ctx.moveTo(1, 3);
    ctx.lineTo(3, 0.5);
    ctx.lineTo(6, 1.5);
    ctx.lineTo(6.5, 4);
    ctx.lineTo(3, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6a5036';
    ctx.fillRect(2.4, 1.4, 2.6, 1.6);
  });
  // Spur eines Hiebs: Sichel, nach rechts offen geschlagen
  make(scene, 'fx_slash', 30, 36, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 36);
    g.addColorStop(0, 'rgba(255,250,235,0)');
    g.addColorStop(0.45, 'rgba(255,250,235,0.75)');
    g.addColorStop(0.8, 'rgba(255,250,235,0.95)');
    g.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(4, 1);
    ctx.quadraticCurveTo(38, 10, 14, 35);
    ctx.quadraticCurveTo(29, 13, 4, 1);
    ctx.fill();
  });
  // Spur eines Stoßes: schmaler Strich mit Spitze
  make(scene, 'fx_thrust', 34, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 34, 0);
    g.addColorStop(0, 'rgba(255,250,235,0)');
    g.addColorStop(0.8, 'rgba(255,250,235,0.9)');
    g.addColorStop(1, 'rgba(255,250,235,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(27, 2);
    ctx.lineTo(34, 4);
    ctx.lineTo(27, 6);
    ctx.closePath();
    ctx.fill();
  });
  make(scene, 'fx_wreck', 46, 22, (ctx) => {
    const r = rnd(9);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(23, 15, 21, 6, 0, 0, 7);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(8 + r() * 30, 9 + r() * 8);
      ctx.rotate((r() - 0.5) * 1.6);
      ctx.fillStyle = OUT;
      ctx.fillRect(-9, -2.2, 18, 4.4);
      ctx.fillStyle = r() < 0.5 ? '#4a3626' : '#2c211a';
      ctx.fillRect(-8.3, -1.6, 16.6, 3.2);
      ctx.fillStyle = 'rgba(255,140,60,0.25)';
      ctx.fillRect(-8.3, -1.6, 4 + r() * 6, 1);
      ctx.restore();
    }
    // Radreste
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(30, 13, 6, 3, 0.3, 0.4, 4.2);
    ctx.stroke();
    ctx.strokeStyle = '#3a2a1c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  // Fallengelassene Waffen (liegen flach, Ursprung Mitte)
  make(scene, 'fx_drop_blade', 20, 8, (ctx) => {
    stroke(ctx, [2, 5, 6, 5], '#4a3020', 1.8);
    stroke(ctx, [6, 2.5, 6, 7.5], '#7a6a4a', 1.4);
    fillPoly(ctx, [6.5, 4, 17, 4.3, 19, 5, 17, 5.8, 6.5, 6], '#a8acb0', 0.8);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(7, 4.4, 9, 0.6);
  });
  make(scene, 'fx_drop_axe', 20, 10, (ctx) => {
    stroke(ctx, [2, 7, 16, 5], '#5a3c24', 1.6);
    fillPoly(ctx, [13, 2, 17.5, 1, 18.5, 6.5, 14.5, 7], '#8a8e92', 0.8);
  });
  make(scene, 'fx_drop_spear', 30, 6, (ctx) => {
    stroke(ctx, [1, 3.5, 23, 2.8], '#6a4a2c', 1.4);
    fillPoly(ctx, [22.5, 1.4, 29, 2.8, 22.5, 4.4], '#a8acb0', 0.7);
  });
  make(scene, 'fx_drop_bow', 22, 10, (ctx) => {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, 7);
    ctx.quadraticCurveTo(11, -2, 20, 7);
    ctx.stroke();
    ctx.strokeStyle = '#7a5530';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,210,190,0.7)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(2, 7);
    ctx.lineTo(20, 7);
    ctx.stroke();
  });
  make(scene, 'fx_drop_shield', 16, 10, (ctx) => {
    ctx.fillStyle = OUT;
    ctx.beginPath();
    ctx.ellipse(8, 5, 7.2, 4.2, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#5a3a24';
    ctx.beginPath();
    ctx.ellipse(8, 5, 6.2, 3.4, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#8a8070';
    ctx.beginPath();
    ctx.ellipse(8, 5, 1.6, 1, 0, 0, 7);
    ctx.fill();
  });
  // Schatten eines Geschosses am Boden
  make(scene, 'fx_shadow', 16, 6, (ctx) => {
    ctx.save();
    ctx.scale(1, 0.375);
    ctx.fillStyle = radial(ctx, 8, 8, 8, [
      [0, 'rgba(0,0,0,0.6)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(0, 0, 16, 16);
    ctx.restore();
  });
  // Leuchten unter dem Anführer
  make(scene, 'fx_glow', 64, 32, (ctx) => {
    ctx.save();
    ctx.scale(1, 0.5);
    ctx.fillStyle = radial(ctx, 32, 32, 32, [
      [0, 'rgba(255,220,140,0.9)'],
      [0.45, 'rgba(255,170,60,0.4)'],
      [1, 'rgba(255,120,0,0)'],
    ]);
    ctx.fillRect(0, 0, 64, 64);
    ctx.restore();
  });
  // Lichtstrahl für das Siegesbild
  make(scene, 'fx_ray', 64, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 512, 0, 0);
    g.addColorStop(0, 'rgba(255,220,150,0.55)');
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(30, 512);
    ctx.lineTo(34, 512);
    ctx.lineTo(64, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  });
  // Schlusslicht: rot glühende Vignette für die Niederlage
  make(scene, 'fx_burn', 640, 360, (ctx) => {
    const g = ctx.createRadialGradient(320, 180, 90, 320, 180, 380);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.7, 'rgba(90,14,4,0.45)');
    g.addColorStop(1, 'rgba(150,30,6,0.8)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 360);
  });
  ensureWarBanner(scene, 'menschen');
  ensureWarBanner(scene, 'orks');
  ensureWarBanner(scene, 'menschen', true);
  ensureWarBanner(scene, 'orks', true);
}

/** Hängendes Kriegsbanner einer Fraktion (zerrissen = besiegt). */
export function ensureWarBanner(scene: Phaser.Scene, f: Faction, torn = false): string {
  const key = `fx_banner_${f}${torn ? '_t' : ''}`;
  make(scene, key, 96, 236, (ctx) => {
    const human = f === 'menschen';
    // Querstange mit Knäufen und Kordel
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(4, 12);
    ctx.lineTo(92, 12);
    ctx.stroke();
    ctx.strokeStyle = human ? '#6a4a2a' : '#3a2a1c';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    for (const x of [5, 91]) {
      ctx.fillStyle = OUT;
      ctx.beginPath();
      ctx.arc(x, 12, 5.5, 0, 7);
      ctx.fill();
      ctx.fillStyle = human ? '#c9a45c' : '#8a8a86';
      ctx.beginPath();
      ctx.arc(x, 12, 4, 0, 7);
      ctx.fill();
    }
    // Tuch
    const r = rnd(human ? 5 : 11);
    const top = 14;
    const bot = 222;
    const pts: number[] = [12, top, 84, top, 84, bot - 30];
    if (human) pts.push(48, bot, 12, bot - 30);
    else pts.push(72, bot - 4, 62, bot - 28, 48, bot - 2, 34, bot - 26, 22, bot - 6, 12, bot - 30);
    if (torn) {
      // ausgefranster Rand und Riss
      for (let i = 2; i < pts.length; i += 2)
        if (pts[i + 1] > top + 40) {
          pts[i] += (r() - 0.5) * 10;
          pts[i + 1] -= r() * 26;
        }
    }
    const g = ctx.createLinearGradient(12, 0, 84, 0);
    if (human) {
      g.addColorStop(0, '#5a1410');
      g.addColorStop(0.5, '#8a2418');
      g.addColorStop(1, '#4a100c');
    } else {
      g.addColorStop(0, '#1c1a14');
      g.addColorStop(0.5, '#34301f');
      g.addColorStop(1, '#16140f');
    }
    fillPoly(ctx, pts, g, 3);
    // Falten
    for (let i = 0; i < 5; i++) {
      const x = 20 + i * 14 + r() * 4;
      const fg = ctx.createLinearGradient(x - 4, 0, x + 4, 0);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(0.5, 'rgba(0,0,0,0.25)');
      fg.addColorStop(1, 'rgba(255,255,255,0.05)');
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = fg;
      ctx.fillRect(x - 4, top, 8, bot - top);
      ctx.restore();
    }
    // Saum
    ctx.strokeStyle = human ? 'rgba(201,164,92,0.85)' : 'rgba(140,40,24,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(17, top + 6);
    ctx.lineTo(79, top + 6);
    ctx.stroke();
    // Wappen
    ctx.save();
    ctx.translate(48, 86);
    if (human) {
      // Schild mit gekreuzten Schwertern und Sonne
      fillPoly(ctx, [-20, -24, 20, -24, 20, 4, 0, 26, -20, 4], '#c9a45c', 2);
      fillPoly(ctx, [-16, -20, 16, -20, 16, 3, 0, 21, -16, 3], '#2a2a40', 0);
      ctx.fillStyle = '#e0c27a';
      ctx.beginPath();
      ctx.arc(0, -6, 6, 0, 7);
      ctx.fill();
      for (let a = 0; a < 8; a++) {
        const c = Math.cos((a * Math.PI) / 4);
        const s = Math.sin((a * Math.PI) / 4);
        stroke(ctx, [c * 8, -6 + s * 8, c * 12, -6 + s * 12], '#e0c27a', 1.6, false);
      }
      stroke(ctx, [-10, 14, 10, -2], '#d8d8d8', 2);
      stroke(ctx, [10, 14, -10, -2], '#d8d8d8', 2);
    } else {
      // Schädel mit Hauern über roter Hand
      ctx.fillStyle = 'rgba(150,26,14,0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 22, 26, 0, 0, 7);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-14 + i * 7, -26 + (i % 2) * 4, 4, 16);
      }
      ctx.fillStyle = OUT;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 15, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#d8ccb0';
      ctx.beginPath();
      ctx.ellipse(0, -1, 13.5, 13.5, 0, 0, 7);
      ctx.fill();
      ctx.fillRect(-8, 8, 16, 9);
      ctx.fillStyle = OUT;
      ctx.beginPath();
      ctx.ellipse(-5.5, -2, 4, 3.4, 0.3, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(5.5, -2, 4, 3.4, -0.3, 0, 7);
      ctx.fill();
      ctx.fillRect(-1, 3, 2, 4);
      fillPoly(ctx, [-7, 12, -11, 2, -5, 10], '#f0e8d0', 1);
      fillPoly(ctx, [7, 12, 11, 2, 5, 10], '#f0e8d0', 1);
    }
    ctx.restore();
    // Schmutz und Abnutzung
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.18})`;
      ctx.fillRect(14 + r() * 68, top + r() * (bot - top - 30), 2 + r() * 4, 1 + r() * 3);
    }
    if (torn) {
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(20 + r() * 56, 120 + r() * 70, 2 + r() * 5, 3 + r() * 6, r(), 0, 7);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(20,10,6,0.35)';
      ctx.fillRect(12, 140, 72, 90);
    }
  });
  return key;
}

/** Welche Waffe ein Gefallener fallen lässt (oder null). */
export function droppedWeapon(l: Loadout): string | null {
  if (l.base === 'geraet') return null;
  if (l.ranged === 'langbogen' || l.ranged === 'armbrust' || l.ranged === 'reiterbogen' || l.ranged === 'reiterarmbrust')
    return 'fx_drop_bow';
  if (l.weapon === 'speer' || l.weapon === 'lanze') return 'fx_drop_spear';
  if (l.weapon === 'axt') return 'fx_drop_axe';
  return 'fx_drop_blade';
}
