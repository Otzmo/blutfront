// Sichtbarer Fokus für Tastatur und Controller: Knöpfe und andere Ziele melden sich an,
// Richtungen wählen das nächste Ziel, „Bestätigen“ löst es aus. Mit der Maus bleibt der Fokus unsichtbar.
import Phaser from 'phaser';
import { pickFirst, pickNext, type Dir, type Rect } from '../input/nav';
import { cursorActive, lastDevice, onAction, onDeviceChange } from '../input/hub';
import type { Action } from '../input/actions';
import { actionGlyph } from './glyphs';
import { whileActive } from './sceneEvents';

export interface Focusable {
  /** Objekt, dessen Umriss den Fokus zeigt (z. B. der Container eines Knopfes). */
  view: Phaser.GameObjects.GameObject & { getBounds(): Phaser.Geom.Rectangle };
  /** Das anklickbare Objekt; liegt etwas anderes Anklickbares darüber, ist das Ziel verdeckt. */
  hit: Phaser.GameObjects.GameObject;
  activate(): void;
  enabled(): boolean;
  /** Hauptknopf: bekommt den Fokus zuerst. */
  primary?: boolean;
  /** Schließen-Knopf eines Fensters: „Zurück“ löst ihn aus. */
  close?: boolean;
  /** Hilfe-Knopf: die Hilfe-Taste löst ihn aus. */
  help?: boolean;
  /** Wird beim Fokussieren gemeldet (z. B. Erklärung zeigen). */
  onFocus?(on: boolean): void;
}

/** Eigene Antworten einer Szene auf Aktionen; true = erledigt. */
export type SceneActions = Partial<Record<Action, () => boolean | void>>;

interface SceneFocus {
  items: Set<Focusable>;
  current: Focusable | null;
  ring: Phaser.GameObjects.Graphics | null;
  glyph: Phaser.GameObjects.Text | null;
  handlers: SceneActions[];
  /** Fokus ruht (die Szene steuert gerade selbst, z. B. einen Feldzeiger). */
  paused: boolean;
  /** Richtung ohne weiteres Ziel: die Szene darf übernehmen. */
  edges: ((dir: Dir) => boolean)[];
}
const states = new WeakMap<Phaser.Scene, SceneFocus>();
const RING_DEPTH = 1_000_000;

function state(scene: Phaser.Scene): SceneFocus {
  let s = states.get(scene);
  if (!s) {
    const fresh: SceneFocus = { items: new Set(), current: null, ring: null, glyph: null, handlers: [], paused: false, edges: [] };
    states.set(scene, fresh);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => states.delete(scene));
    whileActive(scene, Phaser.Scenes.Events.POST_UPDATE, () => refresh(scene, fresh));
    s = fresh;
  }
  return s;
}

/** Meldet ein Fokusziel an; es meldet sich beim Zerstören selbst ab. */
export function registerFocus(scene: Phaser.Scene, f: Focusable) {
  const s = state(scene);
  s.items.add(f);
  f.hit.once(Phaser.GameObjects.Events.DESTROY, () => {
    s.items.delete(f);
    if (s.current === f) s.current = null;
  });
}

/** Szene beantwortet Aktionen selbst (z. B. Rückgängig). Wird beim Beenden der Szene entfernt. */
export function sceneActions(scene: Phaser.Scene, h: SceneActions) {
  state(scene).handlers.push(h);
}

/** Richtung, in der kein Fokusziel mehr liegt (oder noch keins gewählt ist): Szene darf übernehmen; true = erledigt. */
export function sceneEdge(scene: Phaser.Scene, h: (dir: Dir) => boolean) {
  state(scene).edges.push(h);
}

/** Fokus anhalten (Rahmen weg, keine Auswahl) bzw. fortsetzen. */
export function pauseFocus(scene: Phaser.Scene, on: boolean) {
  const s = state(scene);
  s.paused = on;
  if (on) setCurrent(scene, s, null);
  drawRing(scene, s);
}

function visible(o: Phaser.GameObjects.GameObject): boolean {
  let cur: Phaser.GameObjects.GameObject | null = o;
  while (cur) {
    const v = cur as unknown as { visible?: boolean; alpha?: number; active: boolean };
    if (!v.active || v.visible === false || v.alpha === 0) return false;
    cur = cur.parentContainer;
  }
  return true;
}

/** Reihenfolge im Bild: Tiefe und Listenplatz vom obersten Container abwärts. */
function stackKey(o: Phaser.GameObjects.GameObject): number[] {
  const chain: Phaser.GameObjects.GameObject[] = [];
  for (let cur: Phaser.GameObjects.GameObject | null = o; cur; cur = cur.parentContainer) chain.unshift(cur);
  const top = chain[0] as unknown as { depth?: number };
  const key = [top.depth ?? 0, o.scene.children.getIndex(chain[0])];
  for (let i = 1; i < chain.length; i++) key.push((chain[i - 1] as Phaser.GameObjects.Container).getIndex(chain[i]));
  return key;
}
const above = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) > (b[i] ?? -1);
  return false;
};

let probe: Phaser.Input.Pointer | null = null;
/** Ist das Ziel an seiner Mitte das oberste anklickbare Objekt (also nicht von einem Fenster verdeckt)? */
function reachable(scene: Phaser.Scene, f: Focusable): boolean {
  if (!f.hit.input?.enabled) return false;
  const b = f.view.getBounds();
  if (b.width <= 0 || b.height <= 0) return false;
  const W = scene.scale.width;
  const H = scene.scale.height;
  if (b.right < 0 || b.bottom < 0 || b.left > W || b.top > H) return false;
  probe ??= new Phaser.Input.Pointer(scene.input.manager, 99);
  probe.x = Phaser.Math.Clamp(b.centerX, 0, W - 1);
  probe.y = Phaser.Math.Clamp(b.centerY, 0, H - 1);
  const over = scene.input.hitTestPointer(probe);
  if (!over.includes(f.hit)) return false;
  const mine = stackKey(f.hit);
  return !over.some((o) => o !== f.hit && above(stackKey(o), mine));
}

