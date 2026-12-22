import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => ({
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 2000, outDir: mode === 'artefakt' ? 'dist-artefakt' : 'dist' },
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __UNLOCK_ALL__: JSON.stringify(mode === 'artefakt') },
}));
