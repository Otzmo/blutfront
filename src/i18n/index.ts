// Texte und Sprachen. Alle sichtbaren Texte stehen in de.json und en.json; Zugriff nur über t('schlüssel').
import de from './de.json';
import en from './en.json';

export type Lang = 'de' | 'en';
export const LANGS: Lang[] = ['de', 'en'];
type Tree = { [k: string]: string | string[] | Tree };
const TABLES: Record<Lang, Tree> = { de, en };

let lang: Lang = 'de';
let onMissing: (key: string) => void = (key) => {
  throw new Error(`Text fehlt: ${key}`);
};

export function setLanguage(l: Lang) {
  lang = l;
}
export function getLanguage(): Lang {
  return lang;
}
/** Was bei einem fehlenden Schlüssel geschieht (im Spiel: ins Protokoll; in Tests: Fehler). */
export function setMissingHandler(f: (key: string) => void) {
  onMissing = f;
}
/** Sprache des Systems, falls unterstützt, sonst Englisch. */
export function systemLanguage(locale: string): Lang {
  return locale.toLowerCase().startsWith('de') ? 'de' : 'en';
}

function lookup(key: string, table: Tree = TABLES[lang]): string | string[] | Tree | undefined {
  let node: string | string[] | Tree | undefined = table;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string' || Array.isArray(node)) return undefined;
    node = node[part];
  }
  return node;
}

export function has(key: string): boolean {
  return typeof lookup(key) === 'string';
}

/** Text zum Schlüssel; `{name}` wird durch params.name ersetzt. */
export function t(key: string, params?: Record<string, string | number>): string {
  const v = lookup(key);
  if (typeof v !== 'string') {
    onMissing(key);
    return `[${key}]`;
  }
  return params ? v.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m)) : v;
}

/** Liste von Texten (z. B. Namen). */
export function tList(key: string): string[] {
  const v = lookup(key);
  if (!Array.isArray(v)) {
    onMissing(key);
    return [];
  }
  return v;
}

/** Zahl im Format der Sprache (1.234,5 bzw. 1,234.5), höchstens eine Nachkommastelle. */
export function num(n: number): string {
  return n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 1 });
}
