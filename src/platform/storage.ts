// Ablage für Spielstände und Einstellungen. Browser: localStorage. Desktop: Dateien im Benutzerordner (Steam Auto-Cloud).
// Jedes Schreiben behält den vorherigen Stand als Sicherung (`<name>.bak`).
import { desktop } from './desktop';
import { logError, logWarn } from './logging';

export interface Backend {
  get(name: string): string | null;
  set(name: string, text: string): void;
  remove(name: string): void;
  names(): string[];
}

const PREFIX = 'blutfront.';
const browserBackend: Backend = {
  get: (n) => localStorage.getItem(PREFIX + n),
  set: (n, t) => localStorage.setItem(PREFIX + n, t),
  remove: (n) => localStorage.removeItem(PREFIX + n),
  names: () =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .map((k) => k.slice(PREFIX.length)),
};
const desktopBackend = (d: NonNullable<typeof desktop>): Backend => ({
  get: (n) => d.readFile(`${n}.json`),
  set: (n, t) => d.writeFile(`${n}.json`, t),
  remove: (n) => d.removeFile(`${n}.json`),
  names: () =>
    d
      .listFiles()
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5)),
});

let backend: Backend = desktop ? desktopBackend(desktop) : browserBackend;
/** Für Tests: eigene Ablage einsetzen. */
export function useBackend(b: Backend) {
  backend = b;
}

/** Meldungen an den Spieler (Hauptmenü zeigt sie). */
const notices: string[] = [];
export function takeNotices(): string[] {
  return notices.splice(0);
}
/** Nach einem schweren Fehler wird nichts mehr gespeichert, damit kein halber Stand den guten überschreibt. */
let blocked = false;
export function blockWrites() {
  blocked = true;
}

export type Notice = 'backup' | 'lost' | 'writeFailed';
let noticeText: (n: Notice) => string = (n) => n;
/** Texte der Meldungen (aus i18n, gesetzt beim Start). */
export function setNoticeText(f: (n: Notice) => string) {
  noticeText = f;
}

/**
 * Liest ein Dokument und prüft es mit `parse` (wirft bei ungültigen Daten). Ist es beschädigt, wird die Sicherung
 * geladen und der Spieler informiert. Der beschädigte Stand bleibt als `<name>.defekt` erhalten.
 */
export function readDoc<T>(name: string, parse: (raw: unknown) => T): T | null {
  const tryParse = (text: string | null): T | null => (text === null ? null : parse(JSON.parse(text)));
  let main: string | null;
  try {
    main = backend.get(name);
  } catch (e) {
    logError(`Lesen von ${name} fehlgeschlagen`, e);
    notices.push(noticeText('lost'));
    return null;
  }
  try {
    return tryParse(main);
  } catch (e) {
    logError(`Spielstand ${name} beschädigt`, e);
  }
  // Hauptstand unlesbar: Sicherung versuchen.
  try {
    backend.set(`${name}.defekt`, main ?? '');
    const bak = tryParse(backend.get(`${name}.bak`));
    if (bak !== null) {
      backend.set(name, JSON.stringify(bak));
      notices.push(noticeText('backup'));
      logWarn(`Sicherung für ${name} geladen`);
      return bak;
    }
  } catch (e) {
    logError(`Sicherung von ${name} unlesbar`, e);
  }
  notices.push(noticeText('lost'));
  return null;
}

export function writeDoc(name: string, data: unknown) {
  if (blocked) {
    logWarn(`Speichern von ${name} nach schwerem Fehler unterdrückt`);
    return;
  }
  try {
    const prev = backend.get(name);
    if (prev !== null) backend.set(`${name}.bak`, prev);
    backend.set(name, JSON.stringify(data));
  } catch (e) {
    logError(`Speichern von ${name} fehlgeschlagen`, e);
    notices.push(noticeText('writeFailed'));
  }
}

export function removeDoc(name: string) {
  try {
    const prev = backend.get(name);
    if (prev !== null) backend.set(`${name}.bak`, prev);
    backend.remove(name);
  } catch (e) {
    logError(`Löschen von ${name} fehlgeschlagen`, e);
  }
}

export function hasDoc(name: string): boolean {
  return backend.names().includes(name);
}

/** Rohen Text lesen (nur für die Übernahme alter Einstellungen ohne JSON). */
export function readRaw(name: string): string | null {
  try {
    return backend.get(name);
  } catch (e) {
    logError(`Lesen von ${name} fehlgeschlagen`, e);
    return null;
  }
}
export function removeRaw(name: string) {
  try {
    backend.remove(name);
  } catch (e) {
    logError(`Löschen von ${name} fehlgeschlagen`, e);
  }
}
