import Phaser from 'phaser';
import { DEPTH_UI } from './field';
import { sfx } from '../audio/sfx';
import { registerFocus } from './focus';

// Nach Cinzel/EB Garamond: Ersatz für Kyrillisch (Georgia) und Chinesisch (Schriften des Systems).
export const FONT_TITLE = 'Cinzel, Georgia, "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", SimSun, "Microsoft YaHei", serif';
export const FONT_BODY =
  '"EB Garamond", Georgia, "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", SimSun, "Microsoft YaHei", serif';

/** Schriftgrößen der Einstellung „Schriftgröße“ in Prozent. */
export const TEXT_SIZES = [100, 115, 130] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
let textPct: TextSize = 100;
/** Schriftgröße für alle neu gezeichneten Texte setzen (gilt ab dem nächsten Aufbau eines Bildschirms). */
export function setTextSize(p: TextSize) {
  textPct = p;
}
export function getTextSize(): TextSize {
  return textPct;
}
/**
 * Text in einen Kasten einpassen, wenn die Schrift größer eingestellt ist: verkleinert ihn schrittweise (Umbruch
 * passend), aber nie unter die normale Größe. In Normalgröße bleibt alles wie gebaut. Mit `min` darf der Text bis zu
 * diesem Maßstab schrumpfen, auch in Normalgröße (Stellen, an denen er sonst über Knöpfe liefe).
 */
export function fitBox<T extends Phaser.GameObjects.Text>(t: T, w: number, h: number, min = 100 / textPct): T {
  const floor = min;
  const wrap = t.style.wordWrapWidth;
  for (let s = 1; ; s = Math.max(floor, s - 0.05)) {
    if (wrap) t.setWordWrapWidth(w / s);
    if ((t.width * s <= w + 0.5 && t.height * s <= h + 0.5) || s <= floor) return t.setScale(s);
  }
}
/** Schriftgröße in Bildpunkten nach der Einstellung. */
export function fpx(size: number): number {
  return Math.round((size * textPct) / 100);
}

export const COLOR = {
  gold: '#c9a45c',
  goldHex: 0xc9a45c,
  blood: '#b3241b',
  bloodHex: 0x8a1a12,
  text: '#d8cdb8',
  dim: '#ab9f8a',
  panel: 0x120e0e,
  panelEdge: 0x5a4630,
  good: '#7fbf5a',
  bad: '#d0483a',
};

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  size = 18,
  color = COLOR.text,
  opts: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {},
) {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT_BODY,
      fontSize: `${fpx(size)}px`,
      color,
      ...opts,
    })
    .setDepth(DEPTH_UI + 2);
}

export function title(scene: Phaser.Scene, x: number, y: number, str: string, size = 28, color = COLOR.gold) {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT_TITLE,
      fontSize: `${fpx(size)}px`,
      fontStyle: '700',
      color,
      stroke: '#050303',
      strokeThickness: Math.max(3, size / 8),
      shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 8, fill: true },
    })
    .setDepth(DEPTH_UI + 2);
}

/** So lange wartet eine Rückfrage auf dem Knopf („Wirklich?“), danach gilt wieder die normale Beschriftung. */
const ASK_MS = 6000;

/** Klick-Antwort mit Rückfrage auf dem Knopf selbst: Erst der zweite Klick innerhalb von `ASK_MS` führt `yes` aus. */
export function askTwice(
  scene: Phaser.Scene,
  label: string,
  question: string,
  setLabel: (label: string) => void,
  yes: () => void,
): () => void {
  // Echte Zeit statt Spieluhr: Die läuft auf langsamen Rechnern langsamer, dann bliebe die Rückfrage viel zu lange scharf
  let waiting: number | null = null;
  const stop = () => {
    if (waiting !== null) window.clearTimeout(waiting);
    waiting = null;
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  return () => {
    if (waiting !== null) {
      stop();
      yes();
      return;
    }
    setLabel(question);
    waiting = window.setTimeout(() => {
      waiting = null;
      setLabel(label);
    }, ASK_MS);
  };
}

/**
 * Senkrechter Farbverlauf als Rechteck. Ohne Grafikbeschleunigung (Canvas) kann Phaser keine Verläufe und malt
 * schwarz; dort ersetzen ihn einfarbige Streifen.
 */
export function fillVertical(
  g: Phaser.GameObjects.Graphics,
  [top, bottom]: [number, number],
  [alphaTop, alphaBottom]: [number, number],
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (g.scene.sys.renderer.type !== Phaser.CANVAS) {
    g.fillGradientStyle(top, top, bottom, bottom, alphaTop, alphaTop, alphaBottom, alphaBottom).fillRect(x, y, w, h);
    return;
  }
  const n = 8;
  const [a, b] = [Phaser.Display.Color.IntegerToColor(top), Phaser.Display.Color.IntegerToColor(bottom)];
  for (let i = 0; i < n; i++) {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, n - 1, i);
    const y0 = y + Math.round((h * i) / n);
    const y1 = y + Math.round((h * (i + 1)) / n);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), alphaTop + ((alphaBottom - alphaTop) * i) / (n - 1)).fillRect(
      x,
      y0,
      w,
      y1 - y0,
    );
  }
}

