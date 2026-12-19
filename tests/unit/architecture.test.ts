import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') || f.endsWith('.cts'))
    .map((f) => ({ name: join(dir, f), src: readFileSync(join(dir, f), 'utf8') }));
const imports = (src: string) => [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);

describe('Schichten (docs/architecture.md §2)', () => {
  // Zod ist eine reine Rechenbibliothek; der Core prüft damit Spielstände (Entscheidung 004).
  it('Core nutzt nur sich selbst, Content und Zod', () => {
    for (const f of files('src/core'))
      for (const i of imports(f.src))
        expect(i === 'zod' || i.startsWith('./') || i.startsWith('../content/'), `${f.name}: ${i}`).toBe(true);
  });
  it('Core kennt weder Phaser noch Browser-APIs noch Math.random', () => {
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const f of files('src/core'))
      expect(code(f.src), f.name).not.toMatch(/\b(localStorage|window|document|navigator|Math\.random)\b|from 'phaser'/);
  });
  it('Content nutzt nur Zod und sich selbst', () => {
    for (const f of files('src/content'))
      for (const i of imports(f.src)) expect(i === 'zod' || i.startsWith('./'), `${f.name}: ${i}`).toBe(true);
  });
  it('Eingabe nutzt nur Browser-APIs und sich selbst', () => {
    for (const f of files('src/input')) for (const i of imports(f.src)) expect(i.startsWith('./'), `${f.name}: ${i}`).toBe(true);
  });
  it('Tasten werden nur im Eingabesystem abgefragt', () => {
    for (const dir of ['src/scenes', 'src/gfx', 'src/ui', 'src/platform'])
      for (const f of files(dir)) expect(f.src, f.name).not.toMatch(/keydown|keyup|input\.keyboard|getGamepads/);
  });
  it('Das Spiel kennt Electron nicht, Electron kennt das Spiel nicht (nur über die Brücke)', () => {
    for (const f of files('src'))
      for (const i of imports(f.src)) expect(i === 'electron' || i.includes('electron/'), `${f.name}: ${i}`).toBe(false);
    for (const f of files('electron'))
      for (const i of imports(f.src)) expect(i.includes('src/') || i.startsWith('../'), `${f.name}: ${i}`).toBe(false);
  });
  it('Die Brücke lädt in der Sandbox nur Electron selbst', () => {
    const src = readFileSync('electron/preload.cts', 'utf8');
    const values = [...src.matchAll(/^import (?!type)[^;]*from '([^']+)'/gm)].map((m) => m[1]);
    expect(values).toEqual(['electron']);
  });
});
