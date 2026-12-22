// Brücke zur Desktop-App (Electron, electron/preload.ts). Im Browser gibt es sie nicht (`desktop` ist dann null).
export interface DesktopBridge {
  /** Datei im Benutzerordner lesen (null = gibt es nicht). */
  readFile(name: string): string | null;
  /** Atomar schreiben: erst temporäre Datei, dann umbenennen. */
  writeFile(name: string, text: string): void;
  removeFile(name: string): void;
  listFiles(): string[];
  appendLog(text: string): void;
  readLog(): string;
  setFullscreen(on: boolean): void;
  isFullscreen(): boolean;
  /** Meldet jeden Wechsel des Vollbilds; gibt die Abmeldung zurück. */
  onFullscreenChange(fn: () => void): () => void;
  quit(): void;
  steam: { available: boolean; unlock(id: string): void };
}

export const desktop: DesktopBridge | null = (globalThis as { blutfrontDesktop?: DesktopBridge }).blutfrontDesktop ?? null;