function hash3(a: number, b: number, c: number) {
  let h = Math.imul((a | 0) * 374761393 + (b | 0) * 668265263 + c * 2246822519, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  return h;
}

/** Eckbeschlag aus Eisen mit Nieten (dx/dy = Richtung ins Innere). */
function cornerPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, dx: number, dy: number, s: number) {
  g.fillStyle(0x0a0808, 1).fillTriangle(x, y, x + dx * (s + 2), y, x, y + dy * (s + 2));
  g.fillStyle(0x4a4642, 1).fillTriangle(x + dx, y + dy, x + dx * s, y + dy, x + dx, y + dy * s);
  g.fillStyle(0x8a847c, 0.5).fillTriangle(x + dx, y + dy, x + dx * s * 0.6, y + dy, x + dx, y + dy * 1.6);
  g.fillStyle(0x0a0808, 1).fillCircle(x + dx * 4.5, y + dy * 4.5, 2);
  g.fillStyle(0xb0a898, 1).fillCircle(x + dx * 4.5 - 0.4, y + dy * 4.5 - 0.4, 1.1);
}

/** Fenster aus dunklem Holz mit Eisenrahmen, Eckbeschlägen und feiner Goldkante. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.88) {
  const g = scene.add.graphics().setDepth(DEPTH_UI);
  g.fillStyle(0x000000, 0.3 * alpha).fillRect(x + 3, y + 4, w, h);
  // Bretter mit leicht wechselndem Ton und Maserung
  const plank = 24;
  for (let yy = 0, i = 0; yy < h; yy += plank, i++) {
    const hh = Math.min(plank, h - yy);
    const r = hash3(x, y, i);
    const tone = [0x1d1511, 0x211813, 0x1a130f, 0x1f1612][r % 4];
    g.fillStyle(tone, alpha).fillRect(x, y + yy, w, hh);
    // Maserung: wenige lange, dunkle Linien
    for (let k = 0; k < 2 && hh > 8; k++) {
      const ly = y + yy + 4 + ((r >>> (4 + k * 5)) % Math.max(1, hh - 8));
      g.fillStyle(0x000000, 0.16 * alpha).fillRect(x + ((r >>> 9) % 40), ly, w - 40 - ((r >>> 13) % 60), 1);
    }
    g.fillStyle(0xffe0b0, 0.03 * alpha).fillRect(x, y + yy, w, 1);
    if (yy + hh < h) g.fillStyle(0x000000, 0.4 * alpha).fillRect(x, y + yy + hh - 1, w, 1);
  }
  // Eisenrahmen
  g.lineStyle(4, 0x0a0808, 1).strokeRect(x, y, w, h);
  g.lineStyle(2, 0x47423e, 1).strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.lineStyle(1, COLOR.panelEdge, 0.9).strokeRect(x + 4, y + 4, w - 8, h - 8);
  if (w > 40 && h > 30) {
    const s = Math.min(16, h / 3, w / 3);
    cornerPlate(g, x, y, 1, 1, s);
    cornerPlate(g, x + w, y, -1, 1, s);
    cornerPlate(g, x, y + h, 1, -1, s);
    cornerPlate(g, x + w, y + h, -1, -1, s);
  }
  return g;
}

export interface Button {
  container: Phaser.GameObjects.Container;
  setEnabled(v: boolean): void;
  setLabel(s: string): void;
  setActive(v: boolean): void;
}

/** Touch: Knopf, dessen Erklärung gerade gezeigt wird (nach langem Drücken, bis zum nächsten Antippen). */
let armed: { zone: Phaser.GameObjects.Zone; off: () => void } | null = null;

