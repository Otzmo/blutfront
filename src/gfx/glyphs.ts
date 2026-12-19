// Tasten- und Knopfsymbole für Anzeigen; folgen dem zuletzt benutzten Gerät.
import { padGlyph, type Action } from '../input/actions';
import { currentPadLayout, getBindings } from '../input/hub';
import { t } from '../i18n';

/** Anzeigename einer Taste, z. B. „KeyZ“ → „Z“, „Ctrl+KeyZ“ → „Strg+Z“. */
export function keyLabel(key: string): string {
  if (!key) return '–';
  if (key.startsWith('Ctrl+')) return `${t('keys.ctrl')}+${keyLabel(key.slice(5))}`;
  const named: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Space: t('keys.space'),
    Enter: t('keys.enter'),
    Escape: t('keys.escape'),
    Backspace: t('keys.backspace'),
    Tab: 'Tab',
  };
  if (named[key]) return named[key];
  const m = key.match(/^(?:Key|Digit|Numpad)(.+)$/);
  return m ? m[1] : key;
}

/** Text für eine Aktion: erste Taste bzw. Controller-Knopf, je nach Gerät. */
export function actionGlyph(a: Action, pad: boolean): string {
  return pad ? padGlyph(a, currentPadLayout()) : keyLabel(getBindings()[a][0] ?? '');
}
