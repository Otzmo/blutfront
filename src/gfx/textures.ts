// Alle Grafiken werden zur Laufzeit per Canvas gezeichnet: keine externen Bilddateien.
import Phaser from 'phaser';
import { W, H, PX, PY } from './iso';
import { CELL } from '../core/types';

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

// ---------------- Boden und Effekte ----------------
/** Bodenkachel: ein Feld, 1 Pixel Überlappung gegen Fugen. */
const TW = PX + 1;
const TH = PY + 1;

function tile(ctx: Ctx, base: [number, number, number], seed: number) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.beginPath();
  ctx.rect(0, 0, TW, TH);
  const [r, g, b] = base;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const d = Math.floor((rnd() - 0.5) * 26);
    ctx.fillStyle = `rgba(${r + d},${g + d},${b + d},0.8)`;
    ctx.fillRect(rnd() * TW, rnd() * TH, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  if (rnd() < 0.35) {
    ctx.strokeStyle = 'rgba(10,8,8,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let x = rnd() * TW;
    let y = rnd() * TH;
    ctx.moveTo(x, y);
    for (let i = 0; i < 4; i++) {
      x += (rnd() - 0.5) * 12;
      y += (rnd() - 0.5) * 6;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function createTextures(scene: Phaser.Scene) {
  const tileColors: [number, number, number][] = [
    [42, 36, 32],
    [47, 41, 36],
    [38, 34, 33],
    [52, 44, 38],
    [36, 31, 28],
  ];
  tileColors.forEach((c, i) => make(scene, `tile${i}`, TW, TH, (ctx) => tile(ctx, c, 1234 + i * 977)));

  makeProjectiles(scene);
  makeTerrainTextures(scene);
  make(scene, 'spark', 16, 16, (ctx) => {
    ctx.fillStyle = radial(ctx, 8, 8, 8, [
      [0, 'rgba(255,255,230,1)'],
      [0.4, 'rgba(255,210,120,0.8)'],
      [1, 'rgba(255,120,0,0)'],
    ]);
    ctx.fillRect(0, 0, 16, 16);
  });
  make(scene, 'fire', 32, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 16, 16, 16, [
      [0, 'rgba(255,235,160,1)'],
      [0.35, 'rgba(255,120,30,0.85)'],
      [1, 'rgba(120,20,0,0)'],
    ]);
    ctx.fillRect(0, 0, 32, 32);
  });
  make(scene, 'smoke', 48, 48, (ctx) => {
    ctx.fillStyle = radial(ctx, 24, 24, 24, [
      [0, 'rgba(70,64,62,0.7)'],
      [1, 'rgba(30,28,28,0)'],
    ]);
    ctx.fillRect(0, 0, 48, 48);
  });
  make(scene, 'dust', 32, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 16, 16, 16, [
      [0, 'rgba(110,95,80,0.6)'],
      [1, 'rgba(60,50,40,0)'],
    ]);
    ctx.fillRect(0, 0, 32, 32);
  });
  make(scene, 'ember', 6, 6, (ctx) => {
    ctx.fillStyle = radial(ctx, 3, 3, 3, [
      [0, 'rgba(255,200,120,1)'],
      [1, 'rgba(255,80,0,0)'],
    ]);
    ctx.fillRect(0, 0, 6, 6);
  });
  make(scene, 'blooddrop', 6, 6, (ctx) => ell(ctx, 3, 3, 2.5, 2.5, '#7a0a0a', 0));
  make(scene, 'blood', 32, 16, (ctx) => {
    let s = 77;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    ell(ctx, 16, 8, 9, 4, 'rgba(70,4,4,0.85)', 0);
    for (let i = 0; i < 9; i++) ell(ctx, 4 + rnd() * 24, 3 + rnd() * 10, 1 + rnd() * 3, 0.6 + rnd() * 1.5, 'rgba(90,6,6,0.8)', 0);
  });
  make(scene, 'scorch', 64, 32, (ctx) => {
    ctx.fillStyle = radial(ctx, 32, 16, 32, [
      [0, 'rgba(5,4,4,0.85)'],
      [0.6, 'rgba(15,10,8,0.5)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.save();
    ctx.scale(1, 0.5);
    ctx.fillRect(0, 0, 64, 64);
    ctx.restore();
  });
  make(scene, 'ring', 64, 32, (ctx) => {
    ctx.beginPath();
    ctx.ellipse(32, 16, 29, 13, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230,220,200,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  make(scene, 'fog', 256, 128, (ctx) => {
    ctx.save();
    ctx.scale(1, 0.5);
    ctx.fillStyle = radial(ctx, 128, 128, 128, [
      [0, 'rgba(120,110,115,0.22)'],
      [1, 'rgba(60,55,60,0)'],
    ]);
    ctx.fillRect(0, 0, 256, 256);
    ctx.restore();
  });
  make(scene, 'vignette', W, H, (ctx) => {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  // Heerfarbe: Ring unter jeder Figur (0 = eigenes Heer, 1 = Feind)
  for (const [k, rgb] of [
    ['teamring0', '224,186,96'],
    ['teamring1', '210,60,44'],
  ] as const) {
    make(scene, k, 32, 16, (ctx) => {
      ctx.beginPath();
      ctx.ellipse(16, 8, 14, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb},0.28)`;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = `rgba(${rgb},0.85)`;
      ctx.stroke();
    });
  }
  // Abendlicht: warm von oben rechts, kühl nach unten
  make(scene, 'light', W, H, (ctx) => {
    const g = ctx.createLinearGradient(W, 0, 0, H);
    g.addColorStop(0, 'rgba(255,120,50,0.10)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(30,40,80,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  // Dunkles Land rund um das Schlachtfeld
  make(scene, 'surround', W, H, (ctx) => {
    const cx = W / 2;
    const cy = 370;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.55);
    ctx.fillStyle = radial(ctx, 0, 0, 900, [
      [0, 'rgba(46,36,28,0.95)'],
      [0.55, 'rgba(30,24,20,0.7)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(-W, -H * 2, W * 2, H * 4);
    ctx.restore();
    let s = 21;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      const x = rnd() * W;
      const y = 90 + rnd() * (H - 90);
      ctx.fillStyle = `rgba(${10 + rnd() * 30},${8 + rnd() * 24},${6 + rnd() * 18},${0.25 + rnd() * 0.35})`;
      ctx.fillRect(x, y, 2 + rnd() * 4, 1 + rnd() * 2);
    }
    // tote Grasbüschel
    for (let i = 0; i < 160; i++) {
      const x = rnd() * W;
      const y = 120 + rnd() * (H - 120);
      ctx.strokeStyle = `rgba(${50 + rnd() * 30},${44 + rnd() * 20},${30},0.35)`;
      ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(x + k * 2, y);
        ctx.lineTo(x + k * 2 + (rnd() - 0.5) * 4, y - 3 - rnd() * 4);
        ctx.stroke();
      }
    }
  });
  make(scene, 'bg', W, H, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120d10');
    g.addColorStop(0.5, '#0d0b0c');
    g.addColorStop(1, '#070606');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // glühender Horizont
    ctx.fillStyle = radial(ctx, W * 0.75, 0, 520, [
      [0, 'rgba(110,25,10,0.35)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
    let s = 9;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.025})`;
      ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
  });
}

const BONE = '#d9cfb0';

// ---------------- Geschosse ----------------
function makeProjectiles(scene: Phaser.Scene) {
  make(scene, 'p_arrow', 18, 4, (ctx) => {
    line(ctx, 3, 2, 14, 2, '#6a4a2c', 1.2, false);
    poly(ctx, [14, 0.5, 18, 2, 14, 3.5], '#b0b6be', 0);
    poly(ctx, [0, 0.3, 4, 2, 0, 3.7], '#8a2a1a', 0);
  });
  make(scene, 'p_bolt', 14, 4, (ctx) => {
    line(ctx, 1, 2, 10, 2, '#4a3220', 2, false);
    poly(ctx, [9, 0.3, 14, 2, 9, 3.7], '#c9cfd6', 0);
  });
  make(scene, 'p_spear', 26, 5, (ctx) => {
    line(ctx, 1, 2.5, 20, 2.5, '#5a3d24', 2, false);
    poly(ctx, [19, 0, 26, 2.5, 19, 5], '#9aa2ad', 0);
  });
  make(scene, 'p_stone', 8, 8, (ctx) => ell(ctx, 4, 4, 2.6, 2.4, '#8a8480', 1));
  make(scene, 'p_boulder', 18, 18, (ctx) => {
    poly(ctx, [3, 10, 5, 4, 11, 2, 16, 6, 15, 13, 9, 16, 4, 14], grad(ctx, 3, 2, 16, 16, '#7a746e', '#2a2624'), 1.5);
    line(ctx, 7, 7, 11, 10, 'rgba(20,18,16,0.7)', 1, false);
  });
  make(scene, 'p_ballbolt', 34, 6, (ctx) => {
    line(ctx, 1, 3, 27, 3, '#4a3220', 3, false);
    poly(ctx, [26, 0, 34, 3, 26, 6], '#c9cfd6', 0.5);
    poly(ctx, [0, 0, 6, 3, 0, 6], '#5a1a12', 0);
  });
  make(scene, 'debris', 6, 6, (ctx) => rect(ctx, 1, 1, 4, 3, '#5a524c', 0.5));
  make(scene, 'splash', 32, 16, (ctx) => {
    ctx.save();
    ctx.scale(1, 0.5);
    ctx.fillStyle = radial(ctx, 16, 16, 16, [
      [0, 'rgba(120,140,140,0.7)'],
      [1, 'rgba(40,60,60,0)'],
    ]);
    ctx.fillRect(0, 0, 32, 32);
    ctx.restore();
  });
}

// ---------------- Gelände ----------------
const CW = PX * CELL + 1;
const CH = PY * CELL + 1;

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Rechteckige Zelle, gefüllt durch `paint` (innerhalb des Clips). */
function cellTex(scene: Phaser.Scene, key: string, paint: (ctx: Ctx, rnd: () => number) => void, seed: number) {
  make(scene, key, CW, CH, (ctx) => {
    const rnd = rng(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CW, CH);
    ctx.clip();
    paint(ctx, rnd);
    ctx.restore();
  });
}

function speckle(ctx: Ctx, rnd: () => number, n: number, color: (r: number) => string, sw = 3, sh = 2) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = color(rnd());
    ctx.fillRect(rnd() * CW, rnd() * CH, 1 + rnd() * sw, 1 + rnd() * sh);
  }
}

function makeTerrainTextures(scene: Phaser.Scene) {
  for (let v = 0; v < 2; v++) {
    cellTex(
      scene,
      `ter_forest${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#1d1e16';
        ctx.fillRect(0, 0, CW, CH);
        speckle(ctx, rnd, 90, (r) => `rgba(${40 + r * 20},${44 + r * 20},${28},0.8)`);
        speckle(ctx, rnd, 30, () => 'rgba(70,40,20,0.6)', 4, 1); // Laub
      },
      311 + v * 97,
    );
    cellTex(
      scene,
      `ter_swamp${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#1a2018';
        ctx.fillRect(0, 0, CW, CH);
        for (let i = 0; i < 6; i++) {
          const x = 12 + rnd() * (CW - 24);
          const y = 8 + rnd() * (CH - 16);
          ell(ctx, x, y, 7 + rnd() * 10, 3 + rnd() * 4, 'rgba(14,26,22,0.95)', 0);
          ell(ctx, x - 2, y - 1, 3 + rnd() * 4, 1, 'rgba(120,150,120,0.18)', 0);
        }
        speckle(ctx, rnd, 50, (r) => `rgba(${50 + r * 20},${62 + r * 20},${34},0.7)`);
      },
      523 + v * 41,
    );
    cellTex(
      scene,
      `ter_hill${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#2e2822';
        ctx.fillRect(0, 0, CW, CH);
        const g = ctx.createRadialGradient(CW * 0.45, CH * 0.4, 2, CW / 2, CH / 2, CW * 0.5);
        g.addColorStop(0, 'rgba(120,104,84,0.55)');
        g.addColorStop(1, 'rgba(0,0,0,0.35)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, CW, CH);
        for (const k of [0.75, 0.5]) {
          ctx.beginPath();
          ctx.ellipse(CW / 2, CH / 2, CW * 0.42 * k, CH * 0.42 * k, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(20,16,12,0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        speckle(ctx, rnd, 40, (r) => `rgba(${90 + r * 30},${80 + r * 25},${66},0.5)`);
      },
      733 + v * 13,
    );
    cellTex(
      scene,
      `ter_ruins${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#2a2624';
        ctx.fillRect(0, 0, CW, CH);
        // alte Pflastersteine
        ctx.strokeStyle = 'rgba(10,8,8,0.55)';
        ctx.lineWidth = 1;
        for (let y = 4; y < CH; y += 6)
          for (let x = y % 12 ? 0 : 5; x < CW; x += 10) {
            if (rnd() < 0.7) {
              ctx.fillStyle = `rgba(${70 + rnd() * 25},${66 + rnd() * 20},${62},0.6)`;
              ctx.fillRect(x, y, 9, 5);
              ctx.strokeRect(x, y, 9, 5);
            }
          }
        speckle(ctx, rnd, 30, () => 'rgba(20,18,16,0.7)', 3, 2);
      },
      1201 + v * 53,
    );
  }

  // Hügel: eine Erhebung über einem 3×3-Block (6×6 Felder)
  const HW = PX * CELL * 3;
  const HH = PY * CELL * 3;
  make(scene, 'hill_mound', HW, HH + 12, (ctx) => {
    const rnd = rng(4711);
    const cx = HW / 2;
    const cy = HH / 2 + 12;
    const lit = (a: number, b: number) => {
      const g = ctx.createLinearGradient(cx - HW * 0.4, cy - HH / 2, cx + HW * 0.4, cy + HH / 2);
      g.addColorStop(0, `rgba(${a},${a - 12},${a - 28},1)`);
      g.addColorStop(1, `rgba(${b},${b - 8},${b - 16},1)`);
      return g;
    };
    // Fuß des Hügels: abgerundetes Rechteck des Blocks, damit nichts über den Kartenrand ragt
    ctx.beginPath();
    ctx.roundRect(0, 12, HW, HH, 18);
    ctx.fillStyle = lit(70, 34);
    ctx.fill();
    // Kuppe: weiche Ellipsen, nach oben versetzt
    const rx = HW * 0.46;
    const ry = HH * 0.44;
    const dome = (k: number, lift: number, fill: CanvasGradient) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy - lift, rx * k, ry * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    dome(0.92, 3, lit(82, 40));
    dome(0.68, 7, lit(94, 48));
    dome(0.44, 10, lit(106, 56));
    dome(0.22, 12, lit(116, 64));
    // Höhenlinien
    ctx.strokeStyle = 'rgba(20,14,10,0.35)';
    ctx.lineWidth = 1;
    for (const [k, lift] of [
      [0.92, 3],
      [0.68, 7],
      [0.44, 10],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy - lift, rx * k, ry * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Gras und Steinchen
    for (let i = 0; i < 300; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      const x = cx + Math.cos(a) * rx * 0.95 * r;
      const y = cy + Math.sin(a) * ry * 0.95 * r - (1 - r) * 10;
      ctx.fillStyle = rnd() < 0.5 ? `rgba(${70 + rnd() * 40},${74 + rnd() * 30},${44},0.45)` : `rgba(20,16,12,${0.3 + rnd() * 0.3})`;
      ctx.fillRect(x, y, 2 + rnd() * 2, 1 + rnd());
    }
  });

  // Requisiten
  const tree = (key: string, seed: number, h: number) =>
    make(scene, key, 40, h, (ctx) => {
      const rnd = rng(seed);
      const c = '#14110e';
      line(ctx, 20, h - 2, 20 + (rnd() - 0.5) * 4, h * 0.35, c, 4);
      const top = h * 0.35;
      for (let i = 0; i < 5; i++) {
        const y = top + rnd() * h * 0.35;
        const dir = i % 2 ? 1 : -1;
        const x2 = 20 + dir * (6 + rnd() * 12);
        const y2 = y - 6 - rnd() * 10;
        line(ctx, 20, y, x2, y2, c, 2);
        line(ctx, x2, y2, x2 + dir * 4, y2 - 5, c, 1);
      }
      line(ctx, 20, top, 21, 2, c, 1.5);
    });
  tree('prop_tree0', 7, 56);
  tree('prop_tree1', 19, 48);
  tree('prop_tree2', 31, 62);
  make(scene, 'prop_stump', 16, 12, (ctx) => {
    ell(ctx, 8, 9, 6, 2.5, '#1a1410', 1);
    rect(ctx, 3, 4, 10, 5, '#2a2018', 1.2);
    ell(ctx, 8, 4, 5, 2, '#4a3a2a', 1);
  });
  make(scene, 'prop_reeds', 20, 22, (ctx) => {
    for (let i = 0; i < 7; i++) {
      const x = 3 + i * 2.3;
      line(ctx, x, 21, x + (i - 3) * 1.2, 4 + (i % 3) * 3, i % 2 ? '#3a4628' : '#4a5430', 1, false);
    }
    ell(ctx, 9, 6, 1.2, 3, '#3a2818', 0.5);
    ell(ctx, 14, 9, 1.2, 3, '#3a2818', 0.5);
  });
  make(scene, 'prop_bog', 24, 14, (ctx) => {
    ell(ctx, 12, 8, 10, 4, 'rgba(10,20,16,0.9)', 0);
    ell(ctx, 9, 7, 2, 1.5, 'rgba(140,170,120,0.35)', 0);
    ell(ctx, 15, 9, 1.4, 1, 'rgba(140,170,120,0.35)', 0);
  });
  make(scene, 'prop_boulder', 26, 18, (ctx) => {
    poly(ctx, [2, 16, 4, 8, 11, 3, 20, 4, 24, 11, 22, 16], grad(ctx, 2, 3, 24, 16, '#6a625a', '#2a2624'), 1.5);
    line(ctx, 10, 6, 13, 12, 'rgba(20,16,12,0.6)', 1, false);
  });
  make(scene, 'prop_wall', 40, 34, (ctx) => {
    poly(
      ctx,
      [2, 32, 2, 14, 8, 10, 12, 16, 18, 6, 22, 12, 26, 9, 30, 18, 36, 16, 38, 32],
      grad(ctx, 0, 6, 40, 32, '#5a544e', '#24201e'),
      1.5,
    );
    ctx.strokeStyle = 'rgba(10,8,8,0.6)';
    ctx.lineWidth = 1;
    for (let y = 18; y < 32; y += 5) {
      ctx.beginPath();
      ctx.moveTo(3, y);
      ctx.lineTo(37, y);
      ctx.stroke();
    }
    for (let y = 18, o = 0; y < 32; y += 5, o ^= 1)
      for (let x = 6 + o * 4; x < 36; x += 8) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 5);
        ctx.stroke();
      }
  });
  make(scene, 'prop_pillar', 16, 44, (ctx) => {
    rect(ctx, 4, 8, 8, 34, grad(ctx, 4, 8, 12, 42, '#6a645e', '#2a2624'), 1.5);
    poly(ctx, [3, 8, 13, 8, 12, 3, 8, 6, 5, 2], '#5a544e', 1.5);
    rect(ctx, 2, 40, 12, 4, '#3a3430', 1.2);
  });
  make(scene, 'prop_rubble', 22, 12, (ctx) => {
    for (const [x, y, w] of [
      [3, 7, 6],
      [9, 5, 7],
      [14, 8, 5],
      [6, 3, 4],
    ] as const)
      rect(ctx, x, y, w, 3, '#4a4440', 1);
  });
  for (let v = 0; v < 2; v++) {
    cellTex(
      scene,
      `ter_river${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#0c1820';
        ctx.fillRect(0, 0, CW, CH);
        const g = ctx.createLinearGradient(0, 0, CW, CH);
        g.addColorStop(0, 'rgba(30,60,80,0.5)');
        g.addColorStop(1, 'rgba(8,16,24,0.5)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, CW, CH);
        ctx.strokeStyle = 'rgba(140,180,200,0.22)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 9; i++) {
          const x = rnd() * CW;
          const y = rnd() * CH;
          const w = 8 + rnd() * 16;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + w / 2, y - 2, x + w, y);
          ctx.stroke();
        }
      },
      1601 + v * 31,
    );
    cellTex(
      scene,
      `ter_ford${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#1e2c30';
        ctx.fillRect(0, 0, CW, CH);
        for (let i = 0; i < 14; i++)
          ell(ctx, rnd() * CW, rnd() * CH, 2 + rnd() * 4, 1.5 + rnd() * 2, `rgba(${80 + rnd() * 30},${84 + rnd() * 20},${80},0.7)`, 0);
        ctx.strokeStyle = 'rgba(160,200,210,0.25)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 6; i++) {
          const x = rnd() * CW;
          const y = rnd() * CH;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 10, y);
          ctx.stroke();
        }
      },
      1703 + v * 17,
    );
    cellTex(
      scene,
      `ter_palisade${v}`,
      (ctx, rnd) => {
        ctx.fillStyle = '#2a2018';
        ctx.fillRect(0, 0, CW, CH);
        speckle(ctx, rnd, 60, (r) => `rgba(${60 + r * 30},${46 + r * 20},${30},0.7)`);
      },
      1801 + v * 23,
    );
  }
  make(scene, 'prop_stake', 30, 46, (ctx) => {
    for (const [x, h] of [
      [4, 38],
      [11, 44],
      [18, 40],
      [25, 42],
    ] as const) {
      poly(
        ctx,
        [x - 3, 46, x - 3, 46 - h + 8, x, 46 - h, x + 3, 46 - h + 8, x + 3, 46],
        grad(ctx, x - 3, 0, x + 3, 46, '#7a5a34', '#3a2614'),
        1.2,
      );
    }
    line(ctx, 0, 30, 30, 28, '#2a1c10', 2, false);
    line(ctx, 0, 38, 30, 37, '#2a1c10', 2, false);
  });
  make(scene, 'prop_splinters', 30, 14, (ctx) => {
    for (const [x, y, w, r] of [
      [2, 8, 12, 0.3],
      [12, 4, 10, -0.4],
      [16, 9, 12, 0.1],
      [6, 2, 8, 0.8],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r);
      rect(ctx, 0, 0, w, 3, '#5a4024', 1);
      ctx.restore();
    }
  });
  make(scene, 'skull_small', 8, 7, (ctx) => {
    ell(ctx, 4, 3, 3, 2.6, BONE, 0.8);
    ell(ctx, 3, 3, 0.7, 0.8, '#111', 0);
    ell(ctx, 5, 3, 0.7, 0.8, '#111', 0);
  });
}
