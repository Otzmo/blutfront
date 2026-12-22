// Scharfes Bild auf großen Bildschirmen: Das Spiel rechnet weiter mit der festen Fläche 1280×720 (Klicks, Abstände, Knöpfe),
// gemalt wird aber mit so vielen echten Bildpunkten, wie der Bildschirm zeigt. Entscheidung `docs/decisions/006-bildschirm.md`.
//
// Phaser kennt das nicht. Darum wird es an einer einzigen Stelle eingeschoben: zwischen Phaser und der Grafikkarte.
// Phaser glaubt, die Zeichenfläche sei 1280×720 groß; Ausschnitte (viewport, scissor) werden mit dem Faktor malgenommen.
import Phaser from 'phaser';
import { H, W } from './iso';
import { MOBILE } from './mobile';
import { pickScale } from './hiresMath';
import { getQuality, onQuality, setQuality } from './quality';
import { capScale, stepDown } from './qualityMath';
import { logInfo } from '../platform/logging';

/** Aktueller Faktor (1 = 1280×720, 1,5 = 1920×1080, 2 = 2560×1440). */
let scale = 1;

export const renderScale = () => scale;

/** Bilder doppelt so fein malen? Nur wenn der Bildschirm mehr als 1280 Bildpunkte breit ist. */
const FINE = Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) > W * 1.1;
/** Auf dem Handy nur kleine Bilder fein (Speicher). */
const FINE_MAX_AREA = MOBILE ? 300 * 300 : Infinity;
/** Bilder, die ihre Auflösung selbst regeln (Figuren) oder nur weiche Verläufe sind. */
const COARSE = /^(u_|light_|vignette|surround|bg$|fx_heat|intro_calm)/;

type Gl = WebGLRenderingContext;
/** Zusatzfaktor je Zeichenfläche im Speicher (null = Bildschirm). */
const targets = new WeakMap<WebGLFramebuffer, number>();

function wrapGl(gl: Gl) {
  const viewport = gl.viewport.bind(gl);
  const scissor = gl.scissor.bind(gl);
  const bind = gl.bindFramebuffer.bind(gl);
  let bound: WebGLFramebuffer | null = null;
  let vp = [0, 0, W, H];
  let sc = [0, 0, W, H];
  const k = () => (bound ? (targets.get(bound) ?? 1) : scale);
  const px = (n: number) => Math.round(n * k());
  // Ränder einzeln runden, damit aneinanderliegende Ausschnitte keine Lücke lassen
  const apply = (fn: typeof viewport, [x, y, w, h]: number[]) => fn(px(x), px(y), px(x + w) - px(x), px(y + h) - px(y));
  const reapply = () => {
    apply(viewport, vp);
    apply(scissor, sc);
  };
  gl.viewport = (x, y, w, h) => {
    vp = [x, y, w, h];
    apply(viewport, vp);
  };
  gl.scissor = (x, y, w, h) => {
    sc = [x, y, w, h];
    apply(scissor, sc);
  };
  gl.bindFramebuffer = (target, fb) => {
    bind(target, fb);
    bound = fb;
    reapply();
  };
  Object.defineProperty(gl, 'drawingBufferWidth', { get: () => W });
  Object.defineProperty(gl, 'drawingBufferHeight', { get: () => H });
  return reapply;
}

let reapply: (() => void) | null = null;

