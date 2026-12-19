import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOG_MAX_BYTES, UserFiles } from '../../electron/files.cjs';

const dirs: string[] = [];
function fresh(): UserFiles {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-'));
  dirs.push(d);
  return new UserFiles(d);
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe('Dateien der Desktop-App', () => {
  it('schreibt, liest, listet und löscht Spielstände', () => {
    const f = fresh();
    expect(f.read('run.v2.json')).toBeNull();
    f.write('run.v2.json', '{"a":1}');
    f.write('run.v2.json', '{"a":2}');
    expect(f.read('run.v2.json')).toBe('{"a":2}');
    expect(f.list()).toEqual(['run.v2.json']);
    f.remove('run.v2.json');
    expect(f.list()).toEqual([]);
  });

  it('lässt keine temporäre Datei zurück und ein Abbruch beim Umbenennen lässt den alten Stand stehen', () => {
    const f = fresh();
    f.write('s.json', 'alt');
    expect(fs.readdirSync(f.saves)).toEqual(['s.json']);
    const spy = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => {
      throw new Error('Strom weg');
    });
    expect(() => f.write('s.json', 'neu')).toThrow('Strom weg');
    spy.mockRestore();
    expect(f.read('s.json')).toBe('alt');
    expect(f.list()).toEqual(['s.json']);
  });

  it('weist Pfade nach außen und fremde Namen ab', () => {
    const f = fresh();
    for (const bad of ['../x.json', 'a/b.json', '', '.hidden', 'x.json.tmp', 'C:\\x.json'])
      expect(() => f.write(bad, '1'), bad).toThrow('Ungültiger Dateiname');
    expect(() => f.read(42 as unknown as string)).toThrow('Ungültiger Dateiname');
  });

  it('dreht das Protokoll ab einer Größe und liest alt + neu', () => {
    const f = fresh();
    f.appendLog('x'.repeat(LOG_MAX_BYTES + 10));
    f.appendLog('zweite');
    expect(fs.readdirSync(f.logs).sort()).toEqual(['blutfront.1.log', 'blutfront.log']);
    expect(f.readLog().endsWith('zweite\n')).toBe(true);
  });
});
