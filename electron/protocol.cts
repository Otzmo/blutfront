// Gemeinsame Namen für Hauptprozess und Brücke.
export const IPC = {
  readFile: 'bf:readFile',
  writeFile: 'bf:writeFile',
  removeFile: 'bf:removeFile',
  listFiles: 'bf:listFiles',
  appendLog: 'bf:appendLog',
  readLog: 'bf:readLog',
  setFullscreen: 'bf:setFullscreen',
  isFullscreen: 'bf:isFullscreen',
  /** Meldung an das Spiel: Vollbild hat gewechselt (auch durch F11 oder Alt+Enter). */
  fullscreenChanged: 'bf:fullscreenChanged',
  quit: 'bf:quit',
  steamAvailable: 'bf:steamAvailable',
  steamUnlock: 'bf:steamUnlock',
} as const;

/** Antwort jedes Aufrufs: Fehler im Hauptprozess kommen als Text zurück und werden in der Brücke neu geworfen. */
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };
