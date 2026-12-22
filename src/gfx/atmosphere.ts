// Licht, Tageszeit und Wetter über dem Schlachtfeld. Tageszeit je Region (Stil des Bodens),
// Wetter je Bedingung der Schlacht. Alles nur Darstellung.
import Phaser from 'phaser';
import type { ConditionId } from '../content/effects';
import { DEPTH_FX } from './field';
import type { GroundStyle } from './groundArt';
import { FIELD_BOTTOM, H, ORIGIN_X, ORIGIN_Y, PX, W } from './iso';
import { FIELD } from '../core/types';
import { ensureNodeTextures } from './mapArt';
import { deco, getQuality, onQuality } from './quality';
import { isAsh, isWet } from './regionStyle';

type Ctx = CanvasRenderingContext2D;
const FX0 = ORIGIN_X;
const FX1 = ORIGIN_X + FIELD * PX;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.lineCap = 'round';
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

function ensureTextures(scene: Phaser.Scene) {
  make(scene, 'fx_ash', 5, 4, (ctx) => {
    ctx.fillStyle = 'rgba(170,160,150,0.9)';
    ctx.beginPath();
    ctx.ellipse(2.5, 2, 2.2, 1.3, 0.4, 0, 7);
    ctx.fill();
  });
  make(scene, 'fx_snow', 6, 6, (ctx) => {
    ctx.fillStyle = radial(ctx, 3, 3, 3, [
      [0, 'rgba(255,255,255,1)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 6, 6);
  });
  make(scene, 'fx_glint', 16, 6, (ctx) => {
    ctx.save();
    ctx.scale(1, 0.375);
    ctx.fillStyle = radial(ctx, 8, 8, 8, [
      [0, 'rgba(255,255,255,0.9)'],
      [0.4, 'rgba(200,220,240,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.fillRect(0, 0, 16, 16);
    ctx.restore();
  });
  make(scene, 'fx_splash', 10, 5, (ctx) => {
    ctx.strokeStyle = 'rgba(200,220,240,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(5, 2.5, 4, 1.8, 0, 0, 7);
    ctx.stroke();
  });
  // Krähe mit Flügeln oben und unten
  for (const up of [0, 1]) {
    make(scene, `fx_crow${up}`, 22, 12, (ctx) => {
      ctx.fillStyle = '#0c0a0c';
      ctx.beginPath();
      ctx.ellipse(11, 7, 4.5, 2, 0, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(15.5, 6.2, 1.8, 1.5, 0, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(17, 6);
      ctx.lineTo(19.5, 6.6);
      ctx.lineTo(17, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(6.5, 7);
      ctx.lineTo(3, 6);
      ctx.lineTo(4, 8.4);
      ctx.fill();
      ctx.beginPath();
      if (up) {
        ctx.moveTo(9, 6.5);
        ctx.quadraticCurveTo(6, 0, 1, 1);
        ctx.quadraticCurveTo(7, 4, 13, 6.5);
      } else {
        ctx.moveTo(9, 7);
        ctx.quadraticCurveTo(6, 12, 2, 11.5);
        ctx.quadraticCurveTo(7, 9, 13, 7);
      }
      ctx.fill();
    });
  }
  // Licht je Tageszeit
  make(scene, 'light_s0', W, H, (ctx) => {
    // Grenzmark: Abenddämmerung, tiefe Sonne von rechts oben
    const g = ctx.createLinearGradient(W, 0, W * 0.2, H);
    g.addColorStop(0, 'rgba(255,140,60,0.20)');
    g.addColorStop(0.45, 'rgba(255,110,40,0.05)');
    g.addColorStop(1, 'rgba(40,30,90,0.20)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, W * 1.02, -40, 520, [
      [0, 'rgba(255,190,110,0.30)'],
      [1, 'rgba(255,120,40,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s1', W, H, (ctx) => {
    // Schwarzmoor: fahles Zwielicht, grünlich unten, violett oben
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(70,50,110,0.15)');
    g.addColorStop(0.6, 'rgba(30,60,50,0.07)');
    g.addColorStop(1, 'rgba(20,50,40,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, W * 0.15, 0, 420, [
      [0, 'rgba(180,200,220,0.14)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s2', W, H, (ctx) => {
    // Aschberge: Glut von unten, rauchiger Himmel
    const g = ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, 'rgba(200,50,10,0.10)');
    g.addColorStop(0.5, 'rgba(120,30,10,0.02)');
    g.addColorStop(1, 'rgba(40,20,20,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, r] of [
      [W * 0.08, H * 0.9, 300],
      [W * 0.92, H * 0.75, 260],
    ] as const) {
      ctx.fillStyle = radial(ctx, x, y, r, [
        [0, 'rgba(255,90,20,0.12)'],
        [1, 'rgba(255,60,0,0)'],
      ]);
      ctx.fillRect(0, 0, W, H);
    }
  });
  make(scene, 'light_s4', W, H, (ctx) => {
    // Frosthang: kaltes, helles Licht von oben, bläulicher Dunst
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(200,220,255,0.20)');
    g.addColorStop(0.5, 'rgba(120,150,200,0.06)');
    g.addColorStop(1, 'rgba(40,60,110,0.20)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, W * 0.5, -60, 560, [
      [0, 'rgba(230,240,255,0.22)'],
      [1, 'rgba(200,220,255,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s5', W, H, (ctx) => {
    // Totenfelder: fahles, grünlich-graues Licht
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(120,130,110,0.20)');
    g.addColorStop(0.6, 'rgba(60,70,50,0.06)');
    g.addColorStop(1, 'rgba(30,34,24,0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, W * 0.8, 0, 400, [
      [0, 'rgba(200,220,180,0.12)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s6', W, H, (ctx) => {
    // Sengende Ebene: gleißende Mittagssonne, warmer Schleier
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,230,160,0.24)');
    g.addColorStop(0.5, 'rgba(255,200,110,0.06)');
    g.addColorStop(1, 'rgba(120,70,20,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, W * 0.35, -80, 620, [
      [0, 'rgba(255,245,200,0.30)'],
      [1, 'rgba(255,220,140,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s7', W, H, (ctx) => {
    // Flussland: weiches Morgenlicht von links, Dunst über dem Wasser
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'rgba(255,230,190,0.18)');
    g.addColorStop(0.5, 'rgba(200,220,210,0.05)');
    g.addColorStop(1, 'rgba(40,70,70,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = radial(ctx, -40, H * 0.1, 520, [
      [0, 'rgba(255,240,210,0.24)'],
      [1, 'rgba(255,220,180,0)'],
    ]);
    ctx.fillRect(0, 0, W, H);
  });
  make(scene, 'light_s8', W, H, (ctx) => {
    // Brennender Forst: Feuerschein von allen Seiten, schwarzer Rauch oben
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(20,10,8,0.2)');
    g.addColorStop(0.55, 'rgba(160,50,10,0.0)');
    g.addColorStop(1, 'rgba(220,70,10,0.10)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, r] of [
      [W * 0.02, H * 0.6, 320],
      [W * 0.98, H * 0.5, 300],
      [W * 0.5, H * 1.05, 380],
    ] as const) {
      ctx.fillStyle = radial(ctx, x, y, r, [
        [0, 'rgba(255,110,30,0.13)'],
        [1, 'rgba(255,60,0,0)'],
      ]);
      ctx.fillRect(0, 0, W, H);
    }
  });
  // Staub für den Staubsturm: weiche, gelbliche Schwaden
  make(scene, 'fx_dustcloud', 128, 64, (ctx) => {
    ctx.save();
    ctx.scale(2, 1);
    ctx.fillStyle = radial(ctx, 32, 32, 32, [
      [0, 'rgba(210,170,110,0.75)'],
      [0.6, 'rgba(190,150,90,0.3)'],
      [1, 'rgba(180,140,80,0)'],
    ]);
    ctx.fillRect(0, 0, 64, 64);
    ctx.restore();
  });
  // Raureif am Bildrand
  make(scene, 'fx_frost', W, H, (ctx) => {
    const r = rnd(17);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, W * 0.66);
    g.addColorStop(0, 'rgba(200,225,255,0)');
    g.addColorStop(1, 'rgba(210,235,255,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Eiskristalle: verzweigte Linien vom Rand nach innen
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(a) * len;
      const y2 = y + Math.sin(a) * len;
      ctx.strokeStyle = `rgba(235,245,255,${0.25 + depth * 0.12})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (depth <= 0) return;
      for (let k = 0; k < 3; k++) {
        const t = 0.3 + r() * 0.6;
        branch(
          x + (x2 - x) * t,
          y + (y2 - y) * t,
          a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6),
          len * (0.35 + r() * 0.3),
          w * 0.7,
          depth - 1,
        );
      }
    };
    for (let i = 0; i < 160; i++) {
      const side = i % 4;
      const t = r();
      const [x, y, a] =
        side === 0 ? [t * W, 0, Math.PI / 2] : side === 1 ? [t * W, H, -Math.PI / 2] : side === 2 ? [0, t * H, 0] : [W, t * H, Math.PI];
      // in den Ecken länger
      const corner = Math.min(t, 1 - t) < 0.15 ? 1.8 : 1;
      branch(x, y, a + (r() - 0.5) * 1.4, (14 + r() * 30) * corner, 2.2, 2);
    }
    // dichter Reif direkt am Rand
    for (let i = 0; i < 900; i++) {
      const side = i % 4;
      const t = r();
      const d = Math.pow(r(), 2.5) * 34;
      const [x, y] = side === 0 ? [t * W, d] : side === 1 ? [t * W, H - d] : side === 2 ? [d, t * H] : [W - d, t * H];
      ctx.fillStyle = `rgba(235,245,255,${0.15 + r() * 0.35})`;
      ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
    }
  });
  // Hitzeflimmern: weiches Rauschen als Verschiebungskarte
  make(scene, 'fx_heat', 128, 128, (ctx) => {
    const r = rnd(5);
    ctx.fillStyle = 'rgb(128,128,128)';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) {
      const v = Math.floor(r() * 255);
      ctx.fillStyle = radial(ctx, 0, 0, 1, [
        [0, `rgba(${v},${255 - v},128,0.35)`],
        [1, `rgba(${v},${255 - v},128,0)`],
      ]);
      const x = r() * 128;
      const y = r() * 128;
      const s = 6 + r() * 18;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s * 1.8, s);
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  });
}

/** Tageszeit je Region: Licht, Wolkenschatten, Nebel, Teilchen, Vögel und Rauchsäulen. */
export function addAmbience(scene: Phaser.Scene, style: GroundStyle = 3) {
  ensureTextures(scene);
  ensureNodeTextures(scene);
  // Wolkenschatten ziehen über das Feld
  for (let i = 0; i < 3; i++) {
    const cl = scene.add
      .image(-300, 120 + i * 200, 'map_cloud')
      .setScale(3.2 + i * 0.5, 2.4)
      .setAlpha(isAsh(style) ? 0.26 : style === 6 ? 0.1 : 0.18)
      .setDepth(DEPTH_FX + 9);
    if (isAsh(style)) cl.setTint(0x302c2c);
    deco(cl, 'mittel');
    const dur = 70000 + i * 15000;
    scene.tweens.add({ targets: cl, x: W + 300, duration: dur, repeat: -1, delay: -i * 22000 });
    cl.x = -300 + ((i * 520) % (W + 600));
  }
  // Treibender Nebel, im Moor dichter und grünlich
  const fogN = isWet(style) || style === 5 ? 12 : style === 6 ? 3 : 7;
  for (let i = 0; i < fogN; i++) {
    const fog = scene.add
      .image(Phaser.Math.Between(0, W), Phaser.Math.Between(120, H), 'fog')
      .setDepth(DEPTH_FX + 10)
      .setScale(Phaser.Math.FloatBetween(1.5, 3))
      .setAlpha(Phaser.Math.FloatBetween(isWet(style) || style === 5 ? 0.3 : 0.18, isWet(style) || style === 5 ? 0.55 : 0.4));
    if (style === 1) fog.setTint(0x9ab0a0);
    if (style === 7) fog.setTint(0xe0ece8);
    if (style === 5) fog.setTint(0xa0a890);
    if (style === 4) fog.setTint(0xd0e0f0);
    if (style === 6) fog.setTint(0xd8b880);
    if (isAsh(style)) fog.setTint(0x808080);
    deco(fog, i % 2 ? 'hoch' : 'mittel');
    scene.tweens.add({
      targets: fog,
      x: fog.x + Phaser.Math.Between(-260, 260),
      duration: Phaser.Math.Between(18000, 32000),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
  if (style === 0) {
    // Abendstaub im Gegenlicht
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: { min: 0, max: H },
        lifespan: { min: 5000, max: 9000 },
        speedX: { min: -8, max: -2 },
        speedY: { min: -6, max: 6 },
        scale: { start: 0.6, end: 0.2 },
        alpha: { start: 0, end: 0.5, ease: 'Sine.easeInOut' },
        frequency: 260,
        tint: 0xffd8a0,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
    smokeColumn(scene, FX0 - 30, 150, 0.7);
  } else if (style === 1) {
    // Irrlichter über dem Moor
    scene.add
      .particles(0, 0, 'spark', {
        x: { min: FX0, max: FX1 },
        y: { min: ORIGIN_Y + 40, max: FIELD_BOTTOM - 20 },
        lifespan: { min: 4000, max: 7000 },
        speedX: { min: -10, max: 10 },
        speedY: { min: -8, max: 4 },
        scale: { start: 0.2, end: 0.5 },
        alpha: { start: 0, end: 0.7, ease: 'Sine.easeInOut' },
        frequency: 900,
        tint: 0xa8ffc8,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
  } else if (style === 4) {
    // leichter Schneefall
    scene.add
      .particles(0, 0, 'fx_snow', {
        x: { min: -100, max: W + 50 },
        y: -10,
        lifespan: 11000,
        speedY: { min: 20, max: 40 },
        speedX: { min: 5, max: 20 },
        scale: { min: 0.3, max: 0.7 },
        alpha: 0.6,
        frequency: 160,
      })
      .setDepth(DEPTH_FX + 11);
  } else if (style === 5) {
    // fahle Seelenlichter über den Gräbern
    scene.add
      .particles(0, 0, 'spark', {
        x: { min: FX0, max: FX1 },
        y: { min: ORIGIN_Y + 40, max: FIELD_BOTTOM - 20 },
        lifespan: { min: 5000, max: 8000 },
        speedX: { min: -6, max: 6 },
        speedY: { min: -14, max: -4 },
        scale: { start: 0.2, end: 0.45 },
        alpha: { start: 0, end: 0.55, ease: 'Sine.easeInOut' },
        frequency: 1100,
        tint: 0xd8f0d0,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
  } else if (style === 6) {
    // Staub weht über die Ebene
    scene.add
      .particles(0, 0, 'dust', {
        x: -40,
        y: { min: ORIGIN_Y, max: FIELD_BOTTOM },
        lifespan: 9000,
        speedX: { min: 60, max: 120 },
        speedY: { min: -6, max: 6 },
        scale: { start: 1, end: 2.5 },
        alpha: { start: 0.18, end: 0 },
        frequency: 500,
        tint: 0xd8b070,
      })
      .setDepth(DEPTH_FX + 11);
  } else if (style === 7) {
    // Pollen und Mücken im Morgenlicht
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: { min: 0, max: H },
        lifespan: { min: 5000, max: 9000 },
        speedX: { min: 2, max: 10 },
        speedY: { min: -6, max: 6 },
        scale: { start: 0.5, end: 0.2 },
        alpha: { start: 0, end: 0.45, ease: 'Sine.easeInOut' },
        frequency: 320,
        tint: 0xfff4c8,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
  } else if (isAsh(style)) {
    // Asche fällt, Glut steigt, Rauch an den Rändern
    scene.add
      .particles(0, 0, 'fx_ash', {
        x: { min: -100, max: W },
        y: -10,
        lifespan: 9000,
        speedY: { min: 30, max: 55 },
        speedX: { min: 10, max: 30 },
        rotate: { min: 0, max: 360 },
        alpha: { start: 0.8, end: 0.2 },
        frequency: 90,
      })
      .setDepth(DEPTH_FX + 11);
    smokeColumn(scene, FX0 - 20, 240, 1);
    smokeColumn(scene, FX1 + 30, 90, 0.8);
    if (style === 8) {
      smokeColumn(scene, FX0 + 60, 60, 0.9);
      smokeColumn(scene, FX1 - 40, 300, 1.1);
    }
  }
  if (!isAsh(style)) {
    // Glut steigt auf (in der Wellenschlacht wie bisher, sonst seltener)
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: H + 10,
        lifespan: { min: 6000, max: 11000 },
        speedY: { min: -60, max: -25 },
        speedX: { min: -12, max: 18 },
        scale: { start: 1, end: 0.2 },
        alpha: { start: 0.9, end: 0 },
        frequency: style === 3 ? 160 : style === 4 || style === 7 ? 1400 : 480,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
  } else {
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: H + 10,
        lifespan: { min: 5000, max: 9000 },
        speedY: { min: -80, max: -30 },
        speedX: { min: -12, max: 18 },
        scale: { start: 1.2, end: 0.2 },
        alpha: { start: 1, end: 0 },
        frequency: 90,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_FX + 11);
  }
  if (!isAsh(style) && style !== 4) crows(scene);
  if (style === 5) crows(scene);
  scene.add
    .image(0, 0, style === 3 ? 'light' : `light_s${style}`)
    .setOrigin(0)
    .setDepth(DEPTH_FX + 12);
  scene.add
    .image(0, 0, 'vignette')
    .setOrigin(0)
    .setDepth(DEPTH_FX + 20);
}

/** Rauchsäule am Feldrand (brennender Hof, Feuerstelle). */
function smokeColumn(scene: Phaser.Scene, x: number, y: number, k: number) {
  scene.add
    .particles(x, y, 'smoke', {
      lifespan: { min: 5000, max: 8000 },
      speedY: { min: -26, max: -14 },
      speedX: { min: 4, max: 16 },
      scale: { start: 0.8 * k, end: 4 * k },
      alpha: { start: 0.55, end: 0 },
      frequency: 260,
      tint: 0x2a2224,
    })
    .setDepth(DEPTH_FX + 9);
  scene.add
    .particles(x, y + 4, 'fire', {
      lifespan: 600,
      speedY: { min: -30, max: -10 },
      scale: { start: 0.5 * k, end: 0 },
      frequency: 120,
      blendMode: 'ADD',
    })
    .setDepth(DEPTH_FX + 9);
}

/** Krähen im Hauptmenü. */
export function menuCrows(scene: Phaser.Scene) {
  ensureTextures(scene);
  crows(scene);
}

/** Ab und zu zieht ein Krähenschwarm über das Feld. */
function crows(scene: Phaser.Scene) {
  const flock = () => {
    if (!scene.sys.isActive() || getQuality() === 'niedrig') return;
    const n = Phaser.Math.Between(3, 6);
    const y0 = Phaser.Math.Between(60, H - 200);
    const ltr = Math.random() < 0.5;
    const dur = Phaser.Math.Between(9000, 13000);
    for (let i = 0; i < n; i++) {
      const ox = Phaser.Math.Between(0, 90);
      const oy = Phaser.Math.Between(-30, 30);
      const c = scene.add
        .image(ltr ? -40 - ox : W + 40 + ox, y0 + oy, 'fx_crow0')
        .setDepth(DEPTH_FX + 11)
        .setFlipX(!ltr)
        .setScale(0.9);
      const sh = scene.add
        .image(c.x, c.y + 70, 'fx_crow1')
        .setTint(0x000000)
        .setAlpha(0.18)
        .setDepth(DEPTH_FX + 8)
        .setFlipX(!ltr)
        .setScale(0.8, 0.5);
      let up = 0;
      const flap = scene.time.addEvent({
        delay: 140 + i * 13,
        loop: true,
        callback: () => {
          up ^= 1;
          c.setTexture(`fx_crow${up}`);
        },
      });
      scene.tweens.add({
        targets: [c, sh],
        x: ltr ? `+=${W + 160}` : `-=${W + 160}`,
        y: `+=${Phaser.Math.Between(-80, 80)}`,
        duration: dur,
        onComplete: () => {
          flap.remove();
          c.destroy();
          sh.destroy();
        },
      });
    }
  };
  scene.time.addEvent({ delay: 4000, callback: flock });
  scene.time.addEvent({ delay: 26000, loop: true, callback: flock });
}

/** Wetter der Schlacht. `k` < 1 schwächt es ab (Vorschau im Feldlager). */
export function addWeather(scene: Phaser.Scene, id: ConditionId, k = 1) {
  ensureTextures(scene);
  const tint: Record<ConditionId, [number, number]> = {
    regen: [0x1a2838, 0.25],
    nebel: [0xb8c0c8, 0.2],
    nacht: [0x060a1c, 0.46],
    glutsommer: [0xc06018, 0.12],
    frost: [0xb0d0f0, 0.16],
    schlamm: [0x3a2812, 0.2],
    glatteis: [0xc0e0ff, 0.18],
    staubsturm: [0xb08850, 0.24],
  };
  const [col, a] = tint[id];
  scene.add
    .rectangle(W / 2, H / 2, W * 3, H * 3, col, a * k)
    .setScrollFactor(0)
    .setDepth(DEPTH_FX + 2);
  const D = DEPTH_FX + 3;
  if (id === 'regen' || id === 'schlamm') {
    if (!scene.textures.exists('raindrop')) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.lineStyle(1, 0xb8d0e8, 0.7).lineBetween(0, 0, 3, 12);
      g.generateTexture('raindrop', 4, 13);
      g.destroy();
    }
    const heavy = id === 'regen';
    scene.add
      .particles(0, 0, 'raindrop', {
        x: { min: -100, max: W + 100 },
        y: -20,
        lifespan: 900,
        speedY: { min: 600, max: 800 },
        speedX: 120,
        quantity: heavy ? 4 : 1,
        frequency: heavy ? 30 : 60,
        alpha: (heavy ? 0.6 : 0.4) * k,
      })
      .setScrollFactor(0)
      .setDepth(D);
    // Spritzer auf dem Boden
    scene.add
      .particles(0, 0, 'fx_splash', {
        x: { min: FX0, max: FX1 },
        y: { min: ORIGIN_Y, max: FIELD_BOTTOM },
        lifespan: 280,
        scale: { start: 0.4, end: 1.3 },
        alpha: { start: 0.7 * k, end: 0 },
        frequency: heavy ? 12 : 45,
        quantity: heavy ? 2 : 1,
      })
      .setDepth(D);
    if (heavy && k >= 1) {
      // ferne Blitze
      const flash = () => {
        if (!scene.sys.isActive()) return;
        const f = scene.add
          .rectangle(W / 2, H / 2, W * 3, H * 3, 0xe0ecff, 0.28)
          .setScrollFactor(0)
          .setDepth(D + 1);
        scene.tweens.add({ targets: f, alpha: 0, duration: 120, yoyo: true, hold: 40, repeat: 1, onComplete: () => f.destroy() });
        scene.time.addEvent({ delay: Phaser.Math.Between(7000, 15000), callback: flash });
      };
      scene.time.addEvent({ delay: Phaser.Math.Between(3000, 8000), callback: flash });
    }
  }
  if (id === 'schlamm') wetShine(scene, D, k, 0.55);
  if (id === 'glatteis') wetShine(scene, D, k, 0.8, 0xd8f0ff);
  if (id === 'nebel') {
    // dichte Bänke in zwei Schichten, die langsam ziehen
    for (let i = 0; i < 16; i++) {
      const f = scene.add
        .image(Phaser.Math.Between(-100, W + 100), Phaser.Math.Between(40, H - 140), i % 2 ? 'smoke' : 'fog')
        .setScale(i % 2 ? Phaser.Math.FloatBetween(7, 11) : Phaser.Math.FloatBetween(3, 5))
        .setAlpha((i % 2 ? 0.16 : 0.5) * k)
        .setTint(0xc8ccd0)
        .setScrollFactor(0)
        .setDepth(D + (i % 2));
      scene.tweens.add({
        targets: f,
        x: f.x + Phaser.Math.Between(120, 260) * (i % 3 ? 1 : -1),
        duration: Phaser.Math.Between(12000, 22000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
  if (id === 'nacht') {
    // Mondlicht von links oben, dunkler Rand
    const moon = scene.add
      .image(0, 0, 'vignette')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(D)
      .setAlpha(0.7 * k);
    void moon;
    const g = scene.add.graphics().setScrollFactor(0).setDepth(D).setBlendMode(Phaser.BlendModes.ADD);
    g.fillStyle(0x4060a0, 0.06 * k).fillEllipse(W * 0.2, H * 0.1, W * 0.9, H * 0.7);
  }
  if (id === 'frost' || id === 'glatteis') {
    scene.add
      .image(0, 0, 'fx_frost')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(D + 1)
      .setAlpha((id === 'frost' ? 0.9 : 0.6) * k);
    if (id === 'frost') {
      scene.add
        .particles(0, 0, 'fx_snow', {
          x: { min: -100, max: W + 50 },
          y: -10,
          lifespan: 9000,
          speedY: { min: 35, max: 70 },
          speedX: { min: 5, max: 30 },
          scale: { min: 0.4, max: 1 },
          alpha: 0.8 * k,
          frequency: 40,
        })
        .setScrollFactor(0)
        .setDepth(D);
    }
  }
  if (id === 'staubsturm') {
    // Sandschwaden jagen quer über das Feld
    for (let i = 0; i < 14; i++) {
      const f = scene.add
        .image(Phaser.Math.Between(-200, W), Phaser.Math.Between(40, H - 120), 'fx_dustcloud')
        .setScale(Phaser.Math.FloatBetween(3, 6), Phaser.Math.FloatBetween(1.5, 3))
        .setAlpha(Phaser.Math.FloatBetween(0.25, 0.5) * k)
        .setScrollFactor(0)
        .setDepth(D + (i % 2));
      const dur = Phaser.Math.Between(5000, 9000);
      // erst vom Startplatz zum Rand, dann immer wieder von links nach rechts
      scene.tweens.add({
        targets: f,
        x: W + 300,
        duration: (dur * (W + 300 - f.x)) / (W + 600),
        onComplete: () => {
          if (f.active) scene.tweens.add({ targets: f, x: { from: -300, to: W + 300 }, duration: dur, repeat: -1 });
        },
      });
    }
    scene.add
      .particles(0, 0, 'fx_ash', {
        x: -20,
        y: { min: 0, max: H },
        lifespan: 4000,
        speedX: { min: 260, max: 420 },
        speedY: { min: -20, max: 30 },
        tint: 0xd8b878,
        alpha: { start: 0.8 * k, end: 0.2 * k },
        frequency: 18,
      })
      .setScrollFactor(0)
      .setDepth(D + 1);
  }
  if (id === 'glutsommer') {
    // Hitzeflimmern über dem Feld (WebGL) und flirrende Luft
    const cam = scene.cameras.main;
    if (scene.game.renderer.type === Phaser.WEBGL && cam.postFX) {
      let fx: Phaser.FX.Displacement | null = null;
      // kostet ein zweites Bild in voller Größe: auf der niedrigsten Stufe aus
      const update = () => {
        const on = getQuality() !== 'niedrig';
        if (on && !fx) fx = cam.postFX.addDisplacement('fx_heat', 0.002 * k, 0.003 * k);
        else if (!on && fx) {
          cam.postFX.remove(fx);
          fx = null;
        }
      };
      update();
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, onQuality(update));
      scene.tweens.addCounter({
        from: 0,
        to: Math.PI * 2,
        duration: 2600,
        repeat: -1,
        onUpdate: (tw) => {
          const v = tw.getValue() ?? 0;
          if (!fx) return;
          fx.x = Math.sin(v) * 0.0025 * k;
          fx.y = Math.cos(v * 2) * 0.003 * k;
        },
      });
    }
    const g = scene.add
      .image(0, 0, 'light_s0')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(D)
      .setAlpha(0.6 * k)
      .setTint(0xffd080);
    void g;
    scene.add
      .particles(0, 0, 'dust', {
        x: { min: FX0, max: FX1 },
        y: { min: ORIGIN_Y, max: FIELD_BOTTOM },
        lifespan: 5000,
        speedX: { min: 10, max: 25 },
        speedY: { min: -8, max: -2 },
        scale: { start: 1, end: 3 },
        alpha: { start: 0, end: 0.25 * k, ease: 'Sine.easeInOut' },
        frequency: 300,
        tint: 0xd0a060,
      })
      .setDepth(D);
  }
}

/** Nasser Glanz: Lichtflecken auf Pfützen bzw. Eis, die schimmern. */
function wetShine(scene: Phaser.Scene, D: number, k: number, a: number, tint = 0xffffff) {
  const r = rnd(31);
  for (let i = 0; i < 40; i++) {
    const x = FX0 + r() * (FX1 - FX0);
    const y = ORIGIN_Y + 10 + r() * (FIELD_BOTTOM - ORIGIN_Y - 20);
    const g = scene.add
      .image(x, y, 'fx_glint')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setScale(1 + r() * 2.5, 0.8 + r())
      .setAlpha(0)
      .setDepth(D - 0.5);
    scene.tweens.add({
      targets: g,
      alpha: a * k * (0.5 + r() * 0.5),
      duration: 1400 + r() * 2000,
      yoyo: true,
      repeat: -1,
      delay: r() * 3000,
      ease: 'Sine.easeInOut',
    });
  }
}

/** Atemwölkchen bei Frost: kleine weiße Wolke vor dem Kopf. */
export function breathPuff(scene: Phaser.Scene, x: number, y: number, face: number) {
  const p = scene.add
    .image(x + face * 5, y, 'smoke')
    .setScale(0.1)
    .setAlpha(0.5)
    .setTint(0xf0f6ff)
    .setDepth(DEPTH_FX - 2);
  scene.tweens.add({ targets: p, x: p.x + face * 7, y: y - 5, scale: 0.35, alpha: 0, duration: 900, onComplete: () => p.destroy() });
}
