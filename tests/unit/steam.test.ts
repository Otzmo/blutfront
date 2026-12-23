import { afterEach, describe, expect, it, vi } from 'vitest';
import { steamAvailable, syncAchievements, unlockAchievement } from '../../src/platform/steam';

describe('Steam-Platzhalter', () => {
  it('ohne Desktop-App: nicht verfügbar, Erfolg nur im Protokoll', () => {
    expect(steamAvailable()).toBe(false);
    expect(() => unlockAchievement('ERSTER_SIEG')).not.toThrow();
    expect(() => syncAchievements(['ERSTER_SIEG'])).not.toThrow();
  });
});

describe('Erfolge nachmelden', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const withSteam = async (available: boolean) => {
    const unlock = vi.fn();
    vi.resetModules();
    vi.stubGlobal('blutfrontDesktop', { appendLog: () => undefined, steam: { available, unlock } });
    const steam = await import('../../src/platform/steam');
    steam.syncAchievements(['erster_sieg', 'knapp']);
    return unlock.mock.calls.flat();
  };
  it('mit Steam: alle erreichten Erfolge', async () => {
    expect(await withSteam(true)).toEqual(['erster_sieg', 'knapp']);
  });
  it('Desktop ohne Steam: nichts', async () => {
    expect(await withSteam(false)).toEqual([]);
  });
});
