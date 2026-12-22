// Zusammengesetzte Einheitengrafik: Körper + Rüstung + Waffe, je Fraktion eigene Optik.
// Texturen werden erst bei Bedarf gezeichnet (ensureUnitTexture): größer gemalt (SS)
// und sauber auf Texturgröße heruntergerechnet, mit Lichtkante und Bodenschatten, in drei Varianten (Hautton, Haare, Bart, Kriegsbemalung).
import Phaser from 'phaser';
import type { ArmorId, Faction, Loadout, WeaponId } from '../core/units';
import { MOBILE } from './mobile';

type Ctx = CanvasRenderingContext2D;
const OUT = '#0b090a';
/**
 * Texturauflösung: Figuren liegen dreifach (Handy: doppelt) so groß vor, damit sie beim Zoomen und auf großen Bildschirmen
 * scharf bleiben (gemessen Dezember 2026: dreifach etwa 70 MB Figurenbilder in einer vollen Schlacht).
 */
export const UNIT_RES = MOBILE ? 2 : 3;
/** Gemalt wird 1,5-mal größer als die Textur und dann verkleinert (glattere Kanten). */
const SS = UNIT_RES * 1.5;
export const UNIT_VARIANTS = 3;

// ---------------- Zeichenhelfer ----------------
function stroke(ctx: Ctx, lw: number) {
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}
function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, lw = 1.2) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, lw);
}
/** Freie Form: `fn` baut den Pfad, dann füllen und umranden. */
function shape(ctx: Ctx, fn: () => void, fill: string | CanvasGradient, lw = 1.2) {
  ctx.beginPath();
  fn();
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, lw);
}
function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, lw = 1.2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, lw);
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, lw = 1.2) {
  poly(ctx, [x, y, x + w, y, x + w, y + h, x, y + h], fill, lw);
}
function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, w: number, outline = true) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  if (outline) {
    ctx.lineWidth = w + 1.8;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
/** Gliedmaße: Linie über mehrere Punkte mit Umriss. */
function limb(ctx: Ctx, pts: number[], color: string | CanvasGradient, w: number) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineWidth = w + 1.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function arc(ctx: Ctx, x: number, y: number, r: number, a0: number, a1: number, color: string, w: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.lineWidth = w + 1.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function grad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, a: string, b: string, c?: string) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  if (c) {
    g.addColorStop(0.5, b);
    g.addColorStop(1, c);
  } else g.addColorStop(1, b);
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
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.translate(-px, -py);
  fn();
  ctx.restore();
}
function shift(ctx: Ctx, dx: number, dy: number, fn: () => void) {
  ctx.save();
  ctx.translate(dx, dy);
  fn();
  ctx.restore();
}
/** Zeichnet `fn` nur innerhalb des Polygons (für Kettenhemd, Steppung, Holzmaserung). */
function within(ctx: Ctx, pts: number[], fn: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.clip();
  fn();
  ctx.restore();
}
function withinPath(ctx: Ctx, path: () => void, fn: () => void) {
  ctx.save();
  ctx.beginPath();
  path();
  ctx.closePath();
  ctx.clip();
  fn();
  ctx.restore();
}
/** Kettenhemd-Muster: versetzte kleine Ringe. */
function mail(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, dark: string, light: string) {
  for (let y = y0, r = 0; y < y1; y += 1.6, r++) {
    for (let x = x0 + (r % 2) * 0.8; x < x1; x += 1.6) {
      ctx.fillStyle = dark;
      ctx.fillRect(x, y, 1.1, 1.1);
      ctx.fillStyle = light;
      ctx.fillRect(x, y, 0.55, 0.55);
    }
  }
}
/** Glanzlinie auf Metall. */
function shine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, a = 0.7, w = 0.8) {
  line(ctx, x1, y1, x2, y2, `rgba(255,250,235,${a})`, w, false);
}

// ---------------- Farben ----------------
interface Pal {
  skin: string;
  skinL: string;
  skinD: string;
  hair: string;
  cloth: string;
  clothL: string;
  clothD: string;
  leather: string;
  leatherL: string;
  wood: string;
  woodD: string;
  metal: string;
  metalD: string;
  metalL: string;
  trim: string;
  eye: string;
  bone: string;
  orc: boolean;
  v: number;
}
function pal(faction: Faction, v: number): Pal {
  if (faction === 'orks') {
    const skins = [
      ['#62823a', '#88a856', '#2e4418'],
      ['#737c3c', '#9aa258', '#373c18'],
      ['#506e46', '#729266', '#243828'],
    ];
    const [skin, skinL, skinD] = skins[v % 3];
    return {
      skin,
      skinL,
      skinD,
      hair: '#161110',
      cloth: '#4e3322',
      clothL: '#6e4c32',
      clothD: '#241710',
      leather: '#3e2a1a',
      leatherL: '#5e4028',
      wood: '#4e3620',
      woodD: '#22160c',
      metal: '#5c6066',
      metalD: '#1c1e22',
      metalL: '#9aa0a6',
      trim: '#8a3a1e',
      eye: '#ff3a1a',
      bone: '#ddd2b2',
      orc: true,
      v,
    };
  }
  const skins = [
    ['#c8a084', '#e0bea2', '#8a6248'],
    ['#a87a5c', '#c69878', '#6a4832'],
    ['#d8b294', '#eccbb0', '#a07a5c'],
  ];
  const hairs = ['#3a2618', '#7a5a32', '#1c1612'];
  const [skin, skinL, skinD] = skins[v % 3];
  return {
    skin,
    skinL,
    skinD,
    hair: hairs[v % 3],
    cloth: '#8a1a1a',
    clothL: '#b4322c',
    clothD: '#3e0a0a',
    leather: '#5a4330',
    leatherL: '#7e5e42',
    wood: '#6a4a2c',
    woodD: '#2e1f12',
    metal: '#868d97',
    metalD: '#3a3e46',
    metalL: '#d8dde3',
    trim: '#d0aa5e',
    eye: '#1a1414',
    bone: '#ddd2b2',
    orc: false,
    v,
  };
}

/**
 * Stellung der Glieder: `s` Schritt (−1 … 1, Beine/Hufe), `a` Schlag (−0,6 Ausholen … 1 Treffer, Fernkampf ab 0,5 abgeschossen),
 * `ph` Laufphase 0 … 1 (Räder drehen sich fortlaufend).
 */
interface Pose {
  s: number;
  a: number;
  ph?: number;
}
/** Bilder je Laufzyklus und Angriff (Namen `w0`…, `a0`…). */
export const WALK_FRAMES = 6;
export const ATTACK_FRAMES = 4;
const ATTACK_A = [-0.55, 0.35, 1.05, 0.7];
export const POSES: Record<string, Pose> = { idle: { s: 0, a: 0 } };
for (let k = 0; k < WALK_FRAMES; k++) {
  const ph = k / WALK_FRAMES;
  POSES[`w${k}`] = { s: Math.round(Math.sin(ph * Math.PI * 2) * 100) / 100, a: 0, ph };
}
ATTACK_A.forEach((a, k) => (POSES[`a${k}`] = { s: 0, a }));
/** Abgeschossen bzw. zugeschlagen (für Darstellungen mit nur zwei Zuständen). */
const on = (a: number) => a > 0.5;
/** Auszug der Sehne: voll gespannt bei 0, beim Ausholen noch etwas weiter, abgeschossen 0. */
const drawPull = (a: number, k: number) => (on(a) ? 0 : k * Math.min(1.35, 1 - Math.min(0, a) * 0.6));

// ---------------- Köpfe ----------------
/** Menschenkopf, Blick nach rechts; (hx, hy) = Mitte des Kopfes. */
function humanHead(ctx: Ctx, P: Pal, armor: ArmorId, hx: number, hy: number) {
  const face = () => {
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 4.5, hy - 3);
        ctx.quadraticCurveTo(hx - 1, hy - 7, hx + 4, hy - 4.5);
        ctx.lineTo(hx + 5, hy - 0.5);
        ctx.lineTo(hx + 6.6, hy + 1.5); // Nase
        ctx.lineTo(hx + 5, hy + 2.2);
        ctx.quadraticCurveTo(hx + 5, hy + 5.5, hx + 1.5, hy + 6);
        ctx.quadraticCurveTo(hx - 4, hy + 5.5, hx - 4.8, hy + 1);
      },
      grad(ctx, hx - 5, hy - 6, hx + 6, hy + 6, P.skinL, P.skin, P.skinD),
    );
    rect(ctx, hx + 2.3, hy - 0.8, 1.7, 1.1, P.eye, 0);
    line(ctx, hx + 1.6, hy - 1.9, hx + 4.4, hy - 2.2, P.orc ? P.skinD : P.hair, 0.8, false); // Braue
    if (P.v === 1) {
      // Bart
      shape(
        ctx,
        () => {
          ctx.moveTo(hx - 1, hy + 2);
          ctx.lineTo(hx + 5.2, hy + 2.6);
          ctx.quadraticCurveTo(hx + 4.5, hy + 7.5, hx + 0.5, hy + 7.8);
          ctx.quadraticCurveTo(hx - 2.5, hy + 6, hx - 1, hy + 2);
        },
        P.hair,
        0.8,
      );
    } else if (P.v === 2) line(ctx, hx + 3, hy + 3.4, hx + 5, hy + 3.2, P.hair, 0.9, false); // Schnurrbart
  };
  if (armor === 'leicht') {
    face();
    // Gugel (Kapuze mit Schulterkragen)
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 6.5, hy + 5);
        ctx.quadraticCurveTo(hx - 7.5, hy - 6, hx - 1, hy - 7.5);
        ctx.quadraticCurveTo(hx + 4.5, hy - 8, hx + 5.2, hy - 3.6);
        ctx.lineTo(hx + 1.5, hy - 4.6);
        ctx.quadraticCurveTo(hx - 2.5, hy - 3, hx - 2.4, hy + 3);
        ctx.lineTo(hx - 1, hy + 7);
      },
      grad(ctx, hx - 7, hy - 8, hx + 5, hy + 6, P.clothL, P.cloth, P.clothD),
    );
    if (P.v === 0)
      shape(
        ctx,
        () => {
          ctx.moveTo(hx - 6, hy - 2);
          ctx.quadraticCurveTo(hx - 12, hy + 1, hx - 11, hy + 6);
          ctx.quadraticCurveTo(hx - 9, hy + 1, hx - 5.5, hy + 1);
        },
        P.clothD,
        0.9,
      ); // Zipfel
  } else if (armor === 'mittel') {
    // Kettenhaube + Eisenhut
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 6, hy + 6);
        ctx.quadraticCurveTo(hx - 7, hy - 5, hx, hy - 5.5);
        ctx.quadraticCurveTo(hx + 5.5, hy - 5, hx + 5.4, hy + 1);
        ctx.lineTo(hx + 5, hy + 6.5);
      },
      '#555a62',
    );
    within(ctx, [hx - 7, hy - 6, hx + 6, hy - 6, hx + 6, hy + 7, hx - 7, hy + 7], () =>
      mail(ctx, hx - 7, hy - 6, hx + 6, hy + 7, '#2a2d33', '#a8aeb6'),
    );
    // Gesichtsöffnung
    shape(
      ctx,
      () => {
        ctx.moveTo(hx + 0.5, hy - 2.5);
        ctx.lineTo(hx + 5, hy - 2.5);
        ctx.lineTo(hx + 6.4, hy + 1.6);
        ctx.lineTo(hx + 5, hy + 2.4);
        ctx.lineTo(hx + 4.8, hy + 4.2);
        ctx.quadraticCurveTo(hx + 2, hy + 5, hx + 0.8, hy + 3.5);
      },
      grad(ctx, hx, hy - 3, hx + 6, hy + 5, P.skinL, P.skin),
      0.9,
    );
    rect(ctx, hx + 2.6, hy - 1.1, 1.6, 1.1, P.eye, 0);
    // Hut mit Krempe
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 5.5, hy - 3.5);
        ctx.quadraticCurveTo(hx - 5, hy - 10.5, hx + 0.5, hy - 10.5);
        ctx.quadraticCurveTo(hx + 6, hy - 10.5, hx + 6, hy - 3.5);
      },
      grad(ctx, hx - 5, hy - 11, hx + 6, hy - 3, P.metalL, P.metal, P.metalD),
    );
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 10, hy - 2.5);
        ctx.quadraticCurveTo(hx, hy - 5.5, hx + 10.5, hy - 2.8);
        ctx.quadraticCurveTo(hx, hy - 1.2, hx - 10, hy - 2.5);
      },
      grad(ctx, hx - 10, hy - 5, hx + 10, hy - 1, P.metalL, P.metalD),
    );
    shine(ctx, hx - 2.5, hy - 9, hx - 4, hy - 5, 0.6);
  } else {
    // Topfhelm mit Sehschlitz, Atemlöchern und Helmzier
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 5.8, hy + 6.5);
        ctx.lineTo(hx - 6.2, hy - 5.5);
        ctx.quadraticCurveTo(hx, hy - 9.5, hx + 6, hy - 5.8);
        ctx.lineTo(hx + 6.6, hy + 6);
        ctx.lineTo(hx + 1, hy + 7.5);
      },
      grad(ctx, hx - 6, hy - 9, hx + 7, hy + 7, P.metalL, P.metal, P.metalD),
    );
    rect(ctx, hx + 0.6, hy - 2.6, 6, 1.4, '#08080a', 0);
    rect(ctx, hx + 0.6, hy + 0.6, 6, 1.1, '#08080a', 0);
    ctx.fillStyle = '#08080a';
    for (const [x, y] of [
      [3, 3.5],
      [5, 3.5],
      [3, 5.2],
      [5, 5.2],
    ])
      ctx.fillRect(hx + x, hy + y, 0.8, 0.8);
    line(ctx, hx + 3.6, hy - 6.5, hx + 3.6, hy + 6.6, 'rgba(0,0,0,0.35)', 0.8, false);
    if (!P.orc) line(ctx, hx + 2.5, hy - 1.2, hx + 2.5, hy + 5, P.trim, 0.9, false); // Kreuz am Visier
    shine(ctx, hx - 3.6, hy - 5, hx - 3.8, hy + 4, 0.55, 1);
    // Helmzier: Federbusch
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 1, hy - 7.5);
        ctx.bezierCurveTo(hx - 4, hy - 15, hx - 10, hy - 14, hx - 13, hy - 9);
        ctx.bezierCurveTo(hx - 9, hy - 11, hx - 6, hy - 9.5, hx - 4, hy - 6.8);
      },
      grad(ctx, hx - 13, hy - 15, hx, hy - 6, P.clothL, P.cloth, P.clothD),
      1,
    );
  }
}

