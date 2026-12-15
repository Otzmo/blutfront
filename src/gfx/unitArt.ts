// Zusammengesetzte Einheitengrafik: Körper + Rüstung + Waffe, je Fraktion eigene Optik.
// Texturen werden erst bei Bedarf gezeichnet (ensureUnitTexture).
import Phaser from 'phaser';
import type { ArmorId, Faction, Loadout, WeaponId } from '../sim/units';
import { hasPavise } from '../sim/units';

type Ctx = CanvasRenderingContext2D;
const OUT = '#09080a';

// ---------------- Zeichenhelfer ----------------
function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(); }
}
function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, lw = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(); }
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, lw = 2) {
  poly(ctx, [x, y, x + w, y, x + w, y + h, x, y + h], fill, lw);
}
function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, w: number, outline = true) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  if (outline) { ctx.lineWidth = w + 2; ctx.strokeStyle = OUT; ctx.stroke(); }
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function arc(ctx: Ctx, x: number, y: number, r: number, a0: number, a1: number, color: string, w: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.lineWidth = w + 2; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
}
function grad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, a: string, b: string) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}
function glow(ctx: Ctx, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function rot(ctx: Ctx, px: number, py: number, ang: number, fn: () => void) {
  ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.translate(-px, -py); fn(); ctx.restore();
}
function shift(ctx: Ctx, dx: number, dy: number, fn: () => void) {
  ctx.save(); ctx.translate(dx, dy); fn(); ctx.restore();
}
function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ell(ctx, x, y, rx, ry, 'rgba(0,0,0,0.5)', 0);
}

// ---------------- Farben ----------------
interface Pal {
  skin: string; skinD: string;
  cloth: string; clothD: string;
  leather: string; wood: string; woodD: string;
  metal: string; metalD: string; metalL: string;
  trim: string; eye: string; bone: string;
  orc: boolean;
}
const PAL: Record<Faction, Pal> = {
  menschen: {
    skin: '#b8927a', skinD: '#7a5e4c', cloth: '#7a1616', clothD: '#3a0909', leather: '#4b3a2c',
    wood: '#5a3d24', woodD: '#2e1f12', metal: '#7c838e', metalD: '#40454d', metalL: '#c9cfd6',
    trim: '#c9a45c', eye: '#1a1414', bone: '#d9cfb0', orc: false,
  },
  orks: {
    skin: '#5f7f33', skinD: '#2c3f16', cloth: '#4a3020', clothD: '#241710', leather: '#3e2a1a',
    wood: '#4a3420', woodD: '#22160c', metal: '#585c63', metalD: '#222428', metalL: '#8a8f96',
    trim: '#7a3a20', eye: '#ff2a1a', bone: '#d9cfb0', orc: true,
  },
};

interface Pose { s: number; a: number }
export const POSES: Record<string, Pose> = {
  idle: { s: 0, a: 0 },
  w1: { s: 1, a: 0 },
  w2: { s: -1, a: 0 },
  atk: { s: 0, a: 1 },
};

// ---------------- Fußtruppen ----------------
function footLegs(ctx: Ctx, P: Pal, armor: ArmorId, s: number) {
  const leg = armor === 'schwer' ? grad(ctx, 0, 44, 0, 57, P.metal, P.metalD) : armor === 'mittel' ? '#4a4e56' : P.orc ? P.skinD : '#26242b';
  const boot = armor === 'schwer' ? P.metalD : '#121114';
  const w = P.orc ? 8 : 6;
  const x1 = P.orc ? 15 : 17;
  const x2 = P.orc ? 26 : 25;
  const lx = x1 + s * 2;
  const rx = x2 - s * 2;
  rect(ctx, lx, 44 - (s > 0 ? 1 : 0), w, 13, leg);
  rect(ctx, rx, 44 - (s < 0 ? 1 : 0), w, 13, leg);
  rect(ctx, lx - 2, 55 - (s > 0 ? 1 : 0), w + 3, 4, boot);
  rect(ctx, rx, 55 - (s < 0 ? 1 : 0), w + 3, 4, boot);
}

function footTorso(ctx: Ctx, P: Pal, armor: ArmorId) {
  const T = P.orc ? [10, 27, 35, 23, 37, 45, 11, 47] : [14, 28, 34, 28, 35, 47, 13, 47];
  if (armor === 'leicht') {
    if (P.orc) {
      poly(ctx, T, grad(ctx, 10, 23, 37, 47, '#5f7f33', P.skinD));
      line(ctx, 13, 30, 33, 42, P.leather, 3, false); // Gurt
      poly(ctx, [12, 41, 36, 40, 35, 52, 27, 49, 22, 53, 14, 51], P.leather);
    } else {
      poly(ctx, T, grad(ctx, 13, 28, 35, 47, '#9a8262', '#4e3e2c'));
      for (const y of [33, 38, 43]) line(ctx, 15, y, 34, y, 'rgba(30,22,14,0.6)', 1, false);
      line(ctx, 16, 29, 32, 45, P.cloth, 3, false); // Schärpe
      poly(ctx, [13, 44, 35, 44, 34, 52, 14, 52], '#5a4632');
    }
  } else if (armor === 'mittel') {
    poly(ctx, T, grad(ctx, 12, 26, 36, 47, '#6a6e76', '#34373d'));
    ctx.fillStyle = 'rgba(20,20,24,0.6)';
    for (let y = 30; y < 46; y += 3) for (let x = 15 + ((y / 3) % 2); x < 34; x += 3) ctx.fillRect(x, y, 1, 1);
    if (P.orc) {
      poly(ctx, [15, 30, 30, 28, 31, 50, 24, 47, 16, 50], grad(ctx, 15, 28, 31, 50, '#4a2a18', '#24140c'));
      line(ctx, 17, 36, 29, 34, P.trim, 1.5, false);
    } else {
      poly(ctx, [18, 29, 30, 29, 31, 50, 24, 53, 17, 50], grad(ctx, 17, 29, 31, 52, P.cloth, P.clothD));
      line(ctx, 24, 33, 24, 45, '#140808', 2, false);
      line(ctx, 20, 38, 28, 38, '#140808', 2, false);
    }
  } else {
    poly(ctx, T, grad(ctx, 12, 26, 36, 47, P.metalL, P.metalD));
    line(ctx, 15, 37, 34, 37, P.metalD, 1.5, false);
    line(ctx, 24, 29, 24, 46, P.orc ? '#1a1a1e' : '#9aa2ad', 1, false);
    poly(ctx, [13, 44, 35, 44, 34, 53, 14, 53], grad(ctx, 13, 44, 35, 53, P.metal, P.metalD));
    if (!P.orc) poly(ctx, [21, 30, 27, 30, 27, 52, 24, 55, 21, 52], grad(ctx, 21, 30, 27, 54, P.cloth, P.clothD), 1.5);
    else for (const [x, y] of [[15, 31], [31, 29]]) poly(ctx, [x - 2, y, x, y - 5, x + 2, y], P.metalL, 1);
  }
  // Schultern
  const sh = armor === 'schwer' ? P.metal : armor === 'mittel' ? '#5a5e66' : P.orc ? P.skin : '#4a3a2c';
  const big = armor === 'schwer' ? 6 : 5;
  ell(ctx, P.orc ? 12 : 15, P.orc ? 28 : 30, big, big - 1, sh);
  if (armor === 'schwer' && P.orc) { poly(ctx, [7, 25, 9, 15, 12, 25], P.metalL, 1.5); poly(ctx, [12, 24, 14, 16, 16, 24], P.metalL, 1.5); }
}

