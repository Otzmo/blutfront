// Gemaltes Bild für das Hauptmenü: glühender Himmel, Berge, brennende Burg links, Orklager rechts,
// davor die Ebene, auf der sich die Heere gegenüberstehen. Alles mit Canvas, keine Bilddateien.
import Phaser from 'phaser';
import { H, W } from './iso';

type Ctx = CanvasRenderingContext2D;

function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Bergkette als Silhouette: zufällige Gipfel zwischen y0 und y0 - hmax. */
function ridge(ctx: Ctx, r: () => number, y0: number, hmax: number, step: number, fill: string | CanvasGradient, jag = 0.5) {
  ctx.beginPath();
  ctx.moveTo(0, H);
  let x = 0;
  let y = y0 - r() * hmax;
  ctx.lineTo(0, y);
  while (x < W) {
    x += step * (0.5 + r());
    const peak = r() < 0.3;
    y = y0 - (peak ? hmax * (0.6 + r() * 0.4) : hmax * r() * jag);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export const MENU_HORIZON = 360;
/** Lichtpunkte im Bild (für flackernde Lichter): Burgbrand, Lagerfeuer, Fenster. */
export const MENU_FIRES: [number, number, number][] = [
  [108, 214, 1.4], // brennender Turm
  [1120, 338, 1],
  [1185, 344, 0.8],
  [1245, 334, 0.9],
  [1085, 350, 0.7], // Lagerfeuer der Orks
];

export function ensureMenuBackdrop(scene: Phaser.Scene): string {
  const key = 'menu_backdrop';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const r = rnd(1913);
  const HZ = MENU_HORIZON;

  // Himmel: fast schwarz oben, glühend am Horizont
  const sky = ctx.createLinearGradient(0, 0, 0, HZ + 40);
  sky.addColorStop(0, '#07040a');
  sky.addColorStop(0.45, '#1c0a0e');
  sky.addColorStop(0.8, '#5a1c0e');
  sky.addColorStop(1, '#a8441a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HZ + 40);
  // tiefe Sonne hinter Wolken
  ctx.fillStyle = radial(ctx, W * 0.56, HZ - 10, 420, [
    [0, 'rgba(255,170,80,0.75)'],
    [0.15, 'rgba(240,110,40,0.5)'],
    [0.5, 'rgba(160,40,16,0.2)'],
    [1, 'rgba(80,10,10,0)'],
  ]);
  ctx.fillRect(0, 0, W, HZ + 40);
  ctx.fillStyle = radial(ctx, W * 0.56, HZ - 6, 46, [
    [0, 'rgba(255,230,170,0.95)'],
    [1, 'rgba(255,160,80,0)'],
  ]);
  ctx.fillRect(0, 0, W, HZ + 40);
  // Licht hinter dem Titel: zieht den Blick nach oben
  ctx.fillStyle = radial(ctx, W / 2, 86, 330, [
    [0, 'rgba(255,120,50,0.42)'],
    [0.35, 'rgba(200,50,20,0.22)'],
    [1, 'rgba(90,10,10,0)'],
  ]);
  ctx.fillRect(0, 0, W, HZ);
  // Rauchwolken: weiche Ballen in Schichten, unten vom Feuer angeleuchtet
  for (let i = 0; i < 26; i++) {
    const cy = 30 + r() * (HZ - 90);
    const cx = r() * W;
    const cw = 160 + r() * 260;
    const near = cy / HZ;
    for (let k = 0; k < 14; k++) {
      const bx = cx + (r() - 0.5) * cw;
      const by = cy + (r() - 0.6) * cw * 0.12;
      const br = cw * (0.1 + r() * 0.12);
      ctx.fillStyle = radial(ctx, bx, by, br, [
        [0, `rgba(${22 + near * 26},${10 + near * 8},12,${0.5 + r() * 0.25})`],
        [0.7, `rgba(${22 + near * 26},${10 + near * 8},12,0.25)`],
        [1, 'rgba(20,8,10,0)'],
      ]);
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
      // Unterkante glüht
      ctx.fillStyle = radial(ctx, bx, by + br * 0.55, br * 0.7, [
        [0, `rgba(${210 + r() * 40},${70 + near * 60},30,${0.1 + near * 0.22})`],
        [1, 'rgba(200,60,20,0)'],
      ]);
      ctx.fillRect(bx - br, by - br * 0.2, br * 2, br * 1.5);
    }
  }
  // Sterne ganz oben
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(255,240,220,${r() * 0.35})`;
    ctx.fillRect(r() * W, r() * 110, 1.2, 1.2);
  }

  // Ferne Berge, dunstig
  ridge(ctx, r, HZ - 30, 120, 60, 'rgba(60,22,24,0.85)', 0.6);
  // Vulkan rechts (Aschberge) mit Glut
  ctx.fillStyle = '#2a1214';
  ctx.beginPath();
  ctx.moveTo(880, HZ);
  ctx.lineTo(1040, 150);
  ctx.lineTo(1080, 146);
  ctx.lineTo(1250, HZ);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = radial(ctx, 1060, 148, 90, [
    [0, 'rgba(255,120,30,0.8)'],
    [0.4, 'rgba(200,50,10,0.3)'],
    [1, 'rgba(120,20,0,0)'],
  ]);
  ctx.fillRect(960, 60, 200, 200);
  // Lavaadern
  ctx.strokeStyle = 'rgba(255,110,30,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(1050 + i * 8, 152);
    let x = 1050 + i * 8;
    let y = 152;
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.4) * 14 + (i - 1.5) * 3;
      y += 14 + r() * 8;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Nähere Berge
  const mg = ctx.createLinearGradient(0, HZ - 80, 0, HZ + 20);
  mg.addColorStop(0, '#1e0e10');
  mg.addColorStop(1, '#120a0a');
  ridge(ctx, r, HZ + 8, 70, 44, mg, 0.45);

  // Linker Hügel mit Burg
  ctx.fillStyle = '#0e0809';
  ctx.beginPath();
  ctx.moveTo(0, HZ + 30);
  ctx.quadraticCurveTo(80, 230, 190, 236);
  ctx.quadraticCurveTo(320, 240, 420, HZ + 20);
  ctx.lineTo(0, HZ + 40);
  ctx.closePath();
  ctx.fill();
  const castle = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#0b0607';
    ctx.fillRect(x, y - h, w, h);
    for (let k = 0; k < w; k += 6) ctx.fillRect(x + k, y - h - 5, 3.5, 5);
  };
  castle(40, 240, 160, 26); // Mauer
  castle(26, 244, 28, 74);
  castle(100, 240, 30, 96);
  castle(180, 242, 26, 62);
  castle(142, 240, 18, 48);
  // Spitzdach
  ctx.fillStyle = '#0b0607';
  ctx.beginPath();
  ctx.moveTo(96, 144);
  ctx.lineTo(115, 108);
  ctx.lineTo(134, 144);
  ctx.fill();
  // erleuchtete Fenster
  for (const [x, y] of [
    [36, 200],
    [42, 214],
    [110, 170],
    [118, 190],
    [188, 210],
    [70, 226],
    [156, 226],
  ] as const) {
    ctx.fillStyle = 'rgba(255,190,90,0.9)';
    ctx.fillRect(x, y, 2.5, 4);
    ctx.fillStyle = radial(ctx, x + 1, y + 2, 8, [
      [0, 'rgba(255,160,60,0.35)'],
      [1, 'rgba(255,120,40,0)'],
    ]);
    ctx.fillRect(x - 8, y - 8, 18, 20);
  }
  // Feuerschein des brennenden Turms
  ctx.fillStyle = radial(ctx, 110, 200, 110, [
    [0, 'rgba(255,130,40,0.45)'],
    [1, 'rgba(255,80,20,0)'],
  ]);
  ctx.fillRect(0, 90, 240, 220);

  // Orklager rechts: spitze Palisade und Zelte auf einer Anhöhe
  ctx.fillStyle = '#0d0808';
  ctx.beginPath();
  ctx.moveTo(1000, HZ + 30);
  ctx.quadraticCurveTo(1080, 320, 1150, 322);
  ctx.quadraticCurveTo(1220, 324, W, 310);
  ctx.lineTo(W, HZ + 40);
  ctx.closePath();
  ctx.fill();
  for (let x = 1070; x < W; x += 9 + r() * 5) {
    const base = 330 - Math.sin(((x - 860) / 420) * Math.PI) * 10;
    const h = 14 + r() * 12;
    ctx.beginPath();
    ctx.moveTo(x - 3, base);
    ctx.lineTo(x, base - h);
    ctx.lineTo(x + 3, base);
    ctx.fill();
  }
  for (const [x, w, h] of [
    [1100, 36, 24],
    [1150, 46, 30],
    [1205, 42, 28],
    [1255, 36, 24],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, 330);
    ctx.lineTo(x, 330 - h);
    ctx.lineTo(x + w / 2, 330);
    ctx.fill();
    ctx.strokeStyle = '#0d0808';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 330 - h);
    ctx.lineTo(x - 4, 330 - h - 10);
    ctx.stroke();
  }
  for (const [x, y, k] of MENU_FIRES.slice(1)) {
    ctx.fillStyle = radial(ctx, x, y, 60 * k, [
      [0, 'rgba(255,140,40,0.5)'],
      [1, 'rgba(255,80,20,0)'],
    ]);
    ctx.fillRect(x - 70, y - 70, 140, 140);
  }

  // Ebene mit Dunst, nach vorn dunkler
  const plain = ctx.createLinearGradient(0, HZ, 0, H);
  plain.addColorStop(0, '#3a1a12');
  plain.addColorStop(0.2, '#2a150f');
  plain.addColorStop(0.6, '#1e100b');
  plain.addColorStop(1, '#120a07');
  ctx.fillStyle = plain;
  ctx.fillRect(0, HZ + 18, W, H - HZ);
  // Licht der Sonne auf der Ebene
  ctx.fillStyle = radial(ctx, W * 0.56, HZ + 30, 380, [
    [0, 'rgba(255,120,50,0.28)'],
    [1, 'rgba(120,30,10,0)'],
  ]);
  ctx.save();
  ctx.translate(0, HZ + 30);
  ctx.scale(1, 0.25);
  ctx.translate(0, -(HZ + 30));
  ctx.fillRect(0, 0, W, H * 2);
  ctx.restore();
  // Roter Schein über dem Feld zwischen den Heeren
  ctx.fillStyle = radial(ctx, W / 2, H - 120, 520, [
    [0, 'rgba(170,50,20,0.3)'],
    [1, 'rgba(90,20,10,0)'],
  ]);
  ctx.save();
  ctx.translate(W / 2, H - 120);
  ctx.scale(1, 0.4);
  ctx.translate(-W / 2, -(H - 120));
  ctx.fillRect(0, H - 120 - 600, W, 1200);
  ctx.restore();
  // Bodenstruktur: Furchen, Steine, Gras
  for (let i = 0; i < 2200; i++) {
    const y = HZ + 20 + Math.pow(r(), 0.7) * (H - HZ - 20);
    const d = (y - HZ) / (H - HZ);
    const x = r() * W;
    ctx.fillStyle = `rgba(${40 + r() * 40},${24 + r() * 20},${16 + r() * 12},${0.2 + d * 0.4})`;
    ctx.fillRect(x, y, (2 + r() * 6) * (0.3 + d), (1 + r()) * (0.3 + d));
  }
  for (let i = 0; i < 260; i++) {
    const y = HZ + 30 + r() * (H - HZ - 30);
    const d = (y - HZ) / (H - HZ);
    const x = r() * W;
    ctx.strokeStyle = `rgba(${70 + r() * 40},${50 + r() * 20},30,${0.25 + d * 0.3})`;
    ctx.lineWidth = 0.6 + d;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(x + k * 2 * d, y);
      ctx.lineTo(x + k * 2 * d + (r() - 0.5) * 6 * d, y - (3 + r() * 8) * d);
      ctx.stroke();
    }
  }
  // Zeichen früherer Schlachten: steckende Speere und zerrissene Fahnen in der Mitte
  for (let i = 0; i < 20; i++) {
    const x = 330 + r() * (W - 660);
    const y = HZ + 30 + Math.pow(r(), 0.8) * (H - HZ - 50);
    const d = (y - HZ) / (H - HZ);
    const len = (22 + r() * 18) * (0.5 + d);
    const a = -Math.PI / 2 + (r() - 0.5) * 0.5;
    ctx.strokeStyle = 'rgba(8,5,5,0.9)';
    ctx.lineWidth = 1 + d * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
    if (r() < 0.35) {
      const tx = x + Math.cos(a) * len;
      const ty = y + Math.sin(a) * len;
      ctx.fillStyle = r() < 0.5 ? 'rgba(90,16,12,0.85)' : 'rgba(30,26,20,0.85)';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + 22 * (0.5 + d), ty + 4);
      ctx.lineTo(tx + 14 * (0.5 + d), ty + 12 * (0.5 + d));
      ctx.lineTo(tx + 20 * (0.5 + d), ty + 20 * (0.5 + d));
      ctx.lineTo(tx, ty + 17 * (0.5 + d));
      ctx.fill();
    }
  }
  // Dunstband über dem Horizont
  const mist = ctx.createLinearGradient(0, HZ - 30, 0, HZ + 70);
  mist.addColorStop(0, 'rgba(160,70,40,0)');
  mist.addColorStop(0.5, 'rgba(150,70,46,0.28)');
  mist.addColorStop(1, 'rgba(60,30,20,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, HZ - 30, W, 100);
  // dunkler Vordergrund und Ränder
  const fg = ctx.createLinearGradient(0, H - 200, 0, H);
  fg.addColorStop(0, 'rgba(0,0,0,0)');
  fg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, H - 200, W, 200);
  const vg = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.4, W / 2, H * 0.45, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  tex.refresh();
  return key;
}

/** Bluttropfen für den Titel. */
export function ensureDrip(scene: Phaser.Scene): string {
  const key = 'menu_drip';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 8, 28)!;
  const ctx = tex.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, 28);
  g.addColorStop(0, '#5a0806');
  g.addColorStop(1, '#8a120c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(6, 0);
  ctx.lineTo(5, 20);
  ctx.arc(4, 23, 3.4, -0.3, Math.PI + 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,200,190,0.5)';
  ctx.fillRect(4.6, 4, 0.8, 14);
  tex.refresh();
  return key;
}
