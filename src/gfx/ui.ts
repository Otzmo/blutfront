import Phaser from 'phaser';
import { DEPTH_UI } from './field';
import { sfx } from '../audio/sfx';

export const FONT_TITLE = 'Cinzel, Georgia, serif';
export const FONT_BODY = '"EB Garamond", Georgia, serif';

export const COLOR = {
  gold: '#c9a45c',
  goldHex: 0xc9a45c,
  blood: '#b3241b',
  bloodHex: 0x8a1a12,
  text: '#d8cdb8',
  dim: '#8a8070',
  panel: 0x120e0e,
  panelEdge: 0x5a4630,
  good: '#7fbf5a',
  bad: '#d0483a',
};

export function text(
  scene: Phaser.Scene, x: number, y: number, str: string,
  size = 18, color = COLOR.text, opts: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {},
) {
  return scene.add.text(x, y, str, {
    fontFamily: FONT_BODY,
    fontSize: `${size}px`,
    color,
    ...opts,
  }).setDepth(DEPTH_UI + 2);
}

export function title(scene: Phaser.Scene, x: number, y: number, str: string, size = 28, color = COLOR.gold) {
  return scene.add.text(x, y, str, {
    fontFamily: FONT_TITLE,
    fontSize: `${size}px`,
    fontStyle: '700',
    color,
    stroke: '#050303',
    strokeThickness: Math.max(3, size / 8),
    shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 8, fill: true },
  }).setDepth(DEPTH_UI + 2);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.88) {
  const g = scene.add.graphics().setDepth(DEPTH_UI);
  g.fillStyle(COLOR.panel, alpha);
  g.fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(2, COLOR.panelEdge, 1);
  g.strokeRoundedRect(x, y, w, h, 6);
  g.lineStyle(1, 0x2a2018, 1);
  g.strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, 4);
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
  scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
  onClick: () => void, opts: {
    primary?: boolean; size?: number; onHover?: (on: boolean) => void; font?: 'title' | 'body';
  } = {},
): Button {
  const c = scene.add.container(x, y).setDepth(DEPTH_UI + 5);
  const g = scene.add.graphics();
  const t = scene.add.text(0, 0, label, {
    fontFamily: opts.font === 'body' ? FONT_BODY : FONT_TITLE,
    fontSize: `${opts.size ?? 17}px`,
    fontStyle: opts.font === 'body' ? '600' : '700',
    color: opts.primary ? '#f0d9a8' : COLOR.text,
    stroke: '#000',
    strokeThickness: 3,
  }).setOrigin(0.5);
  c.add([g, t]);
  let enabled = true;
  let hover = false;
  let active = false;
  const draw = () => {
    g.clear();
    const base = opts.primary ? 0x5a1410 : 0x1e1816;
    const fill = !enabled ? 0x141010 : hover ? (opts.primary ? 0x7a1c14 : 0x2e2420) : active ? 0x3a2a1a : base;
    g.fillStyle(fill, 0.95);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 5);
    g.lineStyle(2, !enabled ? 0x3a3028 : hover || active ? 0xd8b46a : COLOR.panelEdge, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 5);
    t.setAlpha(enabled ? 1 : 0.4);
  };
  draw();
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerover', (p: Phaser.Input.Pointer) => {
    if (p.wasTouch) return;
    hover = true; draw(); opts.onHover?.(true);
  });
  // Touch: kurzes Antippen löst sofort aus, langes Drücken zeigt nur die Erklärung.
  let press: Phaser.Time.TimerEvent | null = null;
  let explained = false;
  const cancelPress = () => { press?.remove(); press = null; };
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
    explained = false;
    if (!p.wasTouch || !opts.onHover) return;
    cancelPress();
    press = scene.time.delayedCall(LONG_PRESS, () => {
      press = null;
      disarm();
      explained = true;
      armed = { zone, off: () => { hover = false; draw(); opts.onHover?.(false); } };
      hover = true; draw(); opts.onHover?.(true);
      // Das nächste Antippen irgendwo blendet die Erklärung wieder aus.
      scene.input.once('pointerdown', () => { if (armed?.zone === zone) disarm(); });
    });
  });
  zone.on('pointerout', (p: Phaser.Input.Pointer) => {
    cancelPress();
    if (p.wasTouch) return;
    hover = false; draw(); opts.onHover?.(false);
  });
  zone.on('pointerup', (p: Phaser.Input.Pointer) => {
    cancelPress();
    if (explained) { explained = false; return; } // Erklärung bleibt stehen bis zum nächsten Antippen
    if (p.wasTouch) disarm();
    if (enabled) { sfx.play('click'); onClick(); }
  });
  return {
    container: c,
    setEnabled(v) { enabled = v; draw(); },
    setLabel(s) { t.setText(s); },
    setActive(v) { active = v; draw(); },
  };
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object) {
  for (const cam of scene.cameras.cameras) if (cam !== scene.cameras.main) cam.fadeOut(250, 0, 0, 0);
  scene.cameras.main.fadeOut(250, 0, 0, 0);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}