function footHead(ctx: Ctx, P: Pal, armor: ArmorId) {
  if (P.orc) {
    const hx = 30;
    const hy = 20;
    ell(ctx, hx, hy, 7.5, 6.5, grad(ctx, hx - 7, hy - 6, hx + 7, hy + 6, '#5f7f33', P.skinD));
    poly(ctx, [hx - 1, hy + 4, hx + 9, hy + 8, hx + 7, hy + 12, hx - 3, hy + 9], P.skin);
    poly(ctx, [hx + 2, hy + 6, hx + 3, hy + 2, hx + 4.5, hy + 6], P.bone, 1);
    poly(ctx, [hx + 6, hy + 7, hx + 7, hy + 3.5, hx + 8, hy + 7], P.bone, 1);
    if (armor === 'leicht') {
      rect(ctx, hx + 1, hy - 2, 4, 2, P.eye, 0);
      glow(ctx, hx + 3, hy - 1, 4, 'rgba(255,40,20,0.6)');
      poly(ctx, [hx - 6, hy - 4, hx - 3, hy - 13, hx, hy - 5], '#1a1410', 1.5); // Haarzopf
    } else if (armor === 'mittel') {
      poly(ctx, [hx - 8, hy - 1, hx - 6, hy - 8, hx + 2, hy - 10, hx + 8, hy - 4, hx + 8, hy - 1], grad(ctx, hx - 8, hy - 10, hx + 8, hy, '#6a6e76', '#2a2c30'));
      poly(ctx, [hx - 1, hy - 9, hx, hy - 16, hx + 2, hy - 9], P.metalL, 1);
      rect(ctx, hx + 2, hy + 0, 4, 2, P.eye, 0);
      glow(ctx, hx + 4, hy + 1, 4, 'rgba(255,40,20,0.6)');
    } else {
      poly(ctx, [hx - 8, hy + 4, hx - 8, hy - 6, hx, hy - 10, hx + 8, hy - 6, hx + 9, hy + 3, hx + 4, hy + 6], grad(ctx, hx - 8, hy - 10, hx + 9, hy + 6, '#4a4e56', '#141518'));
      rect(ctx, hx + 1, hy - 2, 7, 2, '#060606', 0);
      rect(ctx, hx + 3, hy - 2, 3, 2, P.eye, 0);
      glow(ctx, hx + 4, hy - 1, 5, 'rgba(255,40,20,0.7)');
      poly(ctx, [hx - 6, hy - 6, hx - 14, hy - 12, hx - 9, hy - 3], P.bone, 1.5);
      poly(ctx, [hx + 4, hy - 8, hx + 7, hy - 17, hx + 8, hy - 6], P.bone, 1.5);
    }
    return;
  }
  const hx = 24;
  const hy = 21;
  if (armor === 'leicht') {
    ell(ctx, hx + 1, hy, 6, 6, P.skin);
    rect(ctx, hx + 1, hy - 1, 5, 1.5, P.eye, 0);
    poly(ctx, [hx - 7, hy + 2, hx - 6, hy - 6, hx, hy - 9, hx + 6, hy - 6, hx + 6, hy - 3, hx - 2, hy - 4, hx - 3, hy + 4], grad(ctx, hx - 7, hy - 9, hx + 6, hy + 4, P.cloth, P.clothD));
  } else if (armor === 'mittel') {
    ell(ctx, hx, hy + 1, 7, 6.5, '#5a5e66');
    ell(ctx, hx + 2, hy + 1, 4, 4.5, P.skin, 1.5);
    rect(ctx, hx + 2, hy, 4, 1.5, P.eye, 0);
    ell(ctx, hx, hy - 4, 7, 4.5, grad(ctx, hx - 7, hy - 9, hx + 7, hy, '#a3aab4', '#545a63'));
    ell(ctx, hx, hy - 2, 11, 2.5, '#8d949e');
  } else {
    rect(ctx, hx - 6, hy - 9, 13, 14, grad(ctx, hx - 6, hy - 9, hx + 7, hy + 5, '#b6bcc5', '#4b5058'));
    rect(ctx, hx + 1, hy - 4, 6, 2, '#0a0a0a', 0);
    line(ctx, hx + 4, hy - 1, hx + 4, hy + 4, '#2a2c30', 1, false);
    poly(ctx, [hx - 3, hy - 9, hx - 9, hy - 16, hx - 12, hy - 8, hx - 4, hy - 6], P.cloth, 1.5);
  }
}

