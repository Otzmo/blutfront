import { describe, expect, it } from 'vitest';
import { steamAvailable, unlockAchievement } from '../../src/platform/steam';

describe('Steam-Platzhalter', () => {
  it('ohne Desktop-App: nicht verfügbar, Erfolg nur im Protokoll', () => {
    expect(steamAvailable()).toBe(false);
    expect(() => unlockAchievement('ERSTER_SIEG')).not.toThrow();
  });
});
