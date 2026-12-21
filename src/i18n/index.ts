// Texte und Sprachen. Alle sichtbaren Texte stehen in den Sprachdateien (de.json ist die Vorlage, die anderen haben
// dieselben Schlüssel); Zugriff nur über t('schlüssel').
import de from './de.json';
import en from './en.json';
import fr from './fr.json';
import es from './es.json';
import ru from './ru.json';
import zh from './zh.json';

export type Lang = 'de' | 'en' | 'fr' | 'es' | 'ru' | 'zh';
export const LANGS: Lang[] = ['de', 'en', 'fr', 'es', 'ru', 'zh'];
type Tree = { [k: string]: string | string[] | Tree };
const TABLES: Record<Lang, Tree> = { de, en, fr, es, ru, zh };
/** Zahlenformat je Sprache. */
const LOCALE: Record<Lang, string> = { de: 'de-DE', en: 'en-US', fr: 'fr-FR', es: 'es-ES', ru: 'ru-RU', zh: 'zh-CN' };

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
  const code = locale.toLowerCase().slice(0, 2);
  return (LANGS as string[]).includes(code) ? (code as Lang) : 'en';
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

/** Zahl im Format der Sprache (z. B. 1.234,5 bzw. 1,234.5), höchstens eine Nachkommastelle. */
export function num(n: number): string {
  return n.toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 });
}
