// Electron-Hauptprozess: Fenster, Dateien im Benutzerordner, Protokoll, Steam (zurzeit Platzhalter).
import { app, BrowserWindow, ipcMain, net, protocol } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { UserFiles } from './files.cjs';
import { IPC, type Reply } from './protocol.cjs';

// Das Spiel wird über app://game/ geladen statt file://: Web Worker, Schriften und localStorage verhalten sich
// dann wie im Browser.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

/** Entwicklung: Adresse des Vite-Servers (gesetzt von scripts/electronDev.mjs). */
const DEV_URL = process.env.BLUTFRONT_DEV_URL;
const DIST = path.join(__dirname, '..', 'dist');
const START_URL = DEV_URL ?? 'app://game/index.html';

/** Nur mitgelieferte Dateien dürfen laden; fremde Skripte und Verbindungen ins Netz sind gesperrt. */
const CONTENT_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "manifest-src 'self'",
].join('; ');

// Tests: eigener Benutzerordner, damit echte Spielstände unberührt bleiben.
if (process.env.BLUTFRONT_USER_DATA) app.setPath('userData', process.env.BLUTFRONT_USER_DATA);

let win: BrowserWindow | null = null;
let files: UserFiles;

function stamp(level: string, msg: string): string {
  return `${new Date().toISOString()} [${level}] [desktop] ${msg}`;
}
function logMain(level: 'info' | 'error', msg: string) {
  if (level === 'error') console.error(msg);
  try {
    files.appendLog(stamp(level, msg));
  } catch (e) {
    // Das Protokoll selbst ist nicht schreibbar: bleibt nur die Konsole.
    console.error('Protokoll nicht schreibbar', e);
  }
}

/** Synchroner Aufruf aus der Brücke; Fehler gehen ins Protokoll und zurück an das Spiel. */
function handle<A extends unknown[], T>(channel: string, fn: (...args: A) => T) {
  ipcMain.on(channel, (e, ...args) => {
    let reply: Reply<T>;
    try {
      reply = { ok: true, value: fn(...(args as A)) };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      if (channel !== IPC.appendLog) logMain('error', `${channel}: ${error}`);
      reply = { ok: false, error };
    }
    e.returnValue = reply;
  });
}

// Steam: Platzhalter. Ohne steamworks.js meldet die App „nicht verfügbar“; Erfolge landen nur im Protokoll.
const steam = {
  available: false,
  unlock(id: string) {
    logMain('info', `Steam nicht verfügbar, Erfolg nicht gemeldet: ${id}`);
  },
};

function registerIpc() {
  handle(IPC.readFile, (name: string) => files.read(name));
  handle(IPC.writeFile, (name: string, text: string) => files.write(name, text));
  handle(IPC.removeFile, (name: string) => files.remove(name));
  handle(IPC.listFiles, () => files.list());
  handle(IPC.appendLog, (text: string) => files.appendLog(text));
  handle(IPC.readLog, () => files.readLog());
  handle(IPC.setFullscreen, (on: boolean) => win?.setFullScreen(on === true));
  handle(IPC.isFullscreen, () => win?.isFullScreen() ?? false);
  handle(IPC.quit, () => app.quit());
  handle(IPC.steamAvailable, () => steam.available);
  handle(IPC.steamUnlock, (id: string) => steam.unlock(String(id)));
}

function serveGame() {
  protocol.handle('app', async (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(DIST, rel === '/' ? 'index.html' : rel));
    if (!file.startsWith(DIST + path.sep)) return new Response('', { status: 403 });
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    headers.set('Content-Security-Policy', CONTENT_POLICY);
    return new Response(res.body, { status: res.status, headers });
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#050404',
    autoHideMenuBar: true,
    title: 'Blutfront',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setMenu(null);
  // Vollbild wie bei Desktop-Spielen üblich: F11 oder Alt+Enter.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      e.preventDefault();
      win?.setFullScreen(!win.isFullScreen());
    }
  });
  const tellFullscreen = () => win?.webContents.send(IPC.fullscreenChanged);
  win.on('enter-full-screen', tellFullscreen);
  win.on('leave-full-screen', tellFullscreen);
  // Das Fenster zeigt nur das Spiel: keine neuen Fenster, kein Wechsel auf fremde Seiten.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => {
    const origin = (u: string) => {
      const { protocol: scheme, host } = new URL(u);
      return `${scheme}//${host}`;
    };
    if (origin(e.url) === origin(START_URL)) return;
    e.preventDefault();
    logMain('error', `Fremde Seite blockiert: ${e.url}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => logMain('error', `Spiel abgestürzt: ${d.reason}`));
  win.on('closed', () => {
    win = null;
  });
  win.loadURL(START_URL).catch((e: unknown) => logMain('error', `Spiel nicht geladen (${START_URL}): ${String(e)}`));
}

// Nur eine Instanz: ein zweiter Start holt das vorhandene Fenster nach vorn.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(
    () => {
      files = new UserFiles(app.getPath('userData'));
      logMain('info', `Desktop-App ${app.getVersion()} · Electron ${process.versions.electron} · ${process.platform}`);
      registerIpc();
      serveGame();
      createWindow();
    },
    (e: unknown) => console.error('Start fehlgeschlagen', e),
  );
  app.on('window-all-closed', () => app.quit());
}