const HAND_X = 37;
const HAND_Y = 38;

function shield(ctx: Ctx, P: Pal, x: number, y: number) {
  if (P.orc) {
    ell(ctx, x, y, 8, 9, grad(ctx, x - 8, y - 9, x + 8, y + 9, '#5a4028', '#2a1c10'));
    line(ctx, x - 6, y - 3, x + 6, y - 3, '#1a120a', 1.5, false);
    line(ctx, x - 6, y + 3, x + 6, y + 3, '#1a120a', 1.5, false);
    ell(ctx, x, y, 2.5, 2.5, P.metalL, 1);
    poly(ctx, [x - 1, y - 2, x, y - 6, x + 1, y - 2], P.metalL, 0.5);
  } else {
    poly(ctx, [x - 7, y - 9, x + 7, y - 9, x + 7, y + 2, x, y + 10, x - 7, y + 2], grad(ctx, x - 7, y - 9, x + 7, y + 10, P.cloth, P.clothD));
    line(ctx, x, y - 7, x, y + 7, P.trim, 1.5, false);
    line(ctx, x - 5, y - 3, x + 5, y - 3, P.trim, 1.5, false);
  }
}

function pavise(ctx: Ctx, P: Pal) {
  const x = 30;
  poly(ctx, [x, 24, x + 13, 22, x + 14, 58, x + 1, 59], grad(ctx, x, 22, x + 14, 59, P.orc ? '#4a3a28' : P.cloth, P.orc ? '#201810' : P.clothD));
  line(ctx, x + 7, 25, x + 7.5, 57, P.orc ? P.bone : P.trim, 1.5, false);
  if (P.orc) {
    ell(ctx, x + 7, 36, 3.5, 3, P.bone, 1);
    ell(ctx, x + 6, 36, 0.8, 0.8, '#111', 0);
    ell(ctx, x + 8, 36, 0.8, 0.8, '#111', 0);
  } else {
    line(ctx, x + 3, 33, x + 11, 33, P.trim, 1.5, false);
  }
}

