import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron, expect, test, type ElectronApplication } from '@playwright/test';
import { clickText, waitForScene } from './helpers';

// Die echte Desktop-App (dist/ + dist-electron/, siehe `npm run electron:build`). Ohne Bildschirm (Linux-Server)
// läuft Electron im Headless-Modus.
const HEADLESS = process.platform === 'linux' && !process.env.DISPLAY ? ['--ozone-platform=headless'] : [];

async function launch(userData: string): Promise<ElectronApplication> {
  return _electron.launch({
    args: ['.', '--lang=de-DE', ...HEADLESS],
    env: { ...process.env, BLUTFRONT_USER_DATA: userData },
  });
}

test('Desktop-App: Spielstand als Datei, bleibt nach Neustart', async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-desktop-'));
  try {
    let app = await launch(userData);
    let page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await waitForScene(page, 'Menu');
    expect(await page.evaluate(() => typeof (window as { blutfrontDesktop?: object }).blutfrontDesktop)).toBe('object');
    await page.waitForTimeout(1500);
    await clickText(page, 'Neue Kampagne');
    await waitForScene(page, 'CampaignSetup');
    await page.waitForTimeout(1200);
    await clickText(page, 'Feldzug beginnen');
    await waitForScene(page, 'Map');
    const saves = fs.readdirSync(path.join(userData, 'saves'));
    expect(saves.some((f) => f.startsWith('campaign'))).toBe(true);
    expect(saves.some((f) => f.endsWith('.tmp'))).toBe(false);
    expect(errors).toEqual([]);
    await app.close();

    app = await launch(userData);
    page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    await waitForScene(page, 'Menu');
    await page.waitForTimeout(1500);
    await clickText(page, 'Fortsetzen');
    await waitForScene(page, 'Map');
    const log = fs.readFileSync(path.join(userData, 'logs', 'blutfront.log'), 'utf8');
    expect(log).toContain('[desktop] Desktop-App');
    expect(log).toContain('· Desktop');
    expect(errors).toEqual([]);
    await app.close();
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