/** Vor dem Start des Spiels aufrufen. */
export function installHires(): void {
  type Renderer = Phaser.Renderer.WebGL.WebGLRenderer;
  const rp = Phaser.Renderer.WebGL.WebGLRenderer.prototype as unknown as { init: (this: Renderer, config: unknown) => unknown };
  const init = rp.init;
  rp.init = function (config) {
    const out = init.call(this, config);
    reapply = wrapGl(this.gl);
    return out;
  };

  // Zwischenbilder in Bildschirmgröße (Hitzeflimmern) ebenso fein anlegen
  type Target = Phaser.Renderer.WebGL.RenderTarget;
  type Wrapped = { width: number; height: number; webGLFramebuffer: WebGLFramebuffer };
  const tp = Phaser.Renderer.WebGL.RenderTarget.prototype as unknown as Record<
    'init' | 'resize',
    (this: Target, w: number, h: number) => unknown
  >;
  for (const name of ['init', 'resize'] as const) {
    const orig = tp[name];
    tp[name] = function (w, h) {
      const old = this.framebuffer;
      if (scale === 1 || w !== W || h !== H) return orig.call(this, w, h);
      // schon in dieser Größe vorhanden (Phaser fragt jedes Bild nach)
      if (old && this.width === w && targets.get((old as unknown as Wrapped).webGLFramebuffer) === scale) return this;
      const out = orig.call(this, Math.round(w * scale), Math.round(h * scale));
      if (this.framebuffer !== old) {
        targets.set((this.framebuffer as unknown as Wrapped).webGLFramebuffer, scale);
        const tex = this.texture as unknown as Wrapped;
        Object.assign(this, { width: w, height: h });
        Object.assign(tex, { width: w, height: h });
      }
      return out;
    };
  }

  // Gemalte Bilder doppelt so fein: Die Zeichenbefehle bleiben gleich, die Fläche darunter ist größer.
  const tm = Phaser.Textures.TextureManager.prototype;
  const create = tm.createCanvas;
  tm.createCanvas = function (key, w = 256, h = 256) {
    const fine = FINE && w * h <= FINE_MAX_AREA && !COARSE.test(key) && this.game.renderer.type === Phaser.WEBGL;
    if (!fine) return create.call(this, key, w, h);
    const tex = create.call(this, key, w * 2, h * 2);
    if (!tex) return tex;
    Object.assign(tex, { width: w, height: h });
    Object.assign(tex.source[0], { width: w, height: h });
    tex.get().setSize(w, h);
    tex.context.scale(2, 2);
    return tex;
  };

  // Schrift in Bildschirmauflösung
  const factory = Phaser.GameObjects.GameObjectFactory;
  factory.remove('text');
  factory.register('text', function (this: Phaser.GameObjects.GameObjectFactory, x: number, y: number, s: string, style?: object) {
    return this.displayList.add(new Phaser.GameObjects.Text(this.scene, x, y, s, { resolution: scale, ...style }));
  });
}

function eachText(list: Phaser.GameObjects.GameObject[], fn: (t: Phaser.GameObjects.Text) => void) {
  for (const o of list) {
    if (o instanceof Phaser.GameObjects.Text) fn(o);
    else if (o instanceof Phaser.GameObjects.Container) eachText(o.list, fn);
  }
}

function setScale(game: Phaser.Game, next: number) {
  if (next === scale && game.canvas.width === Math.round(W * next)) return;
  scale = next;
  game.canvas.width = Math.round(W * scale);
  game.canvas.height = Math.round(H * scale);
  reapply?.();
  for (const s of game.scene.getScenes(false)) eachText(s.children?.list ?? [], (t) => t.setResolution(scale));
}

/** Faktor an die Anzeigegröße anpassen (Fenstergröße, Vollbild, anderer Bildschirm). */
export function fitHires(game: Phaser.Game): void {
  if (!reapply) return;
  const css = game.canvas.getBoundingClientRect().width;
  setScale(game, pickScale(css * (window.devicePixelRatio || 1), W, capScale(getQuality(), MOBILE)));
}

/** Beobachtet das Tempo: Läuft das Spiel länger zu langsam, sinkt die Grafikstufe. Nicht gespeichert, beim nächsten Start gilt wieder die Einstellung. */
export function watchHires(game: Phaser.Game): void {
  let slow = 0;
  let last = performance.now();
  onQuality(() => {
    slow = 0;
    fitHires(game);
  });
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const now = performance.now();
    if (now - last < 1000) return;
    // lange Pause (anderes Fenster, Laden) zählt nicht
    const paused = now - last > 1500;
    last = now;
    if (getQuality() === 'niedrig' || paused || document.hidden) {
      slow = 0;
      return;
    }
    slow = game.loop.actualFps < 38 ? slow + 1 : 0;
    if (slow < 5) return;
    const next = stepDown(getQuality());
    logInfo(`Bild zu langsam (${Math.round(game.loop.actualFps)} Bilder/s), Grafik auf ${next} gesenkt`);
    setQuality(next, true);
  });
}
