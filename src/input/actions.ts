// Spielaktionen und ihre Belegung mit Tasten und Controller-Knöpfen. Reine Daten und Funktionen, ohne Browser.

export const ACTIONS = ['up', 'down', 'left', 'right', 'confirm', 'back', 'tabPrev', 'tabNext', 'help', 'mute', 'undo'] as const;
export type Action = (typeof ACTIONS)[number];

/** Tastenbelegung: je Aktion eine oder zwei Tasten (KeyboardEvent.code, mit Strg als „Ctrl+…“). */
export type KeyBindings = Record<Action, string[]>;

export const DEFAULT_KEYS: KeyBindings = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space'],
  back: ['Escape', 'Backspace'],
  tabPrev: ['KeyQ'],
  tabNext: ['KeyE'],
  help: ['F1', 'KeyH'],
  mute: ['KeyM'],
  undo: ['Ctrl+KeyZ'],
};

/** Standard-Controller (Gamepad API „standard mapping“): Knopfnummer je Aktion. */
export const PAD_BUTTONS: Record<Action, number[]> = {
  confirm: [0],
  back: [1],
  undo: [2],
  help: [3],
  tabPrev: [4],
  tabNext: [5],
  mute: [8],
  up: [12],
  down: [13],
  left: [14],
  right: [15],
};
/** Start-Knopf: wirkt wie „Zurück“ (Menü öffnen/schließen). */
export const PAD_START = 9;

export type PadLayout = 'xbox' | 'playstation';

/** Knopfsymbole je Controller-Art. */
const PAD_GLYPHS: Record<PadLayout, Record<number, string>> = {
  xbox: { 0: 'Ⓐ', 1: 'Ⓑ', 2: 'Ⓧ', 3: 'Ⓨ', 4: 'LB', 5: 'RB', 8: '⧉', 9: '☰', 12: '▲', 13: '▼', 14: '◀', 15: '▶' },
  playstation: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 8: 'Share', 9: 'Options', 12: '▲', 13: '▼', 14: '◀', 15: '▶' },
};

/** Erkennt PlayStation-Controller am Namen, den der Browser meldet. */
export function padLayout(id: string): PadLayout {
  return /playstation|dualshock|dualsense|054c/i.test(id) ? 'playstation' : 'xbox';
}

export function padGlyph(action: Action, layout: PadLayout): string {
  return PAD_GLYPHS[layout][PAD_BUTTONS[action][0]] ?? '?';
}

/** Taste aus einem Tastaturereignis als Belegungs-Text, z. B. „Ctrl+KeyZ“. */
export function keyOf(e: { code: string; ctrlKey: boolean; metaKey: boolean }): string {
  const mod = e.ctrlKey || e.metaKey;
  // Enter am Ziffernblock gilt wie die große Enter-Taste
  const code = e.code === 'NumpadEnter' ? 'Enter' : e.code;
  return mod && !/^(Control|Meta)/.test(code) ? `Ctrl+${code}` : code;
}

/** Alle Aktionen, die eine Taste auslöst. */
export function actionsForKey(b: KeyBindings, key: string): Action[] {
  return ACTIONS.filter((a) => b[a].includes(key));
}

/** Gespeicherte Belegung über die Standardbelegung legen; Unbekanntes wird ignoriert. */
export function mergeBindings(saved: Partial<Record<string, string[]>> | undefined): KeyBindings {
  const out = { ...DEFAULT_KEYS };
  if (!saved) return out;
  for (const a of ACTIONS) {
    const v = saved[a];
    if (Array.isArray(v) && v.every((k) => typeof k === 'string' && k.length > 0)) out[a] = v.slice(0, 2);
  }
  return out;
}

/**
 * Legt eine Taste als erste Taste einer Aktion fest. Die Taste wird bei allen anderen Aktionen entfernt,
 * damit nie eine Taste zwei Dinge tut. Eine Aktion ohne Taste bekommt ihre Standardtaste zurück, sofern frei.
 */
export function rebind(b: KeyBindings, action: Action, key: string): KeyBindings {
  const out = { ...b };
  for (const a of ACTIONS) if (a !== action) out[a] = out[a].filter((k) => k !== key);
  const rest = b[action].filter((k) => k !== key);
  out[action] = [key, ...rest].slice(0, 2);
  const used = new Set(ACTIONS.flatMap((a) => out[a]));
  for (const a of ACTIONS) {
    if (out[a].length) continue;
    const free = DEFAULT_KEYS[a].filter((k) => !used.has(k));
    out[a] = free.slice(0, 1);
  }
  return out;
}

/** Nur die Abweichungen von der Standardbelegung (zum Speichern). */
export function diffBindings(b: KeyBindings): Partial<KeyBindings> {
  const out: Partial<KeyBindings> = {};
  for (const a of ACTIONS) if (b[a].join() !== DEFAULT_KEYS[a].join()) out[a] = b[a];
  return out;
}