function candidates(scene: Phaser.Scene, s: SceneFocus): Focusable[] {
  return [...s.items].filter((f) => f.enabled() && visible(f.view) && reachable(scene, f));
}

const rectOf = (f: Focusable): Rect => {
  const b = f.view.getBounds();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
};

function setCurrent(scene: Phaser.Scene, s: SceneFocus, f: Focusable | null) {
  if (s.current === f) return;
  s.current?.onFocus?.(false);
  s.current = f;
  f?.onFocus?.(true);
  drawRing(scene, s);
}

function first(list: Focusable[]): Focusable | null {
  const prim = list.filter((f) => f.primary);
  const pool = prim.length ? prim : list;
  const i = pickFirst(pool.map(rectOf));
  return i >= 0 ? pool[i] : null;
}

function drawRing(scene: Phaser.Scene, s: SceneFocus) {
  const show = s.current && !s.paused && lastDevice() !== 'mouse' && !cursorActive();
  if (!show) {
    s.ring?.setVisible(false);
    s.glyph?.setVisible(false);
    return;
  }
  if (!s.ring || !s.ring.scene) s.ring = scene.add.graphics().setDepth(RING_DEPTH).setScrollFactor(0);
  if (!s.glyph || !s.glyph.scene)
    s.glyph = scene.add
      .text(0, 0, '', { fontFamily: 'Georgia, serif', fontSize: '15px', fontStyle: 'bold', color: '#140e0c', backgroundColor: '#f2d58a' })
      .setPadding(5, 1, 5, 1)
      .setOrigin(0.5)
      .setDepth(RING_DEPTH + 1)
      .setScrollFactor(0);
  const r = rectOf(s.current!);
  const g = s.ring.clear().setVisible(true);
  g.lineStyle(5, 0x000000, 0.55).strokeRoundedRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10, 6);
  g.lineStyle(2.5, 0xf2d58a, 1).strokeRoundedRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8, 6);
  // Tastensymbol zum Bestätigen an der Ecke, passend zum Gerät
  const W = scene.scale.width;
  s.glyph
    .setText(actionGlyph('confirm', lastDevice() === 'gamepad'))
    .setPosition(Math.min(W - 24, r.x + r.w + 4), Math.max(10, r.y - 4))
    .setVisible(true);
}

/** Jeden Frame: verschwundenes oder verdecktes Ziel abgeben und (ohne Maus) das erste sichtbare wählen. */
function refresh(scene: Phaser.Scene, s: SceneFocus) {
  if (lastDevice() === 'mouse') {
    s.ring?.setVisible(false);
    s.glyph?.setVisible(false);
    return;
  }
  if (s.paused) return;
  const cur = s.current;
  // Zeiger aktiv (Stick): der Fokus tritt zurück, sonst blieben zwei Dinge hervorgehoben
  if (cur && (cursorActive() || !(cur.enabled() && visible(cur.view) && reachable(scene, cur)))) setCurrent(scene, s, null);
  if (!s.current && !cursorActive()) setCurrent(scene, s, first(candidates(scene, s)));
  drawRing(scene, s);
}

function topScene(game: Phaser.Game): Phaser.Scene | null {
  const list = game.scene.getScenes(true);
  return list.length ? list[list.length - 1] : null;
}

function handle(game: Phaser.Game, a: Action) {
  const scene = topScene(game);
  // Beim Szenenwechsel (Vorhang) ist die Eingabe aus
  if (!scene?.input.enabled) return;
  const s = state(scene);
  for (const h of [...s.handlers].reverse()) if (h[a]?.() === true) return;
  if (a === 'up' || a === 'down' || a === 'left' || a === 'right') {
    const list = candidates(scene, s);
    if (!s.current || !list.includes(s.current)) {
      setCurrent(scene, s, first(list));
      return;
    }
    const others = list.filter((f) => f !== s.current);
    const i = pickNext(rectOf(s.current), others.map(rectOf), a as Dir);
    if (i >= 0) setCurrent(scene, s, others[i]);
    else for (const h of s.edges) if (h(a as Dir)) return;
    return;
  }
  if (a === 'confirm') {
    const list = candidates(scene, s);
    if (s.current && list.includes(s.current)) s.current.activate();
    else setCurrent(scene, s, first(list));
    return;
  }
  if (a === 'back' || a === 'help') {
    const list = candidates(scene, s).filter((f) => (a === 'back' ? f.close : f.help));
    list.sort((x, y) => (above(stackKey(x.hit), stackKey(y.hit)) ? -1 : 1));
    if (list[0]) list[0].activate();
    else if (a === 'help') helpOpener?.(scene);
  }
}

let helpOpener: ((scene: Phaser.Scene) => void) | null = null;
/** Öffnet die Hilfe über Taste F1/H bzw. Controller, wenn kein Hilfe-Knopf da ist (vermeidet Ringimport mit help.ts). */
export function setHelpOpener(fn: (scene: Phaser.Scene) => void) {
  helpOpener = fn;
}

/** Einmal beim Start: Aktionen an die oberste Szene leiten. */
export function installFocus(game: Phaser.Game) {
  onAction((a) => handle(game, a));
  onDeviceChange(() => {
    const scene = topScene(game);
    if (scene) drawRing(scene, state(scene));
  });
}
