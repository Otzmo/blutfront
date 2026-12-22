// Kampagnenkarte: gemalte Landschaft je Region, gezeichnete Orte, Nebel, Wolken, Krähen.
// Alles per Canvas zur Laufzeit, keine Bilddateien. Nur Darstellung, kein Einfluss auf die Simulation.
import Phaser from 'phaser';
import { Rng } from '../core/rng';

type Ctx = CanvasRenderingContext2D;
const INK = '#120c08';

// ---------- Rauschen ----------
/** Wertrauschen mit Oktaven, Ergebnis 0..1. */
export function makeNoise(seed: number) {
  const rng = new Rng(seed);
  const G = 64;
  const v = new Float32Array(G * G);
  for (let i = 0; i < v.length; i++) v[i] = rng.next() / 4294967296;
  const at = (x: number, y: number) => v[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
  const sm = (t: number) => t * t * (3 - 2 * t);
  const n = (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const fx = sm(x - xi),
      fy = sm(y - yi);
    const a = at(xi, yi),
      b = at(xi + 1, yi),
      c = at(xi, yi + 1),
      d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x: number, y: number, oct = 4) => {
    let s = 0,
      amp = 0.5,
      f = 1,
      norm = 0;
    for (let o = 0; o < oct; o++) {
      s += amp * n(x * f + o * 17.3, y * f + o * 9.1);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return s / norm;
  };
}

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx);
  tex.refresh();
  return key;
}

