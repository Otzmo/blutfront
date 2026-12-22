import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // Die Rechner von GitHub sind ohne Grafikkarte sehr langsam: dort zählt ein Test erst nach drei Versuchen als Fehler.
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  use: {
    baseURL: 'http://localhost:4174/',
    trace: 'off',
    // Feste Sprache für die Tests; der Sprachwechsel hat einen eigenen Test.
    locale: 'de-DE',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174/', reuseExistingServer: false },
});