/** Blendet eine per langem Drücken gezeigte Erklärung wieder aus. */
export function disarm() {
  const a = armed;
  armed = null;
  if (a && a.zone.scene) a.off();
}

/** So lange (ms) muss ein Finger auf einem Knopf liegen, damit seine Erklärung erscheint. */
const LONG_PRESS = 420;

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: {
    primary?: boolean;
    size?: number;
    onHover?: (on: boolean) => void;
    font?: 'title' | 'body';
    /** Platz links für ein Bildzeichen; die Beschriftung rückt daneben. */
    padLeft?: number;
  } = {},
): Button {
  const c = scene.add.container(x, y).setDepth(DEPTH_UI + 5);
  const g = scene.add.graphics();
  const t = scene.add
    .text(0, 0, label, {
      fontFamily: opts.font === 'body' ? FONT_BODY : FONT_TITLE,
      fontSize: `${fpx(opts.size ?? 17)}px`,
      fontStyle: opts.font === 'body' ? '600' : '700',
      color: opts.primary ? '#f0d9a8' : COLOR.text,
      stroke: '#000',
      strokeThickness: 3,
    })
    .setOrigin(0.5);
  // Beschriftung nie größer als der Knopf (größere Schrift, lange Übersetzungen, zwei Zeilen)
  const pad = opts.padLeft ?? 0;
  const fit = () => {
    t.setScale(Math.min(1, (w - 10 - pad) / Math.max(1, t.width), h / Math.max(1, t.height)));
    // Kurze Beschriftungen bleiben mittig, nur lange weichen dem Bildzeichen aus
    t.setX(Math.max(0, pad + 5 - w / 2 + t.displayWidth / 2));
  };
  fit();
  c.add([g, t]);
  let enabled = true;
  let hover = false;
  let active = false;
  const draw = () => {
    g.clear();
    // Holz (rot lackiert bei Hauptknöpfen) mit Eisenrand und Nieten
    const [top, bot] = !enabled
      ? [0x1a1414, 0x100c0c]
      : opts.primary
        ? hover
          ? [0x9a2a1c, 0x5a120c]
          : [0x7a1c14, 0x420c08]
        : active
          ? [0x4e3a22, 0x2a1e12]
          : hover
            ? [0x3e3024, 0x221a14]
            : [0x2c221a, 0x17110e];
    g.fillStyle(0x000000, 0.45).fillRect(-w / 2 + 1, -h / 2 + 3, w, h);
    fillVertical(g, [top, bot], [0.97, 0.97], -w / 2, -h / 2, w, h);
    g.fillStyle(0xffffff, enabled ? 0.07 : 0.02).fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, Math.min(3, h / 6));
    g.lineStyle(3, 0x0a0808, 1).strokeRect(-w / 2, -h / 2, w, h);
    const edge = !enabled ? 0x3a3028 : hover || active ? 0xd8b46a : opts.primary ? 0xa07840 : 0x6a625a;
    g.lineStyle(1.5, edge, 1).strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
    if (h >= 28 && w >= 60) {
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          g.fillStyle(0x0a0808, 1).fillCircle(sx * (w / 2 - 5), sy * (h / 2 - 5), 1.9);
          g.fillStyle(enabled ? 0xb0a898 : 0x5a5450, 1).fillCircle(sx * (w / 2 - 5) - 0.4, sy * (h / 2 - 5) - 0.4, 1.1);
        }
    }
    t.setAlpha(enabled ? 1 : 0.75);
  };
  draw();
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerover', (p: Phaser.Input.Pointer) => {
    if (p.wasTouch) return;
    hover = true;
    draw();
    opts.onHover?.(true);
  });
  // Touch: kurzes Antippen löst sofort aus, langes Drücken zeigt nur die Erklärung.
  let press: Phaser.Time.TimerEvent | null = null;
  let explained = false;
  const cancelPress = () => {
    press?.remove();
    press = null;
  };
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
    explained = false;
    if (!p.wasTouch || !opts.onHover) return;
    cancelPress();
    press = scene.time.delayedCall(LONG_PRESS, () => {
      press = null;
      disarm();
      explained = true;
      armed = {
        zone,
        off: () => {
          hover = false;
          draw();
          opts.onHover?.(false);
        },
      };
      hover = true;
      draw();
      opts.onHover?.(true);
      // Das nächste Antippen irgendwo blendet die Erklärung wieder aus.
      scene.input.once('pointerdown', () => {
        if (armed?.zone === zone) disarm();
      });
    });
  });
  zone.on('pointerout', (p: Phaser.Input.Pointer) => {
    cancelPress();
    if (p.wasTouch) return;
    hover = false;
    draw();
    opts.onHover?.(false);
  });
  zone.on('pointerup', (p: Phaser.Input.Pointer) => {
    cancelPress();
    if (explained) {
      explained = false;
      return;
    } // Erklärung bleibt stehen bis zum nächsten Antippen
    if (p.wasTouch) disarm();
    if (enabled) {
      sfx.play('click');
      onClick();
    }
  });
  registerFocus(scene, {
    view: c,
    hit: zone,
    primary: opts.primary,
    close: label === '×',
    help: label === '?',
    enabled: () => enabled,
    activate: () => {
      sfx.play('click');
      onClick();
    },
    onFocus: (on) => {
      hover = on;
      draw();
      opts.onHover?.(on);
    },
  });
  return {
    container: c,
    setEnabled(v) {
      enabled = v;
      draw();
    },
    setLabel(s) {
      t.setText(s);
      fit();
    },
    setActive(v) {
      active = v;
      draw();
    },
  };
}

