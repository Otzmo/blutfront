import Phaser from 'phaser';
import { whileActive } from './sceneEvents';
import { H, W } from './iso';

/**
 * Zoom fürs Spielfeld: Die Hauptkamera zoomt und verschiebt das Feld, eine zweite Kamera zeigt die
 * Bedienelemente unverändert. Objekte ab Tiefe `uiDepth` zeigt nur die zweite Kamera.
 * Bedienung: Mausrad, zwei Finger (zoomen und verschieben), optional Ziehen mit einem Finger
 * bzw. der linken Maustaste (`dragPan`), sonst mit der rechten Maustaste. Nur mit `enabled` (Schlacht und Feldlager).
 */
export interface ZoomCam {
  uiCam: Phaser.Cameras.Scene2D.Camera;
  /** aktuelle Vergrößerung */
  readonly zoom: number;
  /** Vergrößerung setzen; der Bildschirmpunkt (sx, sy) bleibt dabei an seiner Stelle */
  apply(z: number, sx?: number, sy?: number): void;
  /** Bildschirm -> Welt (für Klicks aufs Feld) */
  world(p: { x: number; y: number }): { x: number; y: number };
  /** true, solange gerade gezoomt oder verschoben wird (Antippen dann nicht als Klick werten) */
  busy(): boolean;
  /** Ansicht um Bildschirmpunkte verschieben (Tasten, Steuerkreuz). */
  panBy(dx: number, dy: number): void;
  /** Mitte der Ansicht ein Stück (`k` 0–1) in Richtung des Weltpunkts ziehen (Kamera folgt). */
  drift(x: number, y: number, k: number): void;
  /** Ansicht so verschieben, dass der Weltpunkt mit etwas Rand sichtbar ist (Feldzeiger). */
  reveal(x: number, y: number): void;
  /** Zeitpunkt (ms, `scene.time.now`) der letzten Zoom- oder Verschiebe-Bedienung durch den Spieler. */
  readonly lastUser: number;
}

export const ZOOM_MAX = 2.4;

