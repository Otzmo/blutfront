import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Nimmt den Video-Ersatzteil „rvfc-polyfill“ aus Phaser heraus. Er steht unter der GPL 3.0 und dürfte so nicht in einem
 * verkauften Spiel stecken; das Spiel zeigt keine Videos und braucht ihn nicht. Findet sich die Stelle nach einem
 * Phaser-Update nicht mehr, bricht der Build ab, damit es auffällt. Entscheidung `docs/decisions/010-lizenzen.md`.
 */
function removeGplPart(): Plugin {
  const PART = /\/\/ {2}From https:\/\/github\.com\/ThaUnknown\/rvfc-polyfill\r?\n[\s\S]*?\n\}\r?\n(?=\s*\/\*{3}\/ \}\),)/;
  let removed = false;
  return {
    name: 'blutfront-remove-gpl-part',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/[/\\]phaser[/\\]dist[/\\]phaser(\.esm)?\.js$/.test(id)) return null;
      const out = code.replace(PART, '');
      if (out === code || out.includes('_rvfcpolyfillmap')) this.error('GPL-Teil in Phaser nicht gefunden: docs/decisions/010-lizenzen.md');
      removed = true;
      return { code: out, map: null };
    },
    generateBundle() {
      if (!removed) this.error('Phaser kommt aus einer anderen Datei als bisher: GPL-Teil prüfen, docs/decisions/010-lizenzen.md');
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [removeGplPart()],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 2000, outDir: mode === 'artefakt' ? 'dist-artefakt' : 'dist' },
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __UNLOCK_ALL__: JSON.stringify(mode === 'artefakt') },
}));
