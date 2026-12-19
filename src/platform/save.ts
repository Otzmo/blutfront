// Spielstände, Profil und Einstellungen lesen und schreiben. Formate und Migrationen: src/core/save.ts.
import { loadProfile, saveProfile, useProfileStore } from '../core/profile';
import type { GameMode, RunState } from '../core/run';
import { DEFAULT_SETTINGS, emptyProfile, parseProfile, parseRun, parseSettings, type Settings } from '../core/save';
import { readDoc, readRaw, removeDoc, removeRaw, writeDoc } from './storage';

const RUN_DOCS: Record<GameMode, string> = { wellen: 'run.v2', kampagne: 'campaign.v1' };
const PROFILE_DOC = 'profile.v2';
const SETTINGS_DOC = 'settings';

// ---------- Einstellungen ----------
let settings: Settings | null = null;
function legacySettings(): Settings {
  // Bis Dezember 2026 lagen die Einstellungen als einzelne Texte vor.
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (readRaw('muted') === '1') s.muted = true;
  if (readRaw('mode') === 'kampagne') s.mode = 'kampagne';
  const ch = readRaw('chapterSeen');
  if (ch) s.chapterSeen = ch;
  for (const k of ['muted', 'mode', 'chapterSeen', 'build']) removeRaw(k);
  return s;
}
export function getSettings(): Settings {
  settings ??= readDoc(SETTINGS_DOC, parseSettings) ?? legacySettings();
  return settings;
}
export function updateSettings(change: Partial<Settings>) {
  settings = { ...getSettings(), ...change };
  writeDoc(SETTINGS_DOC, settings);
}

// ---------- Modus und Lauf ----------
export function getMode(): GameMode {
  return getSettings().mode;
}
/** Aktiver Modus: bestimmt, welcher Spielstand geladen und gespeichert wird. */
export function setMode(m: GameMode) {
  if (getMode() !== m) updateSettings({ mode: m });
}

export function saveRun(run: RunState) {
  writeDoc(RUN_DOCS[getMode()], run);
}
export function loadRun(): RunState | null {
  return peekRun(getMode());
}
/** Spielstand eines bestimmten Modus lesen, ohne den aktiven Modus zu wechseln. */
export function peekRun(m: GameMode): RunState | null {
  return readDoc(RUN_DOCS[m], parseRun);
}
export function clearRun() {
  removeDoc(RUN_DOCS[getMode()]);
}

// ---------- Profil ----------
let profile: ReturnType<typeof emptyProfile> | null = null;
useProfileStore({
  load: () => structuredClone((profile ??= readDoc(PROFILE_DOC, parseProfile) ?? emptyProfile())),
  save: (p) => {
    profile = structuredClone(p);
    writeDoc(PROFILE_DOC, p);
  },
});
export { loadProfile, saveProfile };