function footWeapon(ctx: Ctx, P: Pal, w: WeaponId, a: number) {
  const hx = HAND_X;
  const hy = HAND_Y;
  const hand = () => ell(ctx, hx, hy, 3, 3, P.orc ? P.skin : P.skin, 1.5);
  const blade = grad(ctx, 0, 0, 10, 20, P.metalL, P.metalD);
  switch (w) {
    case 'kurzschwert':
      rot(ctx, hx, hy, a * 1.3, () => {
        line(ctx, hx, hy + 3, hx, hy - 1, P.leather, 2.5);
        line(ctx, hx - 4, hy - 1, hx + 4, hy - 1, P.trim, 2);
        poly(ctx, [hx - 1.5, hy - 1, hx + 1.5, hy - 1, hx + 1.2, hy - 15, hx, hy - 18, hx - 1.2, hy - 15], blade, 1.2);
      });
      hand();
      break;
    case 'axt':
      rot(ctx, hx, hy, a * 1.3, () => {
        line(ctx, hx, hy + 4, hx + 3, hy - 20, P.wood, 3);
        poly(ctx, [hx + 2, hy - 22, hx + 11, hy - 26, hx + 12, hy - 12, hx + 3, hy - 15], grad(ctx, hx, hy - 26, hx + 12, hy - 12, P.metalL, P.metalD), 1.5);
      });
      hand();
      break;
    case 'schwert':
      rot(ctx, hx, hy, a * 1.2, () => {
        line(ctx, hx, hy + 3, hx, hy - 1, P.leather, 2.5);
        line(ctx, hx - 5, hy - 1, hx + 5, hy - 1, P.trim, 2);
        poly(ctx, [hx - 1.6, hy - 1, hx + 1.6, hy - 1, hx + 1.3, hy - 21, hx, hy - 24, hx - 1.3, hy - 21], blade, 1.2);
      });
      hand();
      break;
    case 'speer':
      rot(ctx, hx, hy, a * 0.9, () => {
        line(ctx, hx - 2, hy + 22, hx + 2, hy - 30, P.wood, 2.5);
        poly(ctx, [hx, hy - 30, hx + 2.5, hy - 38, hx + 5, hy - 30], P.metalL, 1.2);
      });
      hand();
      break;
    case 'hellebarde':
      rot(ctx, hx, hy, a * 0.95, () => {
        line(ctx, hx, hy + 22, hx, hy - 32, P.wood, 3);
        poly(ctx, [hx, hy - 30, hx + 8, hy - 32, hx + 9, hy - 21, hx, hy - 22], grad(ctx, hx, hy - 32, hx + 9, hy - 21, P.metalL, P.metalD));
        poly(ctx, [hx - 2, hy - 30, hx, hy - 38, hx + 2, hy - 30], P.metalL, 1.5);
        poly(ctx, [hx, hy - 28, hx - 5, hy - 25, hx, hy - 23], P.metal, 1.5);
      });
      hand();
      break;
    case 'pike':
      // sehr lang, schräg nach vorne
      rot(ctx, hx, hy, 0.35 + a * 0.7, () => {
        line(ctx, hx, hy + 20, hx, hy - 44, P.wood, 2.5);
        poly(ctx, [hx - 2, hy - 44, hx, hy - 52, hx + 2, hy - 44], P.metalL, 1.2);
      });
      hand();
      break;
    case 'zweihaender':
      rot(ctx, hx - 3, hy, a * 1.25, () => {
        line(ctx, hx - 3, hy + 6, hx - 3, hy - 2, P.leather, 3);
        line(ctx, hx - 9, hy - 2, hx + 3, hy - 2, P.trim, 3);
        poly(ctx, [hx - 5, hy - 3, hx - 1, hy - 3, hx - 1, hy - 34, hx - 3, hy - 38, hx - 5, hy - 34], grad(ctx, hx - 5, hy - 38, hx - 1, hy, P.metalL, P.metalD), 1.5);
      });
      ell(ctx, hx - 5, hy + 1, 3, 3, P.skin, 1.5);
      hand();
      break;
    case 'hammer':
      rot(ctx, hx, hy, a * 1.3, () => {
        line(ctx, hx, hy + 6, hx + 2, hy - 26, P.wood, 3);
        rect(ctx, hx - 4, hy - 32, 13, 8, grad(ctx, hx - 4, hy - 32, hx + 9, hy - 24, P.metalL, P.metalD));
        poly(ctx, [hx + 9, hy - 30, hx + 13, hy - 28, hx + 9, hy - 26], P.metal, 1);
      });
      hand();
      break;
    case 'schleuder':
      rot(ctx, hx - 2, hy - 4, a * 2.2 - 0.4, () => {
        line(ctx, hx - 2, hy - 4, hx + 6, hy - 18, '#6a5a44', 1.2, false);
        line(ctx, hx - 2, hy - 4, hx + 10, hy - 14, '#6a5a44', 1.2, false);
        ell(ctx, hx + 8, hy - 16, 2.5, 2.5, '#8a8580', 1);
      });
      ell(ctx, hx - 2, hy - 4, 3, 3, P.skin, 1.5);
      break;
    case 'kurzbogen':
    case 'langbogen': {
      const big = w === 'langbogen';
      const r = big ? 22 : 14;
      const bx = hx + 2;
      const by = big ? hy - 8 : hy - 6;
      arc(ctx, bx - r * 0.55, by, r, -1.0, 1.0, P.wood, big ? 2.5 : 2);
      const tx = bx - r * 0.55 + r * Math.cos(1.0);
      const ty1 = by - r * Math.sin(1.0);
      const ty2 = by + r * Math.sin(1.0);
      const pull = a ? 0 : 7;
      ctx.beginPath();
      ctx.moveTo(tx, ty1); ctx.lineTo(tx - pull, by); ctx.lineTo(tx, ty2);
      ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1; ctx.stroke();
      if (!a) line(ctx, tx - pull, by, tx + 10, by, '#8a6a4a', 1.2, false);
      ell(ctx, bx + r * 0.45 - 1, by, 3, 3, P.skin, 1.5);
      ell(ctx, tx - pull, by, 2.5, 2.5, P.skin, 1.2);
      break;
    }
    case 'armbrust':
    case 'schwere_armbrust': {
      const heavy = w === 'schwere_armbrust';
      shift(ctx, a ? -3 : 0, a ? -1 : 0, () => {
        line(ctx, 14, 38, heavy ? 46 : 43, 35, P.wood, heavy ? 4 : 3);
        const tip = heavy ? 46 : 43;
        line(ctx, tip - 2, heavy ? 25 : 27, tip, 35, P.metalL, heavy ? 2.5 : 2);
        line(ctx, tip, 35, tip - 2, heavy ? 45 : 43, P.metalL, heavy ? 2.5 : 2);
        ctx.beginPath();
        if (a) { ctx.moveTo(tip - 2, heavy ? 25 : 27); ctx.lineTo(tip - 2, heavy ? 45 : 43); } else { ctx.moveTo(tip - 2, heavy ? 25 : 27); ctx.lineTo(33, 35); ctx.lineTo(tip - 2, heavy ? 45 : 43); }
        ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1; ctx.stroke();
        if (heavy) rect(ctx, tip - 1, 33, 4, 4, P.metalD, 1);
        ell(ctx, 20, 38, 3, 3, P.skin, 1.5);
        ell(ctx, 34, 36, 3, 3, P.skin, 1.5);
      });
      break;
    }
    case 'wurfspeer':
      line(ctx, 11, 44, 17, 22, P.wood, 1.5); // Vorrat auf dem Rücken
      line(ctx, 13, 45, 20, 23, P.wood, 1.5);
      rot(ctx, hx - 4, hy - 8, a * 0.8, () => {
        if (!a) {
          line(ctx, hx - 22, hy - 12, hx + 10, hy - 16, P.wood, 2.5);
          poly(ctx, [hx + 8, hy - 19, hx + 14, hy - 16.5, hx + 8, hy - 13], P.metalL, 1.2);
        }
        ell(ctx, hx - 4, hy - 14, 3, 3, P.skin, 1.5);
      });
      break;
    default:
      hand();
  }
}

/** Nahkampfwaffe eines Schützen: Stangenwaffen auf dem Rücken, sonst am Gürtel. */
function sidearm(ctx: Ctx, P: Pal, w: WeaponId) {
  if (w === 'speer' || w === 'hellebarde' || w === 'pike') {
    const top = w === 'pike' ? 0 : 6;
    line(ctx, 30, 54, 17, top, P.wood, 2);
    poly(ctx, [17, top - 5, 19.5, top + 1, 14.5, top + 1], P.metalL, 1);
    if (w === 'hellebarde') poly(ctx, [15, top + 2, 10, top + 5, 16, top + 7], P.metal, 1);
    return;
  }
  if (w === 'zweihaender') {
    line(ctx, 32, 52, 15, 12, P.metal, 2.5);
    line(ctx, 13, 16, 20, 11, P.woodD, 2);
    return;
  }
  if (w === 'axt' || w === 'hammer') {
    line(ctx, 15, 42, 13, 54, P.wood, 2);
    if (w === 'axt') poly(ctx, [13, 50, 8, 48, 8, 56, 13, 54], P.metal, 1);
    else poly(ctx, [10, 50, 16, 50, 16, 54, 10, 54], P.metal, 1);
    return;
  }
  // Kurzschwert, Schwert: Scheide an der Hüfte
  line(ctx, 16, 43, 11, w === 'schwert' ? 56 : 53, P.woodD, 2.5);
  line(ctx, 15, 41, 18, 44, P.metalL, 1.5);
}

