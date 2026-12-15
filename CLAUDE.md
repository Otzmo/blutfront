# Blutfront – Hinweise für Claude

Browser-Auto-Battler-Roguelike (Menschen gegen Orks, düstere Fantasy). Eigenes Spiel: nur Genre-Mechaniken übernehmen, keine Namen, Grafiken oder Inhalte anderer Spiele.

Antworten an den Nutzer immer auf Deutsch.

## Arbeitsablauf (wichtig)

1. Änderung umsetzen, dann `npm test` und `npm run build`.
2. **Zuerst das claude.ai-Artefakt aktualisieren** (Slug `509cfb9a-eec7-41f8-9ebc-3db7cac14d44`) mit den Dateien aus `dist/` (`publish_files`; vorher `get_artifact` für Version und Freigabe, alte gehashte Assets mit `mode: "replace"` entfernen).
3. Auf das OK des Nutzers warten. Er testet im Artefakt.
4. **Erst nach OK** committen/pushen auf `main`. Ein Push löst das öffentliche Deployment auf GitHub Pages aus (https://otzmo.github.io/blutfront/).
5. PvP erst bauen, wenn der Nutzer es ausdrücklich sagt.

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm test` – Vitest (Determinismus der Simulation)
- `npm run build` – Typprüfung + Vite-Build nach `dist/`
- `npm run balance -- <runs> <stufe>` – Bot spielt Feldzüge durch (Verteilung der Welle, in der ein Feldzug endet; letzter Wert = Sieg)
- `npx vite-node scripts/matchup.ts` – Einheiten gegeneinander bei gleichen Kosten

## Architektur

- `src/sim/` – deterministische Simulation, ohne Phaser. Läuft im Web Worker (`worker.ts`), Fallback im Hauptthread.
- `src/game/` – Feldzug: `run.ts` (Spielstand in localStorage), `waves.ts` (Budget-Generator), `rewards.ts`, `relics.ts`, `events.ts`, `autoplace.ts`.
- `src/gfx/` – isometrische Projektion, prozedurale Canvas-Texturen (`textures.ts`; jede Einheit hat `kind` als Standbild und `kind_anim` mit den Frames idle/w1/w2/atk), UI-Helfer.
- `src/audio/sfx.ts` – Web-Audio-Synthese für Effekte und Musik. Freigabe nach dem ersten Klick, Stummschalten mit M bzw. Knopf unten rechts.
- `src/scenes/` – Boot, Menu, Deploy, Battle (spielt das vorberechnete Ergebnis ab), Reward, Event, End.

## Regeln für die Simulation

- Nur Ganzzahlen (Milli-Kacheln, `SCALE = 1000`), fester Takt mit 20 Ticks/s. Kein `Math.random`, keine Gleitkommazahlen in der Logik. Wurzeln über `isqrt`.
- Zufall nur über `Rng` (mulberry32) mit Seed. Schaden wird pro Tick gesammelt und gleichzeitig angewendet.
- Nach Änderungen an `src/sim/` muss `npm test` grün bleiben.
- Spielstände sind versioniert (`blutfront.run.v1`). Neue Felder optional anlegen, damit alte Spielstände weiter laden.