/** Orkkopf, vorgeschoben, mit Hauern; (hx, hy) = Mitte. */
function orcHead(ctx: Ctx, P: Pal, armor: ArmorId, hx: number, hy: number) {
  // Spitzes Ohr nach hinten
  poly(ctx, [hx - 3, hy - 1, hx - 11, hy - 4 - P.v, hx - 4, hy + 3], grad(ctx, hx - 11, hy - 4, hx - 3, hy + 3, P.skinL, P.skinD), 1);
  // Schädel mit Wulst und Kiefer
  shape(
    ctx,
    () => {
      ctx.moveTo(hx - 5, hy + 4);
      ctx.quadraticCurveTo(hx - 7, hy - 6, hx, hy - 6.5);
      ctx.quadraticCurveTo(hx + 5.5, hy - 6.5, hx + 6.5, hy - 2.5); // Stirnwulst
      ctx.lineTo(hx + 7.5, hy - 1);
      ctx.lineTo(hx + 6.5, hy + 1);
      ctx.lineTo(hx + 8.5, hy + 2.5); // Nase
      ctx.lineTo(hx + 7.5, hy + 4);
      ctx.lineTo(hx + 9, hy + 6.5); // Unterkiefer vorstehend
      ctx.quadraticCurveTo(hx + 8, hy + 10, hx + 2, hy + 10);
      ctx.quadraticCurveTo(hx - 3.5, hy + 9.5, hx - 5, hy + 4);
    },
    grad(ctx, hx - 6, hy - 6, hx + 8, hy + 10, P.skinL, P.skin, P.skinD),
  );
  // Maul, Hauer
  line(ctx, hx + 3, hy + 6, hx + 8.6, hy + 6.4, '#1a0d08', 0.8, false);
  const t = 2.6 + P.v * 0.7;
  poly(ctx, [hx + 4.2, hy + 6.6, hx + 5, hy + 6.6 - t, hx + 6, hy + 6.6], P.bone, 0.8);
  poly(ctx, [hx + 7.4, hy + 6.6, hx + 8.1, hy + 6.6 - t * 0.8, hx + 8.9, hy + 6.6], P.bone, 0.8);
  // Kriegsbemalung
  if (P.v === 1) {
    line(ctx, hx + 1, hy - 4.5, hx + 4, hy + 3, '#a01a12', 1, false);
    line(ctx, hx - 1, hy - 4.5, hx + 2, hy + 3, '#a01a12', 0.8, false);
  }
  if (P.v === 2)
    shape(
      ctx,
      () => {
        ctx.moveTo(hx + 1, hy - 1.5);
        ctx.lineTo(hx + 7, hy - 1);
        ctx.lineTo(hx + 6, hy + 1);
        ctx.lineTo(hx + 1.5, hy + 0.8);
      },
      'rgba(230,225,210,0.75)',
      0,
    );
  // Auge glüht
  const eye = () => {
    rect(ctx, hx + 3.3, hy - 1.3, 2.4, 1.3, P.eye, 0);
    glow(ctx, hx + 4.5, hy - 0.6, 3.6, 'rgba(255,60,20,0.55)');
  };
  if (armor === 'leicht') {
    eye();
    // Haarknoten bzw. Irokese
    if (P.v === 0)
      shape(
        ctx,
        () => {
          ctx.moveTo(hx - 4, hy - 5);
          ctx.quadraticCurveTo(hx - 6, hy - 12, hx - 1, hy - 13);
          ctx.quadraticCurveTo(hx - 2, hy - 9, hx + 1, hy - 6.2);
        },
        P.hair,
        1,
      );
    else
      for (let i = 0; i < 4; i++)
        poly(
          ctx,
          [hx - 4 + i * 2.2, hy - 5.5 + i * 0.2, hx - 4.6 + i * 2.4, hy - 10 + i * 0.4, hx - 2.4 + i * 2.2, hy - 6 + i * 0.2],
          P.hair,
          0.8,
        );
  } else if (armor === 'mittel') {
    // Lederkappe mit Eisenband und Dorn
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 6.5, hy + 0.5);
        ctx.quadraticCurveTo(hx - 7, hy - 8, hx, hy - 8);
        ctx.quadraticCurveTo(hx + 6.5, hy - 8, hx + 7.2, hy - 1.5);
        ctx.lineTo(hx + 1, hy - 2.5);
      },
      grad(ctx, hx - 6, hy - 8, hx + 7, hy, P.leatherL, P.leather),
    );
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 6.8, hy - 1);
        ctx.lineTo(hx + 7.4, hy - 2.6);
        ctx.lineTo(hx + 7.2, hy - 0.8);
        ctx.lineTo(hx - 6.6, hy + 1);
      },
      P.metal,
      0.9,
    );
    poly(ctx, [hx - 1.5, hy - 7.5, hx - 0.5, hy - 14, hx + 1, hy - 7.6], grad(ctx, hx, hy - 14, hx, hy - 7, P.metalL, P.metalD), 0.9);
    eye();
  } else {
    // Schwarzer Eisenhelm mit Hörnern und Gesichtsplatte
    poly(
      ctx,
      [hx - 4, hy - 5, hx - 13, hy - 9, hx - 15, hy - 16, hx - 9, hy - 10, hx - 3, hy - 8],
      grad(ctx, hx - 15, hy - 16, hx - 3, hy - 5, '#efe6cc', P.bone, '#8a8270'),
      1,
    );
    shape(
      ctx,
      () => {
        ctx.moveTo(hx - 6.8, hy + 5);
        ctx.lineTo(hx - 7, hy - 4);
        ctx.quadraticCurveTo(hx - 2, hy - 10.5, hx + 5, hy - 7.5);
        ctx.lineTo(hx + 8.5, hy - 1.5);
        ctx.lineTo(hx + 9, hy + 3.5);
        ctx.lineTo(hx + 4.5, hy + 5.5);
      },
      grad(ctx, hx - 7, hy - 10, hx + 9, hy + 5, '#5a5e66', '#2a2c30', '#0e0f11'),
    );
    rect(ctx, hx + 1.8, hy - 2, 7, 1.8, '#050505', 0);
    rect(ctx, hx + 3.6, hy - 1.8, 2.6, 1.3, P.eye, 0);
    glow(ctx, hx + 5, hy - 1.1, 4.6, 'rgba(255,60,20,0.7)');
    for (const x of [-4, 0, 4]) ell(ctx, hx + x, hy - 6.4 + Math.abs(x) * 0.25, 0.6, 0.6, P.metalL, 0);
    poly(
      ctx,
      [hx + 3, hy - 7.6, hx + 9, hy - 17, hx + 6.5, hy - 6.5],
      grad(ctx, hx + 3, hy - 17, hx + 9, hy - 7, '#efe6cc', P.bone, '#8a8270'),
      1,
    );
    shine(ctx, hx - 5.2, hy - 3, hx - 1, hy - 7.6, 0.35);
  }
}

// ---------------- Fußtruppen ----------------
const HAND_X = 37;
const HAND_Y = 38;

function footLegs(ctx: Ctx, P: Pal, armor: ArmorId, s: number) {
  const orc = P.orc;
  const legs: [number, number][] = orc
    ? [
        [18, -s],
        [28, s],
      ]
    : [
        [20, -s],
        [27, s],
      ];
  legs.forEach(([x, d], i) => {
    const back = i === 0;
    const k = x + d * 1.2; // Knie
    const f = x + d * 2.4; // Knöchel
    const lift = d > 0 ? 1 : 0;
    const w = orc ? 4.4 : 3.4;
    const fill =
      armor === 'schwer'
        ? grad(ctx, x - w, 44, x + w, 58, P.metalL, P.metal, P.metalD)
        : armor === 'mittel'
          ? orc
            ? grad(ctx, x - w, 44, x + w, 58, P.leatherL, P.leather)
            : '#4a4e56'
          : orc
            ? grad(ctx, x - w, 44, x + w, 58, P.skinL, P.skin, P.skinD)
            : grad(ctx, x - w, 44, x + w, 58, '#7a6250', '#4a3a2e');
    shape(
      ctx,
      () => {
        ctx.moveTo(x - w, 44);
        ctx.lineTo(x + w, 44);
        ctx.lineTo(k + w * 0.85, 51 - lift);
        ctx.lineTo(f + w * 0.7, 56 - lift);
        ctx.lineTo(f - w * 0.7, 56 - lift);
        ctx.lineTo(k - w * 0.85, 51 - lift);
      },
      fill,
    );
    if (back) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x - w - 1, 44, w * 2 + 2, 13);
    }
    if (armor === 'mittel' && !orc)
      within(ctx, [x - w, 44, x + w, 44, k + w, 51, f + w, 56, f - w, 56, k - w, 51], () =>
        mail(ctx, x - w - 2, 44, x + w + 3, 57, '#24272c', '#a0a6ae'),
      );
    if (armor === 'schwer') {
      ell(ctx, k, 50.5 - lift, w * 0.9, 1.8, grad(ctx, k - 3, 49, k + 3, 52, P.metalL, P.metalD), 0.9);
      shine(ctx, k - 1, 52, f - 1, 55, 0.5);
    }
    if (orc && armor !== 'schwer') {
      line(ctx, k - w, 53 - lift, k + w, 52 - lift, P.leather, 1.2, false);
      line(ctx, k - w, 55 - lift, k + w, 54 - lift, P.leather, 1.2, false);
    }
    // Stiefel / Fuß
    const boot = armor === 'schwer' ? grad(ctx, f, 55, f, 60, P.metal, P.metalD) : orc && armor === 'leicht' ? P.skinD : '#1c1714';
    shape(
      ctx,
      () => {
        ctx.moveTo(f - w * 0.8, 55 - lift);
        ctx.lineTo(f + w * 0.7, 55 - lift);
        ctx.lineTo(f + w + 2.6, 58 - lift);
        ctx.lineTo(f + w + 2.6, 59.6 - lift);
        ctx.lineTo(f - w * 0.9, 59.6 - lift);
      },
      boot,
    );
    if (back) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(f - w - 1, 54 - lift, w * 2 + 5, 6);
    }
  });
}