export function setupZoom(
  scene: Phaser.Scene,
  opts: {
    uiDepth: number;
    dragPan: boolean;
    /** Zoom erlaubt; sonst bleibt immer die ganze Karte sichtbar. */
    enabled?: boolean;
    startZoom?: number;
    /** wird gerufen, wenn ein Zwei-Finger-Zoom beginnt (z. B. um ein angefangenes Ziehen abzubrechen) */
    onGesture?: () => void;
  },
): ZoomCam {
  const ZOOM_ENABLED = opts.enabled === true;
  const cam = scene.cameras.main;
  let lastUser = -Infinity;
  const touched = () => (lastUser = scene.time.now);
  const uiCam = scene.cameras.add(0, 0, W, H);
  uiCam.fadeIn(300, 0, 0, 0);
  scene.input.addPointer(1); // zweiter Finger
  let zoom = ZOOM_ENABLED ? Phaser.Math.Clamp(opts.startZoom ?? 1, 1, ZOOM_MAX) : 1;

  const clamp = () => {
    const c = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Phaser.Math.Clamp(v, lo, hi));
    const m = { x: cam.scrollX + W / 2, y: cam.scrollY + H / 2 };
    // Sichtbereich bleibt über dem Feld (mit Figuren und Felswand)
    const cx = c(m.x, 40 + W / 2 / zoom, W - 40 - W / 2 / zoom);
    const cy = c(m.y, H / 2 / zoom, H - H / 2 / zoom);
    cam.centerOn(zoom <= 1.001 ? W / 2 : cx, zoom <= 1.001 ? H / 2 : cy);
  };
  const apply = (z: number, sx = W / 2, sy = H / 2) => {
    if (!ZOOM_ENABLED) return;
    touched();
    const before = cam.getWorldPoint(sx, sy);
    zoom = Phaser.Math.Clamp(z, 1, ZOOM_MAX);
    cam.setZoom(zoom);
    const after = cam.getWorldPoint(sx, sy);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
    clamp();
  };
  cam.setZoom(zoom);
  cam.centerOn(W / 2, H / 2);
  clamp();

  if (ZOOM_ENABLED)
    scene.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      touched();
      apply(zoom * (dy > 0 ? 0.9 : 1.1), p.x, p.y);
    });

  // Ziehen mit einem Finger/der Maus
  let drag: { x: number; y: number; sx: number; sy: number; id: number } | null = null;
  let panning = false;
  // Zwei Finger
  let pinch: { d: number; z: number; wx: number; wy: number } | null = null;
  let gestureUntilUp = false;
  const fingers = () => [scene.input.pointer1, scene.input.pointer2].filter((q) => q && q.isDown);

  scene.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    const f = fingers();
    if (f.length >= 2) {
      const [a, b] = f;
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      const w = cam.getWorldPoint(mx, my);
      pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z: zoom, wx: w.x, wy: w.y };
      gestureUntilUp = true;
      drag = null;
      opts.onGesture?.();
      return;
    }
    if (over.length > 0) return;
    const right = p.rightButtonDown() || p.middleButtonDown();
    if (ZOOM_ENABLED && (opts.dragPan || right)) {
      drag = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY, id: p.id };
      panning = false;
    }
  });
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (pinch && ZOOM_ENABLED) {
      const f = fingers();
      if (f.length < 2) return;
      const [a, b] = f;
      const d = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
      touched();
      zoom = Phaser.Math.Clamp((pinch.z * d) / pinch.d, 1, ZOOM_MAX);
      cam.setZoom(zoom);
      // Der Weltpunkt unter der Fingermitte bleibt unter der Fingermitte.
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      cam.scrollX = pinch.wx - W / 2 - (mx - W / 2) / zoom;
      cam.scrollY = pinch.wy - H / 2 - (my - H / 2) / zoom;
      clamp();
      return;
    }
    if (!drag || !p.isDown || p.id !== drag.id) return;
    if (!panning && Math.hypot(p.x - drag.x, p.y - drag.y) < 8) return;
    panning = true;
    touched();
    cam.scrollX = drag.sx - (p.x - drag.x) / zoom;
    cam.scrollY = drag.sy - (p.y - drag.y) / zoom;
    clamp();
  });
  scene.input.on('pointerup', () => {
    // erst nach dem Loslassen aller Finger wieder normale Klicks
    scene.time.delayedCall(0, () => {
      if (fingers().length < 2) pinch = null;
      if (fingers().length === 0) {
        gestureUntilUp = false;
        drag = null;
        panning = false;
      }
    });
  });
  scene.input.mouse?.disableContextMenu();

  // Welche Kamera zeigt was
  whileActive(scene, Phaser.Scenes.Events.POST_UPDATE, () => {
    const main = cam.id;
    const ui = uiCam.id;
    for (const o of scene.children.list) o.cameraFilter = (o as unknown as { depth: number }).depth >= opts.uiDepth ? main : ui;
  });

  return {
    uiCam,
    get zoom() {
      return zoom;
    },
    apply,
    world: (p) => {
      const w = cam.getWorldPoint(p.x, p.y);
      return { x: w.x, y: w.y };
    },
    busy: () => panning || gestureUntilUp || pinch !== null,
    panBy: (dx, dy) => {
      if (!ZOOM_ENABLED) return;
      touched();
      cam.scrollX += dx / zoom;
      cam.scrollY += dy / zoom;
      clamp();
    },
    drift: (x, y, k) => {
      if (zoom <= 1.001) return;
      const m = { x: cam.scrollX + W / 2, y: cam.scrollY + H / 2 };
      cam.centerOn(m.x + (x - m.x) * k, m.y + (y - m.y) * k);
      clamp();
    },
    reveal: (x, y) => {
      if (zoom <= 1.001) return;
      const v = cam.worldView;
      const m = 60 / zoom;
      let dx = 0;
      let dy = 0;
      if (x < v.x + m) dx = x - (v.x + m);
      else if (x > v.right - m) dx = x - (v.right - m);
      if (y < v.y + m) dy = y - (v.y + m);
      else if (y > v.bottom - m - 90 / zoom) dy = y - (v.bottom - m - 90 / zoom); // Leiste unten
      if (!dx && !dy) return;
      cam.scrollX += dx;
      cam.scrollY += dy;
      clamp();
    },
    get lastUser() {
      return lastUser;
    },
  };
}