/** Vorhang für Übergänge: dunkles, rauchiges Tuch mit glühender Kante. */
function ensureCurtain(scene: Phaser.Scene) {
  const key = 'ui_curtain';
  if (scene.textures.exists(key)) return key;
  const cw = 700;
  const ch = 720;
  const tex = scene.textures.createCanvas(key, cw, ch)!;
  const ctx = tex.getContext();
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // zerfranste Kante rechts
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const edge: [number, number][] = [];
  for (let y = 0; y <= ch; y += 18) edge.push([cw - 60 + rnd() * 40 + Math.sin(y / 70) * 14, y]);
  for (const [x, y] of edge) ctx.lineTo(x, y);
  ctx.lineTo(0, ch);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, cw, 0);
  g.addColorStop(0, '#050303');
  g.addColorStop(0.85, '#0c0707');
  g.addColorStop(1, '#1a0c08');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,110,40,0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,170,80,0.25)';
  ctx.lineWidth = 9;
  ctx.stroke();
  tex.refresh();
  return key;
}

const CURTAIN_MS = 280;

/** Zwei Vorhanghälften schließen sich über dem Bild (für Szenenwechsel). */
function closeCurtain(scene: Phaser.Scene, done: () => void) {
  const key = ensureCurtain(scene);
  const W = scene.scale.width;
  const H = scene.scale.height;
  const D = DEPTH_UI + 1000;
  const l = scene.add
    .image(-W / 2 - 60, 0, key)
    .setOrigin(0, 0)
    .setDisplaySize(W / 2 + 60, H)
    .setDepth(D)
    .setScrollFactor(0);
  const r = scene.add
    .image(W + W / 2 + 60, 0, key)
    .setOrigin(0, 0)
    .setDisplaySize(W / 2 + 60, H)
    .setFlipX(true)
    .setDepth(D)
    .setScrollFactor(0);
  r.setOrigin(1, 0);
  scene.tweens.add({ targets: l, x: 0, duration: CURTAIN_MS, ease: 'Cubic.easeIn' });
  scene.tweens.add({ targets: r, x: W, duration: CURTAIN_MS, ease: 'Cubic.easeIn', onComplete: done });
}