function drawFoot(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  shadow(ctx, 24, 60, P.orc ? 15 : 13, 4);
  if (l.ranged) sidearm(ctx, P, l.weapon);
  footLegs(ctx, P, l.armor, p.s);
  if (!P.orc && l.armor !== 'schwer' && (l.ranged === 'armbrust' || l.ranged === 'schwere_armbrust')) {
    poly(ctx, [12, 26, 22, 26, 19, 52, 10, 49], grad(ctx, 10, 26, 22, 52, P.cloth, P.clothD)); // Umhang
  }
  const shielded = !l.ranged && (l.weapon === 'schwert' || l.weapon === 'speer');
  footTorso(ctx, P, l.armor);
  footHead(ctx, P, l.armor);
  if (shielded) shield(ctx, P, 14, 38);
  footWeapon(ctx, P, l.ranged ?? l.weapon, p.a);
  if (hasPavise(l)) pavise(ctx, P);
}

// ---------------- Reiter ----------------
function mount(ctx: Ctx, P: Pal, armor: ArmorId, s: number, a: number) {
  const off = [s * 3, -s * 3, -s * 3, s * 3];
  if (P.orc) {
    // Wolf
    poly(ctx, [15, 38, 3, 32 + s * 2, 6, 42], '#5a5048');
    [[22, 18], [28, 30], [44, 42], [50, 55]].forEach(([x1, x2], i) => line(ctx, x1, 44, x2 + off[i], 58, '#4a4038', 4));
    ell(ctx, 34, 42, 20, 9, grad(ctx, 14, 33, 54, 51, '#857868', '#3e3630'));
    poly(ctx, [18, 35, 22, 29, 25, 34, 29, 28, 32, 34, 36, 29, 39, 34], '#5a5048', 1.5);
    shift(ctx, a ? 3 : 0, a ? 1 : 0, () => {
      poly(ctx, [49, 34, 62, 29, 70, 34, 66, 38, 70, a ? 44 : 40, 62, 44, 51, 43], grad(ctx, 49, 29, 70, 44, '#857868', '#3e3630'));
      poly(ctx, [55, 31, 57, 24, 60, 30], '#5a5048', 1.5);
      line(ctx, 62, 38, 69, 38, P.bone, 1, false);
      ell(ctx, 61, 33, 1.5, 1.5, '#ffcc33', 0);
      glow(ctx, 61, 33, 4, 'rgba(255,200,40,0.6)');
      if (armor === 'schwer') poly(ctx, [52, 31, 62, 27, 64, 32, 54, 36], grad(ctx, 52, 27, 64, 36, P.metal, P.metalD), 1.5);
    });
    if (armor !== 'leicht') poly(ctx, [20, 36, 48, 34, 50, 46, 22, 48], grad(ctx, 20, 34, 50, 48, armor === 'schwer' ? P.metal : '#4a3020', armor === 'schwer' ? P.metalD : '#24140c'), 1.5);
    if (armor === 'schwer') for (const x of [26, 34, 42]) poly(ctx, [x - 2, 35, x, 29, x + 2, 35], P.metalL, 1);
    return;
  }
  // Pferd
  line(ctx, 17, 38, 9, 50, '#1e140e', 3);
  [[22, 19], [28, 30], [46, 43], [52, 56]].forEach(([x1, x2], i) => {
    line(ctx, x1, 44, x2 + off[i], 58, i % 3 === 0 ? '#4a3222' : '#3a281c', 4);
    rect(ctx, x2 + off[i] - 2, 57, 5, 3, '#070607', 0);
  });
  ell(ctx, 37, 40, 21, 10, grad(ctx, 16, 30, 58, 50, '#7a5638', '#34221a'));
  poly(ctx, [50, 37, 58, 22, 66, 19, 69, 26, 62, 30, 58, 41], grad(ctx, 50, 19, 69, 41, '#6a4a30', '#3a2618'));
  line(ctx, 52, 34, 59, 21, '#1e140e', 2, false); // Mähne
  ell(ctx, 63, 23, 1.2, 1.2, '#120a08', 0);
  if (armor === 'mittel') {
    poly(ctx, [19, 36, 55, 36, 54, 46, 20, 46], grad(ctx, 19, 36, 55, 46, P.cloth, P.clothD));
  } else if (armor === 'schwer') {
    poly(ctx, [17, 36, 57, 36, 56, 50, 50, 47, 44, 51, 37, 47, 30, 51, 24, 47, 18, 50], grad(ctx, 17, 36, 57, 50, P.cloth, P.clothD));
    line(ctx, 37, 38, 37, 46, P.trim, 1.5, false);
    line(ctx, 33, 41, 41, 41, P.trim, 1.5, false);
    poly(ctx, [56, 24, 64, 19, 68, 24, 60, 29], grad(ctx, 56, 19, 68, 29, P.metalL, P.metalD), 1.5);
  } else {
    rect(ctx, 30, 35, 12, 5, P.leather, 1.5);
  }
}

