// Eingabe-Zentrale: Tastatur und Controller werden zu Aktionen, der linke Stick steuert einen Zeiger wie eine Maus.
import {
  ACTIONS,
  actionsForKey,
  DEFAULT_KEYS,
  keyOf,
  PAD_BUTTONS,
  PAD_START,
  padLayout,
  type Action,
  type KeyBindings,
  type PadLayout,
} from './actions';

export type Device = 'mouse' | 'keyboard' | 'gamepad';
type Listener = (a: Action) => void;

const DIRS: readonly Action[] = ['up', 'down', 'left', 'right'];
/** Erste Wiederholung einer gehaltenen Richtung nach … ms, danach alle … ms. */
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 110;
/** Stick: tote Zone und Zeigertempo (Bildschirmpunkte je Sekunde bei Vollausschlag). */
const DEAD = 0.22;
const CURSOR_SPEED = 900;

let bindings: KeyBindings = { ...DEFAULT_KEYS };
const listeners = new Set<Listener>();
const deviceListeners = new Set<(d: Device) => void>();
let device: Device = 'mouse';
let layout: PadLayout = 'xbox';
let capture: ((key: string) => void) | null = null;
let canvas: HTMLCanvasElement | null = null;

let exclusive: Listener | null = null;
/** Alle Aktionen gehen nur noch hierhin (Fehlerbildschirm): Das Spiel dahinter reagiert nicht mehr. */
export function takeInput(l: Listener) {
  exclusive = l;
  hideCursor();
}

function emit(a: Action) {
  if (exclusive) return exclusive(a);
  for (const l of [...listeners]) l(a);
}

function setDevice(d: Device) {
  if (d === device) return;
  device = d;
  if (d !== 'gamepad') hideCursor();
  for (const l of deviceListeners) l(d);
}

/** Tastenbelegung setzen (aus den Einstellungen). */
export function setBindings(b: KeyBindings) {
  bindings = b;
}
export function getBindings(): KeyBindings {
  return bindings;
}
/** Zuletzt benutztes Gerät, für Tastensymbole und den sichtbaren Fokus. */
export function lastDevice(): Device {
  return device;
}
export function currentPadLayout(): PadLayout {
  return layout;
}
/** Meldet jede Aktion. Gibt eine Abmeldefunktion zurück. */
export function onAction(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function onDeviceChange(l: (d: Device) => void): () => void {
  deviceListeners.add(l);
  return () => deviceListeners.delete(l);
}
/** Nächste gedrückte Taste abfangen (zum Umbelegen); Escape bricht ab (leerer Text). */
export function captureKey(cb: (key: string) => void): () => void {
  capture = cb;
  return () => {
    if (capture === cb) capture = null;
  };
}

// ---------- Tastatur ----------

function onKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
  setDevice('keyboard');
  if (capture) {
    e.preventDefault();
    const cb = capture;
    capture = null;
    if (/^(Control|Meta|Shift|Alt)/.test(e.code)) {
      capture = cb; // nur Zusatztaste: weiter warten
      return;
    }
    cb(e.code === 'Escape' ? '' : keyOf(e));
    return;
  }
  const acts = actionsForKey(bindings, keyOf(e));
  if (!acts.length) return;
  e.preventDefault();
  // gehaltene Taste: Richtungen wiederholen, sonst nur einmal
  for (const a of acts) if (!e.repeat || DIRS.includes(a)) emit(a);
}

// ---------- Controller ----------

const held = new Map<number, number>(); // Knopf -> Zeitpunkt des nächsten Auslösens
let cursor: HTMLDivElement | null = null;
let cx = 0;
let cy = 0;
let cursorOn = false;
let mouseDown = false;
let lastT = 0;

function ensureCursor(): HTMLDivElement {
  if (cursor) return cursor;
  cursor = document.createElement('div');
  cursor.setAttribute('aria-hidden', 'true');
  cursor.style.cssText =
    'position:fixed;left:0;top:0;width:22px;height:22px;pointer-events:none;z-index:50;display:none;' +
    "background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 22 22'%3E%3Cpath d='M2 2 L2 18 L7 13 L11 21 L14 19 L10 12 L17 12 Z' fill='%23e8d6a8' stroke='%23140e0c' stroke-width='1.6'/%3E%3C/svg%3E\") no-repeat;";
  document.body.appendChild(cursor);
  return cursor;
}