/** Öffnet den Vorhang zu Beginn einer neuen Szene. */
function openCurtain(scene: Phaser.Scene) {
  const key = ensureCurtain(scene);
  const W = scene.scale.width;
  const H = scene.scale.height;
  const D = DEPTH_UI + 1000;
  const l = scene.add
    .image(0, 0, key)
    .setOrigin(0, 0)
    .setDisplaySize(W / 2 + 60, H)
    .setDepth(D)
    .setScrollFactor(0);
  const r = scene.add
    .image(W, 0, key)
    .setOrigin(1, 0)
    .setDisplaySize(W / 2 + 60, H)
    .setFlipX(true)
    .setDepth(D)
    .setScrollFactor(0);
  scene.tweens.add({
    targets: l,
    x: -W / 2 - 60,
    duration: CURTAIN_MS + 120,
    delay: 60,
    ease: 'Cubic.easeOut',
    onComplete: () => l.destroy(),
  });
  scene.tweens.add({
    targets: r,
    x: W + W / 2 + 60,
    duration: CURTAIN_MS + 120,
    delay: 60,
    ease: 'Cubic.easeOut',
    onComplete: () => r.destroy(),
  });
}

let fading = false;

export function fadeTo(scene: Phaser.Scene, key: string, data?: object) {
  if (fading) return;
  fading = true;
  // Kein Knopf wirkt mehr, während sich der Vorhang schließt (sonst zählte z. B. „Aufgeben“ mehrfach).
  scene.input.enabled = false;
  scene.events.once('shutdown', () => {
    fading = false;
  });
  sfx.play('whoosh', 0, 0.35);
  closeCurtain(scene, () => {
    fading = false;
    const target = scene.scene.get(key);
    target.events.once('create', () => openCurtain(target));
    scene.scene.start(key, data);
  });
}

/** Kleine Symbole: Gold, Ruhm, Trupps, Befehle. */
export type IconName = 'gold' | 'fame' | 'troops' | 'orders';
export function icon(scene: Phaser.Scene, name: IconName, x: number, y: number, size = 18) {
  const key = `ic_${name}`;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 48, 48)!;
    const c = tex.getContext();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const OUT = '#0a0808';
    if (name === 'gold') {
      // Münzstapel
      for (const [x, y] of [
        [20, 34],
        [20, 28],
        [28, 22],
      ] as const) {
        c.fillStyle = OUT;
        c.beginPath();
        c.ellipse(x, y, 15, 7.5, 0, 0, 7);
        c.fill();
        c.fillStyle = '#8a6420';
        c.beginPath();
        c.ellipse(x, y + 1, 13, 6, 0, 0, 7);
        c.fill();
        c.fillStyle = '#e8c060';
        c.beginPath();
        c.ellipse(x, y - 1, 13, 6, 0, 0, 7);
        c.fill();
        c.strokeStyle = '#a07a2a';
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(x, y - 1, 8.5, 3.6, 0, 0, 7);
        c.stroke();
        c.fillStyle = 'rgba(255,250,220,0.8)';
        c.beginPath();
        c.ellipse(x - 5, y - 3, 3, 1.2, -0.3, 0, 7);
        c.fill();
      }
    } else if (name === 'fame') {
      // Lorbeerkranz mit Stern
      for (const side of [-1, 1]) {
        c.strokeStyle = OUT;
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(24, 22, 16, side < 0 ? 1.9 : -0.4, side < 0 ? 3.9 + 0.5 : 1.25);
        c.stroke();
        c.strokeStyle = '#7a8a3a';
        c.lineWidth = 1.8;
        c.stroke();
        for (let k = 0; k < 6; k++) {
          const a = side < 0 ? 2.0 + k * 0.38 : 1.15 - k * 0.38;
          const x = 24 + Math.cos(a) * 16;
          const y = 22 + Math.sin(a) * 16;
          c.save();
          c.translate(x, y);
          c.rotate(a + (side < 0 ? 0.9 : -0.9));
          c.fillStyle = OUT;
          c.beginPath();
          c.ellipse(0, 0, 6, 3.2, 0, 0, 7);
          c.fill();
          c.fillStyle = k % 2 ? '#a8b850' : '#8a9a3a';
          c.beginPath();
          c.ellipse(0, 0, 4.8, 2.2, 0, 0, 7);
          c.fill();
          c.restore();
        }
      }
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 4.5 : 10;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        c.lineTo(24 + Math.cos(a) * r, 22 + Math.sin(a) * r);
      }
      c.closePath();
      c.fillStyle = '#f0d070';
      c.fill();
      c.strokeStyle = OUT;
      c.lineWidth = 2;
      c.stroke();
    } else if (name === 'troops') {
      // Helm mit Nasenschutz
      c.fillStyle = OUT;
      c.beginPath();
      c.moveTo(8, 36);
      c.quadraticCurveTo(6, 6, 24, 6);
      c.quadraticCurveTo(42, 6, 40, 36);
      c.closePath();
      c.fill();
      const g = c.createLinearGradient(10, 0, 38, 0);
      g.addColorStop(0, '#6a6e74');
      g.addColorStop(0.4, '#d0d4d8');
      g.addColorStop(1, '#4a4e54');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(11, 34);
      c.quadraticCurveTo(9, 9, 24, 9);
      c.quadraticCurveTo(39, 9, 37, 34);
      c.closePath();
      c.fill();
      c.fillStyle = OUT;
      c.fillRect(14, 20, 20, 5);
      c.fillRect(22, 20, 4, 16);
      c.fillStyle = '#a3231a';
      c.beginPath();
      c.moveTo(24, 9);
      c.quadraticCurveTo(30, 0, 40, 3);
      c.quadraticCurveTo(32, 4, 26, 11);
      c.fill();
    } else {
      // Befehl: Schriftrolle mit Siegel
      c.fillStyle = OUT;
      c.fillRect(8, 8, 30, 32);
      c.fillStyle = '#e0cc9a';
      c.fillRect(10, 10, 26, 28);
      c.strokeStyle = '#7a5a30';
      c.lineWidth = 1.6;
      for (const y of [16, 22, 28]) {
        c.beginPath();
        c.moveTo(14, y);
        c.lineTo(32, y);
        c.stroke();
      }
      c.fillStyle = OUT;
      c.beginPath();
      c.ellipse(23, 7, 17, 4.5, 0, 0, 7);
      c.fill();
      c.beginPath();
      c.ellipse(23, 40, 17, 4.5, 0, 0, 7);
      c.fill();
      c.fillStyle = '#b09060';
      c.beginPath();
      c.ellipse(23, 7, 15.5, 3.2, 0, 0, 7);
      c.fill();
      c.beginPath();
      c.ellipse(23, 40, 15.5, 3.2, 0, 0, 7);
      c.fill();
      c.fillStyle = OUT;
      c.beginPath();
      c.arc(35, 34, 7.5, 0, 7);
      c.fill();
      c.fillStyle = '#a3231a';
      c.beginPath();
      c.arc(35, 34, 6, 0, 7);
      c.fill();
    }
    tex.refresh();
  }
  return scene.add
    .image(x, y, key)
    .setDisplaySize(size, size)
    .setDepth(DEPTH_UI + 3);
}