function footTorso(ctx: Ctx, P: Pal, armor: ArmorId) {
  if (P.orc) return orcTorso(ctx, P, armor);
  const T = [15.5, 28, 31.5, 27, 33.5, 36, 32.5, 46, 16, 46, 14.5, 36];
  if (armor === 'leicht') {
    // Gambeson (gesteppt) mit Gürtel und Schärpe
    poly(ctx, T, grad(ctx, 14, 27, 34, 46, '#b49a74', '#8a7254', '#4e3e2c'));
    within(ctx, T, () => {
      for (let x = 17; x < 34; x += 2.6) line(ctx, x, 27, x + 0.6, 46, 'rgba(40,28,18,0.45)', 0.6, false);
      for (let y = 31; y < 46; y += 4) line(ctx, 14, y, 34, y - 0.5, 'rgba(40,28,18,0.3)', 0.5, false);
    });
    poly(ctx, [15.5, 44, 32.8, 44, 34, 52, 15, 52], grad(ctx, 15, 44, 34, 52, '#8a7254', '#4a3a28'), 1); // Rock
    line(ctx, 16, 31, 31, 42, P.cloth, 2.2, false); // Schärpe
    rect(ctx, 15.2, 42.6, 18, 2.2, P.leather, 0.9); // Gürtel
    rect(ctx, 23, 42.3, 2.6, 2.8, P.trim, 0.6);
    rect(ctx, 16.5, 44.5, 3.4, 4, P.leatherL, 0.8); // Tasche
  } else if (armor === 'mittel') {
    // Kettenhemd unter Wappenrock
    poly(ctx, [15, 28, 32, 27, 34, 36, 33.5, 51, 15, 51, 14, 36], '#5c6068');
    within(ctx, [15, 28, 32, 27, 34, 36, 33.5, 51, 15, 51, 14, 36], () => mail(ctx, 13, 26, 35, 52, '#24272c', '#b0b6be'));
    const TR = [18.5, 28.5, 30.5, 28, 31.5, 46, 32, 53.5, 25, 55.5, 17.5, 53.5, 18, 46];
    poly(ctx, TR, grad(ctx, 17, 28, 32, 55, P.clothL, P.cloth, P.clothD));
    within(ctx, TR, () => {
      line(ctx, 18, 29, 18.8, 54, P.trim, 0.9, false);
      line(ctx, 31, 29, 31.6, 54, P.trim, 0.9, false);
    });
    // Wappen: goldenes Kreuz
    line(ctx, 24.6, 32, 24.6, 42, P.trim, 1.6, false);
    line(ctx, 21, 35.5, 28.2, 35.5, P.trim, 1.6, false);
    rect(ctx, 17.6, 44.2, 14.2, 1.8, P.leather, 0.8);
    rect(ctx, 23.8, 43.9, 2.2, 2.4, P.trim, 0.5);
  } else {
    // Plattenpanzer: Brustplatte mit Grat, Bauchreifen, Waffenrock darunter
    poly(ctx, [17, 44, 32.5, 44, 34, 53, 16, 53], grad(ctx, 16, 44, 34, 53, P.clothL, P.clothD), 1);
    poly(ctx, T, grad(ctx, 14, 27, 34, 46, P.metalL, P.metal, P.metalD));
    line(ctx, 25.5, 28.5, 25.2, 44, 'rgba(255,255,255,0.5)', 0.7, false);
    line(ctx, 26.4, 28.5, 26.1, 44, 'rgba(0,0,0,0.35)', 0.7, false);
    for (const y of [40.5, 43, 45.5])
      poly(ctx, [15.6, y, 33, y - 0.3, 33.4, y + 2.4, 15.8, y + 2.6], grad(ctx, 15, y, 34, y + 3, P.metalL, P.metalD), 0.8);
    shine(ctx, 18, 30, 17.4, 38, 0.7, 1.1);
    poly(ctx, [21.5, 52, 28, 52, 27.5, 57, 24.8, 58.5, 22, 57], grad(ctx, 21, 52, 28, 58, P.cloth, P.clothD), 0.9); // Lendentuch
  }
}

function orcTorso(ctx: Ctx, P: Pal, armor: ArmorId) {
  // breit, vorgebeugt
  const body = () => {
    ctx.moveTo(10, 38);
    ctx.bezierCurveTo(7.5, 30, 13, 23.5, 21, 24);
    ctx.bezierCurveTo(29, 24.5, 35.5, 26.5, 36, 33);
    ctx.bezierCurveTo(36.5, 39, 35, 44, 33.5, 46.5);
    ctx.lineTo(13, 47);
    ctx.bezierCurveTo(10.5, 45, 9.5, 42, 10, 38);
  };
  const torso = (fill: string | CanvasGradient) => shape(ctx, body, fill);
  if (armor === 'leicht') {
    torso(grad(ctx, 9, 24, 36, 47, P.skinL, P.skin, P.skinD));
    withinPath(ctx, body, () => {
      line(ctx, 24, 31, 33, 31.5, 'rgba(0,0,0,0.22)', 0.8, false); // Brustmuskel
      line(ctx, 25, 36, 33, 36.5, 'rgba(0,0,0,0.16)', 0.6, false);
      line(ctx, 25, 40, 33, 40.5, 'rgba(0,0,0,0.16)', 0.6, false);
      if (P.v !== 2) for (let i = 0; i < 3; i++) line(ctx, 15 + i * 3, 30, 13 + i * 3, 40, 'rgba(150,25,15,0.7)', 0.9, false); // Bemalung
      line(ctx, 12, 28, 33, 44, P.leather, 2.2, false); // Gurt
    });
    // Knochenkette
    for (let i = 0; i < 6; i++) {
      const x = 22 + i * 2,
        y = 27.5 + Math.sin(i * 0.6) * 1.8 + i * 0.3;
      poly(ctx, [x - 0.8, y, x, y + 2.6, x + 0.8, y], P.bone, 0.6);
    }
    // Fellschurz
    shape(
      ctx,
      () => {
        ctx.moveTo(11, 43);
        ctx.lineTo(35, 42);
        for (let x = 35; x > 11; x -= 3) {
          ctx.lineTo(x - 1, 51 + (x % 2));
          ctx.lineTo(x - 3, 47.5);
        }
      },
      grad(ctx, 11, 42, 35, 52, '#6a5640', '#2e241a'),
      1,
    );
    rect(ctx, 11, 42, 24, 2.4, P.leather, 0.8);
  } else if (armor === 'mittel') {
    // Schuppenleder mit Nieten, Fellkragen
    torso(grad(ctx, 9, 24, 36, 47, P.clothL, P.cloth, P.clothD));
    withinPath(ctx, body, () => {
      for (let y = 28, r = 0; y < 47; y += 3, r++)
        for (let x = 9 + (r % 2) * 2; x < 37; x += 4) {
          arc(ctx, x + 2, y + 0.5, 2, 0.2, Math.PI - 0.2, 'rgba(20,12,6,0.55)', 0.5);
          ctx.fillStyle = P.metalL;
          ctx.fillRect(x + 1.7, y + 1.2, 0.7, 0.7);
        }
    });
    shape(
      ctx,
      () => {
        ctx.moveTo(9, 31);
        ctx.quadraticCurveTo(14, 21, 26, 23);
        ctx.quadraticCurveTo(33, 24, 35, 28);
        for (let x = 34; x > 9; x -= 2.5) {
          ctx.lineTo(x - 1.2, 30.5 + ((x * 3) % 2));
        }
      },
      grad(ctx, 9, 22, 35, 31, '#7a6650', '#3a2e22'),
      1,
    );
    poly(ctx, [11, 43, 35, 42, 34, 52, 29, 49.5, 24, 52.5, 18, 49.5, 12, 52], grad(ctx, 11, 42, 35, 52, P.leatherL, P.leather), 1);
    rect(ctx, 11, 42, 24, 2.4, '#1e140c', 0.8);
    ell(ctx, 23, 43.2, 1.8, 1.6, P.metalL, 0.6);
  } else {
    // Schwarze Eisenplatten mit Stacheln, Schädel am Gürtel
    poly(ctx, [12, 43, 35, 42, 34, 53, 13, 53], grad(ctx, 12, 42, 35, 53, P.cloth, P.clothD), 1);
    torso(grad(ctx, 9, 24, 36, 47, '#6a6e76', '#34373d', '#111214'));
    withinPath(ctx, body, () => {
      for (const y of [33, 38, 43]) line(ctx, 8, y + 1, 37, y - 0.5, 'rgba(0,0,0,0.6)', 0.9, false);
      for (const y of [33, 38, 43]) line(ctx, 8, y + 1.8, 37, y + 0.3, 'rgba(255,255,255,0.12)', 0.5, false);
      ctx.fillStyle = '#7a2a14';
      for (let i = 0; i < 9; i++) ctx.fillRect(14 + ((i * 7) % 20), 28 + ((i * 5) % 16), 1.6, 0.9); // Rost
    });
    shine(ctx, 26, 27, 33, 30, 0.4, 0.9);
    for (const [x, y] of [
      [13, 47],
      [20, 47.5],
      [27, 47.5],
    ])
      poly(ctx, [x, y, x + 6, y, x + 5.5, y + 5, x + 0.5, y + 5], grad(ctx, x, y, x + 6, y + 5, '#5a5e66', '#141518'), 0.8);
    ell(ctx, 30.5, 46, 2.6, 2.4, P.bone, 0.8);
    rect(ctx, 29.3, 45.2, 0.9, 0.9, '#111', 0);
    rect(ctx, 31.1, 45.2, 0.9, 0.9, '#111', 0);
  }
}

/** Schulterstück über dem Waffenarm. */
function pauldron(ctx: Ctx, P: Pal, armor: ArmorId, x: number, y: number) {
  if (armor === 'schwer') {
    if (P.orc) {
      ell(ctx, x, y, 6.5, 5, grad(ctx, x - 6, y - 5, x + 6, y + 5, '#6a6e76', '#202226'));
      for (const [dx, dy] of [
        [-4, -3],
        [0, -5],
        [4, -3.5],
      ])
        poly(
          ctx,
          [x + dx - 1.4, y + dy + 1.5, x + dx, y + dy - 5, x + dx + 1.4, y + dy + 1.5],
          grad(ctx, x, y - 8, x, y, P.metalL, P.metalD),
          0.8,
        );
    } else {
      ell(ctx, x, y + 1.5, 5.5, 4, grad(ctx, x - 5, y - 2, x + 5, y + 5, P.metalL, P.metalD));
      ell(ctx, x, y - 0.5, 5.2, 3.8, grad(ctx, x - 5, y - 4, x + 5, y + 3, P.metalL, P.metal, P.metalD));
      shine(ctx, x - 3, y - 2, x + 1, y - 3.4, 0.7);
    }
  } else if (armor === 'mittel') {
    if (P.orc) ell(ctx, x, y, 5.5, 4.2, grad(ctx, x - 5, y - 4, x + 5, y + 4, P.leatherL, P.leather));
    else {
      ell(ctx, x, y, 4.6, 3.8, '#5c6068');
      within(ctx, [x - 5, y - 4, x + 5, y - 4, x + 5, y + 4, x - 5, y + 4], () =>
        mail(ctx, x - 5, y - 4, x + 5, y + 4, '#24272c', '#b0b6be'),
      );
    }
  } else if (P.orc) {
    ell(ctx, x, y, 5, 4, grad(ctx, x - 5, y - 4, x + 5, y + 4, P.skinL, P.skin));
  } else {
    ell(ctx, x, y, 4.2, 3.6, grad(ctx, x - 4, y - 4, x + 4, y + 4, '#b49a74', '#6a5640'));
  }
}

/** Waffenarm von der Schulter zur Hand. */
function weaponArm(ctx: Ctx, P: Pal, armor: ArmorId, hx: number, hy: number) {
  const sx = P.orc ? 30 : 28.5;
  const sy = P.orc ? 30 : 30.5;
  const ex = (sx + hx) / 2 - 1;
  const ey = (sy + hy) / 2 + 2.5;
  const col =
    armor === 'schwer' ? (P.orc ? '#3a3d42' : P.metal) : armor === 'mittel' ? (P.orc ? P.leather : '#5c6068') : P.orc ? P.skin : '#9a8262';
  limb(ctx, [sx, sy, ex, ey, hx, hy], col, P.orc ? 4.4 : 3.4);
  if (armor === 'schwer') ell(ctx, ex, ey, 2.2, 2, P.orc ? '#4a4e56' : P.metalL, 0.8);
}
function hand(ctx: Ctx, P: Pal, armor: ArmorId, x: number, y: number) {
  const r = P.orc ? 2.9 : 2.4;
  ell(
    ctx,
    x,
    y,
    r,
    r,
    armor === 'schwer'
      ? grad(ctx, x - r, y - r, x + r, y + r, P.orc ? '#5a5e66' : P.metalL, P.metalD)
      : grad(ctx, x - r, y - r, x + r, y + r, P.skinL, P.skinD),
    1,
  );
}

