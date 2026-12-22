// Sichere Brücke zwischen Spiel und System (Kontext-Isolation, Sandbox). Stellt genau `DesktopBridge` aus
// src/platform/desktop.ts als `window.blutfrontDesktop` bereit; das Spiel hat keinen Zugriff auf Node oder Electron.
import { contextBridge, ipcRenderer } from 'electron';
// Nur Typen: eine Brücke in der Sandbox darf keine eigenen Dateien nachladen.
import type { IPC, Reply } from './protocol.cjs';

type Channel = (typeof IPC)[keyof typeof IPC];

// Die Brücke ist synchron (das Spiel liest Spielstände beim Start ohne Warten); die Dateien sind klein.
function call<T>(channel: Channel, ...args: unknown[]): T {
  const r = ipcRenderer.sendSync(channel, ...args) as Reply<T>;
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

contextBridge.exposeInMainWorld('blutfrontDesktop', {
  readFile: (name: string) => call<string | null>('bf:readFile', name),
  writeFile: (name: string, text: string) => call<void>('bf:writeFile', name, text),
  removeFile: (name: string) => call<void>('bf:removeFile', name),
  listFiles: () => call<string[]>('bf:listFiles'),
  appendLog: (text: string) => call<void>('bf:appendLog', text),
  readLog: () => call<string>('bf:readLog'),
  setFullscreen: (on: boolean) => call<void>('bf:setFullscreen', on),
  isFullscreen: () => call<boolean>('bf:isFullscreen'),
  onFullscreenChange: (fn: () => void) => {
    const channel: Channel = 'bf:fullscreenChanged';
    const listener = () => fn();
    ipcRenderer.on(channel, listener);
    return () => void ipcRenderer.removeListener(channel, listener);
  },
  quit: () => call<void>('bf:quit'),
  steam: {
    available: call<boolean>('bf:steamAvailable'),
    unlock: (id: string) => call<void>('bf:steamUnlock', id),
  },
});