/** Runder Knopf mit Lautsprecher-Symbol zum Stummschalten (Taste M wirkt ebenso). */
export function soundButton(scene: Phaser.Scene, x: number, y: number, size = 30) {
  const c = scene.add.container(x, y).setDepth(DEPTH_UI + 5);
  const g = scene.add.graphics();
  c.add(g);
  const r = size / 2;
  let hover = false;
  const draw = () => {
    const muted = sfx.muted;
    g.clear();
    g.fillStyle(hover ? 0x2e2420 : 0x1e1816, 0.95).fillCircle(0, 0, r);
    g.lineStyle(2, hover ? 0xd8b46a : COLOR.panelEdge, 1).strokeCircle(0, 0, r);
    g.lineStyle(1, 0x2a2018, 1).strokeCircle(0, 0, r - 3);
    const col = muted ? 0x8a8070 : 0xd8b46a;
    const s = size / 30;
    // Lautsprecher: Kasten und Trichter
    g.fillStyle(col, 1);
    g.fillRect(-8 * s, -3 * s, 4 * s, 6 * s);
    g.fillTriangle(-4.5 * s, -3 * s, 1 * s, -8 * s, 1 * s, 8 * s);
    g.fillTriangle(-4.5 * s, -3 * s, -4.5 * s, 3 * s, 1 * s, 8 * s);
    if (muted) {
      g.lineStyle(2.2 * s, 0xb3241b, 1);
      g.lineBetween(4 * s, -4 * s, 10 * s, 4 * s);
      g.lineBetween(4 * s, 4 * s, 10 * s, -4 * s);
    } else {
      g.lineStyle(1.8 * s, col, 1);
      g.beginPath(); g.arc(1 * s, 0, 5 * s, -0.8, 0.8); g.strokePath();
      g.beginPath(); g.arc(1 * s, 0, 9 * s, -0.8, 0.8); g.strokePath();
    }
  };
  draw();
  const tip = scene.add.text(0, r + 6, '', {
    fontFamily: FONT_BODY, fontSize: '13px', color: COLOR.text, backgroundColor: '#0c0909', padding: { x: 6, y: 3 },
  }).setOrigin(x < 60 ? 0 : 0.5, 0).setVisible(false);
  if (x < 60) tip.setX(-r);
  c.add(tip);
  const zone = scene.add.zone(0, 0, size, size).setInteractive({ useHandCursor: true });
  c.add(zone);
  const refreshTip = () => tip.setText(sfx.muted ? 'Ton an (M)' : 'Ton aus (M)');
  zone.on('pointerover', () => { hover = true; refreshTip(); tip.setVisible(true); draw(); });
  zone.on('pointerout', () => { hover = false; tip.setVisible(false); draw(); });
  zone.on('pointerup', () => { sfx.toggleMute(); sfx.play('click'); });
  const off = sfx.onMuteChange(() => { draw(); refreshTip(); });
  scene.events.once('shutdown', off);
  return c;
}

/**
 * Handy-Modus: fasst Bedienobjekte (alle ab Tiefe DEPTH_UI, in Bildschirmkoordinaten) in einen Container,
 * der sie um den Faktor `s` vergrößert. Der Punkt (ox, oy) der Objekte landet bei (tx, ty).
 */
export interface Wrap { box: Phaser.GameObjects.Container; ox: number; oy: number }

type Placed = Phaser.GameObjects.GameObject & { x: number; y: number; depth: number };

export function wrapScaled(
  scene: Phaser.Scene, objs: Phaser.GameObjects.GameObject[], ox: number, oy: number, s: number, tx: number, ty: number,
): Wrap {
  const ui = (objs as Placed[])
    .filter((o) => o.depth >= DEPTH_UI && !o.parentContainer)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => a.o.depth - b.o.depth || a.i - b.i)
    .map((e) => e.o);
  const box = scene.add.container(tx, ty).setScale(s).setDepth(Math.max(DEPTH_UI, ...ui.map((o) => o.depth)));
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
