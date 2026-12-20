// Gemalte Flächen für die Nebenbildschirme: Pergament und Schriftrolle, die Ruhmeshalle
// (Steinwand, Säulen, Bögen) und die Banner, die dort hängen (freigeschaltet oder verhüllt).
import Phaser from 'phaser';
import type { BannerId } from '../content/effects';
import { H, W } from './iso';

type Ctx = CanvasRenderingContext2D;
const OUT = '#0b090a';

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx);
  tex.refresh();
  return key;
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

function hex(c: number, k = 1) {
  const r = Math.min(255, ((c >> 16) & 255) * k);
  const g = Math.min(255, ((c >> 8) & 255) * k);
  const b = Math.min(255, (c & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Pergament mit Flecken, Fasern und angesengten Rändern. Unregelmäßiger Umriss. */
function paintParchment(ctx: Ctx, x0: number, y0: number, w: number, h: number, seed: number) {
  const r = rnd(seed);
  // unregelmäßiger Rand
  ctx.save();
  ctx.beginPath();
  const pts: [number, number][] = [];
  const step = 14;
  for (let x = 0; x <= w; x += step) pts.push([x0 + x, y0 + r() * 3]);
  for (let y = step; y <= h; y += step) pts.push([x0 + w - r() * 3, y0 + y]);
  for (let x = w - step; x >= 0; x -= step) pts.push([x0 + x, y0 + h - r() * 3]);
  for (let y = h - step; y > 0; y -= step) pts.push([x0 + r() * 3, y0 + y]);
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.save();
  ctx.translate(3, 4);
  ctx.fill();
  ctx.restore();
  ctx.clip();
  const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  g.addColorStop(0, '#d9c497');
  g.addColorStop(0.5, '#e6d4aa');
  g.addColorStop(1, '#cdb385');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, h);
  // Flecken
  for (let i = 0; i < (w * h) / 1800; i++) {
    const x = x0 + r() * w;
    const y = y0 + r() * h;
    const s = 6 + r() * 30;
    ctx.fillStyle = radial(ctx, x, y, s, [
      [0, `rgba(${120 + r() * 40},${90 + r() * 30},${50},${0.08 + r() * 0.1})`],
      [1, 'rgba(120,90,50,0)'],
    ]);
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // Fasern
  for (let i = 0; i < (w * h) / 120; i++) {
    ctx.fillStyle = `rgba(${90 + r() * 60},${70 + r() * 40},${40},${r() * 0.12})`;
    ctx.fillRect(x0 + r() * w, y0 + r() * h, 1 + r() * 6, 1);
  }
  // angesengte, dunkle Ränder
  const e = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  e.addColorStop(0, 'rgba(70,40,15,0.55)');
  e.addColorStop(0.06, 'rgba(110,70,30,0)');
  e.addColorStop(0.94, 'rgba(110,70,30,0)');
  e.addColorStop(1, 'rgba(70,40,15,0.55)');
  ctx.fillStyle = e;
  ctx.fillRect(x0, y0, w, h);
  const e2 = ctx.createLinearGradient(0, y0, 0, y0 + h);
  e2.addColorStop(0, 'rgba(70,40,15,0.5)');
  e2.addColorStop(Math.min(0.2, 30 / h), 'rgba(110,70,30,0)');
  e2.addColorStop(Math.max(0.8, 1 - 30 / h), 'rgba(110,70,30,0)');
  e2.addColorStop(1, 'rgba(70,40,15,0.5)');
  ctx.fillStyle = e2;
  ctx.fillRect(x0, y0, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(60,35,15,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.stroke();
}

/** Pergamentblatt in beliebiger Größe. */
export function ensureParchment(scene: Phaser.Scene, w: number, h: number, seed = 1): string {
  return make(scene, `parch_${w}x${h}_${seed}`, w + 6, h + 6, (ctx) => paintParchment(ctx, 0, 0, w, h, seed));
}

/** Schriftrolle: Pergament mit zwei gerollten Enden oben und unten. */
export function ensureScroll(scene: Phaser.Scene, w: number, h: number): string {
  return make(scene, `scroll_${w}x${h}`, w + 40, h + 40, (ctx) => {
    paintParchment(ctx, 20, 20, w, h, 7);
    for (const y of [14, h + 20]) {
      const g = ctx.createLinearGradient(0, y - 8, 0, y + 12);
      g.addColorStop(0, '#8a6a40');
      g.addColorStop(0.35, '#e0c898');
      g.addColorStop(0.7, '#a88456');
      g.addColorStop(1, '#5a3e20');
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(14, y - 6, w + 16, 22);
      ctx.fillStyle = g;
      ctx.fillRect(10, y - 8, w + 20, 20);
      ctx.strokeStyle = 'rgba(60,35,15,0.8)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(10, y - 8, w + 20, 20);
      // Holzstab mit Knäufen
      for (const x of [4, w + 36]) {
        ctx.fillStyle = OUT;
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 7, 11, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#5a3a1c';
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 5.5, 9.5, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,220,160,0.35)';
        ctx.beginPath();
        ctx.ellipse(x - 1.5, y - 2, 1.6, 4, 0, 0, 7);
        ctx.fill();
      }
    }
  });
}

/** Rundes Medaillon als Rahmen für ein Bildnis. */
export function ensureMedallion(scene: Phaser.Scene, enemy: boolean): string {
  return make(scene, `medal_${enemy ? 1 : 0}`, 104, 104, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(54, 55, 49, 0, 7);
    ctx.fill();
    const ring = ctx.createLinearGradient(0, 4, 0, 100);
    ring.addColorStop(0, enemy ? '#b06048' : '#f0d890');
    ring.addColorStop(0.5, enemy ? '#5a2018' : '#a07a30');
    ring.addColorStop(1, enemy ? '#8a3a28' : '#d8b860');
    ctx.fillStyle = OUT;
    ctx.beginPath();
    ctx.arc(52, 52, 49, 0, 7);
    ctx.fill();
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(52, 52, 47, 0, 7);
    ctx.fill();
    // Loch in der Mitte: dort sitzt das Bildnis (Hintergrund über ensureMedallionBg)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(52, 52, 38.5, 0, 7);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(52, 52, 39.2, 0, 7);
    ctx.stroke();
    // Nieten
    for (let a = 0; a < 12; a++) {
      const x = 52 + Math.cos((a * Math.PI) / 6) * 43.5;
      const y = 52 + Math.sin((a * Math.PI) / 6) * 43.5;
      ctx.fillStyle = OUT;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, 7);
      ctx.fill();
      ctx.fillStyle = enemy ? '#d08a70' : '#fff0c0';
      ctx.beginPath();
      ctx.arc(x - 0.4, y - 0.4, 1.4, 0, 7);
      ctx.fill();
    }
  });
}

/** Hintergrund im Medaillon (hinter dem Bildnis). */
export function ensureMedallionBg(scene: Phaser.Scene, enemy: boolean): string {
  return make(scene, `medalbg_${enemy ? 1 : 0}`, 80, 80, (ctx) => {
    ctx.fillStyle = radial(
      ctx,
      40,
      30,
      56,
      enemy
        ? [
            [0, '#7a3a2a'],
            [0.6, '#3a1410'],
            [1, '#1a0806'],
          ]
        : [
            [0, '#6a6a7a'],
            [0.6, '#2a2a3a'],
            [1, '#101018'],
          ],
    );
    ctx.beginPath();
    ctx.arc(40, 40, 40, 0, 7);
    ctx.fill();
    ctx.fillStyle = enemy ? 'rgba(255,120,60,0.18)' : 'rgba(255,220,150,0.18)';
    ctx.beginPath();
    ctx.arc(40, 52, 26, 0, 7);
    ctx.fill();
  });
}

/** Wachssiegel (für die gewählte Karte). */
export function ensureSeal(scene: Phaser.Scene, color: number): string {
  return make(scene, `seal_${color.toString(16)}`, 52, 52, (ctx) => {
    const r = rnd(color & 0xffff);
    ctx.beginPath();
    for (let a = 0; a < 20; a++) {
      const d = 21 + r() * 4;
      const t = (a / 20) * Math.PI * 2;
      const x = 26 + Math.cos(t) * d;
      const y = 26 + Math.sin(t) * d;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.save();
    ctx.translate(1.5, 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = hex(color);
    ctx.fill();
    ctx.fillStyle = radial(ctx, 22, 20, 20, [
      [0, 'rgba(255,255,255,0.3)'],
      [1, 'rgba(0,0,0,0.25)'],
    ]);
    ctx.fill();
    ctx.strokeStyle = hex(color, 0.55);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(26, 26, 14, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = hex(color, 1.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(26, 25, 14, Math.PI * 1.1, Math.PI * 1.7);
    ctx.stroke();
    // Schwert im Siegel
    ctx.strokeStyle = hex(color, 0.5);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(26, 15);
    ctx.lineTo(26, 36);
    ctx.moveTo(20, 21);
    ctx.lineTo(32, 21);
    ctx.stroke();
  });
}

/** Ruhmeshalle: Steinwand mit Säulen, Bögen und Boden. */
export function ensureHallBackdrop(scene: Phaser.Scene): string {
  return make(scene, 'hall_bg', W, H, (ctx) => {
    const r = rnd(33);
    ctx.fillStyle = '#16110f';
    ctx.fillRect(0, 0, W, H);
    // Mauersteine
    const bh = 22;
    for (let row = 0; row * bh < H; row++) {
      const off = (row % 2) * 30;
      for (let x = -off; x < W; x += 60) {
        const v = 20 + r() * 16;
        ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 2})`;
        ctx.fillRect(x + 1, row * bh + 1, 58, bh - 2);
        ctx.fillStyle = `rgba(255,220,180,${r() * 0.03})`;
        ctx.fillRect(x + 1, row * bh + 1, 58, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x + 1, row * bh + bh - 4, 58, 3);
      }
    }
    // Bögen oben
    for (let i = 0; i < 4; i++) {
      const cx = (i + 0.5) * (W / 4);
      ctx.strokeStyle = '#0a0706';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(cx, 150, W / 8 - 10, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = '#2e2420';
      ctx.lineWidth = 26;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,200,140,0.08)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, 150, W / 8 - 20, Math.PI, 0);
      ctx.stroke();
    }
    // Säulen
    for (const x of [0, W / 4, W / 2, (W * 3) / 4, W]) {
      const g = ctx.createLinearGradient(x - 22, 0, x + 22, 0);
      g.addColorStop(0, '#0e0a09');
      g.addColorStop(0.35, '#3a302a');
      g.addColorStop(0.6, '#2a221e');
      g.addColorStop(1, '#0c0908');
      ctx.fillStyle = g;
      ctx.fillRect(x - 22, 0, 44, H);
      ctx.fillStyle = '#0a0706';
      ctx.fillRect(x - 28, H - 70, 56, 70);
      ctx.fillRect(x - 28, 140, 56, 14);
    }
    // Boden
    const fl = ctx.createLinearGradient(0, H - 80, 0, H);
    fl.addColorStop(0, '#120c0a');
    fl.addColorStop(1, '#060404');
    ctx.fillStyle = fl;
    ctx.fillRect(0, H - 80, W, 80);
    // Lichtkegel der Fackeln an den Säulen
    for (const x of [W / 4, W / 2, (W * 3) / 4]) {
      ctx.fillStyle = radial(ctx, x, 200, 260, [
        [0, 'rgba(255,150,60,0.22)'],
        [1, 'rgba(255,120,40,0)'],
      ]);
      ctx.fillRect(x - 260, 0, 520, H);
    }
    // Schatten nach unten und an den Rändern
    const vg = ctx.createRadialGradient(W / 2, H * 0.4, H * 0.3, W / 2, H * 0.4, W * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  });
}

/** Kleines Zeichen je Banner (auf dem Tuch). */
function emblem(ctx: Ctx, id: BannerId, c: string) {
  ctx.fillStyle = c;
  ctx.strokeStyle = c;
  ctx.lineWidth = 2.4;
  const P = (pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const L = (pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  };
  switch (id) {
    case 'eiserne_linie':
      P([-9, -9, 9, -9, 9, 2, 0, 10, -9, 2]);
      break;
    case 'blutbanner':
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(9, 2, 0, 9);
      ctx.quadraticCurveTo(-9, 2, 0, -10);
      ctx.fill();
      break;
    case 'sturmbanner':
      P([2, -11, -6, 1, 0, 1, -3, 11, 7, -3, 1, -3]);
      break;
    case 'wolkenschild':
      for (const [x, y, s] of [
        [-5, 2, 5],
        [3, 0, 6],
        [0, -4, 5],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x, y, s, 0, 7);
        ctx.fill();
      }
      break;
    case 'pfahlwall':
      for (const x of [-7, 0, 7]) P([x - 2.5, 9, x, -9, x + 2.5, 9]);
      break;
    case 'falkenauge':
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5.5, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, 7);
      ctx.fill();
      break;
    case 'rabenbanner':
      P([-10, -2, -2, -6, 4, -8, 6, -5, 10, -4, 6, -2, 2, 6, -4, 2]);
      break;
    case 'wetterfahne':
      L([0, 10, 0, -10]);
      P([0, -10, 10, -6, 0, -2]);
      L([-6, 4, 6, 4]);
      break;
    case 'kriegstrommel':
      ctx.beginPath();
      ctx.ellipse(0, -4, 9, 3.5, 0, 0, 7);
      ctx.fill();
      ctx.fillRect(-9, -4, 18, 11);
      L([-12, -12, -4, -6]);
      L([12, -12, 4, -6]);
      break;
    case 'schreckensbanner':
      ctx.beginPath();
      ctx.arc(0, -2, 8, 0, 7);
      ctx.fill();
      ctx.fillRect(-5, 3, 10, 6);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(-3, -3, 2.2, 0, 7);
      ctx.arc(3, -3, 2.2, 0, 7);
      ctx.fill();
      break;
    case 'ahnenbanner':
      P([-10, 6, -10, -6, -5, -1, 0, -9, 5, -1, 10, -6, 10, 6]);
      break;
    case 'ansturmstandarte':
      L([-9, 9, 8, -8]);
      P([8, -8, 2, -7, 7, -2]);
      break;
    case 'rache':
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.quadraticCurveTo(9, -2, 5, 7);
      ctx.quadraticCurveTo(0, 2, 0, 10);
      ctx.quadraticCurveTo(0, 2, -5, 7);
      ctx.quadraticCurveTo(-9, -2, 0, -11);
      ctx.fill();
      break;
    case 'feldscher':
      ctx.fillRect(-3, -10, 6, 20);
      ctx.fillRect(-10, -3, 20, 6);
      break;
    case 'pfeilregen':
      // drei fallende Pfeile
      for (const x of [-7, 0, 7]) {
        L([x, -10, x, 6]);
        P([x - 3, 4, x + 3, 4, x, 10]);
      }
      break;
    case 'baerenbanner':
      // Bärentatze: Ballen und vier Zehen
      ctx.beginPath();
      ctx.ellipse(0, 4, 7, 5.5, 0, 0, 7);
      ctx.fill();
      for (const [x, y] of [
        [-8, -3],
        [-3, -7],
        [3, -7],
        [8, -3],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, 7);
        ctx.fill();
      }
      break;
    case 'schattenbanner':
      // Mondsichel
      ctx.save();
      ctx.beginPath();
      ctx.rect(-20, -20, 40, 40);
      ctx.arc(5, -3, 8.5, 0, Math.PI * 2);
      ctx.clip('evenodd');
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, 7);
      ctx.fill();
      ctx.restore();
      break;
    case 'rostbanner':
      // gesprungener Schild
      P([-9, -9, 9, -9, 9, 2, 0, 10, -9, 2]);
      ctx.strokeStyle = '#000';
      L([-2, -9, 2, -3, -2, 2, 1, 9]);
      break;
    case 'wolfsbanner':
      // Wolfskopf im Profil
      P([-10, 8, -8, -2, -4, -10, -1, -4, 4, -5, 10, 0, 4, 3, 2, 8]);
      break;
    case 'mauerbanner':
      // Zinnen
      P([-10, 10, -10, -8, -6, -8, -6, -3, -2, -3, -2, -8, 2, -8, 2, -3, 6, -3, 6, -8, 10, -8, 10, 10]);
      break;
    case 'fluchbanner':
      // Auge im Dreieck
      ctx.lineWidth = 2;
      L([0, -10, 10, 8, -10, 8, 0, -10]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 4.5, 2.6, 0, 0, 7);
      ctx.fill();
      break;
    case 'bollwerk':
      // Turmschild mit Buckel
      ctx.fillRect(-8, -10, 16, 20);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, 7);
      ctx.fill();
      break;
    case 'hackbeil':
      // Beil
      L([-6, 10, 4, -8]);
      P([1, -11, 10, -6, 7, 2, 2, -4]);
      break;
    case 'speerwald':
      // drei Speerspitzen nebeneinander
      for (const x of [-7, 0, 7]) {
        L([x, 10, x, -4]);
        P([x, -11, x - 3, -4, x + 3, -4]);
      }
      break;
    case 'langbogen':
      // Bogen mit Sehne und Pfeil
      ctx.beginPath();
      ctx.arc(-4, 0, 11, -1.1, 1.1);
      ctx.stroke();
      ctx.lineWidth = 1;
      L([1, -10, 1, 10]);
      ctx.lineWidth = 2;
      L([-8, 0, 10, 0]);
      P([10, 0, 6, -3, 6, 3]);
      break;
    case 'bolzenbanner':
      // Armbrust von vorn
      L([-10, -4, 0, -8, 10, -4]);
      L([0, -8, 0, 10]);
      P([0, -12, -3, -7, 3, -7]);
      break;
    case 'jagdbanner':
      // Jagdhorn
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 2, 7, Math.PI, Math.PI * 2);
      ctx.stroke();
      P([7, 2, 11, -6, 11, 6]);
      break;
    case 'lanzenbanner':
      // gekreuzte Lanzen
      L([-9, 10, 9, -10]);
      L([9, 10, -9, -10]);
      P([9, -10, 4, -9, 8, -5]);
      P([-9, -10, -4, -9, -8, -5]);
      break;
    case 'steppenbanner':
      // Hufeisen
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, -1, 7, 0.4, Math.PI - 0.4, true);
      ctx.stroke();
      break;
    case 'belagerungsbanner':
      // Felsbrocken über einer Schleuder
      ctx.beginPath();
      ctx.arc(0, -5, 5, 0, 7);
      ctx.fill();
      L([-10, 10, 10, 10]);
      L([-6, 10, 6, 2]);
      break;
    case 'glutbanner':
      // Flamme
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.quadraticCurveTo(10, 0, 4, 10);
      ctx.quadraticCurveTo(0, 4, -4, 10);
      ctx.quadraticCurveTo(-10, 0, 0, -11);
      ctx.fill();
      break;
  }
}

/** Hängendes Banner der Ruhmeshalle; verhüllt = noch nicht freigeschaltet. */
export function ensureHallBanner(scene: Phaser.Scene, id: BannerId, color: number, veiled: boolean): string {
  return make(scene, `hb_${id}${veiled ? '_v' : ''}`, 60, 84, (ctx) => {
    // Stange
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(3, 6);
    ctx.lineTo(57, 6);
    ctx.stroke();
    ctx.strokeStyle = '#6a4a2a';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const x of [3, 57]) {
      ctx.fillStyle = '#c9a45c';
      ctx.beginPath();
      ctx.arc(x, 6, 3, 0, 7);
      ctx.fill();
    }
    // Tuch mit Spitze unten
    const pts = [8, 8, 52, 8, 52, 66, 30, 80, 8, 66];
    const g = ctx.createLinearGradient(8, 0, 52, 0);
    g.addColorStop(0, hex(color, 0.6));
    g.addColorStop(0.45, hex(color, 1.05));
    g.addColorStop(1, hex(color, 0.55));
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(201,164,92,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(11, 13);
    ctx.lineTo(49, 13);
    ctx.stroke();
    ctx.save();
    ctx.translate(30, 40);
    const light = ((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255) > 480;
    emblem(ctx, id, light ? 'rgba(40,30,24,0.85)' : 'rgba(240,220,170,0.9)');
    ctx.restore();
    if (veiled) {
      // graues Tuch darüber, mit Falten
      ctx.beginPath();
      ctx.moveTo(5, 4);
      ctx.quadraticCurveTo(30, 0, 55, 4);
      ctx.lineTo(57, 58);
      ctx.quadraticCurveTo(44, 54, 30, 62);
      ctx.quadraticCurveTo(14, 54, 3, 60);
      ctx.closePath();
      const v = ctx.createLinearGradient(3, 0, 57, 0);
      v.addColorStop(0, '#2a2624');
      v.addColorStop(0.25, '#4a4440');
      v.addColorStop(0.5, '#34302c');
      v.addColorStop(0.75, '#4a4440');
      v.addColorStop(1, '#242120');
      ctx.fillStyle = v;
      ctx.globalAlpha = 0.94;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      for (const x of [16, 30, 44]) {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 8);
        ctx.quadraticCurveTo(x + 3, 35, x - 1, 56);
        ctx.stroke();
      }
      // Kordel
      ctx.strokeStyle = '#8a7050';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, 30);
      ctx.quadraticCurveTo(30, 40, 56, 30);
      ctx.stroke();
    }
  });
}