/** Schild der Speerträger: kleiner, rund und hell, damit man sie auf einen Blick vom Schildwall unterscheidet. */
function spearShield(ctx: Ctx, P: Pal, x: number, y: number) {
  const [l, m, d] = P.orc ? ['#c8b48a', '#94805a', '#4e4028'] : ['#f2e8cc', '#d2c4a0', '#8a7a58'];
  ell(ctx, x, y, 7.2, 7.8, grad(ctx, x - 6, y - 7, x + 6, y + 7, l, m, d));
  within(ctx, [x - 8, y - 8, x + 8, y - 8, x + 8, y + 8, x - 8, y + 8], () => {
    if (P.orc) {
      // gespanntes Fell mit zwei Streifen
      line(ctx, x - 6, y - 4, x + 5, y + 5, '#5a2a18', 1.6, false);
      line(ctx, x - 4, y - 6.5, x + 6.5, y + 2.5, '#5a2a18', 1.2, false);
    } else {
      line(ctx, x, y - 7, x, y + 7, P.cloth, 2.2, false);
      line(ctx, x - 6.5, y, x + 6.5, y, P.cloth, 2.2, false);
    }
  });
  ctx.beginPath();
  ctx.ellipse(x, y, 6.9, 7.5, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = P.metal;
  ctx.stroke();
  ell(ctx, x, y, 2, 2, P.metalL, 0.7);
}

function shield(ctx: Ctx, P: Pal, x: number, y: number) {
  if (P.orc) {
    // Rundschild aus Planken, Eisenrand, roter Handabdruck
    ell(ctx, x, y, 8.5, 9.5, grad(ctx, x - 8, y - 9, x + 8, y + 9, '#6a5034', '#2a1c10'));
    within(ctx, [x - 9, y - 10, x + 9, y - 10, x + 9, y + 10, x - 9, y + 10], () => {
      for (let i = -6; i <= 6; i += 3.2) line(ctx, x + i, y - 10, x + i, y + 10, 'rgba(10,6,2,0.6)', 0.6, false);
    });
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 9, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = P.metal;
    ctx.stroke();
    if (P.v !== 1) {
      ell(ctx, x - 1, y + 1, 2.4, 2.6, '#8a1a10', 0);
      for (let i = 0; i < 4; i++) line(ctx, x - 2.6 + i * 1.3, y - 1, x - 3.2 + i * 1.5, y - 4.5, '#8a1a10', 0.9, false);
    } else {
      ell(ctx, x, y - 1, 3, 2.8, P.bone, 0.6);
      rect(ctx, x - 1.6, y - 1.6, 1, 1, '#111', 0);
      rect(ctx, x + 0.6, y - 1.6, 1, 1, '#111', 0);
    }
    ell(ctx, x, y, 1.8, 1.8, P.metalL, 0.7);
    // Nieten im Eisenrand
    for (let k = 0; k < 8; k++) {
      const an = (k * Math.PI) / 4 + 0.3;
      ell(ctx, x + Math.cos(an) * 7.9, y + Math.sin(an) * 8.9, 0.55, 0.55, P.metalL, 0);
    }
    // Hiebspuren
    line(ctx, x + 3, y - 6, x + 5.5, y - 2.5, 'rgba(255,230,200,0.35)', 0.5, false);
    line(ctx, x - 5, y + 4, x - 2.5, y + 6.5, 'rgba(10,6,2,0.6)', 0.6, false);
    return;
  }
  // Dreieckschild mit Wappenteilung und Goldrand
  const S = [x - 7, y - 9, x + 7, y - 9, x + 7, y + 1.5, x, y + 10.5, x - 7, y + 1.5];
  poly(ctx, S, grad(ctx, x - 7, y - 9, x + 7, y + 10, P.clothL, P.cloth, P.clothD));
  within(ctx, S, () => {
    poly(ctx, [x, y - 10, x + 8, y - 10, x + 8, y + 12, x, y + 12], P.v === 2 ? 'rgba(221,210,178,0.9)' : 'rgba(0,0,0,0)', 0);
    line(ctx, x, y - 6, x, y + 6, P.trim, 1.4, false);
    line(ctx, x - 4, y - 2.5, x + 4, y - 2.5, P.trim, 1.4, false);
    shine(ctx, x - 5.5, y - 7.5, x - 5.5, y + 1, 0.35, 0.8);
  });
  ctx.beginPath();
  for (let i = 0; i < S.length; i += 2) {
    if (i) ctx.lineTo(S[i], S[i + 1]);
    else ctx.moveTo(S[i], S[i + 1]);
  }
  ctx.closePath();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = P.trim;
  ctx.stroke();
  // Nieten am Rand, Kerben und abgeplatzte Farbe
  for (const [nx, ny] of [
    [x - 5.6, y - 7.6],
    [x + 5.6, y - 7.6],
    [x - 5.6, y + 0.8],
    [x + 5.6, y + 0.8],
    [x, y + 8.4],
  ])
    ell(ctx, nx, ny, 0.55, 0.55, P.metalL, 0);
  within(ctx, S, () => {
    line(ctx, x + 4.5, y - 6, x + 6.5, y - 3, 'rgba(30,18,10,0.55)', 0.5, false);
    line(ctx, x - 6, y + 2.5, x - 3.5, y + 5.5, 'rgba(255,240,220,0.3)', 0.45, false);
    ell(ctx, x + 3.5, y + 4.5, 1, 0.7, 'rgba(60,40,24,0.5)', 0);
  });
}

/** Zweitwaffe in der freien Hand (links vor dem Körper). */
function offWeapon(ctx: Ctx, P: Pal, w: WeaponId, x: number, y: number, a: number) {
  rot(ctx, x, y, -a * 0.5, () => {
    switch (w) {
      case 'axt':
      case 'saebel':
        line(ctx, x, y + 2, x - 3, y - 12, P.wood, 1.8);
        if (w === 'axt')
          poly(
            ctx,
            [x - 3, y - 12, x - 9, y - 14, x - 9.5, y - 6, x - 3, y - 8],
            grad(ctx, x - 9, y - 14, x - 3, y - 6, P.metalL, P.metalD),
            1,
          );
        else line(ctx, x - 3, y - 4, x - 6, y - 16, P.metalL, 1.8);
        break;
      case 'speer':
      case 'lanze':
        line(ctx, x + 2, y + 10, x - 4, y - 18, P.wood, 1.8);
        poly(ctx, [x - 4, y - 23, x - 2, y - 17, x - 6.5, y - 17.5], P.metalL, 0.9);
        break;
      default: // Schwert
        poly(
          ctx,
          [x - 1.2, y - 1, x + 1, y - 0.6, x - 2.2, w === 'schwert' ? y - 16 : y - 12, x - 3.4, w === 'schwert' ? y - 14.6 : y - 10.6],
          grad(ctx, x - 3, y - 16, x + 1, y, P.metalL, P.metalD),
          0.9,
        );
        line(ctx, x - 3, y - 1.2, x + 3, y - 0.4, P.trim, 1.4, false);
    }
    ell(ctx, x, y + 1, 2.4, 2.4, grad(ctx, x - 2, y - 1, x + 2, y + 3, P.skinL, P.skinD), 1);
  });
}

function footWeapon(ctx: Ctx, P: Pal, armor: ArmorId, w: WeaponId, a: number) {
  const hx = HAND_X;
  const hy = HAND_Y;
  const blade = (x0: number, y0: number, x1: number, y1: number) => grad(ctx, x0, y0, x1, y1, P.metalL, P.metal, P.metalD);
  switch (w) {
    case 'axt':
      weaponArm(ctx, P, armor, hx, hy);
      rot(ctx, hx, hy, a * 1.3, () => {
        line(ctx, hx, hy + 5, hx + 3, hy - 20, P.wood, 2.2);
        if (P.orc) {
          // grobe Bartaxt mit Zacken
          poly(
            ctx,
            [hx + 2, hy - 22, hx + 13, hy - 27, hx + 11, hy - 20, hx + 14, hy - 14, hx + 3, hy - 14],
            blade(hx, hy - 27, hx + 14, hy - 12),
            1.1,
          );
          line(ctx, hx + 11.5, hy - 25.5, hx + 13.2, hy - 15, 'rgba(255,240,220,0.6)', 0.7, false);
        } else {
          shape(
            ctx,
            () => {
              ctx.moveTo(hx + 2.4, hy - 21.5);
              ctx.quadraticCurveTo(hx + 8, hy - 23, hx + 11.5, hy - 27);
              ctx.quadraticCurveTo(hx + 13.5, hy - 19, hx + 11.5, hy - 11.5);
              ctx.quadraticCurveTo(hx + 8, hy - 15, hx + 3, hy - 15);
            },
            blade(hx, hy - 27, hx + 13, hy - 11),
            1.1,
          );
          arc(ctx, hx + 3.5, hy - 19, 9, -0.75, 0.6, 'rgba(255,250,240,0.7)', 0.6);
        }
      });
      hand(ctx, P, armor, hx, hy);
      break;
    case 'schwert':
      weaponArm(ctx, P, armor, hx, hy);
      rot(ctx, hx, hy, a * 1.2, () => {
        line(ctx, hx, hy + 3.5, hx, hy - 1, P.leather, 1.8);
        ell(ctx, hx, hy + 4.2, 1.3, 1.3, P.trim, 0.6);
        if (P.orc) {
          // Hackmesser
          poly(
            ctx,
            [hx - 1.8, hy - 1.5, hx + 2, hy - 1.5, hx + 4.5, hy - 19, hx + 1, hy - 23, hx - 1.8, hy - 20],
            blade(hx - 2, hy - 23, hx + 4, hy),
            1.1,
          );
          line(ctx, hx + 3.6, hy - 6, hx + 4.2, hy - 18, 'rgba(255,240,220,0.6)', 0.6, false);
          line(ctx, hx - 4, hy - 1.5, hx + 4, hy - 1.5, P.metalD, 1.6);
        } else {
          line(ctx, hx - 4.5, hy - 1.2, hx + 4.5, hy - 1.2, P.trim, 1.5);
          poly(
            ctx,
            [hx - 1.4, hy - 1.5, hx + 1.4, hy - 1.5, hx + 1.1, hy - 21, hx, hy - 24.5, hx - 1.1, hy - 21],
            blade(hx - 1, hy - 24, hx + 1, hy),
            0.9,
          );
          line(ctx, hx, hy - 3, hx, hy - 21, 'rgba(60,64,72,0.7)', 0.5, false);
        }
      });
      hand(ctx, P, armor, hx, hy);
      break;
    case 'speer':
      weaponArm(ctx, P, armor, hx, hy);
      rot(ctx, hx, hy, a * 0.9, () => {
        line(ctx, hx - 2, hy + 22, hx + 2, hy - 30, P.wood, 1.9);
        if (P.orc) poly(ctx, [hx + 0.6, hy - 29, hx + 2.5, hy - 40, hx + 4.8, hy - 30, hx + 2.6, hy - 31.5], P.bone, 0.9);
        else {
          poly(
            ctx,
            [hx + 0.2, hy - 29.5, hx + 2.6, hy - 39, hx + 4.6, hy - 29.5, hx + 2.4, hy - 28],
            blade(hx, hy - 39, hx + 5, hy - 28),
            0.9,
          );
          line(ctx, hx - 0.5, hy - 27, hx + 4.5, hy - 27.4, P.cloth, 1.2, false);
        }
      });
      hand(ctx, P, armor, hx, hy);
      break;
    case 'schleuder':
      weaponArm(ctx, P, armor, hx - 2, hy - 4);
      rot(ctx, hx - 2, hy - 4, a * 2.2 - 0.4, () => {
        line(ctx, hx - 2, hy - 4, hx + 6, hy - 18, '#7a6a52', 0.8, false);
        line(ctx, hx - 2, hy - 4, hx + 10, hy - 14, '#7a6a52', 0.8, false);
        ell(ctx, hx + 8, hy - 16, 2.4, 2.2, P.leather, 0.8);
        ell(ctx, hx + 8.3, hy - 16.6, 1.3, 1.2, '#9a958e', 0.5);
      });
      hand(ctx, P, armor, hx - 2, hy - 4);
      // Steinbeutel
      ell(ctx, 16, 47, 2.8, 3, P.leatherL, 0.8);
      break;
    case 'langbogen': {
      const r = 22;
      const bx = hx + 2;
      const by = hy - 8;
      const cx = bx - r * 0.55;
      const tx = cx + r * Math.cos(1.0);
      const ty1 = by - r * Math.sin(1.0);
      const ty2 = by + r * Math.sin(1.0);
      const pull = drawPull(a, 7);
      // Köcher am Rücken
      poly(ctx, [12, 24, 16, 22, 21, 40, 17, 41.5], grad(ctx, 12, 22, 21, 42, P.leatherL, P.leather), 0.9);
      for (const d of [0, 1.6, 3.2]) line(ctx, 13.2 + d, 23.4 - d * 0.4, 12 + d, 18.5 - d * 0.4, P.orc ? '#2a2420' : '#e8e0cc', 0.9, false);
      // Zugarm
      limb(
        ctx,
        [P.orc ? 30 : 28.5, P.orc ? 30 : 30.5, tx - pull - 2, by + 3, tx - pull, by],
        armor === 'schwer' ? P.metal : armor === 'mittel' ? (P.orc ? P.leather : '#5c6068') : P.orc ? P.skin : '#9a8262',
        P.orc ? 4 : 3.2,
      );
      arc(ctx, cx, by, r, -1.0, 1.0, P.wood, 2);
      ctx.beginPath();
      ctx.moveTo(tx, ty1);
      ctx.lineTo(tx - pull, by);
      ctx.lineTo(tx, ty2);
      ctx.strokeStyle = '#e2dccb';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      if (!on(a)) {
        line(ctx, tx - pull, by, tx + 12, by, '#8a6a4a', 0.9, false);
        poly(ctx, [tx + 12, by - 1.3, tx + 14.5, by, tx + 12, by + 1.3], P.metalL, 0.5);
      }
      // Bogenarm
      limb(
        ctx,
        [P.orc ? 31 : 29, P.orc ? 32 : 32, bx + r * 0.45 - 4, by + 1, bx + r * 0.45 - 1, by],
        armor === 'schwer' ? P.metal : P.orc ? P.skin : '#9a8262',
        P.orc ? 4 : 3.2,
      );
      hand(ctx, P, armor, bx + r * 0.45 - 1, by);
      hand(ctx, P, armor, tx - pull, by);
      break;
    }
    case 'armbrust': {
      shift(ctx, on(a) ? -3 : 0, on(a) ? -1 : 0, () => {
        limb(ctx, [P.orc ? 30 : 28.5, 30.5, 25, 36, 20, 38], armor === 'schwer' ? P.metal : P.orc ? P.skin : '#9a8262', P.orc ? 4 : 3.2);
        line(ctx, 14, 38.5, 43, 35, P.wood, 2.4);
        line(ctx, 30, 37, 43, 35.4, P.woodD, 0.7, false);
        line(ctx, 41, 26.5, 43, 35, P.metalL, 1.5);
        line(ctx, 43, 35, 41, 43.5, P.metalL, 1.5);
        ctx.beginPath();
        if (on(a)) {
          ctx.moveTo(41, 26.5);
          ctx.lineTo(41, 43.5);
        } else {
          ctx.moveTo(41, 26.5);
          ctx.lineTo(32, 35.6);
          ctx.lineTo(41, 43.5);
        }
        ctx.strokeStyle = '#e2dccb';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        if (!on(a)) line(ctx, 32, 35.4, 44, 34.4, '#5a4632', 1, false);
        limb(ctx, [P.orc ? 31 : 29, 32, 33, 37, 34, 36], armor === 'schwer' ? P.metal : P.orc ? P.skin : '#9a8262', P.orc ? 4 : 3.2);
        hand(ctx, P, armor, 20, 38.2);
        hand(ctx, P, armor, 34, 36.2);
      });
      // Bolzenköcher an der Hüfte
      poly(ctx, [12, 41, 17, 41, 16.5, 50, 12.5, 50], grad(ctx, 12, 41, 17, 50, P.leatherL, P.leather), 0.8);
      break;
    }
    default:
      weaponArm(ctx, P, armor, hx, hy);
      hand(ctx, P, armor, hx, hy);
  }
}

/** Nahkampfwaffe eines Schützen: Stangenwaffen auf dem Rücken, sonst am Gürtel. */
function sidearm(ctx: Ctx, P: Pal, w: WeaponId) {
  if (w === 'speer') {
    line(ctx, 30, 54, 17, 6, P.wood, 1.6);
    poly(ctx, [17, 1, 19.5, 7, 14.5, 7], P.orc ? P.bone : P.metalL, 0.9);
    return;
  }
  if (w === 'axt') {
    line(ctx, 15, 42, 13, 54, P.wood, 1.6);
    poly(ctx, [13, 50, 8, 48, 8, 56, 13, 54], grad(ctx, 8, 48, 13, 56, P.metalL, P.metalD), 0.9);
    return;
  }
  // Schwert: Scheide an der Hüfte
  line(ctx, 16, 43, 11, 56, P.woodD, 2);
  line(ctx, 15, 41, 18.5, 44, P.trim, 1.2);
}

function drawFoot(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  const bob = -Math.abs(p.s) * 0.6;
  if (l.ranged) sidearm(ctx, P, l.weapon);
  footLegs(ctx, P, l.armor, p.s);
  shift(ctx, 0, bob, () => {
    // Umhang hinter dem Körper
    if ((!P.orc && (l.armor === 'schwer' || l.ranged === 'armbrust')) || (P.orc && l.armor === 'schwer')) {
      shape(
        ctx,
        () => {
          ctx.moveTo(15, 27);
          ctx.quadraticCurveTo(8, 40, 10, 53 + p.s);
          ctx.lineTo(17, 52);
          ctx.lineTo(19, 28);
        },
        grad(ctx, 8, 27, 19, 53, P.orc ? '#3a2a1e' : P.clothL, P.orc ? '#161009' : P.clothD),
        1,
      );
    }
    footTorso(ctx, P, l.armor);
    if (P.orc) orcHead(ctx, P, l.armor, 31, 22);
    else humanHead(ctx, P, l.armor, 25.5, 20);
    pauldron(ctx, P, l.armor, P.orc ? 29 : 28, P.orc ? 28.5 : 30);
    if (l.shield && l.weapon === 'speer') spearShield(ctx, P, 14, 38);
    else if (l.shield) {
      // Schildwall: großer Schild, deckt den ganzen Körper
      ctx.save();
      ctx.translate(14, 39);
      ctx.scale(1.28, 1.32);
      shield(ctx, P, 0, 0);
      ctx.restore();
    }
    if (l.offhand && !l.ranged) offWeapon(ctx, P, l.offhand, 14, 40, p.a);
    footWeapon(ctx, P, l.armor, l.ranged ?? l.weapon, p.a + (l.ranged ? 0 : p.s * 0.07));
  });
}

// ---------------- Reiter ----------------
function horse(ctx: Ctx, P: Pal, armor: ArmorId, s: number, a: number) {
  const coat = ['#6e4a30', '#3a2a22', '#8a7058'][P.v % 3];
  const coatL = ['#946646', '#5a4638', '#b09478'][P.v % 3];
  const coatD = ['#2e1e14', '#141010', '#4a3a2c'][P.v % 3];
  const off = [s * 3, -s * 3, -s * 3, s * 3];
  const leg = (x0: number, y0: number, kx: number, ky: number, fx: number, i: number, far: boolean) => {
    const c = far ? coatD : coat;
    const k = kx + off[i] * 0.4;
    limb(ctx, [k, ky - 1, fx + off[i] * 0.9, 54, fx + off[i], 56.5], c, 1.5);
    poly(ctx, [x0 - 3.4, y0 - 6, x0 + 3.4, y0 - 6, k + 1.5, ky, k - 1.5, ky], c, 1);
    ell(ctx, fx + off[i] * 0.95, 54.2, 1.3, 1.1, c, 0.7);
    rect(ctx, fx + off[i] - 1.8, 56.2, 3.8, 3, '#0c0a0a', 0.8);
    if (P.v === 1 && !far) rect(ctx, fx + off[i] - 1.4, 53.5, 3, 2.6, '#d8d0c0', 0);
  };
  // Beine (vom Rumpf überdeckt)
  leg(26, 45, 24, 50.5, 23, 0, true);
  leg(49, 44, 50, 50, 49.5, 2, true);
  leg(29, 46, 30.5, 51, 29, 1, false);
  leg(52, 44, 53.5, 50, 54, 3, false);
  // Schweif
  shape(
    ctx,
    () => {
      ctx.moveTo(20, 37);
      ctx.bezierCurveTo(12, 38 + s, 11, 46, 13 + s, 53);
      ctx.bezierCurveTo(15, 47, 17, 43, 21, 41);
    },
    grad(ctx, 12, 37, 21, 53, '#2a1e18', '#0e0a08'),
    1,
  );
  // Rumpf, Hals, Kopf als eine Form
  const nod = Math.max(0, Math.min(1.2, a)) * 1.5;
  shape(
    ctx,
    () => {
      ctx.moveTo(19, 41);
      ctx.bezierCurveTo(18, 33.5, 27, 32.5, 34, 34);
      ctx.bezierCurveTo(42, 35.5, 46, 32, 50, 26.5);
      ctx.bezierCurveTo(53, 21.5 + nod, 56, 17.5 + nod, 60, 16.5 + nod);
      ctx.lineTo(61.5, 13.5 + nod);
      ctx.lineTo(62.8, 17.8 + nod);
      ctx.bezierCurveTo(65, 19.5 + nod, 68, 23.5 + nod, 69.5, 27 + nod);
      ctx.bezierCurveTo(70, 29.5 + nod, 66.5, 30.5 + nod, 64.5, 29.5 + nod);
      ctx.bezierCurveTo(61.5, 28.5 + nod, 58.5, 28 + nod, 56.5, 31);
      ctx.bezierCurveTo(54.5, 35, 54.5, 40, 52.5, 44.5);
      ctx.bezierCurveTo(46, 48.5, 29, 49.5, 23, 46.5);
      ctx.bezierCurveTo(20, 45.5, 18.6, 43.5, 19, 41);
    },
    grad(ctx, 20, 18, 60, 50, coatL, coat, coatD),
  );
  // Muskelschatten, Auge, Nüster, Mähne
  line(ctx, 47, 39, 52, 44, 'rgba(0,0,0,0.25)', 1.2, false);
  line(ctx, 24, 38, 28, 45, 'rgba(0,0,0,0.22)', 1.2, false);
  ell(ctx, 62.5, 21 + nod, 1, 0.9, '#080606', 0);
  ell(ctx, 68, 27.5 + nod, 0.7, 0.6, '#080606', 0);
  shape(
    ctx,
    () => {
      ctx.moveTo(49, 27);
      ctx.bezierCurveTo(52, 21, 55, 17.5 + nod, 60, 16 + nod);
      ctx.lineTo(58.5, 19 + nod);
      ctx.lineTo(56, 20);
      ctx.lineTo(54.5, 23);
      ctx.lineTo(52.5, 24.5);
      ctx.lineTo(51, 28);
    },
    '#1a1210',
    0.8,
  );
  // Mähnensträhnen und Stirnschopf
  for (let k = 0; k < 5; k++) {
    const t = k / 4;
    const mx = 51 + t * 8;
    const my = 26 - t * 8 + nod * t;
    line(ctx, mx, my, mx - 2.2 + s * 0.4, my + 3.2, '#0c0806', 0.7, false);
  }
  line(ctx, 61, 15.5 + nod, 63.5, 19 + nod, '#1a1210', 0.9, false);
  line(ctx, 52.5, 24.5 + nod * 0.3, 55, 21.5 + nod * 0.6, 'rgba(255,220,180,0.18)', 0.5, false);
  // Zaumzeug
  line(ctx, 60, 18 + nod, 66, 27 + nod, '#2a1a10', 0.7, false);
  line(ctx, 61, 24 + nod, 69, 27.5 + nod, '#2a1a10', 0.7, false);
  line(ctx, 66, 27.5 + nod, 44, 30, '#3a2414', 0.6, false);
  // Sattel, Schabracke, Rossharnisch
  if (armor === 'mittel') {
    poly(ctx, [22, 36, 52, 35, 51, 45.5, 22, 46.5], grad(ctx, 22, 35, 52, 46, P.clothL, P.cloth, P.clothD), 1);
    line(ctx, 22.5, 45, 51, 44, P.trim, 0.9, false);
  } else if (armor === 'schwer') {
    shape(
      ctx,
      () => {
        ctx.moveTo(18, 35.5);
        ctx.lineTo(54, 34.5);
        ctx.lineTo(55, 49);
        for (let x = 55; x > 18; x -= 6) {
          ctx.lineTo(x - 3, 47);
          ctx.lineTo(x - 6, 50);
        }
      },
      grad(ctx, 18, 35, 55, 50, P.clothL, P.cloth, P.clothD),
      1,
    );
    line(ctx, 18.5, 48, 54, 47, P.trim, 0.9, false);
    line(ctx, 37, 37.5, 37, 46, P.trim, 1.6, false);
    line(ctx, 33, 41, 41, 41, P.trim, 1.6, false);
    // Rossstirn
    poly(ctx, [57.5, 18, 63.5, 16.5, 69.2, 26.5, 66, 27.5], grad(ctx, 57, 16, 69, 28, P.metalL, P.metal, P.metalD), 1);
    poly(ctx, [61, 17, 62.5, 11, 63.5, 16.8], P.metalL, 0.8);
  } else {
    poly(ctx, [29, 34.5, 42, 34.5, 41, 40, 30, 40], P.leather, 0.9);
  }
  // Sattel
  shape(
    ctx,
    () => {
      ctx.moveTo(29, 34);
      ctx.quadraticCurveTo(30, 29.5, 32, 32);
      ctx.lineTo(40, 32);
      ctx.quadraticCurveTo(42, 29, 43.5, 33);
      ctx.lineTo(42, 36.5);
      ctx.lineTo(30, 36.5);
    },
    grad(ctx, 29, 29, 43, 37, P.leatherL, P.leather),
    0.9,
  );
  // Sattelgurt mit Schnalle
  line(ctx, 38.5, 36.5, 39.5, 47.5, '#2a1a10', 1.3, false);
  rect(ctx, 38.3, 42, 1.8, 1.6, P.metalL, 0);
}

function wolf(ctx: Ctx, P: Pal, armor: ArmorId, s: number, a: number) {
  const fur = ['#7e7262', '#5a524a', '#8a7a64'][P.v % 3];
  const furL = ['#a89a86', '#7e766c', '#b0a084'][P.v % 3];
  const furD = ['#3a342c', '#221e1a', '#3e3428'][P.v % 3];
  const off = [s * 3.5, -s * 3.5, -s * 3.5, s * 3.5];
  const leg = (x0: number, y0: number, kx: number, ky: number, fx: number, i: number, far: boolean) => {
    const c = far ? furD : fur;
    const k = kx + off[i] * 0.4;
    limb(ctx, [k, ky - 1, fx + off[i], 57.5], c, 2);
    poly(ctx, [x0 - 4, y0 - 6, x0 + 4, y0 - 6, k + 1.8, ky, k - 1.8, ky], c, 1);
    ell(ctx, fx + off[i] + 0.8, 57.8, 2.4, 1.4, furD, 0.8);
  };
  leg(24, 44, 21, 50.5, 23, 0, true);
  leg(48, 44, 50, 51, 48, 2, true);
  leg(28, 45, 30, 51.5, 28.5, 1, false);
  leg(51, 44, 53, 51, 53, 3, false);
  // buschiger Schwanz
  shape(
    ctx,
    () => {
      ctx.moveTo(19, 38);
      ctx.bezierCurveTo(10, 34 - s, 5, 37, 3, 31 + s);
      ctx.bezierCurveTo(6, 40, 11, 44, 20, 43);
    },
    grad(ctx, 3, 31, 20, 44, furL, fur, furD),
    1,
  );
  // Rumpf mit Fellzacken
  shape(
    ctx,
    () => {
      ctx.moveTo(17, 41);
      ctx.bezierCurveTo(16, 34, 22, 32.5, 27, 33);
      for (let x = 27; x < 49; x += 3.5) {
        ctx.lineTo(x + 1.5, 29.5 - (x > 38 ? 1.5 : 0));
        ctx.lineTo(x + 3.5, 32.5 - (x > 38 ? 1 : 0));
      }
      ctx.bezierCurveTo(52, 31, 55, 33, 55, 37);
      ctx.bezierCurveTo(55, 42, 54, 46, 50, 47);
      ctx.bezierCurveTo(42, 49, 30, 48, 23, 47);
      ctx.bezierCurveTo(19, 46, 17, 44, 17, 41);
    },
    grad(ctx, 17, 29, 55, 48, furL, fur, furD),
  );
  line(ctx, 23, 45.5, 50, 45.5, 'rgba(230,220,200,0.25)', 1.4, false); // heller Bauch
  // Kopf mit Schnauze, Maul offen beim Angriff
  ctx.save();
  ctx.translate(53, 33);
  ctx.scale(1.22, 1.22);
  ctx.translate(-53, -38.5);
  shift(ctx, Math.max(0, a) * 3, Math.max(0, a), () => {
    const jaw = 1.2 + Math.max(0, Math.min(1, a)) * 2.8;
    poly(ctx, [58, 36, 70, 37 + jaw, 69, 38.5 + jaw, 58, 40], grad(ctx, 58, 36, 70, 40, fur, furD), 1); // Unterkiefer
    if (on(a)) {
      ctx.fillStyle = '#5a1010';
      ctx.fillRect(60, 36, 9, jaw);
      for (let x = 61; x < 69; x += 2) {
        poly(ctx, [x, 36, x + 0.6, 37.8, x + 1.2, 36], P.bone, 0);
        poly(ctx, [x, 37 + jaw, x + 0.6, 35.5 + jaw, x + 1.2, 37 + jaw], P.bone, 0);
      }
    }
    shape(
      ctx,
      () => {
        ctx.moveTo(51, 37);
        ctx.bezierCurveTo(51, 30, 55, 28, 58, 28.5);
        ctx.lineTo(56.5, 21);
        ctx.lineTo(61, 28); // Ohr
        ctx.lineTo(63, 30.5);
        ctx.lineTo(71, 33.5);
        ctx.lineTo(71.5, 35.5);
        ctx.lineTo(70, 36.5);
        ctx.lineTo(59, 36.8);
        ctx.bezierCurveTo(56, 40, 52, 40, 51, 37);
      },
      grad(ctx, 51, 22, 71, 40, furL, fur, furD),
    );
    ell(ctx, 71, 34.2, 1, 0.8, '#0a0808', 0);
    line(ctx, 61.5, 36.4, 69.5, 36.2, P.bone, 0.6, false);
    rect(ctx, 61, 31, 2.2, 1.1, '#ffcc33', 0);
    glow(ctx, 62, 31.5, 4, 'rgba(255,200,40,0.6)');
    if (armor === 'schwer') poly(ctx, [55, 29, 64, 29.5, 67, 33, 57, 34], grad(ctx, 55, 29, 67, 34, '#5a5e66', '#141518'), 1);
  });
  ctx.restore();
  if (armor !== 'leicht') {
    shape(
      ctx,
      () => {
        ctx.moveTo(22, 36);
        ctx.lineTo(49, 34);
        ctx.lineTo(50, 45);
        ctx.lineTo(23, 46.5);
      },
      grad(ctx, 22, 34, 50, 46, armor === 'schwer' ? '#5a5e66' : P.leatherL, armor === 'schwer' ? '#141518' : P.leather),
      1,
    );
    if (armor === 'schwer')
      for (const x of [26, 33, 40, 46])
        poly(ctx, [x - 1.6, 35.5, x, 29.5, x + 1.6, 35.5], grad(ctx, x, 29, x, 36, P.metalL, P.metalD), 0.8);
    else for (const x of [27, 34, 41]) ell(ctx, x, 40, 0.8, 0.8, P.metalL, 0);
  }
  // Sattel mit Fell
  shape(
    ctx,
    () => {
      ctx.moveTo(30, 34);
      ctx.quadraticCurveTo(31, 29.5, 33, 32);
      ctx.lineTo(40, 31.5);
      ctx.quadraticCurveTo(42, 29, 43.5, 33);
      ctx.lineTo(42, 36.5);
      ctx.lineTo(31, 36.5);
    },
    grad(ctx, 30, 29, 43, 37, '#6a5640', '#2e241a'),
    0.9,
  );
}

function rider(ctx: Ctx, P: Pal, armor: ArmorId) {
  const bx = P.orc ? 35 : 36;
  const by = P.orc ? 20 : 19;
  // Bein seitlich am Reittier
  const legCol =
    armor === 'schwer'
      ? grad(ctx, bx, by + 16, bx + 8, by + 30, P.metalL, P.metalD)
      : armor === 'mittel'
        ? P.orc
          ? P.leather
          : '#5c6068'
        : P.orc
          ? P.skin
          : '#6a5444';
  limb(ctx, [bx - 1, by + 14, bx + 5, by + 18, bx + 4, by + 25], legCol, P.orc ? 4.4 : 3.6);
  shape(
    ctx,
    () => {
      ctx.moveTo(bx + 2, by + 24);
      ctx.lineTo(bx + 6, by + 24);
      ctx.lineTo(bx + 8.5, by + 27);
      ctx.lineTo(bx + 2, by + 27.5);
    },
    armor === 'schwer' ? P.metalD : '#1c1714',
    0.9,
  );
  line(ctx, bx + 3, by + 28, bx + 7, by + 28, P.metalL, 0.8, false); // Steigbügel
  // Oberkörper
  const w = P.orc ? 8.5 : 7;
  const T = [bx - w, by + 1, bx + w - 1, by, bx + w + 1, by + 8, bx + w, by + 15, bx - w, by + 15, bx - w - 1, by + 8];
  const body =
    armor === 'schwer'
      ? grad(ctx, bx - w, by, bx + w, by + 18, P.orc ? '#6a6e76' : P.metalL, P.metal, P.metalD)
      : armor === 'mittel'
        ? P.orc
          ? grad(ctx, bx - w, by, bx + w, by + 18, P.clothL, P.cloth, P.clothD)
          : '#5c6068'
        : P.orc
          ? grad(ctx, bx - w, by, bx + w, by + 18, P.skinL, P.skin, P.skinD)
          : grad(ctx, bx - w, by, bx + w, by + 18, '#b49a74', '#8a7254', '#4e3e2c');
  poly(ctx, T, body);
  within(ctx, T, () => {
    if (armor === 'mittel' && !P.orc) mail(ctx, bx - w - 1, by, bx + w + 2, by + 19, '#24272c', '#b0b6be');
    if (armor === 'leicht' && !P.orc)
      for (let x = bx - w + 2; x < bx + w; x += 2.6) line(ctx, x, by, x + 0.5, by + 18, 'rgba(40,28,18,0.45)', 0.6, false);
    if (armor === 'leicht' && P.orc) line(ctx, bx - w, by + 2, bx + w, by + 16, P.leather, 2, false);
    if (armor === 'schwer') {
      shine(ctx, bx - w + 2, by + 3, bx - w + 2, by + 13, 0.6, 1);
      for (const y of [12, 15]) line(ctx, bx - w, by + y, bx + w + 1, by + y, 'rgba(0,0,0,0.4)', 0.7, false);
    }
  });
  if (!P.orc && armor !== 'leicht') {
    poly(
      ctx,
      [bx - 3.2, by + 0.5, bx + 3.8, by + 0.5, bx + 4, by + 18, bx - 3.4, by + 18],
      grad(ctx, 0, by, 0, by + 18, P.clothL, P.clothD),
      0.9,
    );
    line(ctx, bx + 0.3, by + 4, bx + 0.3, by + 12, P.trim, 1.2, false);
    line(ctx, bx - 2.2, by + 7, bx + 2.8, by + 7, P.trim, 1.2, false);
  }
  rect(ctx, bx - w, by + 13.5, w * 2, 2, P.leather, 0.8);
  if (P.orc) orcHead(ctx, P, armor, bx + 3, by - 7);
  else humanHead(ctx, P, armor, bx + 0.5, by - 6.5);
  pauldron(ctx, P, armor, bx + 3.5, by + 2.5);
}

function riderArm(ctx: Ctx, P: Pal, armor: ArmorId, hx: number, hy: number) {
  const bx = P.orc ? 35 : 36;
  const by = P.orc ? 20 : 19;
  const col =
    armor === 'schwer' ? (P.orc ? '#3a3d42' : P.metal) : armor === 'mittel' ? (P.orc ? P.leather : '#5c6068') : P.orc ? P.skin : '#9a8262';
  limb(ctx, [bx + 3.5, by + 3, (bx + hx) / 2 + 2, (by + hy) / 2 + 4, hx, hy], col, P.orc ? 4 : 3.2);
}

function riderWeapon(ctx: Ctx, P: Pal, armor: ArmorId, w: WeaponId, a: number) {
  const hx = 43;
  const hy = 26;
  switch (w) {
    case 'lanze':
      riderArm(ctx, P, armor, 33, 28);
      rot(ctx, 22, 30, a * 0.22, () => {
        line(ctx, 18, 31, 70, 15.5, P.wood, 2.2);
        if (!P.orc) {
          line(ctx, 18, 31, 70, 15.5, 'rgba(0,0,0,0)', 0, false);
          for (let i = 0; i < 6; i++) {
            const t = 0.25 + i * 0.08;
            line(ctx, 18 + 52 * t, 31 - 15.5 * t, 18 + 52 * (t + 0.04), 31 - 15.5 * (t + 0.04), P.clothL, 2.2, false);
          }
        }
        poly(ctx, [66, 15.6, 75, 13.2, 67.4, 19.4], grad(ctx, 66, 13, 75, 19, P.metalL, P.metalD), 0.9);
        if (P.orc) for (const d of [0, 3]) line(ctx, 60 - d * 4, 18.5 + d, 59 - d * 4, 23 + d, P.bone, 1, false);
        else poly(ctx, [56, 18, 62, 16.2, 61, 21.5, 58, 23.5], P.cloth, 0.8); // Wimpel
      });
      ell(ctx, 30, 30, 4, 3, P.metalD, 0.8); // Brechscheibe
      hand(ctx, P, armor, 33, 28);
      break;
    case 'saebel':
      riderArm(ctx, P, armor, hx, hy);
      rot(ctx, hx, hy, a * 1.4 - 0.2, () => {
        line(ctx, hx, hy + 2.5, hx, hy - 1.5, P.leather, 1.8);
        line(ctx, hx - 2.6, hy - 1.6, hx + 2.6, hy - 1.6, P.trim, 1.2);
        shape(
          ctx,
          () => {
            ctx.moveTo(hx - 1.2, hy - 2);
            ctx.quadraticCurveTo(hx + 7.5, hy - 12, hx + 2.5, hy - 23.5);
            ctx.quadraticCurveTo(hx + 5, hy - 12, hx + 1.2, hy - 2);
          },
          grad(ctx, hx, hy - 23, hx + 6, hy, P.metalL, P.metal, P.metalD),
          0.9,
        );
      });
      hand(ctx, P, armor, hx, hy);
      break;
    case 'reiterbogen': {
      const bx = hx + 4;
      const cx = bx - 8;
      const tx = cx + 14 * Math.cos(1.0);
      const pull = drawPull(a, 6);
      riderArm(ctx, P, armor, tx - pull, hy - 4);
      arc(ctx, cx, hy - 4, 14, -1.0, 1.0, P.orc ? P.bone : P.wood, 1.7);
      ctx.beginPath();
      ctx.moveTo(tx, hy - 4 - 14 * Math.sin(1.0));
      ctx.lineTo(tx - pull, hy - 4);
      ctx.lineTo(tx, hy - 4 + 14 * Math.sin(1.0));
      ctx.strokeStyle = '#e2dccb';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      if (!on(a)) line(ctx, tx - pull, hy - 4, tx + 10, hy - 4, '#8a6a4a', 0.9, false);
      hand(ctx, P, armor, bx + 5, hy - 4);
      hand(ctx, P, armor, tx - pull, hy - 4);
      break;
    }
    case 'reiterarmbrust':
      shift(ctx, on(a) ? -2 : 0, 0, () => {
        riderArm(ctx, P, armor, 47, 25);
        line(ctx, 32, 28.5, 56, 24, P.wood, 2.2);
        line(ctx, 54, 17, 56, 24, P.metalL, 1.4);
        line(ctx, 56, 24, 54, 31, P.metalL, 1.4);
        ctx.beginPath();
        if (on(a)) {
          ctx.moveTo(54, 17);
          ctx.lineTo(54, 31);
        } else {
          ctx.moveTo(54, 17);
          ctx.lineTo(46, 24.5);
          ctx.lineTo(54, 31);
        }
        ctx.strokeStyle = '#e2dccb';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        hand(ctx, P, armor, 38, 27.5);
        hand(ctx, P, armor, 47, 25);
      });
      break;
    default:
      riderArm(ctx, P, armor, hx, hy);
      hand(ctx, P, armor, hx, hy);
  }
}

function drawRider(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  const bob = -Math.abs(p.s) * 0.8;
  if (P.orc) wolf(ctx, P, l.armor, p.s, p.a);
  else horse(ctx, P, l.armor, p.s, p.a);
  shift(ctx, 0, bob, () => {
    if (l.ranged && l.weapon === 'lanze') {
      line(ctx, 30, 40, 22, 2, P.wood, 1.6);
      poly(ctx, [22, -3, 24.5, 3, 19.5, 3], P.metalL, 0.9);
    }
    rider(ctx, P, l.armor);
    if (l.shield) shield(ctx, P, P.orc ? 28 : 29, 26);
    if (l.offhand && !l.ranged) offWeapon(ctx, P, l.offhand, 29, 28, p.a);
    if (l.ranged && l.weapon === 'saebel') line(ctx, 30, 34, 24, 44, P.metal, 1.6);
    riderWeapon(ctx, P, l.armor, l.ranged ?? l.weapon, p.a);
  });
}

// ---------------- Kriegsgerät ----------------
function wheel(ctx: Ctx, P: Pal, x: number, y: number, r: number, ph: number, plated: boolean) {
  ell(
    ctx,
    x,
    y,
    r,
    r,
    plated ? grad(ctx, x - r, y - r, x + r, y + r, P.metal, P.metalD) : grad(ctx, x - r, y - r, x + r, y + r, P.wood, P.woodD),
  );
  ell(ctx, x, y, r - 1.8, r - 1.8, plated ? P.metalD : P.woodD, 0.8);
  rot(ctx, x, y, (ph * Math.PI * 2) / 3, () => {
    for (let k = 0; k < 3; k++) {
      const an = (k * Math.PI) / 3;
      line(
        ctx,
        x - Math.cos(an) * (r - 2),
        y - Math.sin(an) * (r - 2),
        x + Math.cos(an) * (r - 2),
        y + Math.sin(an) * (r - 2),
        P.wood,
        1.1,
        false,
      );
    }
  });
  ell(ctx, x, y, 1.8, 1.8, P.metal, 0.8);
  if (plated)
    for (let k = 0; k < 8; k++) {
      const an = (k * Math.PI) / 4;
      ctx.fillStyle = P.metalL;
      ctx.fillRect(x + Math.cos(an) * (r - 0.8) - 0.4, y + Math.sin(an) * (r - 0.8) - 0.4, 0.9, 0.9);
    }
}

/** Holzbalken mit Maserung. */
function beam(ctx: Ctx, P: Pal, x1: number, y1: number, x2: number, y2: number, w: number) {
  line(ctx, x1, y1, x2, y2, P.wood, w);
  line(ctx, x1, y1 - w * 0.2, x2, y2 - w * 0.2, 'rgba(255,220,170,0.18)', w * 0.25, false);
}

function crew(ctx: Ctx, P: Pal, x: number, y: number) {
  limb(ctx, [x - 1, y + 9, x - 1.5, y + 14], P.orc ? P.skinD : '#2e2620', 2);
  limb(ctx, [x + 1.5, y + 9, x + 2, y + 14], P.orc ? P.skinD : '#2e2620', 2);
  poly(
    ctx,
    [x - 3.5, y, x + 3.5, y, x + 4, y + 10, x - 4, y + 10],
    grad(ctx, x - 4, y, x + 4, y + 10, P.orc ? P.leatherL : '#6a5444', P.orc ? P.leather : '#3d2e24'),
    1,
  );
  if (P.orc) {
    ell(ctx, x + 0.5, y - 3.5, 3.6, 3.4, grad(ctx, x - 3, y - 7, x + 4, y, P.skinL, P.skinD), 1);
    rect(ctx, x + 1.4, y - 4.4, 1.8, 0.9, P.eye, 0);
    poly(ctx, [x + 2, y - 1.4, x + 2.5, y - 3, x + 3, y - 1.4], P.bone, 0.5);
  } else {
    ell(ctx, x + 0.5, y - 3.5, 3.2, 3.4, grad(ctx, x - 3, y - 7, x + 4, y, P.skinL, P.skinD), 1);
    rect(ctx, x + 1.6, y - 4, 1.2, 0.9, P.eye, 0);
    shape(
      ctx,
      () => {
        ctx.moveTo(x - 3.4, y - 3);
        ctx.quadraticCurveTo(x - 3, y - 8, x + 1, y - 7.6);
        ctx.quadraticCurveTo(x + 4, y - 7.4, x + 3.6, y - 5);
        ctx.lineTo(x - 1, y - 5);
        ctx.lineTo(x - 1.5, y - 1);
      },
      P.cloth,
      0.8,
    );
  }
}

function plates(ctx: Ctx, P: Pal, pts: number[]) {
  poly(ctx, pts, grad(ctx, pts[0], pts[1], pts[4], pts[5], P.metalL, P.metal, P.metalD), 1.1);
  ctx.fillStyle = P.metalL;
  for (let i = 0; i < pts.length; i += 2) ctx.fillRect(pts[i] + (i < 4 ? 2 : -3), pts[i + 1] + (i === 0 || i === 2 ? 2 : -3), 1.2, 1.2);
}

function drawMachine(ctx: Ctx, P: Pal, l: Loadout, p: Pose) {
  const plated = l.armor === 'schwer';
  switch (l.weapon) {
    case 'steinschleuder': {
      poly(ctx, [10, 46, 66, 46, 62, 52, 14, 52], grad(ctx, 10, 46, 66, 52, P.wood, P.woodD));
      within(ctx, [10, 46, 66, 46, 62, 52, 14, 52], () => {
        for (let x = 14; x < 66; x += 7) line(ctx, x, 46, x + 1, 52, 'rgba(0,0,0,0.3)', 0.6, false);
      });
      beam(ctx, P, 22, 46, 34, 20, 3.2);
      beam(ctx, P, 50, 46, 38, 20, 3.2);
      beam(ctx, P, 28, 34, 44, 34, 1.8);
      line(ctx, 25, 40, 47, 28, '#8a7a5a', 0.6, false); // Seil
      line(ctx, 47, 40, 25, 28, '#8a7a5a', 0.6, false);
      // Wurfarm
      rot(ctx, 36, 21, Math.max(0, Math.min(1, p.a)) * 1.9, () => {
        beam(ctx, P, 36, 21, 12, 30, 2.8);
        beam(ctx, P, 36, 21, 50, 14, 2.8);
        rect(ctx, 46, 9, 10, 10, grad(ctx, 46, 9, 56, 19, P.orc ? '#4a4642' : '#5a5652', '#2a2826'), 1.1); // Gegengewicht
        line(ctx, 46.5, 12.5, 55.5, 12.5, P.metalD, 0.8, false);
        line(ctx, 46.5, 16, 55.5, 16, P.metalD, 0.8, false);
        if (!on(p.a)) {
          ell(ctx, 12, 32, 4, 3.8, grad(ctx, 8, 28, 16, 36, '#8a847e', '#3e3a36'), 1);
          line(ctx, 12, 30, 15, 29, P.leather, 1, false);
        }
      });
      ell(ctx, 36, 21, 2.2, 2.2, P.metal, 0.9);
      if (P.orc) {
        ell(ctx, 50, 14, 3, 2.5, P.bone, 0.9);
        poly(ctx, [10, 46, 6, 38, 13, 44], P.bone, 0.9);
      }
      if (plated) plates(ctx, P, [14, 40, 60, 40, 62, 47, 12, 47]);
      wheel(ctx, P, 18, 52, 6, p.ph ?? 0, plated);
      wheel(ctx, P, 58, 52, 6, p.ph ?? 0, plated);
      crew(ctx, P, 70, 40);
      break;
    }
    case 'speerschleuder': {
      poly(ctx, [14, 42, 60, 38, 62, 46, 16, 50], grad(ctx, 14, 38, 62, 50, P.wood, P.woodD));
      beam(ctx, P, 26, 44, 30, 32, 2.4);
      beam(ctx, P, 46, 42, 42, 32, 2.4);
      const pull = drawPull(p.a, 6);
      beam(ctx, P, 52, 30, 46, 18, 2.4);
      beam(ctx, P, 52, 30, 48, 42, 2.4);
      ctx.beginPath();
      ctx.moveTo(46, 18);
      ctx.lineTo(36 + (6 - pull), 30);
      ctx.lineTo(48, 42);
      ctx.strokeStyle = '#e2dccb';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      line(ctx, 20, 31, 58, 29, P.woodD, 2.4);
      ell(ctx, 52, 30, 2, 2, P.metal, 0.8);
      if (!on(p.a)) {
        line(ctx, 30, 30, 66, 28, P.wood, 1.5);
        poly(ctx, [64, 25.4, 72, 28, 64, 30.6], grad(ctx, 64, 25, 72, 31, P.metalL, P.metalD), 0.9);
      }
      if (P.orc) poly(ctx, [56, 38, 64, 32, 62, 40], P.bone, 0.9);
      if (plated) plates(ctx, P, [16, 36, 44, 34, 46, 42, 18, 44]);
      wheel(ctx, P, 22, 50, 6, p.ph ?? 0, plated);
      wheel(ctx, P, 54, 48, 6, p.ph ?? 0, plated);
      crew(ctx, P, 10, 34);
      break;
    }
    case 'kriegswagen': {
      const B = [6, 22, 68, 18, 72, 48, 8, 52];
      poly(ctx, B, grad(ctx, 6, 18, 72, 52, P.wood, P.woodD));
      within(ctx, B, () => {
        for (let x = 14; x < 68; x += 8) {
          line(ctx, x, 19, x + 1, 50, 'rgba(0,0,0,0.45)', 0.9, false);
          line(ctx, x + 1, 19, x + 2, 50, 'rgba(255,220,170,0.12)', 0.6, false);
        }
        line(ctx, 6, 30, 72, 27, P.metalD, 1.4, false);
        line(ctx, 6, 43, 72, 40, P.metalD, 1.4, false);
      });
      if (P.orc) {
        for (let x = 10; x < 70; x += 9) poly(ctx, [x, 20, x + 2, 10, x + 4, 20], grad(ctx, x, 10, x + 4, 20, P.wood, P.woodD), 1);
        ell(ctx, 40, 34, 5, 4.5, P.bone, 1);
        ell(ctx, 38.5, 33.5, 1, 1, '#111', 0);
        ell(ctx, 41.5, 33.5, 1, 1, '#111', 0);
      } else {
        poly(ctx, [30, 26, 46, 25, 46, 40, 38, 45, 30, 40], grad(ctx, 30, 25, 46, 45, P.clothL, P.cloth, P.clothD), 1.1);
        line(ctx, 38, 27, 38, 42, P.trim, 1.4, false);
        line(ctx, 33, 31, 43, 30.6, P.trim, 1.4, false);
      }
      if (plated) {
        plates(ctx, P, [8, 30, 26, 29, 27, 46, 9, 48]);
        plates(ctx, P, [50, 27, 70, 26, 71, 44, 51, 45]);
      }
      // Schützen hinter der Brüstung
      for (const x of [22, 52]) {
        ell(ctx, x, 16, 3.8, 3.8, grad(ctx, x - 3, 12, x + 3, 20, P.skinL, P.skinD), 1);
        if (P.orc) {
          rect(ctx, x + 1, 15, 2, 1, P.eye, 0);
          poly(ctx, [x + 1.4, 18.6, x + 2, 17, x + 2.6, 18.6], P.bone, 0.5);
        } else
          shape(
            ctx,
            () => {
              ctx.moveTo(x - 4.5, 14.5);
              ctx.quadraticCurveTo(x, 9.5, x + 4.5, 14.5);
            },
            grad(ctx, x - 4, 10, x + 4, 15, P.metalL, P.metalD),
            1,
          );
        shift(ctx, on(p.a) ? -2 : 0, 0, () => line(ctx, x - 2, 19, x + 12, 17, P.wood, 2));
      }
      wheel(ctx, P, 18, 53, 7, p.ph ?? 0, plated);
      wheel(ctx, P, 60, 51, 7, p.ph ?? 0, plated);
      break;
    }
    case 'streitwagen': {
      // Zugtier
      const off = [p.s * 3, -p.s * 3, -p.s * 3, p.s * 3];
      if (P.orc) {
        [
          [50, 48],
          [55, 56],
          [64, 62],
          [68, 72],
        ].forEach(([x1, x2], i) => limb(ctx, [x1, 44, x2 + off[i], 57], i % 2 ? '#3a322c' : '#2a2420', 3.2));
        ell(ctx, 60, 40, 13, 7.5, grad(ctx, 47, 33, 73, 47, '#6a5e52', '#4a3e34', '#1e1a16'));
        for (let x = 50; x < 70; x += 3) poly(ctx, [x, 34, x + 1.5, 30.5, x + 3, 34], '#3a322a', 0.7);
        poly(ctx, [70, 35, 80, 34, 78, 43, 70, 42], grad(ctx, 70, 34, 80, 43, '#5a4e44', '#2a2420'), 1);
        poly(ctx, [76, 40, 81, 38, 78, 42], P.bone, 0.6);
        ell(ctx, 75, 37, 1.1, 1.1, '#ffcc33', 0);
        glow(ctx, 75, 37, 3.5, 'rgba(255,200,40,0.5)');
      } else {
        [
          [50, 48],
          [55, 56],
          [65, 63],
          [69, 72],
        ].forEach(([x1, x2], i) => {
          limb(ctx, [x1, 43, x2 + off[i], 57], i % 2 ? '#24212a' : '#16141a', 3);
          rect(ctx, x2 + off[i] - 1.6, 56.5, 3.4, 2.4, '#060506', 0);
        });
        ell(ctx, 60, 39, 13, 7, grad(ctx, 47, 32, 73, 46, '#3a3640', '#1e1c22', '#0a090c'));
        shape(
          ctx,
          () => {
            ctx.moveTo(68, 36);
            ctx.bezierCurveTo(70, 30, 73, 26, 76, 25);
            ctx.lineTo(77, 22.5);
            ctx.lineTo(78, 25.5);
            ctx.bezierCurveTo(80, 27, 81, 29, 80.5, 30.5);
            ctx.lineTo(76, 31);
            ctx.bezierCurveTo(74, 33, 73, 38, 72, 41);
          },
          grad(ctx, 68, 22, 81, 41, '#3a3640', '#121014'),
          1,
        );
        line(ctx, 69, 36, 75, 25.5, '#08070a', 1.2, false);
        if (plated) poly(ctx, [74, 26, 79.5, 25.5, 80.5, 30, 76, 30.5], P.metalL, 0.9);
      }
      line(ctx, 30, 40, 50, 38, P.woodD, 1.8);
      // Wagenkasten
      poly(ctx, [12, 28, 34, 26, 36, 46, 14, 48], grad(ctx, 12, 26, 36, 48, P.orc ? P.wood : P.clothL, P.orc ? P.woodD : P.clothD));
      if (!P.orc) {
        line(ctx, 24, 29, 24.5, 44, P.trim, 1.2, false);
        line(ctx, 19, 35, 30, 34.4, P.trim, 1.2, false);
      }
      if (plated) plates(ctx, P, [12, 34, 35, 33, 36, 45, 14, 47]);
      // Lenker
      crew(ctx, P, 24, 19);
      rot(ctx, 28, 24, p.a * 1.2, () => line(ctx, 28, 24, 36, 12, P.metalL, 1.6));
      // Rad mit Sicheln
      wheel(ctx, P, 22, 50, 8, p.ph ?? 0, plated);
      rot(ctx, 22, 50, p.s * 0.8 + p.a, () => {
        poly(ctx, [22, 50, 6, 46, 4, 50], grad(ctx, 4, 46, 22, 50, P.metalL, P.metalD), 0.9);
        poly(ctx, [22, 50, 38, 54, 40, 50], grad(ctx, 22, 50, 40, 54, P.metalL, P.metalD), 0.9);
      });
      break;
    }
    default:
      break;
  }
}

// ---------------- Texturen ----------------
export function unitTextureKey(faction: Faction, l: Loadout, variant = 0): string {
  const extra = l.shield ? '+schild' : l.offhand ? `+2${l.offhand}` : '';
  return `u_${faction}_${l.weapon}${extra}${l.ranged ? `+${l.ranged}` : ''}_${l.armor}${variant ? `_v${variant}` : ''}`;
}

const SIZE: Record<Loadout['base'], [number, number]> = { fuss: [48, 64], reiter: [76, 64], geraet: [84, 64] };
export const UNIT_SCALE: Record<Loadout['base'], number> = { fuss: 0.51 / UNIT_RES, reiter: 0.57 / UNIT_RES, geraet: 0.76 / UNIT_RES };
export const UNIT_ORIGIN_Y: Record<Loadout['base'], number> = { fuss: 60 / 64, reiter: 60 / 64, geraet: 58 / 64 };

function groundShadow(ctx: Ctx, base: Loadout['base']) {
  const [x, y, rx, ry] = base === 'fuss' ? [24, 59.5, 13, 3.4] : base === 'reiter' ? [37, 59, 25, 4.4] : [40, 57.5, 33, 5.2];
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let work: HTMLCanvasElement | null = null;
let rim: HTMLCanvasElement | null = null;
let half: HTMLCanvasElement | null = null;
let outl: HTMLCanvasElement | null = null;
function scratch(c: HTMLCanvasElement | null, w: number, h: number) {
  const el = c ?? document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el;
}

/** Zeichnet eine Figur auf `dst` bei (ox, 0): Schatten, Figur, Lichtkante, Abdunklung nach unten. */
function paintFrame(dst: Ctx, ox: number, faction: Faction, l: Loadout, p: Pose, variant: number) {
  const [w, h] = SIZE[l.base];
  const W = w * SS;
  const H = h * SS;
  work = scratch(work, W, H);
  rim = scratch(rim, W, H);
  const c = work.getContext('2d')!;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.save();
  c.scale(SS, SS);
  const P = pal(faction, variant);
  if (l.base === 'fuss') drawFoot(c, P, l, p);
  else if (l.base === 'reiter') drawRider(c, P, l, p);
  else drawMachine(c, P, l, p);
  c.restore();
  // Lichtkante (Abendsonne von links oben)
  const r = rim.getContext('2d')!;
  r.globalCompositeOperation = 'source-over';
  r.drawImage(work, 0, 0);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = '#ffc47a';
  r.fillRect(0, 0, W, H);
  r.globalCompositeOperation = 'destination-out';
  r.drawImage(work, Math.round(1.1 * SS), Math.round(1.1 * SS)); // ganze Bildpunkte, sonst bleibt ringsum ein Saum
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = 0.5;
  c.drawImage(rim, 0, 0);
  c.globalAlpha = 1;
  // Formschatten: die vom Licht abgewandte Seite (rechts unten) kühler und dunkler
  const fs = c.createLinearGradient(0, 0, W, H);
  fs.addColorStop(0, 'rgba(255,220,170,0.07)');
  fs.addColorStop(0.5, 'rgba(0,0,0,0)');
  fs.addColorStop(1, 'rgba(18,14,40,0.2)');
  c.fillStyle = fs;
  c.fillRect(0, 0, W, H);
  // Schattierung: oben etwas wärmer, unten dunkler
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,214,160,0.08)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,6,12,0.22)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  // kräftiger Außenumriss, damit die Figur auch klein lesbar bleibt
  rim = scratch(rim, W, H);
  r.drawImage(work, 0, 0);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = OUT;
  r.fillRect(0, 0, W, H);
  r.globalCompositeOperation = 'source-over';
  outl = scratch(outl, W, H);
  const oc = outl.getContext('2d')!;
  const d = 0.75 * SS;
  for (let k = 0; k < 8; k++) oc.drawImage(rim, Math.round(Math.cos((k * Math.PI) / 4) * d), Math.round(Math.sin((k * Math.PI) / 4) * d));
  oc.drawImage(work, 0, 0);
  // in zwei Schritten verkleinern (glatter als ein großer Sprung)
  half = scratch(half, Math.ceil(W / 1.5), Math.ceil(H / 1.5));
  const hc = half.getContext('2d')!;
  hc.imageSmoothingEnabled = true;
  hc.imageSmoothingQuality = 'high';
  hc.drawImage(outl, 0, 0, half.width, half.height);
  // auf das Ziel: erst Bodenschatten, dann Figur
  dst.save();
  dst.translate(ox, 0);
  dst.scale(UNIT_RES, UNIT_RES);
  groundShadow(dst, l.base);
  dst.imageSmoothingEnabled = true;
  dst.imageSmoothingQuality = 'high';
  dst.drawImage(half, 0, 0, half.width, half.height, 0, 0, w, h);
  dst.restore();
}

