import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // Die Rechner von GitHub haben keine Grafikkarte und zeichnen sehr langsam: dort mehr Geduld und zwei neue Versuche.
  timeout: process.env.CI ? 240_000 : 60_000,
  expect: { timeout: process.env.CI ? 30_000 : 10_000 },
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  // Auf GitHub werden die Tests einzeln auf mehrere Rechner verteilt.
  fullyParallel: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:4174/',
    trace: 'off',
    // Feste Sprache für die Tests; der Sprachwechsel hat einen eigenen Test.
    locale: 'de-DE',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174/', reuseExistingServer: false },
});
