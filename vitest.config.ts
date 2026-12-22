import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig({ mode: 'test', command: 'serve' }),
  defineConfig({
    // Auch die Electron-Dateien (.cts) übersetzen, damit sie getestet werden können.
    esbuild: { include: /\.(m?ts|cts|[jt]sx)$/ },
    test: { include: ['tests/unit/**/*.test.ts', 'src/**/*.test.ts'] },
  }),
);
