import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  actionsForKey,
  DEFAULT_KEYS,
  diffBindings,
  keyOf,
  mergeBindings,
  padGlyph,
  padLayout,
  rebind,
} from '../../src/input/actions';
import { pickFirst, pickNext, type Rect } from '../../src/input/nav';

describe('Tastenbelegung', () => {
  it('Standard: jede Taste löst höchstens eine Aktion aus', () => {
    const all = ACTIONS.flatMap((a) => DEFAULT_KEYS[a]);
    expect(new Set(all).size).toBe(all.length);
  });
  it('Strg wird mitgeschrieben, Strg allein nicht', () => {
    expect(keyOf({ code: 'KeyZ', ctrlKey: true, metaKey: false })).toBe('Ctrl+KeyZ');
    expect(keyOf({ code: 'KeyZ', ctrlKey: false, metaKey: true })).toBe('Ctrl+KeyZ');
    expect(keyOf({ code: 'ControlLeft', ctrlKey: true, metaKey: false })).toBe('ControlLeft');
    expect(actionsForKey(DEFAULT_KEYS, 'Ctrl+KeyZ')).toEqual(['undo']);
    expect(actionsForKey(DEFAULT_KEYS, 'KeyZ')).toEqual([]);
  });
  it('Umbelegen nimmt die Taste anderen Aktionen weg', () => {
    const b = rebind(DEFAULT_KEYS, 'help', 'KeyM');
    expect(b.help[0]).toBe('KeyM');
    expect(b.mute).not.toContain('KeyM');
    // „Ton“ hatte nur diese Taste und ist nun leer: keine freie Standardtaste übrig
    expect(actionsForKey(b, 'KeyM')).toEqual(['help']);
    const all = ACTIONS.flatMap((a) => b[a]);
    expect(new Set(all).size).toBe(all.length);
  });
  it('höchstens zwei Tasten je Aktion, neue zuerst', () => {
    const b = rebind(DEFAULT_KEYS, 'up', 'KeyI');
    expect(b.up).toEqual(['KeyI', 'ArrowUp']);
  });
  it('gespeicherte Belegung: nur Abweichungen, Unsinn wird ignoriert', () => {
    const b = rebind(DEFAULT_KEYS, 'undo', 'KeyU');
    const saved = diffBindings(b);
    expect(Object.keys(saved)).toEqual(['undo']);
    expect(mergeBindings(saved)).toEqual(b);
    expect(mergeBindings({ undo: [''], quatsch: ['KeyX'] } as Record<string, string[]>)).toEqual(DEFAULT_KEYS);
    expect(mergeBindings(undefined)).toEqual(DEFAULT_KEYS);
  });
  it('Controller-Symbole nach Hersteller', () => {
    expect(padLayout('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padLayout('Xbox Wireless Controller')).toBe('xbox');
    expect(padGlyph('confirm', 'xbox')).toBe('Ⓐ');
    expect(padGlyph('confirm', 'playstation')).toBe('✕');
  });
});

describe('Fokus-Navigation', () => {
  const r = (x: number, y: number, w = 100, h = 40): Rect => ({ x, y, w, h });
  // Raster aus Knöpfen:  A B
  //                      C D
  //                        E (weit rechts unten)
  const A = r(0, 0);
  const B = r(200, 0);
  const C = r(0, 100);
  const D = r(200, 100);
  const E = r(600, 300);
  const all = [A, B, C, D, E];
  const next = (from: Rect, dir: 'up' | 'down' | 'left' | 'right') => {
    const others = all.filter((x) => x !== from);
    const i = pickNext(from, others, dir);
    return i < 0 ? null : others[i];
  };
  it('gleiche Zeile bzw. Spalte geht vor', () => {
    expect(next(A, 'right')).toBe(B);
    expect(next(A, 'down')).toBe(C);
    expect(next(D, 'up')).toBe(B);
    expect(next(D, 'left')).toBe(C);
  });
  it('sonst das nächste in der Richtung, am Rand nichts', () => {
    expect(next(D, 'down')).toBe(E);
    expect(next(A, 'up')).toBe(null);
    expect(next(A, 'left')).toBe(null);
  });
  it('Start oben links', () => {
    expect(pickFirst([D, C, B, A])).toBe(3);
    expect(pickFirst([])).toBe(-1);
  });
});
