import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => ({ name: join(dir, f), src: readFileSync(join(dir, f), 'utf8') }));
const imports = (src: string) => [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);

describe('Schichten (docs/architecture.md §2)', () => {
  it('Core nutzt nur sich selbst und Content', () => {
    for (const f of files('src/core'))
      for (const i of imports(f.src)) expect(i.startsWith('./') || i.startsWith('../content/'), `${f.name}: ${i}`).toBe(true);
  });
  it('Content nutzt nur Zod und sich selbst', () => {
    for (const f of files('src/content'))
      for (const i of imports(f.src)) expect(i === 'zod' || i.startsWith('./'), `${f.name}: ${i}`).toBe(true);
  });
});