function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 1.6, stroke = INK) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, lw = 0, stroke = INK) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function line(ctx: Ctx, pts: number[], color: string, w: number) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function lin(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function rad(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** Farbverlauf nach Höhe: Stützstellen [Höhe, Farbe]. */
function ramp(stops: [number, number][], h: number): number[] {
  if (h <= stops[0][0]) return hex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (h <= stops[i][0]) {
      const [h0, c0] = stops[i - 1];
      const [h1, c1] = stops[i];
      return mix(hex(c0), hex(c1), (h - h0) / (h1 - h0));
    }
  }
  return hex(stops[stops.length - 1][1]);
}

// ---------- Landschaft ----------
export interface LandInfo {
  /** Glutspalten (Aschberge) und Wasserstellen (Moor) für Funken und Nebel. */
  embers: { x: number; y: number }[];
  mists: { x: number; y: number }[];
}
const landCache = new Map<string, LandInfo>();

/** Malt die Landschaft einer Region (Koordinaten im Kartenrechteck). avoid: freie Stellen um Orte und Wege. */
export function paintLand(
  scene: Phaser.Scene,
  key: string,
  style: number,
  seed: number,
  w: number,
  h: number,
  avoid: { x: number; y: number; r: number }[],
): LandInfo {
  const cached = landCache.get(key);
  if (cached && scene.textures.exists(key)) return cached;
  const info: LandInfo = { embers: [], mists: [] };
  const height = makeNoise(seed);
  const detail = makeNoise(seed ^ 0x5bd1e995);
  const free = (x: number, y: number, extra = 0) => avoid.every((a) => (a.x - x) ** 2 + (a.y - y) ** 2 > (a.r + extra) ** 2);
  canvasTex(scene, key, w, h, (ctx) => {
    // 1. Gelände in halber Auflösung mit Hangschatten
    const S = 2;
    const sw = Math.ceil(w / S),
      sh = Math.ceil(h / S);
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext('2d')!;
    const img = sctx.createImageData(sw, sh);
    const sc = style === 2 || style === 4 ? 150 : style === 6 ? 260 : 200;
    const H = (x: number, y: number) => height(x / sc, y / sc);
    const extra: Record<number, [number, number][]> = {
      // Frosthang: Fels und Schnee auf den Höhen
      4: [
        [0.25, 0x2a323a],
        [0.45, 0x46505a],
        [0.58, 0x6a7480],
        [0.7, 0x93a0aa],
        [0.85, 0xb4c0c8],
      ],
      // Totenfelder: grau, ausgelaugt
      5: [
        [0.25, 0x24221c],
        [0.45, 0x36322a],
        [0.6, 0x48443a],
        [0.78, 0x5a5648],
      ],
      // Sengende Ebene: Gelb und Ocker
      6: [
        [0.25, 0x5a4422],
        [0.45, 0x7a5e2e],
        [0.6, 0x8e7238],
        [0.78, 0xa08644],
      ],
      // Flussland: Wasser in den Senken, sattes Grün
      7: [
        [0.3, 0x1c3038],
        [0.4, 0x24404a],
        [0.42, 0x34502c],
        [0.55, 0x3e5a2e],
        [0.75, 0x546a36],
      ],
      // Brennender Forst: Kohle und Asche
      8: [
        [0.25, 0x16100c],
        [0.45, 0x241a12],
        [0.6, 0x32261a],
        [0.78, 0x403020],
      ],
    };
    const stops: [number, number][] =
      extra[style] ??
      (style === 0
        ? [
            [0.25, 0x2c3a22],
            [0.45, 0x44502e],
            [0.6, 0x5a5c36],
            [0.75, 0x6a6440],
          ]
        : style === 1
          ? [
              [0.3, 0x1a2624],
              [0.41, 0x22302c],
              [0.43, 0x3a4630],
              [0.55, 0x33402a],
              [0.75, 0x45482e],
            ]
          : [
              [0.25, 0x241a16],
              [0.45, 0x34281f],
              [0.6, 0x4a3d32],
              [0.78, 0x5e5246],
            ]);
    const parch = hex(0x6b5a3e);
    for (let py = 0; py < sh; py++) {
      for (let px = 0; px < sw; px++) {
        const x = px * S,
          y = py * S;
        const hh = H(x, y);
        const shade = (H(x - 4, y - 4) - H(x + 4, y + 4)) * (style === 2 ? 22 : 18);
        let c = ramp(stops, hh);
        if ((style === 1 && hh < 0.41) || (style === 7 && hh < 0.41)) {
          // Moorwasser: dunkel, mit leichtem Glanz
          const gl = detail(x / 40, y / 12, 2);
          c = mix(c, [60, 78, 76], Math.max(0, gl - 0.55) * 1.2);
        }
        const d = detail(x / 25, y / 25, 3) - 0.5;
        c = mix(c, parch, 0.18);
        const k = Math.min(1.35, 1 + shade + d * 0.18);
        const o = (py * sw + px) * 4;
        img.data[o] = Math.max(0, Math.min(255, c[0] * k));
        img.data[o + 1] = Math.max(0, Math.min(255, c[1] * k));
        img.data[o + 2] = Math.max(0, Math.min(255, c[2] * k));
        img.data[o + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, w, h);

    const rng = new Rng(seed ^ 0x1234567);
    const R = (n: number) => rng.int(n);
    const fl = () => rng.next() / 4294967296;

    // kleine Hilfen für die neuen Landschaften
    const pineAt = (x: number, y: number, s: number, snowy: boolean) => {
      ell(ctx, x + 2, y + 1, s * 0.6, s * 0.2, 'rgba(0,0,0,0.35)');
      poly(ctx, [x - s * 0.55, y, x, y - s * 1.6, x + s * 0.55, y], '#1a2620', 1, 'rgba(8,10,8,0.9)');
      if (snowy) poly(ctx, [x - s * 0.3, y - s * 0.7, x, y - s * 1.6, x + s * 0.1, y - s * 0.8], 'rgba(230,238,246,0.9)', 0);
    };
    const forest = (n: number, thr: number, draw: (t: { x: number; y: number; s: number }) => void) => {
      const trees: { x: number; y: number; s: number }[] = [];
      for (let k = 0; k < n * 3 && trees.length < n; k++) {
        const x = R(w),
          y = R(h);
        if (detail(x / 130 + 7, y / 130, 3) < thr || !free(x, y, 6)) continue;
        trees.push({ x, y, s: 5 + R(5) });
      }
      trees.sort((a, b) => a.y - b.y);
      trees.forEach(draw);
    };
    const leafTree = (t: { x: number; y: number; s: number }, dark: string, lit: string) => {
      ell(ctx, t.x + 2, t.y + t.s * 0.9, t.s * 0.9, t.s * 0.35, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(t.x - 1, t.y, 2, t.s * 0.7);
      ell(ctx, t.x, t.y - t.s * 0.2, t.s * 0.85, t.s, dark, 1, 'rgba(10,14,8,0.9)');
      ell(ctx, t.x - t.s * 0.25, t.y - t.s * 0.5, t.s * 0.45, t.s * 0.45, lit);
    };

    if (style === 4) {
      // Frosthang: verschneite Gipfel und Tannenwälder
      const peaks: { x: number; y: number; s: number }[] = [];
      for (let k = 0; k < 2600 && peaks.length < 110; k++) {
        const x = R(w),
          y = R(h);
        if (H(x, y) < 0.58 || !free(x, y, 18)) continue;
        peaks.push({ x, y, s: 10 + R(12) + (H(x, y) - 0.58) * 40 });
      }
      peaks.sort((a, b) => a.y - b.y);
      for (const p of peaks) {
        mountain(ctx, p.x, p.y, p.s, rng);
        const top = p.y - p.s * 1.3;
        poly(ctx, [p.x - p.s * 0.45, top + p.s * 0.6, p.x, top, p.x + p.s * 0.4, top + p.s * 0.55], 'rgba(236,242,248,0.9)', 0);
      }
      forest(700, 0.54, (t) => pineAt(t.x, t.y, t.s, true));
    } else if (style === 5) {
      // Totenfelder: Hügelgräber, Schwerter im Boden, tote Bäume
      for (let k = 0; k < 400; k++) {
        const x = R(w),
          y = R(h);
        if (!free(x, y, 14)) continue;
        if (k % 4 === 0) {
          ell(ctx, x + 2, y + 2, 12, 5, 'rgba(0,0,0,0.3)');
          ell(ctx, x, y, 11, 5, '#4a4636', 1, 'rgba(14,12,8,0.8)');
          line(ctx, [x, y - 3, x, y - 11], '#8a8678', 2);
        } else if (k % 4 === 1) {
          line(ctx, [x, y, x, y - 8], '#8a8a88', 1.4);
          line(ctx, [x - 3, y - 6, x + 3, y - 6], '#5a4a30', 1.4);
        } else if (k % 9 === 2) {
          deadTree(ctx, x, y, 10 + R(8), rng);
        }
      }
      for (let k = 0; k < 24; k++) info.mists.push({ x: R(w), y: R(h) });
    } else if (style === 6) {
      // Sengende Ebene: Grashalme, einzelne Bäume, ausgetrocknetes Flussbett, Zeltlager
      for (let k = 0; k < 2400; k++) {
        const x = R(w),
          y = R(h);
        if (!free(x, y, 4)) continue;
        line(ctx, [x, y, x + (fl() - 0.5) * 3, y - 3 - R(4)], k % 2 ? 'rgba(200,170,90,0.5)' : 'rgba(120,96,46,0.5)', 1);
      }
      const bx = w * (0.3 + fl() * 0.4);
      const pts: number[] = [];
      for (let y = -10; y <= h + 10; y += 12) pts.push(bx + Math.sin(y / 90) * 50 + (detail(y / 90, 3) - 0.5) * 140, y);
      line(ctx, pts, 'rgba(60,40,20,0.5)', 6);
      line(ctx, pts, 'rgba(170,140,90,0.4)', 2);
      for (let k = 0; k < 40; k++) {
        const x = R(w),
          y = R(h);
        if (!free(x, y, 10)) continue;
        leafTree({ x, y, s: 5 + R(3) }, '#4a4a20', 'rgba(120,120,50,0.7)');
      }
      for (let k = 0; k < 5; k++) {
        const x = 60 + R(w - 120),
          y = 80 + R(h - 140);
        if (!free(x, y, 24)) continue;
        for (let j = 0; j < 3; j++) tent(ctx, x + j * 12 - 12, y + (j % 2) * 6, 0.8, '#a88a5a', '#6a5232');
      }
    } else if (style === 7) {
      // Flussland: breiter Fluss, Auwälder, Schilf, Höfe
      for (let r2 = 0; r2 < 2; r2++) {
        const bx = w * (0.25 + r2 * 0.45 + fl() * 0.1);
        const pts: number[] = [];
        for (let y = -10; y <= h + 10; y += 12) pts.push(bx + Math.sin(y / 80 + r2) * 50 + (detail(y / 90, 3 + r2) - 0.5) * 120, y);
        line(ctx, pts, 'rgba(14,22,26,0.85)', 12);
        line(ctx, pts, 'rgba(56,90,104,0.95)', 8);
        line(ctx, pts, 'rgba(150,180,190,0.3)', 2);
        for (let k = 0; k < pts.length; k += 6) info.mists.push({ x: pts[k], y: pts[k + 1] });
      }
      forest(800, 0.52, (t) => leafTree(t, '#1e3418', 'rgba(80,120,52,0.7)'));
      for (let k = 0; k < 6; k++) {
        const x = 60 + R(w - 120),
          y = 80 + R(h - 140);
        if (!free(x, y, 24)) continue;
        for (let j = 0; j < 2 + R(2); j++) house(ctx, x + j * 13 - 8, y + (j % 2) * 6, 0.45);
      }
    } else if (style === 8) {
      // Brennender Forst: verkohlte Stämme, Brandherde, Rauch
      forest(900, 0.48, (t) => {
        line(ctx, [t.x, t.y, t.x, t.y - t.s * 1.3], '#120a06', 2);
        line(ctx, [t.x, t.y - t.s * 0.8, t.x - t.s * 0.4, t.y - t.s * 1.1], '#120a06', 1);
      });
      ctx.save();
      ctx.shadowColor = '#ff5a10';
      ctx.shadowBlur = 12 * ctx.getTransform().a;
      for (let k = 0; k < 400 && info.embers.length < 30; k++) {
        const x = R(w),
          y = R(h);
        if (!free(x, y, 14)) continue;
        ell(ctx, x, y, 6 + R(6), 3 + R(3), 'rgba(255,110,30,0.85)');
        ell(ctx, x, y, 3, 1.5, 'rgba(255,220,140,0.9)');
        info.embers.push({ x, y });
      }
      ctx.restore();
    } else if (style === 0) {
      // Bach quer durchs Land
      const bx = w * (0.35 + fl() * 0.3);
      const pts: number[] = [];
      for (let y = -10; y <= h + 10; y += 12) pts.push(bx + Math.sin(y / 70 + fl() * 0.3) * 40 + (detail(y / 90, 3) - 0.5) * 120, y);
      line(ctx, pts, 'rgba(18,24,26,0.8)', 7);
      line(ctx, pts, 'rgba(60,90,98,0.9)', 4);
      line(ctx, pts, 'rgba(140,170,170,0.35)', 1.5);
      // Felder in Flecken
      for (let k = 0; k < 14; k++) {
        const x = 60 + R(w - 120),
          y = 60 + R(h - 120);
        if (!free(x, y, 30) || height(x / 200, y / 200) > 0.6) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((fl() - 0.5) * 0.8);
        const fw = 40 + R(40),
          fh = 24 + R(20);
        ctx.fillStyle = k % 2 ? 'rgba(122,104,58,0.55)' : 'rgba(96,98,50,0.55)';
        ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
        ctx.strokeStyle = 'rgba(40,30,16,0.35)';
        ctx.lineWidth = 1;
        for (let s = -fh / 2 + 4; s < fh / 2; s += 5) {
          ctx.beginPath();
          ctx.moveTo(-fw / 2, s);
          ctx.lineTo(fw / 2, s);
          ctx.stroke();
        }
        ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);
        ctx.restore();
      }
      // Wälder
      const trees: { x: number; y: number; s: number }[] = [];
      for (let k = 0; k < 2600 && trees.length < 900; k++) {
        const x = R(w),
          y = R(h);
        if (detail(x / 130 + 7, y / 130, 3) < 0.53 || !free(x, y, 6)) continue;
        trees.push({ x, y, s: 5 + R(5) });
      }
      trees.sort((a, b) => a.y - b.y);
      for (const t of trees) {
        ell(ctx, t.x + 2, t.y + t.s * 0.9, t.s * 0.9, t.s * 0.35, 'rgba(0,0,0,0.35)');
        ctx.fillStyle = '#2a1a10';
        ctx.fillRect(t.x - 1, t.y, 2, t.s * 0.7);
        ell(ctx, t.x, t.y - t.s * 0.2, t.s * 0.85, t.s, '#1f2c18', 1, 'rgba(10,14,8,0.9)');
        ell(ctx, t.x - t.s * 0.25, t.y - t.s * 0.5, t.s * 0.45, t.s * 0.45, 'rgba(70,96,48,0.7)');
      }
      // Ein paar Gehöfte
      for (let k = 0; k < 6; k++) {
        const x = 60 + R(w - 120),
          y = 80 + R(h - 140);
        if (!free(x, y, 24)) continue;
        for (let j = 0; j < 2 + R(2); j++) house(ctx, x + j * 13 - 8, y + (j % 2) * 6, 0.45);
      }
    } else if (style === 1) {
      // Schilf an den Ufern, tote Bäume auf dem Land
      for (let k = 0; k < 3000; k++) {
        const x = R(w),
          y = R(h);
        const hh = H(x, y);
        if (!free(x, y, 4)) continue;
        if (hh > 0.405 && hh < 0.445) {
          for (let j = 0; j < 3; j++)
            line(ctx, [x + j * 2, y, x + j * 2 + (fl() - 0.5) * 3, y - 5 - R(5)], j % 2 ? '#5a6a3a' : '#3a4a2a', 1);
          if (k % 7 === 0) info.mists.push({ x, y });
        }
      }
      for (let k = 0; k < 80; k++) {
        const x = R(w),
          y = R(h);
        if (H(x, y) < 0.45 || !free(x, y, 14)) continue;
        deadTree(ctx, x, y, 10 + R(10), rng);
      }
      // Pfützen-Glanz
      for (let k = 0; k < 400; k++) {
        const x = R(w),
          y = R(h);
        if (H(x, y) > 0.38) continue;
        line(ctx, [x, y, x + 6 + R(10), y], 'rgba(150,170,160,0.12)', 1);
      }
      for (let k = 0; k < 30; k++) info.mists.push({ x: R(w), y: R(h) });
    } else {
      // Glutspalten in den Senken
      ctx.save();
      ctx.shadowColor = '#ff5a10';
      ctx.shadowBlur = 10 * ctx.getTransform().a;
      for (let k = 0; k < 400 && info.embers.length < 26; k++) {
        let x = R(w),
          y = R(h);
        if (H(x, y) > 0.38 || !free(x, y, 16)) continue;
        const pts = [x, y];
        for (let j = 0; j < 6; j++) {
          x += 6 + R(10);
          y += (fl() - 0.5) * 14;
          pts.push(x, y);
        }
        line(ctx, pts, 'rgba(40,10,4,0.9)', 4);
        line(ctx, pts, '#ff7a24', 1.6);
        info.embers.push({ x: pts[4], y: pts[5] });
      }
      ctx.restore();
      // Bergketten
      const peaks: { x: number; y: number; s: number }[] = [];
      for (let k = 0; k < 2600 && peaks.length < 130; k++) {
        const x = R(w),
          y = R(h);
        if (H(x, y) < 0.52 || !free(x, y, 18)) continue;
        peaks.push({ x, y, s: 9 + R(12) + (H(x, y) - 0.52) * 40 });
      }
      peaks.sort((a, b) => a.y - b.y);
      for (const p of peaks) mountain(ctx, p.x, p.y, p.s, rng);
      // Verkohlte Baumstümpfe
      for (let k = 0; k < 60; k++) {
        const x = R(w),
          y = R(h);
        if (!free(x, y, 8)) continue;
        line(ctx, [x, y, x, y - 4 - R(4)], '#140c08', 2);
      }
    }

    // 2. Papierkorn, Vignette, verbrannter Rand
    for (let k = 0; k < 5000; k++) {
      ctx.fillStyle = k % 2 ? 'rgba(255,240,200,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(R(w), R(h), 1 + R(2), 1 + R(2));
    }
    ctx.fillStyle = rad(ctx, w / 2, h / 2, Math.max(w, h) * 0.62, [
      [0.55, 'rgba(10,6,4,0)'],
      [1, 'rgba(10,6,4,0.75)'],
    ]);
    ctx.fillRect(0, 0, w, h);
    const edge = makeNoise(seed ^ 0x77);
    ctx.fillStyle = 'rgba(14,9,5,0.92)';
    const burn = (x: number, y: number, t: number) => {
      ctx.beginPath();
      ctx.arc(x, y, 3 + edge(t, 0.5, 3) * 16, 0, Math.PI * 2);
      ctx.fill();
    };
    for (let x = 0; x <= w; x += 5) {
      burn(x, 0, x / 40);
      burn(x, h, x / 40 + 50);
    }
    for (let y = 0; y <= h; y += 5) {
      burn(0, y, y / 40 + 100);
      burn(w, y, y / 40 + 150);
    }
    ctx.strokeStyle = 'rgba(160,90,30,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // 3. Windrose oben rechts
    compass(ctx, w - 64, 78, 34);
  });
  landCache.set(key, info);
  return info;
}

function house(ctx: Ctx, x: number, y: number, s: number) {
  poly(ctx, [x - 10 * s, y, x - 10 * s, y - 10 * s, x + 10 * s, y - 10 * s, x + 10 * s, y], '#a89070', 1);
  poly(ctx, [x - 13 * s, y - 9 * s, x, y - 20 * s, x + 13 * s, y - 9 * s], '#6a2e1e', 1);
}

function deadTree(ctx: Ctx, x: number, y: number, s: number, rng: Rng) {
  const br = (x0: number, y0: number, a: number, l: number, d: number) => {
    const x1 = x0 + Math.cos(a) * l,
      y1 = y0 + Math.sin(a) * l;
    line(ctx, [x0, y0, x1, y1], '#0e0a08', Math.max(0.8, d * 0.9));
    if (d <= 0) return;
    br(x1, y1, a - 0.5 - rng.int(30) / 100, l * 0.65, d - 1);
    br(x1, y1, a + 0.4 + rng.int(30) / 100, l * 0.6, d - 1);
  };
  ell(ctx, x + 2, y + 1, s * 0.4, 2, 'rgba(0,0,0,0.3)');
  br(x, y, -Math.PI / 2, s * 0.6, 3);
}

function mountain(ctx: Ctx, x: number, y: number, s: number, rng: Rng) {
  const top = y - s * 1.3;
  const tx = x + ((rng.int(20) - 10) / 10) * s * 0.2;
  ell(ctx, x + s * 0.3, y + 1, s * 1.1, s * 0.25, 'rgba(0,0,0,0.35)');
  poly(ctx, [x - s, y, tx, top, x + s, y], '#3a2c26', 1.4);
  poly(ctx, [x - s, y, tx, top, tx - s * 0.1, y], '#7c6a5c', 0);
  poly(
    ctx,
    [tx, top, tx - s * 0.22, top + s * 0.35, tx + s * 0.05, top + s * 0.28, tx + s * 0.25, top + s * 0.38],
    'rgba(200,190,175,0.55)',
    0,
  );
  line(ctx, [x - s, y, tx, top, x + s, y], INK, 1.4);
}

function compass(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ell(ctx, 0, 0, r, r, 'rgba(20,14,8,0.55)', 1.5, 'rgba(201,164,92,0.8)');
  ell(ctx, 0, 0, r * 0.78, r * 0.78, 'rgba(0,0,0,0)', 1, 'rgba(201,164,92,0.5)');
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const l = k % 2 ? r * 0.55 : r * 0.95;
    const wdt = k % 2 ? 4 : 6;
    const px = Math.cos(a) * l,
      py = Math.sin(a) * l;
    const nx = Math.cos(a + Math.PI / 2) * wdt,
      ny = Math.sin(a + Math.PI / 2) * wdt;
    poly(ctx, [0, 0, px, py, nx, ny], '#c9a45c', 0);
    poly(ctx, [0, 0, px, py, -nx, -ny], '#5a4630', 0);
  }
  ell(ctx, 0, 0, 3, 3, '#e0c27a');
  ctx.fillStyle = '#e0c27a';
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -r - 4);
  ctx.restore();
}

// ---------- Orte ----------
export const NODE_TEX_H = 96;
const ground = (ctx: Ctx, cx: number, cy: number, rx: number, col = 'rgba(30,20,12,0.7)') => {
  ell(ctx, cx + 3, cy + 2, rx + 4, rx * 0.3 + 2, 'rgba(0,0,0,0.35)');
  ell(ctx, cx, cy, rx, rx * 0.3, col, 1.2, 'rgba(10,6,4,0.6)');
};

function pennant(ctx: Ctx, x: number, yb: number, yt: number, col: string) {
  line(ctx, [x, yb, x, yt], '#2a1a10', 2.5);
  poly(ctx, [x, yt + 1, x + 22, yt + 6, x + 16, yt + 10, x + 22, yt + 15, x, yt + 17], col, 1.2);
  ell(ctx, x, yt - 1, 2, 2, '#c9a45c');
}

function sword(ctx: Ctx, a: number) {
  ctx.save();
  ctx.rotate(a);
  poly(
    ctx,
    [-3, 6, -3, -26, 0, -33, 3, -26, 3, 6],
    lin(ctx, -3, 0, 3, 0, [
      [0, '#f0f2f4'],
      [0.5, '#b8bec6'],
      [1, '#6a7078'],
    ]),
    1.4,
  );
  line(ctx, [0, -28, 0, 4], 'rgba(255,255,255,0.4)', 0.8);
  poly(ctx, [-11, 6, 11, 6, 11, 10, -11, 10], '#b08a3a', 1.2);
  poly(ctx, [-2, 10, 2, 10, 2, 20, -2, 20], '#4a2a18', 1);
  ell(ctx, 0, 22, 3.2, 3.2, '#c9a45c', 1);
  ctx.restore();
}

function tent(ctx: Ctx, x: number, y: number, s: number, a: string, b: string) {
  poly(ctx, [x - 16 * s, y, x, y - 24 * s, x + 16 * s, y], a, 1.4);
  poly(ctx, [x, y - 24 * s, x + 16 * s, y, x + 6 * s, y], b, 0);
  poly(ctx, [x - 4 * s, y, x, y - 12 * s, x + 4 * s, y], '#140c08', 0);
  line(ctx, [x - 16 * s, y, x, y - 24 * s, x + 16 * s, y], INK, 1.4);
  line(ctx, [x, y - 24 * s, x, y - 29 * s], '#2a1a10', 1.5);
}

function bighouse(ctx: Ctx, x: number, y: number, w: number, h: number, roof: string) {
  poly(ctx, [x, y, x, y - h, x + w, y - h, x + w, y], '#c2aa82', 1.4);
  line(ctx, [x, y - h * 0.5, x + w, y - h * 0.5], '#4a2e1a', 1.4);
  line(ctx, [x + w * 0.3, y - h, x + w * 0.3, y], '#4a2e1a', 1.2);
  line(ctx, [x + w * 0.7, y - h, x + w * 0.7, y], '#4a2e1a', 1.2);
  poly(ctx, [x + w * 0.42, y, x + w * 0.42, y - h * 0.45, x + w * 0.58, y - h * 0.45, x + w * 0.58, y], '#2a1a10', 1);
  poly(ctx, [x - 4, y - h + 1, x + w / 2, y - h - w * 0.55, x + w + 4, y - h + 1], roof, 1.4);
  line(ctx, [x + w / 2 - w * 0.2, y - h - w * 0.25, x + w / 2 + w * 0.2, y - h - w * 0.25], 'rgba(0,0,0,0.3)', 1);
}

function stake(ctx: Ctx, x: number, y: number, h: number, col = '#7a5432') {
  poly(ctx, [x - 3, y, x - 3, y - h + 5, x, y - h, x + 3, y - h + 5, x + 3, y], col, 1.1);
  line(ctx, [x - 1, y - 2, x - 1, y - h + 6], 'rgba(255,220,170,0.25)', 0.8);
}

function tower(ctx: Ctx, x: number, y: number, w: number, h: number, roof: string, stone = true) {
  const body = stone
    ? lin(ctx, x, 0, x + w, 0, [
        [0, '#8a827a'],
        [1, '#4a4440'],
      ])
    : lin(ctx, x, 0, x + w, 0, [
        [0, '#8a6a42'],
        [1, '#4a3220'],
      ]);
  poly(ctx, [x, y, x, y - h, x + w, y - h, x + w, y], body, 1.4);
  if (stone) for (let yy = y - 6; yy > y - h; yy -= 7) line(ctx, [x + 1, yy, x + w - 1, yy], 'rgba(0,0,0,0.25)', 0.8);
  else for (let xx = x + 4; xx < x + w; xx += 5) line(ctx, [xx, y, xx, y - h], 'rgba(0,0,0,0.3)', 0.8);
  poly(ctx, [x - 3, y - h, x + w / 2, y - h - w * 1.1, x + w + 3, y - h], roof, 1.4);
  ell(ctx, x + w / 2, y - h * 0.55, 1.8, 3, '#ffb040');
}

/** Erzeugt die Bilder aller Ortsarten (einmal je Spiel). */
export function ensureNodeTextures(scene: Phaser.Scene) {
  const S = NODE_TEX_H;
  const cx = S / 2,
    gy = 80;
  canvasTex(scene, 'mn_schlacht', S, S, (ctx) => {
    ground(ctx, cx, gy, 26);
    pennant(ctx, cx + 22, gy, 26, '#9a1e16');
    ctx.save();
    ctx.translate(cx - 4, 52);
    sword(ctx, -0.65);
    sword(ctx, 0.65);
    ctx.restore();
  });
  canvasTex(scene, 'mn_schwer', S, S, (ctx) => {
    ground(ctx, cx, gy, 30, 'rgba(40,14,10,0.75)');
    tent(ctx, cx - 10, gy - 12, 1.1, '#5a3424', '#3a2016');
    pennant(ctx, cx + 24, gy - 6, 18, '#b0241a');
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.1 + 0.8 * (k / 6));
      stake(ctx, cx - Math.cos(a) * 30, gy + 2 - Math.sin(a) * 4, 20 + (k % 2) * 4);
    }
    line(ctx, [cx, gy + 4, cx, gy - 30], '#2a1a10', 2.5);
    ell(ctx, cx, gy - 34, 6.5, 6, '#e2d6b8', 1.2);
    ell(ctx, cx - 2.3, gy - 34, 1.6, 2, '#140c08');
    ell(ctx, cx + 2.3, gy - 34, 1.6, 2, '#140c08');
    line(ctx, [cx - 3, gy - 29.5, cx + 3, gy - 29.5], '#140c08', 1);
  });
  canvasTex(scene, 'mn_relikt', S, S, (ctx) => {
    // Verfallene Gruft: Steinsockel, zwei Säulenstümpfe, leuchtender Schrein
    ground(ctx, cx, gy, 30, 'rgba(30,26,34,0.75)');
    poly(ctx, [cx - 30, gy + 2, cx - 26, gy - 8, cx + 26, gy - 8, cx + 30, gy + 2], '#5a5660', 1.3);
    for (const sx of [-22, 16]) {
      poly(
        ctx,
        [cx + sx, gy - 8, cx + sx, gy - 34 - (sx > 0 ? 0 : 8), cx + sx + 7, gy - 36 - (sx > 0 ? 0 : 8), cx + sx + 7, gy - 8],
        '#8a8690',
        1.2,
      );
      line(ctx, [cx + sx + 2, gy - 10, cx + sx + 2, gy - 30], 'rgba(255,255,255,0.25)', 0.8);
    }
    poly(ctx, [cx - 9, gy - 8, cx - 9, gy - 26, cx, gy - 34, cx + 9, gy - 26, cx + 9, gy - 8], '#3a3440', 1.3);
    ctx.save();
    ctx.shadowColor = '#ffd870';
    ctx.shadowBlur = 12 * ctx.getTransform().a;
    ell(ctx, cx, gy - 19, 4.5, 5.5, '#ffe39a');
    ctx.restore();
    line(ctx, [cx, gy - 26, cx, gy - 12], '#7a5a20', 1);
    line(ctx, [cx - 4, gy - 20, cx + 4, gy - 20], '#7a5a20', 1);
  });
  canvasTex(scene, 'mn_ereignis', S, S, (ctx) => {
    // Wegkreuz: Wegweiser mit zwei Brettern, Laterne, Steinhaufen
    ground(ctx, cx, gy, 26, 'rgba(36,30,20,0.75)');
    for (const [dx, dy] of [
      [-14, 0],
      [-8, 3],
      [10, 2],
      [16, -1],
    ])
      ell(ctx, cx + dx, gy + dy, 5, 3.5, '#6a6460', 0.8);
    line(ctx, [cx, gy + 2, cx, gy - 52], '#3a2412', 4);
    line(ctx, [cx - 1, gy, cx - 1, gy - 50], 'rgba(255,220,170,0.2)', 1);
    poly(ctx, [cx - 2, gy - 46, cx + 26, gy - 46, cx + 32, gy - 40, cx + 26, gy - 34, cx - 2, gy - 34], '#8a6a42', 1.2);
    poly(ctx, [cx + 2, gy - 30, cx - 26, gy - 30, cx - 32, gy - 24, cx - 26, gy - 18, cx + 2, gy - 18], '#7a5a36', 1.2);
    line(ctx, [cx + 4, gy - 40, cx + 22, gy - 40], 'rgba(0,0,0,0.35)', 1);
    line(ctx, [cx - 22, gy - 24, cx - 4, gy - 24], 'rgba(0,0,0,0.35)', 1);
    line(ctx, [cx, gy - 52, cx + 8, gy - 56, cx + 8, gy - 50], '#3a2412', 1.5);
    ctx.save();
    ctx.shadowColor = '#ffd060';
    ctx.shadowBlur = 10 * ctx.getTransform().a;
    poly(ctx, [cx + 5, gy - 50, cx + 11, gy - 50, cx + 12, gy - 42, cx + 4, gy - 42], '#ffd870', 1);
    ctx.restore();
  });
  canvasTex(scene, 'mn_dorf', S, S, (ctx) => {
    ground(ctx, cx, gy, 32, 'rgba(40,50,24,0.75)');
    bighouse(ctx, cx - 30, gy - 6, 22, 16, '#7a3a22');
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(cx + 4, gy - 44, 5, 12);
    bighouse(ctx, cx - 4, gy + 2, 26, 18, '#8a6a2a');
    bighouse(ctx, cx + 18, gy - 8, 16, 12, '#6a2e1e');
    for (let k = 0; k < 6; k++) line(ctx, [cx - 34 + k * 5, gy + 6, cx - 34 + k * 5, gy - 1], '#3a2412', 1.4);
    line(ctx, [cx - 35, gy + 2, cx - 9, gy + 2], '#3a2412', 1.2);
  });
  canvasTex(scene, 'mn_lager', S, S, (ctx) => {
    ground(ctx, cx, gy, 30, 'rgba(36,28,18,0.75)');
    tent(ctx, cx - 18, gy - 8, 1.05, '#c8b48a', '#8a7454');
    tent(ctx, cx + 16, gy - 12, 0.9, '#b09a70', '#7a6444');
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      ell(ctx, cx + Math.cos(a) * 9, gy + 2 + Math.sin(a) * 3.5, 2.6, 2, '#6a6460', 0.8);
    }
    line(ctx, [cx - 7, gy + 3, cx + 7, gy - 1], '#4a2a14', 3);
    line(ctx, [cx - 7, gy - 1, cx + 7, gy + 3], '#4a2a14', 3);
    ell(
      ctx,
      cx,
      gy - 3,
      5,
      6,
      rad(ctx, cx, gy - 3, 7, [
        [0, '#ffe8a0'],
        [0.5, '#ff8a2a'],
        [1, 'rgba(200,40,0,0)'],
      ]),
    );
  });
  canvasTex(scene, 'mn_schmiede', S, S, (ctx) => {
    ground(ctx, cx, gy, 30, 'rgba(36,26,20,0.75)');
    // Unterstand
    line(ctx, [cx - 26, gy - 2, cx - 26, gy - 40], '#3a2412', 3);
    line(ctx, [cx + 26, gy - 6, cx + 26, gy - 40], '#3a2412', 3);
    poly(ctx, [cx - 34, gy - 38, cx, gy - 56, cx + 34, gy - 38], '#4a3a30', 1.4);
    // Esse
    poly(ctx, [cx + 8, gy - 2, cx + 8, gy - 20, cx + 28, gy - 20, cx + 28, gy - 2], '#5a524c', 1.3);
    ctx.save();
    ctx.shadowColor = '#ff6a10';
    ctx.shadowBlur = 10 * ctx.getTransform().a;
    ell(ctx, cx + 18, gy - 12, 6, 4, '#ff8a2a');
    ctx.restore();
    // Amboss auf Stumpf
    poly(ctx, [cx - 16, gy + 4, cx - 16, gy - 8, cx - 4, gy - 8, cx - 4, gy + 4], '#5a3a22', 1.2);
    poly(
      ctx,
      [cx - 26, gy - 8, cx - 22, gy - 16, cx + 4, gy - 16, cx + 2, gy - 12, cx - 6, gy - 12, cx - 6, gy - 8],
      lin(ctx, 0, gy - 16, 0, gy - 8, [
        [0, '#8a8a94'],
        [1, '#2a2a30'],
      ]),
      1.3,
    );
    line(ctx, [cx - 2, gy - 20, cx + 8, gy - 30], '#4a2a14', 2);
    poly(ctx, [cx + 5, gy - 34, cx + 12, gy - 27, cx + 14, gy - 29, cx + 7, gy - 36], '#3a3a40', 1);
  });
  canvasTex(scene, 'mn_start', S, S, (ctx) => {
    ground(ctx, cx, gy, 20);
    line(ctx, [cx, gy + 2, cx, gy - 44], '#4a2e18', 3.5);
    poly(ctx, [cx - 2, gy - 40, cx + 22, gy - 40, cx + 28, gy - 35, cx + 22, gy - 30, cx - 2, gy - 30], '#8a6a42', 1.2);
    poly(ctx, [cx + 2, gy - 26, cx - 20, gy - 26, cx - 26, gy - 21, cx - 20, gy - 16, cx + 2, gy - 16], '#7a5a36', 1.2);
    ell(ctx, cx - 12, gy + 2, 4, 2.5, '#5a5450', 0.8);
    ell(ctx, cx + 10, gy + 3, 3, 2, '#5a5450', 0.8);
  });
  // Festungen je Kapitel: Holzfort, Furt mit Brücke, Steinburg
  const BW = 150,
    BH = 130,
    bx = BW / 2,
    by = 112;
  canvasTex(scene, 'mn_boss0', BW, BH, (ctx) => {
    ground(ctx, bx, by, 64, 'rgba(36,24,14,0.8)');
    tower(ctx, bx - 64, by - 4, 22, 54, '#4a2a18', false);
    tower(ctx, bx + 42, by - 4, 22, 54, '#4a2a18', false);
    for (let x = bx - 40; x <= bx + 40; x += 6) stake(ctx, x, by + 2 - Math.abs(x - bx) * 0.05, 36 + ((x / 6) % 2) * 4, '#6a4a2a');
    poly(ctx, [bx - 12, by + 2, bx - 12, by - 22, bx, by - 30, bx + 12, by - 22, bx + 12, by + 2], '#1a100a', 1.4);
    for (let x = bx - 9; x <= bx + 9; x += 6) line(ctx, [x, by, x, by - 24], '#4a3018', 1.6);
  });
  canvasTex(scene, 'mn_boss1', BW, BH, (ctx) => {
    ground(ctx, bx, by, 66, 'rgba(24,30,28,0.8)');
    ell(
      ctx,
      bx,
      by - 6,
      70,
      13,
      lin(ctx, 0, by - 19, 0, by + 7, [
        [0, '#2a4a52'],
        [1, '#14262a'],
      ]),
      1.2,
    );
    line(ctx, [bx - 60, by - 8, bx - 30, by - 8], 'rgba(160,200,200,0.35)', 1);
    line(ctx, [bx + 20, by - 3, bx + 50, by - 3], 'rgba(160,200,200,0.35)', 1);
    tower(ctx, bx + 18, by - 14, 30, 64, '#3a3036', true);
    poly(
      ctx,
      [bx - 62, by - 4, bx - 54, by - 24, bx + 24, by - 24, bx + 30, by - 4, bx + 18, by - 4, bx - 12, by - 18, bx - 42, by - 4],
      lin(ctx, 0, by - 24, 0, by, [
        [0, '#8a827a'],
        [1, '#4a4440'],
      ]),
      1.4,
    );
    line(ctx, [bx - 56, by - 26, bx + 26, by - 26], INK, 2);
    for (const x of [bx - 50, bx + 4]) for (let k = 0; k < 4; k++) stake(ctx, x + k * 7, by + 6, 14, '#5a3a20');
  });
  canvasTex(scene, 'mn_boss2', BW, BH, (ctx) => {
    ground(ctx, bx, by, 66, 'rgba(30,24,20,0.85)');
    tower(ctx, bx - 66, by, 26, 78, '#5a2420', true);
    tower(ctx, bx + 40, by, 26, 78, '#5a2420', true);
    poly(
      ctx,
      [bx - 42, by, bx - 42, by - 50, bx + 42, by - 50, bx + 42, by],
      lin(ctx, bx - 42, 0, bx + 42, 0, [
        [0, '#7a726a'],
        [1, '#3e3834'],
      ]),
      1.4,
    );
    for (let x = bx - 42; x < bx + 42; x += 12) poly(ctx, [x, by - 50, x, by - 57, x + 7, by - 57, x + 7, by - 50], '#6a625a', 1.1);
    for (let yy = by - 8; yy > by - 50; yy -= 8) line(ctx, [bx - 41, yy, bx + 41, yy], 'rgba(0,0,0,0.22)', 0.8);
    poly(ctx, [bx - 14, by, bx - 14, by - 24, bx, by - 34, bx + 14, by - 24, bx + 14, by], '#120a06', 1.4);
    for (let x = bx - 10; x <= bx + 10; x += 5) line(ctx, [x, by - 2, x, by - 28], '#4a4448', 1.2);
    for (let y = by - 6; y > by - 26; y -= 6) line(ctx, [bx - 12, y, bx + 12, y], '#4a4448', 1.2);
    for (const x of [bx - 30, bx + 26]) ell(ctx, x, by - 30, 2, 3.5, '#ffb040');
  });
  // Hilfstexturen
  canvasTex(scene, 'map_cloud', 256, 160, (ctx) => {
    ctx.save();
    ctx.scale(1, 160 / 256);
    ctx.fillStyle = rad(ctx, 128, 128, 128, [
      [0, 'rgba(0,0,0,0.55)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(0, 0, 256, 256);
    ctx.restore();
  });
  canvasTex(scene, 'map_fog', 256, 256, (ctx) => {
    const blobs = [
      [128, 128, 120],
      [80, 110, 70],
      [170, 150, 80],
      [120, 170, 60],
      [160, 90, 60],
    ];
    for (const [x, y, r] of blobs) {
      ctx.fillStyle = rad(ctx, x, y, r, [
        [0, 'rgba(176,176,184,0.45)'],
        [1, 'rgba(150,150,160,0)'],
      ]);
      ctx.fillRect(0, 0, 256, 256);
    }
  });
  canvasTex(scene, 'map_glow', 64, 64, (ctx) => {
    ctx.fillStyle = rad(ctx, 32, 32, 32, [
      [0, 'rgba(255,200,120,0.9)'],
      [0.4, 'rgba(255,120,30,0.35)'],
      [1, 'rgba(255,80,0,0)'],
    ]);
    ctx.fillRect(0, 0, 64, 64);
  });
  canvasTex(scene, 'map_crow', 18, 10, (ctx) => {
    ctx.fillStyle = '#0a0806';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(5, 0, 9, 6);
    ctx.quadraticCurveTo(13, 0, 18, 2);
    ctx.quadraticCurveTo(13, 3, 9, 9);
    ctx.quadraticCurveTo(5, 3, 0, 2);
    ctx.fill();
  });
}

/** Kleines Landschaftsbild für die Regionsübersicht (Wald, Moor, Berge …). */
export function drawRegionIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, style: number, alpha = 1) {
  if (style === 4) {
    // verschneite Gipfel
    g.fillStyle(0x46505a, alpha).fillTriangle(x - 13, y + 5, x - 3, y - 10, x + 7, y + 5);
    g.fillStyle(0xe4ecf2, alpha).fillTriangle(x - 7, y - 4, x - 3, y - 10, x + 1, y - 4);
    g.fillStyle(0x3a4450, alpha).fillTriangle(x - 2, y + 5, x + 6, y - 6, x + 14, y + 5);
    g.fillStyle(0xe4ecf2, alpha).fillTriangle(x + 3, y - 2, x + 6, y - 6, x + 9, y - 2);
  } else if (style === 5) {
    // Grabhügel mit Stein und Schwert
    g.fillStyle(0x4a4636, alpha).fillEllipse(x, y + 4, 26, 9);
    g.fillStyle(0x8a8678, alpha).fillRect(x - 6, y - 8, 4, 10);
    g.lineStyle(1.5, 0xb0b0b0, alpha).lineBetween(x + 6, y + 2, x + 6, y - 9);
    g.lineStyle(1.5, 0x6a5030, alpha).lineBetween(x + 3, y - 6, x + 9, y - 6);
  } else if (style === 6) {
    // Sonne über der Ebene
    g.fillStyle(0xffd070, alpha).fillCircle(x + 4, y - 4, 6);
    g.lineStyle(2, 0xa08644, alpha).lineBetween(x - 13, y + 6, x + 13, y + 6);
    g.lineStyle(1, 0xc8ae5a, alpha);
    for (const dx of [-10, -5, 0, 6, 11]) g.lineBetween(x + dx, y + 6, x + dx + 1, y + 1);
  } else if (style === 7) {
    // Fluss mit Baum
    g.fillStyle(0x385a68, alpha).fillEllipse(x, y + 5, 28, 6);
    g.fillStyle(0x2a1a10, alpha).fillRect(x - 6, y - 2, 2, 6);
    g.fillStyle(0x3e6428, alpha).fillCircle(x - 5, y - 5, 6);
    g.fillStyle(0x6e9a3e, alpha * 0.8).fillCircle(x - 7, y - 7, 3);
  } else if (style === 8) {
    // brennende Stämme
    g.lineStyle(2, 0x120a06, alpha)
      .lineBetween(x - 7, y + 5, x - 7, y - 9)
      .lineBetween(x + 1, y + 5, x + 1, y - 11)
      .lineBetween(x + 8, y + 5, x + 8, y - 7);
    g.fillStyle(0xff7a24, alpha).fillEllipse(x, y + 5, 22, 5);
    g.fillStyle(0xffd080, alpha).fillEllipse(x, y + 5, 10, 2);
  } else if (style === 0) {
    for (const [dx, s] of [
      [-7, 7],
      [6, 8],
      [0, 9],
    ] as const) {
      g.fillStyle(0x1f2c18, alpha).fillTriangle(x + dx, y - s * 1.3, x + dx - s * 0.7, y + 3, x + dx + s * 0.7, y + 3);
      g.fillStyle(0x46602e, alpha * 0.8).fillTriangle(x + dx, y - s * 1.3, x + dx - s * 0.35, y - 2, x + dx, y - 2);
    }
  } else if (style === 1) {
    g.fillStyle(0x2a4a50, alpha).fillEllipse(x, y + 5, 26, 7);
    g.lineStyle(1.5, 0x5a6a3a, alpha);
    for (const dx of [-8, -4, 5, 9]) g.lineBetween(x + dx, y + 4, x + dx + 1, y - 7);
    g.lineStyle(1.5, 0x0e0a08, alpha)
      .lineBetween(x - 1, y + 4, x - 1, y - 10)
      .lineBetween(x - 1, y - 6, x - 6, y - 10)
      .lineBetween(x - 1, y - 4, x + 3, y - 9);
  } else {
    g.fillStyle(0x3a2c26, alpha).fillTriangle(x - 13, y + 5, x - 3, y - 10, x + 7, y + 5);
    g.fillStyle(0x7c6a5c, alpha).fillTriangle(x - 13, y + 5, x - 3, y - 10, x - 4, y + 5);
    g.fillStyle(0x3a2c26, alpha).fillTriangle(x - 2, y + 5, x + 6, y - 6, x + 14, y + 5);
    g.fillStyle(0x7c6a5c, alpha).fillTriangle(x - 2, y + 5, x + 6, y - 6, x + 5, y + 5);
    g.lineStyle(1.5, 0xff7a24, alpha).lineBetween(x - 10, y + 7, x + 8, y + 6);
  }
}