function rider(ctx: Ctx, P: Pal, armor: ArmorId) {
  const bx = P.orc ? 34 : 35;
  const by = P.orc ? 18 : 16;
  // Oberkörper
  const body = armor === 'schwer' ? grad(ctx, bx - 7, by, bx + 8, by + 18, P.metalL, P.metalD)
    : armor === 'mittel' ? grad(ctx, bx - 7, by, bx + 8, by + 18, '#6a6e76', '#34373d')
      : P.orc ? grad(ctx, bx - 7, by, bx + 8, by + 18, '#5f7f33', P.skinD) : grad(ctx, bx - 7, by, bx + 8, by + 18, '#9a8262', '#4e3e2c');
  poly(ctx, [bx - 7, by, bx + 7, by, bx + 8, by + 18, bx - 8, by + 18], body);
  if (!P.orc && armor !== 'leicht') poly(ctx, [bx - 3, by + 1, bx + 3, by + 1, bx + 3, by + 18, bx - 3, by + 18], grad(ctx, 0, by, 0, by + 18, P.cloth, P.clothD), 1);
  // Kopf
  const hx = bx + (P.orc ? 3 : 0);
  const hy = by - 7;
  if (P.orc) {
    ell(ctx, hx + 1, hy + 1, 6, 5.5, P.skin);
    rect(ctx, hx + 2, hy - 1, 3, 1.5, P.eye, 0);
    poly(ctx, [hx + 3, hy + 5, hx + 4, hy + 2, hx + 5, hy + 5], P.bone, 1);
    if (armor !== 'leicht') poly(ctx, [hx - 6, hy, hx - 4, hy - 6, hx + 3, hy - 8, hx + 7, hy - 3, hx + 7, hy - 1], grad(ctx, hx - 6, hy - 8, hx + 7, hy, armor === 'schwer' ? '#4a4e56' : '#6a6e76', '#1a1b1e'));
    if (armor === 'schwer') poly(ctx, [hx - 3, hy - 6, hx - 8, hy - 14, hx - 1, hy - 7], P.bone, 1.2);
  } else if (armor === 'schwer') {
    rect(ctx, hx - 6, hy - 7, 12, 13, grad(ctx, hx - 6, hy - 7, hx + 6, hy + 6, '#b6bcc5', '#4b5058'));
    rect(ctx, hx, hy - 2, 6, 2, '#0a0a0a', 0);
    poly(ctx, [hx - 3, hy - 7, hx - 10, hy - 13, hx - 13, hy - 5, hx - 4, hy - 4], P.cloth, 1.5);
  } else if (armor === 'mittel') {
    ell(ctx, hx, hy + 1, 6, 6, '#5a5e66');
    ell(ctx, hx + 2, hy + 1, 3.5, 4, P.skin, 1.2);
    ell(ctx, hx, hy - 3, 6.5, 4, grad(ctx, hx - 6, hy - 7, hx + 6, hy, '#a3aab4', '#545a63'));
  } else {
    ell(ctx, hx + 1, hy, 5.5, 5.5, P.skin);
    rect(ctx, hx + 2, hy - 1, 4, 1.5, P.eye, 0);
    poly(ctx, [hx - 6, hy + 2, hx - 5, hy - 5, hx + 1, hy - 8, hx + 6, hy - 5, hx - 1, hy - 4, hx - 2, hy + 3], P.cloth);
  }
}

function riderWeapon(ctx: Ctx, P: Pal, w: WeaponId, a: number) {
  const hx = 42;
  const hy = 26;
  const blade = grad(ctx, 0, 0, 10, 20, P.metalL, P.metalD);
  switch (w) {
    case 'lanze':
      rot(ctx, 22, 30, a * 0.22, () => {
        line(ctx, 18, 31, 72, 15, P.wood, 3);
        poly(ctx, [64, 15, 72, 14.5, 66, 20], P.metalL, 1);
        poly(ctx, [30, 25, 34, 22, 36, 29], P.orc ? P.bone : P.cloth, 1);
      });
      ell(ctx, 32, 28, 3, 3, P.skin, 1.5);
      break;
    case 'saebel':
      rot(ctx, hx, hy, a * 1.4 - 0.2, () => {
        line(ctx, hx, hy + 2, hx, hy - 2, P.leather, 2.5);
        ctx.beginPath(); ctx.moveTo(hx - 1, hy - 2); ctx.quadraticCurveTo(hx + 6, hy - 12, hx + 2, hy - 22);
        ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = P.metalL; ctx.stroke();
      });
      ell(ctx, hx, hy, 3, 3, P.skin, 1.5);
      break;
    case 'reiterbogen': {
      const bx = hx + 4;
      arc(ctx, bx - 8, hy - 4, 14, -1.0, 1.0, P.wood, 2);
      const tx = bx - 8 + 14 * Math.cos(1.0);
      const pull = a ? 0 : 6;
      ctx.beginPath(); ctx.moveTo(tx, hy - 4 - 14 * Math.sin(1.0)); ctx.lineTo(tx - pull, hy - 4); ctx.lineTo(tx, hy - 4 + 14 * Math.sin(1.0));
      ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1; ctx.stroke();
      if (!a) line(ctx, tx - pull, hy - 4, tx + 9, hy - 4, '#8a6a4a', 1.2, false);
      ell(ctx, bx + 5, hy - 4, 2.8, 2.8, P.skin, 1.5);
      break;
    }
    case 'reiterarmbrust':
      shift(ctx, a ? -2 : 0, 0, () => {
        line(ctx, 32, 28, 56, 24, P.wood, 3);
        line(ctx, 54, 17, 56, 24, P.metalL, 2);
        line(ctx, 56, 24, 54, 31, P.metalL, 2);
        ctx.beginPath();
        if (a) { ctx.moveTo(54, 17); ctx.lineTo(54, 31); } else { ctx.moveTo(54, 17); ctx.lineTo(46, 24); ctx.lineTo(54, 31); }
        ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1; ctx.stroke();
        ell(ctx, 38, 27, 3, 3, P.skin, 1.5);
        ell(ctx, 47, 25, 3, 3, P.skin, 1.5);
      });
      break;
    default:
      ell(ctx, hx, hy, 3, 3, P.skin, 1.5);
  }
  void blade;
}

function drawRider(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  shadow(ctx, 36, 60, 24, 5);
  mount(ctx, P, l.armor, p.s, p.a);
  if (l.ranged && l.weapon === 'lanze') { line(ctx, 30, 40, 22, 2, P.wood, 2); poly(ctx, [22, -3, 24.5, 3, 19.5, 3], P.metalL, 1); }
  rider(ctx, P, l.armor);
  if (l.ranged && l.weapon === 'saebel') line(ctx, 30, 34, 24, 44, P.metal, 2);
  riderWeapon(ctx, P, l.ranged ?? l.weapon, p.a);
}

