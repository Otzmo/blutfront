// Fehlerprotokoll: rotierend, ohne persönliche Daten. Im Browser im localStorage, in der Desktop-App als Datei
// im Benutzerordner (über die Electron-Brücke, siehe src/platform/desktop.ts).
import { desktop } from './desktop';

const LOG_KEY = 'blutfront.log';
/** Höchstens so viele Zeichen behalten (älteste Einträge fallen heraus). */
const MAX_CHARS = 60_000;
type Level = 'info' | 'warn' | 'error';

function line(level: Level, msg: string): string {
  return `${new Date().toISOString()} [${level}] ${msg}`;
}

function append(text: string) {
  if (desktop) {
    desktop.appendLog(text);
    return;
  }
  try {
    const all = ((localStorage.getItem(LOG_KEY) ?? '') + text + '\n').slice(-MAX_CHARS);
    localStorage.setItem(LOG_KEY, all);
  } catch (e) {
    // Das Protokoll selbst ist nicht schreibbar: bleibt nur die Konsole.
    console.error('Fehlerprotokoll nicht schreibbar', e);
  }
}

export function logInfo(msg: string) {
  append(line('info', msg));
}
export function logWarn(msg: string) {
  console.warn(msg);
  append(line('warn', msg));
}
export function logError(context: string, err: unknown) {
  const detail = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  console.error(context, err);
  append(line('error', `${context}: ${detail}`));
}

/** Kopf des Protokolls bei jedem Start: Version und System, keine persönlichen Daten. */
export function logStart() {
  const ua = navigator.userAgent.match(/(Windows[^;)]*|Mac OS X[^;)]*|Linux[^;)]*|Android[^;)]*|iPhone OS[^;)]*)/)?.[0] ?? 'unbekannt';
  logInfo(`Start Blutfront ${__APP_VERSION__} · System: ${ua} · ${desktop ? 'Desktop' : 'Browser'}`);
}

/** Ganzes Protokoll (zum Kopieren für den Support). */
export function readLog(): string {
  if (desktop) return desktop.readLog();
  return localStorage.getItem(LOG_KEY) ?? '';
}

/** Menüpunkt „Fehlerprotokoll“: Desktop öffnet den Logordner, im Browser wird das Protokoll kopiert. */
export async function openOrCopyLog(): Promise<'opened' | 'copied'> {
  if (desktop) {
    desktop.openLogFolder();
    return 'opened';
  }
  await navigator.clipboard.writeText(readLog());
  return 'copied';
}
