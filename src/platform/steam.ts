// Steam aus Sicht des Spiels. Ohne Steam (Browser, Tests, Desktop ohne steamworks.js) ist alles ein Platzhalter
// ohne Wirkung, mit Protokolleintrag.
import { desktop } from './desktop';
import { logInfo } from './logging';

export function steamAvailable(): boolean {
  return desktop?.steam.available ?? false;
}

/** Steam-Erfolg freischalten (Kennung wie im Steamworks-Partnerbereich angelegt). */
export function unlockAchievement(id: string): void {
  if (!desktop?.steam.available) {
    logInfo(`Steam nicht verfügbar, Erfolg nicht gemeldet: ${id}`);
    return;
  }
  desktop.steam.unlock(id);
}
