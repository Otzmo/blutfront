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

/**
 * Alle schon erreichten Erfolge erneut melden (Hauptmenü). Holt nach, was offen blieb, weil das Spiel mitten in der
 * gezeigten Schlacht beendet wurde oder Steam fehlte. Schon freigeschaltete Erfolge ändert Steam nicht.
 */
export function syncAchievements(ids: readonly string[]): void {
  if (!steamAvailable()) return;
  for (const id of ids) unlockAchievement(id);
}