// ---------------- Kriegsgerät ----------------
function wheel(ctx: Ctx, P: Pal, x: number, y: number, r: number, s: number, plated: boolean) {
  ell(ctx, x, y, r, r, plated ? P.metalD : P.woodD);
  ell(ctx, x, y, r - 2, r - 2, plated ? P.metal : P.wood, 1);
  rot(ctx, x, y, s * 0.6, () => {
    line(ctx, x - r + 2, y, x + r - 2, y, P.woodD, 1.5, false);
    line(ctx, x, y - r + 2, x, y + r - 2, P.woodD, 1.5, false);
  });
  ell(ctx, x, y, 2, 2, '#1a1a1a', 1);
}

function crew(ctx: Ctx, P: Pal, x: number, y: number) {
  rect(ctx, x - 3, y, 6, 10, P.orc ? P.leather : '#3d2e24', 1.5);
  ell(ctx, x, y - 3, 3.5, 3.5, P.skin, 1.5);
  if (P.orc) rect(ctx, x + 0.5, y - 4, 2, 1, P.eye, 0);
  else ell(ctx, x, y - 5, 4, 2.2, P.cloth, 1.2);
}

function plates(ctx: Ctx, P: Pal, pts: number[]) {
  poly(ctx, pts, grad(ctx, pts[0], pts[1], pts[4], pts[5], P.metal, P.metalD), 1.5);
  ctx.fillStyle = P.metalL;
  for (let i = 0; i < pts.length; i += 2) ctx.fillRect(pts[i] + (i < 4 ? 2 : -3), pts[i + 1] + (i === 0 || i === 2 ? 2 : -3), 1.5, 1.5);
}

function drawMachine(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  const plated = l.armor === 'schwer';
  switch (l.weapon) {
    case 'steinschleuder': {
      shadow(ctx, 40, 58, 32, 5);
      poly(ctx, [10, 46, 66, 46, 62, 52, 14, 52], grad(ctx, 10, 46, 66, 52, P.wood, P.woodD));
      line(ctx, 22, 46, 34, 20, P.wood, 4);
      line(ctx, 50, 46, 38, 20, P.wood, 4);
      line(ctx, 30, 30, 42, 30, P.woodD, 2);
      // Wurfarm
      rot(ctx, 36, 21, p.a ? 1.9 : 0, () => {
        line(ctx, 36, 21, 12, 30, P.wood, 3.5);
        line(ctx, 36, 21, 50, 14, P.wood, 3.5);
        rect(ctx, 46, 10, 10, 10, P.orc ? '#3a3632' : '#4a4642', 1.5); // Gegengewicht
        if (!p.a) ell(ctx, 12, 32, 4, 4, '#6a6460', 1.2);
      });
      ell(ctx, 36, 21, 2.5, 2.5, P.metalD, 1);
      if (P.orc) { ell(ctx, 50, 14, 3, 2.5, P.bone, 1); poly(ctx, [10, 46, 6, 38, 13, 44], P.bone, 1); }
      if (plated) plates(ctx, P, [14, 40, 60, 40, 62, 47, 12, 47]);
      wheel(ctx, P, 18, 52, 6, p.s, plated);
      wheel(ctx, P, 58, 52, 6, p.s, plated);
      crew(ctx, P, 70, 40);
      break;
    }
    case 'speerschleuder': {
      shadow(ctx, 38, 58, 30, 5);
      poly(ctx, [14, 42, 60, 38, 62, 46, 16, 50], grad(ctx, 14, 38, 62, 50, P.wood, P.woodD));
      line(ctx, 26, 44, 30, 32, P.wood, 3);
      line(ctx, 46, 42, 42, 32, P.wood, 3);
      // Bogenarme
      shift(ctx, 0, 0, () => {
        const pull = p.a ? 0 : 6;
        line(ctx, 52, 30, 46, 18, P.wood, 3);
        line(ctx, 52, 30, 48, 42, P.wood, 3);
        ctx.beginPath(); ctx.moveTo(46, 18); ctx.lineTo(36 + (6 - pull), 30); ctx.lineTo(48, 42);
        ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1.2; ctx.stroke();
        line(ctx, 20, 31, 58, 29, P.woodD, 3);
        if (!p.a) {
          line(ctx, 30, 30, 66, 28, P.wood, 2);
          poly(ctx, [64, 25, 72, 28, 64, 31], P.metalL, 1);
        }
      });
      if (P.orc) poly(ctx, [56, 38, 64, 32, 62, 40], P.bone, 1);
      if (plated) plates(ctx, P, [16, 36, 44, 34, 46, 42, 18, 44]);
      wheel(ctx, P, 22, 50, 6, p.s, plated);
      wheel(ctx, P, 54, 48, 6, p.s, plated);
      crew(ctx, P, 10, 34);
      break;
    }
    case 'kriegswagen': {
      shadow(ctx, 40, 58, 34, 6);
      // Kasten
      poly(ctx, [6, 22, 68, 18, 72, 48, 8, 52], grad(ctx, 6, 18, 72, 52, P.wood, P.woodD));
      for (let x = 14; x < 68; x += 8) line(ctx, x, 21, x + 1, 49, P.woodD, 1.2, false);
      if (P.orc) {
        for (let x = 10; x < 70; x += 9) poly(ctx, [x, 20, x + 2, 10, x + 4, 20], P.wood, 1.2);
        ell(ctx, 40, 34, 5, 4.5, P.bone, 1.2);
        ell(ctx, 38.5, 33.5, 1, 1, '#111', 0);
        ell(ctx, 41.5, 33.5, 1, 1, '#111', 0);
      } else {
        poly(ctx, [30, 26, 46, 25, 46, 40, 38, 45, 30, 40], grad(ctx, 30, 25, 46, 45, P.cloth, P.clothD), 1.5);
        line(ctx, 38, 27, 38, 42, P.trim, 1.5, false);
      }
      if (plated) {
        plates(ctx, P, [8, 30, 26, 29, 27, 46, 9, 48]);
        plates(ctx, P, [50, 27, 70, 26, 71, 44, 51, 45]);
      }
      // Schützen hinter der Brüstung
      for (const x of [22, 52]) {
        ell(ctx, x, 16, 4, 4, P.skin, 1.5);
        if (P.orc) rect(ctx, x + 1, 15, 2, 1, P.eye, 0);
        else ell(ctx, x, 13.5, 4.5, 2.2, '#8d949e', 1.2);
        shift(ctx, p.a ? -2 : 0, 0, () => line(ctx, x - 2, 19, x + 12, 17, P.wood, 2.5));
      }
      wheel(ctx, P, 18, 53, 7, p.s, plated);
      wheel(ctx, P, 60, 51, 7, p.s, plated);
      break;
    }
    case 'streitwagen': {
      shadow(ctx, 40, 58, 34, 5);
      // Zugtier
      const off = [p.s * 3, -p.s * 3, -p.s * 3, p.s * 3];
      if (P.orc) {
        [[50, 48], [55, 56], [64, 62], [68, 72]].forEach(([x1, x2], i) => line(ctx, x1, 44, x2 + off[i], 57, '#2e2824', 3.5));
        ell(ctx, 60, 40, 13, 7, grad(ctx, 47, 33, 73, 47, '#5a4e44', '#2a2420'));
        poly(ctx, [70, 35, 79, 34, 77, 42, 70, 42], '#4a3e34');
        ell(ctx, 75, 36, 1.2, 1.2, '#ffcc33', 0);
      } else {
        [[50, 48], [55, 56], [65, 63], [69, 72]].forEach(([x1, x2], i) => line(ctx, x1, 43, x2 + off[i], 57, '#16141a', 3.5));
        ell(ctx, 60, 39, 13, 7, grad(ctx, 47, 32, 73, 46, '#2a2730', '#0f0e12'));
        poly(ctx, [69, 37, 74, 26, 80, 25, 79, 30, 74, 33, 72, 41], '#1c1a20');
        if (plated) poly(ctx, [72, 27, 79, 25, 79, 30, 74, 32], P.metalL, 1);
      }
      line(ctx, 30, 40, 50, 38, P.woodD, 2);
      // Wagenkasten
      poly(ctx, [12, 28, 34, 26, 36, 46, 14, 48], grad(ctx, 12, 26, 36, 48, P.orc ? P.wood : P.cloth, P.orc ? P.woodD : P.clothD));
      if (plated) plates(ctx, P, [12, 34, 35, 33, 36, 45, 14, 47]);
      // Lenker
      ell(ctx, 24, 18, 4, 4, P.skin, 1.5);
      if (P.orc) rect(ctx, 25, 17, 2, 1, P.eye, 0);
      else ell(ctx, 24, 15.5, 4.5, 2.4, '#8d949e', 1.2);
      rect(ctx, 20, 21, 8, 7, plated ? P.metal : P.leather, 1.5);
      rot(ctx, 28, 24, p.a * 1.2, () => line(ctx, 28, 24, 36, 12, P.metalL, 2));
      // Rad mit Sicheln
      wheel(ctx, P, 22, 50, 8, p.s, plated);
      rot(ctx, 22, 50, p.s * 0.8 + p.a, () => {
        poly(ctx, [22, 50, 6, 46, 4, 50], P.metalL, 1);
        poly(ctx, [22, 50, 38, 54, 40, 50], P.metalL, 1);
      });
      break;
    }
    default:
      break;
  }
}

