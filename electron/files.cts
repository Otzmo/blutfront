// Dateien der Desktop-App im Benutzerordner: Spielstände (atomar geschrieben) und rotierendes Protokoll.
// Läuft im Electron-Hauptprozess (Node), nie im Spiel selbst.
import fs from 'node:fs';
import path from 'node:path';

/** Erlaubte Dateinamen: keine Ordner, keine Pfade nach außen. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
/** Ab dieser Größe wird das Protokoll in `blutfront.1.log` verschoben (eine ältere Datei bleibt). */
export const LOG_MAX_BYTES = 1_000_000;
/** So viele Zeichen gibt `readLog` höchstens zurück (für das Kopieren an den Support). */
const LOG_READ_CHARS = 200_000;

export class UserFiles {
  readonly saves: string;
  readonly logs: string;
  private readonly log: string;
  private readonly oldLog: string;

  constructor(root: string) {
    this.saves = path.join(root, 'saves');
    this.logs = path.join(root, 'logs');
    this.log = path.join(this.logs, 'blutfront.log');
    this.oldLog = path.join(this.logs, 'blutfront.1.log');
    fs.mkdirSync(this.saves, { recursive: true });
    fs.mkdirSync(this.logs, { recursive: true });
  }

  private file(name: string): string {
    if (typeof name !== 'string' || !NAME.test(name) || name.endsWith('.tmp')) throw new Error(`Ungültiger Dateiname: ${name}`);
    return path.join(this.saves, name);
  }

  read(name: string): string | null {
    const f = this.file(name);
    if (!fs.existsSync(f)) return null;
    return fs.readFileSync(f, 'utf8');
  }

  /** Erst in eine temporäre Datei schreiben, auf die Platte zwingen, dann umbenennen: nie ein halber Stand. */
  write(name: string, text: string): void {
    if (typeof text !== 'string') throw new Error('Inhalt ist kein Text');
    const f = this.file(name);
    const tmp = `${f}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, text, null, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, f);
  }

  remove(name: string): void {
    fs.rmSync(this.file(name), { force: true });
  }

  list(): string[] {
    return fs.readdirSync(this.saves).filter((n) => NAME.test(n) && !n.endsWith('.tmp'));
  }

  appendLog(text: string): void {
    if (typeof text !== 'string') throw new Error('Protokolleintrag ist kein Text');
    if (fs.existsSync(this.log) && fs.statSync(this.log).size > LOG_MAX_BYTES) fs.renameSync(this.log, this.oldLog);
    fs.appendFileSync(this.log, text + '\n', 'utf8');
  }

  readLog(): string {
    const part = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
    return (part(this.oldLog) + part(this.log)).slice(-LOG_READ_CHARS);
  }
}