/**
 * Handy-Modus: fasst Bedienobjekte (alle ab Tiefe DEPTH_UI, in Bildschirmkoordinaten) in einen Container,
 * der sie um den Faktor `s` vergrößert. Der Punkt (ox, oy) der Objekte landet bei (tx, ty).
 */
export interface Wrap {
  box: Phaser.GameObjects.Container;
  ox: number;
  oy: number;
}

type Placed = Phaser.GameObjects.GameObject & { x: number; y: number; depth: number };

export function wrapScaled(
  scene: Phaser.Scene,
  objs: Phaser.GameObjects.GameObject[],
  ox: number,
  oy: number,
  s: number,
  tx: number,
  ty: number,
): Wrap {
  const ui = (objs as Placed[])
    .filter((o) => o.depth >= DEPTH_UI && !o.parentContainer)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => a.o.depth - b.o.depth || a.i - b.i)
    .map((e) => e.o);
  const box = scene.add
    .container(tx, ty)
    .setScale(s)
    .setDepth(Math.max(DEPTH_UI, ...ui.map((o) => o.depth)));
  const w = { box, ox, oy };
  for (const o of ui) wrapAdd(w, o);
  return w;
}

/** Fügt ein später erzeugtes Objekt (Bildschirmkoordinaten) einem vergrößerten Container hinzu. */
export function wrapAdd(w: Wrap, o: Phaser.GameObjects.GameObject) {
  const p = o as Placed;
  p.x -= w.ox;
  p.y -= w.oy;
  w.box.add(o);
}

/** Merkt sich die vorhandenen Objekte einer Szene, um danach die neu erzeugten zu finden (für wrapScaled). */
export function markObjects(scene: Phaser.Scene) {
  const before = new Set(scene.children.list);
  return () => scene.children.list.filter((o) => !before.has(o));
}
