// Zugriff des Core auf das Spielerprofil (Ruhm, Freischaltungen). Der Core kennt keinen Speicher:
// die Plattform setzt beim Start ihren Speicher über `useProfileStore` ein (src/platform/save.ts).
import type { Profile } from './run';
import type { Faction } from './units';

export const PROFILE_VERSION = 3;
export function emptyProfile(): Profile {
  return { version: PROFILE_VERSION, best: { menschen: 0, orks: 0 }, campaigns: 0 };
}

export interface ProfileStore {
  load(): Profile;
  save(p: Profile): void;
}

/** Nur im Arbeitsspeicher: für Tests und Werkzeuge (scripts/). */
export function memoryProfileStore(): ProfileStore {
  let p = emptyProfile();
  return { load: () => structuredClone(p), save: (q) => (p = structuredClone(q)) };
}

let store: ProfileStore = memoryProfileStore();

export function useProfileStore(s: ProfileStore) {
  store = s;
}
export function loadProfile(): Profile {
  return store.load();
}
export function saveProfile(p: Profile) {
  store.save(p);
}

/** Merkt die erreichte Welle als Bestmarke. Wahr nur, wenn sie die bisherige übertrifft (Einstellen ist kein Rekord). */
export function raiseBest(p: Profile, f: Faction, wave: number): boolean {
  if (wave <= (p.best[f] ?? 0)) return false;
  p.best[f] = wave;
  return true;
}