// ---------------- Texturen ----------------
export function unitTextureKey(faction: Faction, l: Loadout): string {
  return `u_${faction}_${l.weapon}${l.ranged ? `+${l.ranged}` : ''}_${l.armor}`;
}

const SIZE: Record<Loadout['base'], [number, number]> = { fuss: [48, 64], reiter: [72, 64], geraet: [80, 64] };
export const UNIT_SCALE: Record<Loadout['base'], number> = { fuss: 0.44, reiter: 0.5, geraet: 0.7 };
export const UNIT_ORIGIN_Y: Record<Loadout['base'], number> = { fuss: 60 / 64, reiter: 60 / 64, geraet: 58 / 64 };

function drawUnit(ctx: Ctx, faction: Faction, l: Loadout, p: Pose) {
  const P = PAL[faction];
  if (l.base === 'fuss') drawFoot(ctx, P, l, p);
  else if (l.base === 'reiter') drawRider(ctx, P, l, p);
  else drawMachine(ctx, P, l, p);
}

/** Zeichnet bei Bedarf Standbild (`key`) und Animationsstreifen (`key_anim`, Frames idle/w1/w2/atk). */
export function ensureUnitTexture(scene: Phaser.Scene, faction: Faction, l: Loadout): string {
  const key = unitTextureKey(faction, l);
  if (scene.textures.exists(key)) return key;
  const [w, h] = SIZE[l.base];
  const still = scene.textures.createCanvas(key, w, h)!;
  const c0 = still.getContext();
  c0.lineJoin = 'round';
  c0.lineCap = 'round';
  drawUnit(c0, faction, l, POSES.idle);
  still.refresh();

  const names = Object.keys(POSES);
  const anim = scene.textures.createCanvas(`${key}_anim`, w * names.length, h)!;
  const ctx = anim.getContext();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  names.forEach((name, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * w, 0, w, h);
    ctx.clip();
    ctx.translate(i * w, 0);
    drawUnit(ctx, faction, l, POSES[name]);
    ctx.restore();
    anim.add(name, 0, i * w, 0, w, h);
  });
  anim.refresh();
  return key;
}