function hideCursor() {
  cursorOn = false;
  if (cursor) cursor.style.display = 'none';
  if (mouseDown) mouseEvent('mouseup');
}

function mouseEvent(type: 'mousemove' | 'mousedown' | 'mouseup') {
  if (!canvas) return;
  if (type === 'mousedown') mouseDown = true;
  if (type === 'mouseup') mouseDown = false;
  canvas.dispatchEvent(
    new MouseEvent(type, { clientX: cx, clientY: cy, button: 0, buttons: mouseDown ? 1 : 0, bubbles: true, cancelable: true }),
  );
}

/** Zeigt den Controller-Zeiger, falls er gerade benutzt wird (Stick bewegt). */
export function cursorActive(): boolean {
  return cursorOn;
}

function pollPads(now: number) {
  const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0;
  lastT = now;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = [...pads].find((p) => p && p.connected);
  if (pad) {
    layout = padLayout(pad.id);
    const pressed = (i: number) => !!pad.buttons[i]?.pressed;
    // Knöpfe -> Aktionen (mit Wiederholung für Richtungen)
    const buttons = new Set<number>([PAD_START, ...ACTIONS.flatMap((a) => PAD_BUTTONS[a])]);
    for (const b of buttons) {
      if (!pressed(b)) {
        if (held.has(b)) {
          held.delete(b);
          if (b === PAD_BUTTONS.confirm[0] && mouseDown) mouseEvent('mouseup');
        }
        continue;
      }
      const next = held.get(b);
      const first = next === undefined;
      if (!first && now < next) continue;
      setDevice('gamepad');
      const acts = b === PAD_START ? (['back'] as Action[]) : ACTIONS.filter((a) => PAD_BUTTONS[a].includes(b));
      const isDir = acts.some((a) => DIRS.includes(a));
      if (!first && !isDir) continue;
      held.set(b, now + (first ? REPEAT_DELAY : REPEAT_EVERY));
      if (isDir) hideCursor();
      if (b === PAD_BUTTONS.confirm[0] && cursorOn) {
        if (first) mouseEvent('mousedown');
        continue;
      }
      for (const a of acts) emit(a);
    }
    // linker Stick -> Zeiger
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const mag = Math.hypot(ax, ay);
    if (mag > DEAD && canvas && !exclusive) {
      setDevice('gamepad');
      const r = canvas.getBoundingClientRect();
      if (!cursorOn) {
        cursorOn = true;
        if (cx === 0 && cy === 0) {
          cx = r.left + r.width / 2;
          cy = r.top + r.height / 2;
        }
        ensureCursor().style.display = 'block';
      }
      const k = ((mag - DEAD) / (1 - DEAD)) ** 1.6 / mag;
      cx = Math.max(r.left, Math.min(r.right - 1, cx + ax * k * CURSOR_SPEED * dt));
      cy = Math.max(r.top, Math.min(r.bottom - 1, cy + ay * k * CURSOR_SPEED * dt));
      ensureCursor().style.transform = `translate(${cx - 3}px, ${cy - 2}px)`;
      mouseEvent('mousemove');
    }
  }
  requestAnimationFrame(pollPads);
}

/** Startet die Eingabe für das Spielfeld (einmal beim Start). */
export function startInput(gameCanvas: HTMLCanvasElement) {
  canvas = gameCanvas;
  window.addEventListener('keydown', onKeyDown);
  // echte Maus- und Touch-Eingaben (synthetische Zeiger-Ereignisse zählen nicht)
  window.addEventListener('pointermove', (e) => e.isTrusted && e.pointerType === 'mouse' && setDevice('mouse'));
  window.addEventListener('pointerdown', (e) => e.isTrusted && setDevice('mouse'));
  requestAnimationFrame(pollPads);
}