/**
 * Zeichnet bei Bedarf Standbild (`key`) und Animationsstreifen (`key_anim`, Frames idle/w1/w2/atk).
 * `variant` (0 … UNIT_VARIANTS-1) wählt Hautton, Haare, Bart, Bemalung bzw. Fellfarbe.
 */
export function ensureUnitTexture(scene: Phaser.Scene, faction: Faction, l: Loadout, variant = 0): string {
  const v = ((variant % UNIT_VARIANTS) + UNIT_VARIANTS) % UNIT_VARIANTS;
  const key = unitTextureKey(faction, l, v);
  if (scene.textures.exists(key)) return key;
  const W = SIZE[l.base][0] * UNIT_RES;
  const H = SIZE[l.base][1] * UNIT_RES;
  const still = scene.textures.createCanvas(key, W, H)!;
  paintFrame(still.getContext(), 0, faction, l, POSES.idle, v);
  still.refresh();

  const names = Object.keys(POSES);
  const anim = scene.textures.createCanvas(`${key}_anim`, W * names.length, H)!;
  const ctx = anim.getContext();
  names.forEach((name, i) => {
    paintFrame(ctx, i * W, faction, l, POSES[name], v);
    anim.add(name, 0, i * W, 0, W, H);
  });
  anim.refresh();
  return key;
}
