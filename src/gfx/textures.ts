// Alle Grafiken werden zur Laufzeit per Canvas gezeichnet: keine externen Bilddateien.
import Phaser from 'phaser';
import { W, H } from './iso';

type Ctx = CanvasRenderingContext2D;
const OUT = '#09080a';

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx);
  tex.refresh();
}

function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, lw = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, lw = 2) {
  poly(ctx, [x, y, x + w, y, x + w, y + h, x, y + h], fill, lw);
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, w: number, outline = true) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  if (outline) {
    ctx.lineWidth = w + 2;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ell(ctx, x, y, rx, ry, 'rgba(0,0,0,0.5)', 0);
}

function grad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, a: string, b: string) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = radial(ctx, x, y, r, [[0, color], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------------- Menschen ----------------
const STEEL = '#7c838e';
const STEEL_D = '#474c55';
const SKIN_H = '#b8927a';
const WOOD = '#5a3d24';

function halberd(ctx: Ctx) {
  shadow(ctx, 24, 60, 13, 4);
  rect(ctx, 17, 44, 6, 13, '#26242b');
  rect(ctx, 25, 44, 6, 13, '#26242b');
  rect(ctx, 15, 55, 9, 4, '#121114');
  rect(ctx, 25, 55, 9, 4, '#121114');
  poly(ctx, [14, 28, 34, 28, 35, 46, 13, 46], grad(ctx, 13, 28, 35, 46, '#5a606a', '#33363d'));
  poly(ctx, [18, 28, 30, 28, 31, 48, 24, 51, 17, 48], grad(ctx, 17, 28, 31, 50, '#7a1616', '#3e0a0a'));
  line(ctx, 24, 32, 24, 45, '#140808', 2, false);
  line(ctx, 20, 37, 28, 37, '#140808', 2, false);
  ell(ctx, 15, 30, 5, 4, STEEL);
  ell(ctx, 33, 30, 5, 4, STEEL);
  poly(ctx, [31, 31, 38, 35, 37, 40, 30, 37], STEEL_D);
  line(ctx, 38, 61, 38, 5, WOOD, 3);
  poly(ctx, [38, 7, 46, 5, 47, 16, 38, 15], grad(ctx, 38, 5, 47, 16, '#c9cfd6', '#6a717b'));
  poly(ctx, [36, 7, 38, 0, 40, 7], '#c9cfd6', 1.5);
  poly(ctx, [38, 9, 33, 12, 38, 14], '#8d949e', 1.5);
  ell(ctx, 38, 38, 3, 3, SKIN_H, 1.5);
  ell(ctx, 24, 22, 6, 6, SKIN_H);
  rect(ctx, 21, 22, 8, 2, '#1a1414', 0);
  ell(ctx, 24, 18, 7, 5, grad(ctx, 17, 13, 31, 23, '#a3aab4', '#545a63'));
  ell(ctx, 24, 21, 10, 2.5, '#8d949e');
}

function crossbow(ctx: Ctx) {
  shadow(ctx, 24, 60, 13, 4);
  rect(ctx, 17, 45, 6, 12, '#2e2620');
  rect(ctx, 25, 45, 6, 12, '#2e2620');
  rect(ctx, 15, 55, 9, 4, '#121114');
  rect(ctx, 25, 55, 9, 4, '#121114');
  poly(ctx, [12, 26, 22, 26, 19, 52, 10, 49], grad(ctx, 10, 26, 22, 52, '#5c1212', '#2a0808'));
  poly(ctx, [15, 29, 33, 29, 34, 47, 14, 47], grad(ctx, 14, 29, 34, 47, '#4b3a2c', '#2b2119'));
  line(ctx, 15, 42, 33, 42, '#1e1712', 3, false);
  ell(ctx, 24, 21, 8, 8, grad(ctx, 16, 13, 32, 29, '#6a1616', '#300909'));
  ell(ctx, 27, 23, 4, 5, SKIN_H, 1.5);
  rect(ctx, 26, 21, 4, 1.5, '#1a1414', 0);
  line(ctx, 14, 38, 43, 35, WOOD, 3);
  line(ctx, 41, 27, 43, 35, '#9aa2ad', 2);
  line(ctx, 43, 35, 41, 43, '#9aa2ad', 2);
  ctx.beginPath();
  ctx.moveTo(41, 27); ctx.lineTo(33, 35); ctx.lineTo(41, 43);
  ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1; ctx.stroke();
  ell(ctx, 20, 38, 3, 3, SKIN_H, 1.5);
  ell(ctx, 34, 36, 3, 3, SKIN_H, 1.5);
}

function knight(ctx: Ctx) {
  shadow(ctx, 36, 60, 25, 5);
  line(ctx, 17, 38, 9, 50, '#0e0d10', 3);
  for (const [x1, x2] of [[22, 19], [28, 30], [46, 43], [52, 56]]) {
    line(ctx, x1, 44, x2, 58, '#16141a', 4);
    rect(ctx, x2 - 2, 57, 5, 3, '#070607', 0);
  }
  ell(ctx, 37, 40, 21, 10, grad(ctx, 16, 30, 58, 50, '#2a2730', '#0f0e12'));
  poly(ctx, [50, 37, 58, 22, 66, 19, 69, 26, 62, 30, 58, 41], '#1c1a20');
  ell(ctx, 63, 23, 1.5, 1.5, '#b01818', 0);
  poly(ctx, [17, 36, 57, 36, 56, 50, 50, 47, 44, 51, 37, 47, 30, 51, 24, 47, 18, 50], grad(ctx, 17, 36, 57, 50, '#7a1414', '#3a0808'));
  line(ctx, 37, 38, 37, 46, '#140808', 2, false);
  line(ctx, 33, 41, 41, 41, '#140808', 2, false);
  poly(ctx, [28, 16, 42, 16, 43, 34, 27, 34], grad(ctx, 27, 16, 43, 34, '#8d949e', '#3c4048'));
  rect(ctx, 29, 3, 12, 13, grad(ctx, 29, 3, 41, 16, '#a3aab4', '#4b5058'));
  rect(ctx, 34, 8, 7, 2, '#0a0a0a', 0);
  poly(ctx, [31, 4, 24, 0, 20, 7, 30, 8], '#8a1414', 1.5);
  line(ctx, 22, 30, 71, 15, WOOD, 3);
  line(ctx, 62, 18, 71, 15, '#c9cfd6', 3);
  poly(ctx, [25, 19, 34, 19, 34, 30, 29.5, 35, 25, 30], '#26262c');
  line(ctx, 29.5, 20, 29.5, 33, '#7a1414', 2, false);
}

function mortar(ctx: Ctx) {
  shadow(ctx, 32, 44, 26, 5);
  for (const [x, y] of [[6, 40], [11, 42], [8, 36]]) ell(ctx, x, y, 3, 3, '#1b1b1f', 1.5);
  poly(ctx, [10, 30, 46, 25, 51, 33, 14, 38], grad(ctx, 10, 25, 51, 38, '#5a3d24', '#2e1f12'));
  line(ctx, 24, 31, 48, 12, '#1d1d21', 10);
  line(ctx, 30, 26, 33, 29, '#58585e', 2, false);
  line(ctx, 40, 18, 43, 21, '#58585e', 2, false);
  ell(ctx, 48, 12, 5.5, 4, '#0b0b0c');
  glow(ctx, 48, 11, 7, 'rgba(255,120,30,0.9)');
  for (const [x, y] of [[18, 38], [40, 35]]) {
    ell(ctx, x, y, 8, 8, '#3a2618');
    line(ctx, x - 6, y, x + 6, y, '#24170e', 1.5, false);
    line(ctx, x, y - 6, x, y + 6, '#24170e', 1.5, false);
    ell(ctx, x, y, 2, 2, '#1a1a1a', 1);
  }
  // Bedienmannschaft
  rect(ctx, 54, 30, 6, 10, '#3d2e24', 1.5);
  ell(ctx, 57, 26, 3.5, 3.5, SKIN_H, 1.5);
  ell(ctx, 57, 24, 4, 2.5, '#4e1010', 1.5);
}

// ---------------- Orks ----------------
const SKIN_O = '#4f6b2a';
const SKIN_O_D = '#2f4318';
const LEATHER = '#4a3020';
const BONE = '#d9cfb0';

function orkWarrior(ctx: Ctx) {
  shadow(ctx, 24, 60, 15, 4);
  rect(ctx, 14, 45, 8, 12, SKIN_O_D);
  rect(ctx, 26, 45, 8, 12, SKIN_O_D);
  rect(ctx, 12, 55, 11, 4, '#1a120c');
  rect(ctx, 25, 55, 11, 4, '#1a120c');
  poly(ctx, [13, 42, 35, 42, 33, 53, 26, 50, 22, 54, 15, 52], LEATHER);
  poly(ctx, [10, 27, 33, 22, 37, 42, 12, 45], grad(ctx, 10, 22, 37, 45, '#5f7f33', SKIN_O_D));
  ell(ctx, 23, 37, 8, 5, 'rgba(120,150,70,0.35)', 0);
  ell(ctx, 13, 27, 7, 5, '#3a3a3a');
  poly(ctx, [9, 24, 11, 15, 14, 24], BONE, 1.5);
  poly(ctx, [14, 23, 17, 16, 19, 23], BONE, 1.5);
  ell(ctx, 32, 23, 7.5, 6.5, grad(ctx, 25, 17, 39, 29, '#5f7f33', SKIN_O_D));
  rect(ctx, 33, 19, 4, 2, '#ff2a1a', 0);
  glow(ctx, 35, 20, 4, 'rgba(255,40,20,0.6)');
  poly(ctx, [34, 27, 35, 23, 36.5, 27], BONE, 1);
  poly(ctx, [37, 27, 38, 24, 39, 27], BONE, 1);
  poly(ctx, [30, 28, 40, 33, 38, 38, 28, 33], SKIN_O);
  line(ctx, 40, 37, 44, 14, LEATHER, 3);
  poly(ctx, [40, 9, 48, 7, 48, 22, 42, 19], grad(ctx, 40, 7, 48, 22, '#8a8f96', '#4a3a30'));
  ell(ctx, 40, 36, 3.5, 3.5, SKIN_O, 1.5);
}

function orkThrower(ctx: Ctx) {
  shadow(ctx, 24, 60, 13, 4);
  rect(ctx, 16, 46, 7, 11, SKIN_O_D);
  rect(ctx, 26, 46, 7, 11, SKIN_O_D);
  rect(ctx, 14, 55, 10, 4, '#1a120c');
  rect(ctx, 25, 55, 10, 4, '#1a120c');
  poly(ctx, [14, 43, 34, 43, 32, 52, 16, 52], LEATHER);
  poly(ctx, [14, 27, 31, 25, 33, 44, 15, 46], grad(ctx, 14, 25, 33, 46, '#5f7f33', SKIN_O_D));
  poly(ctx, [11, 24, 25, 21, 23, 33, 10, 35], grad(ctx, 10, 21, 25, 35, '#6b5a44', '#3a2e22'));
  ell(ctx, 27, 19, 6.5, 6, grad(ctx, 21, 13, 33, 25, '#5f7f33', SKIN_O_D));
  rect(ctx, 28, 16, 4, 2, '#ff2a1a', 0);
  poly(ctx, [29, 23, 30, 20, 31, 23], BONE, 1);
  poly(ctx, [29, 27, 34, 12, 37, 13, 33, 29], SKIN_O);
  line(ctx, 12, 12, 46, 9, WOOD, 2.5);
  poly(ctx, [43, 6, 48, 9, 43, 12], '#9aa2ad', 1.5);
  ell(ctx, 35, 11, 3, 3, SKIN_O, 1.5);
  // Federn am Speer
  line(ctx, 13, 12, 10, 8, '#7a1414', 2, false);
  line(ctx, 14, 12, 12, 16, '#7a1414', 2, false);
}

function wolfRider(ctx: Ctx) {
  shadow(ctx, 36, 60, 24, 5);
  poly(ctx, [15, 38, 3, 32, 6, 42], '#3a322c');
  for (const [x1, x2] of [[22, 18], [28, 30], [44, 42], [50, 55]]) {
    line(ctx, x1, 44, x2, 58, '#2e2824', 4);
  }
  ell(ctx, 34, 42, 20, 9, grad(ctx, 14, 33, 54, 51, '#5a4e44', '#2a2420'));
  poly(ctx, [18, 35, 22, 29, 25, 34, 29, 28, 32, 34, 36, 29, 39, 34], '#3a322c', 1.5);
  poly(ctx, [49, 34, 62, 29, 70, 34, 66, 38, 70, 40, 62, 44, 51, 43], grad(ctx, 49, 29, 70, 44, '#5a4e44', '#2a2420'));
  poly(ctx, [55, 31, 57, 24, 60, 30], '#3a322c', 1.5);
  line(ctx, 62, 38, 69, 38, BONE, 1, false);
  ell(ctx, 61, 33, 1.5, 1.5, '#ffcc33', 0);
  glow(ctx, 61, 33, 4, 'rgba(255,200,40,0.6)');
  poly(ctx, [27, 20, 40, 18, 42, 35, 27, 36], grad(ctx, 27, 18, 42, 36, '#5f7f33', SKIN_O_D));
  ell(ctx, 41, 15, 5.5, 5, SKIN_O);
  rect(ctx, 42, 13, 3, 1.5, '#ff2a1a', 0);
  poly(ctx, [24, 22, 30, 18, 31, 26], '#3a3a3a', 1.5);
  line(ctx, 40, 24, 50, 6, LEATHER, 2.5);
  poly(ctx, [47, 3, 55, 4, 52, 14, 47, 11], '#8a8f96', 1.5);
}

function troll(ctx: Ctx) {
  shadow(ctx, 48, 91, 32, 7);
  rect(ctx, 30, 66, 14, 23, '#3e4837');
  rect(ctx, 52, 66, 14, 23, '#3e4837');
  rect(ctx, 27, 86, 19, 6, '#262b20');
  rect(ctx, 50, 86, 19, 6, '#262b20');
  poly(ctx, [18, 36, 8, 70, 17, 75, 27, 42], grad(ctx, 8, 36, 27, 75, '#5d6a52', '#2f3829'));
  ell(ctx, 12, 73, 6, 5, '#4c5744');
  poly(ctx, [18, 30, 70, 22, 81, 56, 67, 72, 27, 73, 13, 52], grad(ctx, 13, 22, 81, 73, '#6b785e', '#2f3829'));
  ell(ctx, 47, 56, 18, 12, 'rgba(140,150,115,0.35)', 0);
  // Narben und Moos
  line(ctx, 30, 40, 40, 48, '#3a2420', 2, false);
  line(ctx, 52, 36, 58, 46, '#3a2420', 2, false);
  ell(ctx, 28, 32, 8, 4, 'rgba(60,90,40,0.6)', 0);
  poly(ctx, [26, 66, 67, 66, 63, 79, 52, 75, 44, 80, 30, 78], LEATHER);
  ell(ctx, 70, 30, 10, 8.5, grad(ctx, 60, 22, 80, 38, '#6b785e', '#3e4837'));
  ell(ctx, 74, 28, 2, 1.6, '#ffd23a', 0);
  glow(ctx, 74, 28, 5, 'rgba(255,210,58,0.6)');
  poly(ctx, [73, 35, 75, 30, 77, 35], BONE, 1);
  poly(ctx, [66, 40, 82, 58, 76, 63, 61, 46], grad(ctx, 61, 40, 82, 63, '#5d6a52', '#2f3829'));
  line(ctx, 79, 61, 91, 22, WOOD, 7);
  ell(ctx, 90, 22, 6, 11, grad(ctx, 84, 11, 96, 33, '#6a4a2c', '#2e1f12'));
  for (const [x, y] of [[85, 14], [95, 18], [86, 28], [95, 28]]) poly(ctx, [x - 1.5, y, x, y - 4, x + 1.5, y], BONE, 1);
  ell(ctx, 79, 61, 5, 4.5, '#5d6a52', 1.5);
}

// ---------------- Boden und Effekte ----------------
function tile(ctx: Ctx, base: [number, number, number], seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.beginPath();
  ctx.moveTo(21, 0); ctx.lineTo(42, 11); ctx.lineTo(21, 22); ctx.lineTo(0, 11); ctx.closePath();
  const [r, g, b] = base;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const d = Math.floor((rnd() - 0.5) * 26);
    ctx.fillStyle = `rgba(${r + d},${g + d},${b + d},0.8)`;
    ctx.fillRect(rnd() * 42, rnd() * 22, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  if (rnd() < 0.35) {
    ctx.strokeStyle = 'rgba(10,8,8,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let x = rnd() * 42;
    let y = rnd() * 22;
    ctx.moveTo(x, y);
    for (let i = 0; i < 4; i++) { x += (rnd() - 0.5) * 12; y += (rnd() - 0.5) * 6; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
}

export function createTextures(scene: Phaser.Scene) {
  make(scene, 'h_halberd', 48, 64, halberd);
  make(scene, 'h_xbow', 48, 64, crossbow);
  make(scene, 'h_knight', 72, 64, knight);
  make(scene, 'h_mortar', 64, 48, mortar);
  make(scene, 'o_warrior', 48, 64, orkWarrior);
  make(scene, 'o_thrower', 48, 64, orkThrower);
  make(scene, 'o_wolf', 72, 64, wolfRider);
  make(scene, 'o_troll', 96, 96, troll);

  const tileColors: [number, number, number][] = [[42, 36, 32], [47, 41, 36], [38, 34, 33], [52, 44, 38], [36, 31, 28]];
  tileColors.forEach((c, i) => make(scene, `tile${i}`, 42, 22, (ctx) => tile(ctx, c, 1234 + i * 977)));

  make(scene, 'bolt', 16, 4, (ctx) => {
    line(ctx, 1, 2, 12, 2, '#5a3d24', 1.5, false);
    poly(ctx, [11, 0.5, 16, 2, 11, 3.5], '#c9cfd6', 0);
  });
  make(scene, 'spear', 26, 5, (ctx) => {
    line(ctx, 1, 2.5, 20, 2.5, '#5a3d24', 2, false);
    poly(ctx, [19, 0, 26, 2.5, 19, 5], '#9aa2ad', 0);
  });
  make(scene, 'shell', 12, 12, (ctx) => {
    glow(ctx, 6, 6, 6, 'rgba(255,140,40,0.9)');
    ell(ctx, 6, 6, 3, 3, '#1a1a1a', 1);
  });
  make(scene, 'spark', 16, 16, (ctx) => {
    ctx.fillStyle = radial(ctx, 8, 8, 8, [[0, 'rgba(255,255,230,1)'], [0.4, 'rgba(255,210,120,0.8)'], [1, 'rgba(255,120,0,0)']]);
    ctx.fillRect(0, 0, 16, 16);
  });
  make(scene, 'fire', 32, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 16, 16, 16, [[0, 'rgba(255,235,160,1)'], [0.35, 'rgba(255,120,30,0.85)'], [1, 'rgba(120,20,0,0)']]);
    ctx.fillRect(0, 0, 32, 32);
  });
  make(scene, 'smoke', 48, 48, (ctx) => {
    ctx.fillStyle = radial(ctx, 24, 24, 24, [[0, 'rgba(70,64,62,0.7)'], [1, 'rgba(30,28,28,0)']]);
    ctx.fillRect(0, 0, 48, 48);
  });
  make(scene, 'dust', 32, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 16, 16, 16, [[0, 'rgba(110,95,80,0.6)'], [1, 'rgba(60,50,40,0)']]);
    ctx.fillRect(0, 0, 32, 32);
  });
  make(scene, 'ember', 6, 6, (ctx) => {
    ctx.fillStyle = radial(ctx, 3, 3, 3, [[0, 'rgba(255,200,120,1)'], [1, 'rgba(255,80,0,0)']]);
    ctx.fillRect(0, 0, 6, 6);
  });
  make(scene, 'blooddrop', 6, 6, (ctx) => ell(ctx, 3, 3, 2.5, 2.5, '#7a0a0a', 0));
  make(scene, 'blood', 32, 16, (ctx) => {
    let s = 77;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    ell(ctx, 16, 8, 9, 4, 'rgba(70,4,4,0.85)', 0);
    for (let i = 0; i < 9; i++) ell(ctx, 4 + rnd() * 24, 3 + rnd() * 10, 1 + rnd() * 3, 0.6 + rnd() * 1.5, 'rgba(90,6,6,0.8)', 0);
  });
  make(scene, 'scorch', 64, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 32, 16, 32, [[0, 'rgba(5,4,4,0.85)'], [0.6, 'rgba(15,10,8,0.5)'], [1, 'rgba(0,0,0,0)']]);
    ctx.save(); ctx.scale(1, 0.5); ctx.fillRect(0, 0, 64, 64); ctx.restore();
  });
  make(scene, 'ring', 64, 32, (ctx) => {
    ctx.beginPath(); ctx.ellipse(32, 16, 29, 13, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230,220,200,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  });
  make(scene, 'fog', 256, 128, (ctx) => {
    ctx.save(); ctx.scale(1, 0.5);
    ctx.fillStyle = radial(ctx, 128, 128, 128, [[0, 'rgba(120,110,115,0.22)'], [1, 'rgba(60,55,60,0)']]);
    ctx.fillRect(0, 0, 256, 256); ctx.restore();
  });
  make(scene, 'vignette', W, H, (ctx) => {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'bg', W, H, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120d10');
    g.addColorStop(0.5, '#0d0b0c');
    g.addColorStop(1, '#070606');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // glühender Horizont
    ctx.fillStyle = radial(ctx, W * 0.75, 0, 520, [[0, 'rgba(110,25,10,0.35)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(0, 0, W, H);
    let s = 9;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.025})`;
      ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
  });

  // Deko
  make(scene, 'rock', 24, 16, (ctx) => {
    poly(ctx, [2, 13, 5, 6, 12, 2, 20, 5, 22, 13], grad(ctx, 2, 2, 22, 14, '#5a5450', '#2a2624'), 1.5);
  });
  make(scene, 'skull', 12, 10, (ctx) => {
    ell(ctx, 6, 4.5, 4.5, 4, BONE, 1);
    rect(ctx, 3.5, 7, 5, 2.5, BONE, 1);
    ell(ctx, 4.3, 4.5, 1.1, 1.3, '#111', 0);
    ell(ctx, 7.7, 4.5, 1.1, 1.3, '#111', 0);
  });
  make(scene, 'stake', 14, 30, (ctx) => {
    line(ctx, 7, 29, 7, 4, '#3a2618', 3);
    poly(ctx, [5, 5, 7, 0, 9, 5], '#3a2618', 1);
  });
  make(scene, 'deadtree', 48, 64, (ctx) => {
    line(ctx, 24, 62, 25, 26, '#1e1712', 5);
    line(ctx, 25, 34, 12, 20, '#1e1712', 3);
    line(ctx, 25, 30, 38, 14, '#1e1712', 3);
    line(ctx, 12, 20, 8, 10, '#1e1712', 2);
    line(ctx, 38, 14, 42, 6, '#1e1712', 2);
    line(ctx, 25, 26, 24, 8, '#1e1712', 2.5);
  });
  make(scene, 'banner', 24, 44, (ctx) => {
    line(ctx, 6, 43, 7, 3, '#3a2618', 2.5);
    poly(ctx, [7, 5, 21, 7, 18, 14, 21, 22, 7, 20], '#4a0d0d', 1.5);
  });
  make(scene, 'lock', 16, 18, (ctx) => {
    ctx.beginPath(); ctx.arc(8, 8, 5, Math.PI, 0); ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = 2.5; ctx.stroke();
    rect(ctx, 2, 8, 12, 9, '#8a7a5a', 1.5);
  });
}

export const UNIT_SCALE: Record<string, number> = {
  h_halberd: 0.44, h_xbow: 0.44, h_knight: 0.5, h_mortar: 0.55,
  o_warrior: 0.46, o_thrower: 0.44, o_wolf: 0.52, o_troll: 0.62,
};

export const UNIT_ORIGIN_Y: Record<string, number> = {
  h_halberd: 60 / 64, h_xbow: 60 / 64, h_knight: 60 / 64, h_mortar: 44 / 48,
  o_warrior: 60 / 64, o_thrower: 60 / 64, o_wolf: 60 / 64, o_troll: 91 / 96,
};
