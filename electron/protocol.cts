// Gemeinsame Namen für Hauptprozess und Brücke.
export const IPC = {
  readFile: 'bf:readFile',
  writeFile: 'bf:writeFile',
  removeFile: 'bf:removeFile',
  listFiles: 'bf:listFiles',
  appendLog: 'bf:appendLog',
  readLog: 'bf:readLog',
  openLogFolder: 'bf:openLogFolder',
  setFullscreen: 'bf:setFullscreen',
  isFullscreen: 'bf:isFullscreen',
  quit: 'bf:quit',
  steamAvailable: 'bf:steamAvailable',
  steamUnlock: 'bf:steamUnlock',
} as const;

/** Antwort jedes Aufrufs: Fehler im Hauptprozess kommen als Text zurück und werden in der Brücke neu geworfen. */
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };
