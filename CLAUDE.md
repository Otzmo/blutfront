# CLAUDE.md

Verbindliche Arbeitsregeln für Claude Code in diesem Projekt.
Details zu Architektur, Ordnern und Steam: `docs/architecture.md` – vor jeder größeren Änderung lesen.

## Projekt

- Kommerzielles 2D-Spiel, Veröffentlichung auf **Steam** (Windows, Steam Deck/Linux; macOS optional).
- Entwicklung im Browser, Auslieferung als **Electron**-Desktop-App.
- Der Projektinhaber programmiert nicht. Claude Code übernimmt die gesamte technische Umsetzung.

## Kommunikation mit dem Projektinhaber

- Auf Deutsch, in einfachen Worten. Fachbegriffe kurz erklären.
- Nie verlangen, dass er Code liest oder prüft. Qualität wird ausschließlich durch die automatischen Prüfungen unten sichergestellt.
- Ihn nur fragen bei: Spieldesign, Inhalten, Prioritäten, Kosten, Veröffentlichung, unumkehrbaren Schritten.
- Nach jeder Aufgabe melden: was geändert wurde, was er im Spiel selbst ausprobieren soll, bekannte Einschränkungen.

## Tech-Stack (fest)

TypeScript (`strict: true`) · Vite · Phaser 3 für Spielfelder, Menüs und HUD (HTML nur für den Fehlerbildschirm, Entscheidung 001) · Zod für Laufzeitdaten · Vitest · Playwright · ESLint · Prettier · Electron · steamworks.js · Git/GitHub.

Keine weitere Abhängigkeit ohne Rückfrage. Bei Rückfrage nennen: Zweck, Alternative ohne Abhängigkeit, Größe, Lizenz, Wartungsstatus.

## Befehle

| Zweck | Befehl |
|---|---|
| Entwicklungsserver | `npm run dev` |
| Typprüfung | `npm run typecheck` (`tsc --noEmit`) |
| Lint | `npm run lint` |
| Formatieren | `npm run format` |
| Unit-Tests | `npm run test` |
| End-to-End-Tests | `npm run test:e2e` |
| Browser-Build | `npm run build` (nach `dist/`) |
| Testversion fürs Artefakt | `npm run build:artefakt` (alles freigeschaltet, nach `dist-artefakt/`) |
| Desktop starten | `npm run electron:dev` (mit Vite-Server) bzw. `npm run electron:start` (fertiger Build) |
| Desktop-Build | `npm run electron:build` (Linux + Windows nach `release/`) |
| Alles prüfen | `npm run check` (typecheck + lint + test + build + test:e2e) |
| Balancing der Kampagne | `npm run balance:kampagne`, **nur auf Auftrag** (feste Messung mit Ampel, `scripts/campaignBalance.ts`) |
| Balancing des Wellen-Modus | `npm run balance -- <runs> <versuche>`, **nur auf Auftrag** (Bot kauft je Welle mehrere zufällige Heere und nimmt das beste; zeigt die erreichte Welle) |
| Stärke der Gegner-KI | `npm run ai-strength -- <paarungen>` (gleiche Zufallsheere gegen die automatische Aufstellung, `scripts/aiStrength.ts`) |

Fehlen Skripte, zuerst in `package.json` anlegen.

## Definition of Done

Eine Aufgabe ist erst fertig, wenn **alle** Punkte erfüllt sind:

1. `npm run check` läuft ohne Fehler und ohne neue Warnungen.
2. Neue oder geänderte Spiellogik in `src/core/` hat Vitest-Tests.
3. Neue oder geänderte Bildschirme und Abläufe haben einen Playwright-Test und sind nach der **Bildschirm-Prüfung** (`docs/architecture.md` §13) geprüft: alle sechs Sprachen, größte Schrift, Handy, offene Fenster beim Bildschirmwechsel.
4. Alle neuen Texte liegen in allen sechs Sprachdateien (`de`, `en`, `fr`, `es`, `ru`, `zh`), keine Texte im Code.
5. Bedienung funktioniert mit Tastatur/Maus **und** Controller.
6. Betroffene Dokumentation (`docs/`, vor allem `docs/stand.md`) ist aktualisiert.
7. Neue fremde oder KI-erzeugte Dateien und Pakete stehen in `docs/assets-licenses.md`.
8. Commit ist erstellt.

Nie „fertig“ melden, wenn ein Punkt fehlt. Stattdessen offen sagen, was fehlt und warum.

## Architekturregeln

- `src/core/` enthält die Spiellogik und importiert **nie** Phaser, DOM, Electron oder Browser-APIs.
- Spiellogik läuft mit festem Takt (Fixed Timestep), Zufall nur über den zentralen, seedbaren Zufallsgenerator.
- Spielinhalte (Werte, Einheiten, Level) liegen als Daten in `src/content/`, validiert mit Zod.
- Eingaben gehen nur über das Aktionssystem in `src/input/` (nie direkt Tasten abfragen).
- Speichern, Dateien, Steam und Logging nur über `src/platform/`.
- Vor neuem Code nach vorhandenen Lösungen suchen und diese erweitern. Keine Parallel-Systeme.
- Keine Abstraktion „für später“. Erst bauen, wenn sie zweimal gebraucht wird.

## Fehlerbehandlung

- Fehler nie still verschlucken. Kein leeres `catch`, keine Fallbacks, die Fehler verdecken.
- Unerwartete Fehler ins Log schreiben (`src/platform/logging`), dem Spieler eine verständliche Meldung zeigen.
- `any`, `@ts-ignore` und `eslint-disable` nur mit Kommentar, der den Grund nennt.

## Spielstände

- Jeder Spielstand hat ein Feld `version`.
- Formatänderung = neue Version + Migrationsfunktion + Test mit altem Beispiel-Spielstand.
- Alte Spielstände dürfen nach Updates nie unlesbar werden.

## Git

- `main` ist immer lauffähig. Größere Features auf Branch `feat/<name>`, Fehlerbehebungen auf `fix/<name>`.
- Ein Commit pro abgeschlossener Aufgabe, Nachricht auf Deutsch: `feat: …`, `fix: …`, `refactor: …`, `test: …`, `docs: …`.
- Vor riskanten Änderungen committen, damit zurückgesetzt werden kann.
- Nach erfolgreichem `npm run check` den Branch auf GitHub pushen. Auf `main` nur, wenn der Nutzer es ausdrücklich sagt.
- Nie: Force-Push auf `main`, Historie umschreiben, Zugangsdaten/Steam-Schlüssel/`.env` committen.

## Arbeitsablauf

Der einzige gültige Ablauf, Begründung in Entscheidung 003.

1. Betroffene Systeme im Code und in `docs/` prüfen, auch `docs/nicht-gewollt.md`.
2. Einfachste passende Lösung kurz vorschlagen. Bei Spieldesign-Fragen erst Rückmeldung abwarten.
3. In kleinen Schritten auf einem Branch umsetzen.
4. `npm run check` ausführen, Fehler beheben, committen, Branch pushen.
5. Änderungen am Spiel: **zuerst das claude.ai-Artefakt aktualisieren** (Slug `509cfb9a-eec7-41f8-9ebc-3db7cac14d44`) mit den Dateien aus `dist-artefakt/` (`npm run build:artefakt`: dort ist alles freigeschaltet, Wunsch des Nutzers; die öffentliche Version aus `npm run build` nicht). Mit `publish_files`; vorher `get_artifact` für Version und Freigabe, alte gehashte Assets mit `mode: "replace"` entfernen. Reine Änderungen an Doku und Regeln brauchen kein neues Artefakt.
6. Zusammenfassung an den Projektinhaber (siehe Kommunikation). Er testet im Artefakt; auf sein OK warten.
7. **Auf `main` pushen oder mergen nur, wenn der Nutzer es ausdrücklich sagt** (Wunsch des Nutzers, 22. Dezember 2026). Ein „gefällt mir“ zum Artefakt reicht nicht, im Zweifel fragen. Ein Push auf `main` löst das öffentliche Deployment auf GitHub Pages aus (https://otzmo.github.io/blutfront/).

Vor jeder Version für Steam zusätzlich `docs/steam-checkliste.md` abarbeiten.

## Entscheidungen dokumentieren

Wichtige technische Entscheidungen als kurze Datei in `docs/decisions/NNN-titel.md`:
Kontext · Entscheidung · Alternativen · Folgen. Bestehende Entscheidungen nicht stillschweigend umgehen.

## Ausführlicher Stand

`docs/stand.md` beschreibt jedes System: Verhalten, Wünsche des Nutzers, Dateien. **Vor jeder Änderung den passenden Abschnitt lesen, danach aktualisieren.**
Kampagne in Zahlen: `docs/kampagne-konzept.md`. Wo ältere Abschnitte der Architektur abweichen, gelten die Entscheidungen:

- Menüs in Phaser statt HTML: `docs/decisions/001-darstellung.md`.
- Simulation mit 20 Ticks/s: `docs/decisions/002-simulationstakt.md`.
- Umbauten auf Branch, Artefakt zum Testen, nach `main` nur auf ausdrückliche Ansage: `docs/decisions/003-arbeitsablauf.md`.
- Spielstände überleben Updates: `docs/decisions/004-spielstaende.md`. Format und Migrationen `src/core/save.ts`, Ablage mit Sicherung `src/platform/storage.ts`, Zugriff `src/platform/save.ts`, Protokoll `src/platform/logging.ts`, Fehlerbildschirm `src/ui/errorScreen.ts`.
- Eingabe, Bildschirm, Desktop, Ton: Entscheidungen 005 bis 008.
- Balancing (Ziele, Ablauf, nur auf Auftrag): `docs/decisions/009-balancing.md`.
- Lizenztexte im Spiel, neue oder aktualisierte Bausteine: `docs/decisions/010-lizenzen.md`.
- Balancing der Kampagne (Ziele, Ablauf, nur auf Auftrag): `docs/decisions/009-balancing.md`. Ein Balancing-System für einen anderen Spielteil erstellen: `docs/balancing-anleitung.md`.
- Was der Nutzer bewusst nicht will: `docs/nicht-gewollt.md`. Nichts davon erneut vorschlagen oder einbauen.
- Herkunft und Lizenzen aller Dateien: `docs/assets-licenses.md`. Prüfliste vor jeder Steam-Version: `docs/steam-checkliste.md`.

## Blutfront: Grundregeln

Browser-Auto-Battler-Roguelike (Menschen gegen Orks, düstere Fantasy). Eigenes Spiel: nur Genre-Mechaniken übernehmen, keine Namen, Grafiken oder Inhalte anderer Spiele.

Antworten an den Nutzer immer auf Deutsch.

### Feste Regeln des Nutzers

1. PvP erst bauen, wenn der Nutzer es ausdrücklich sagt.
2. **Balancing nur auf ausdrücklichen Auftrag des Nutzers**: keine Werte oder Preise ändern und **keine Balancing-Messung starten**, auch nicht nebenbei oder zur Kontrolle. Auch ein neues Balancing-System (`docs/balancing-anleitung.md`) nur auf Auftrag bauen. **Kampagne und Wellen-Modus immer getrennt**: Den Wellen-Modus nur balancen oder messen, wenn der Nutzer ihn ausdrücklich nennt. Ziele, Messbefehl und Reihenfolge: `docs/decisions/009-balancing.md`, immer genau danach vorgehen.
3. Balancing (auch mit Auftrag) der Trupparten nur noch über den Preis. Ausnahme Freischaltungen (Relikte, Banner, Richtungen, Heldenboni; Erlaubnis des Nutzers, 22. Dezember 2026): Ruhmpreis und Stärke dürfen geändert werden. Ziel: mit allen Freischaltungen +20 Punkte Siegquote gegenüber einem Anfänger. Die Werte der Archetypen legt der Nutzer fest (Tabelle „Blutfront Archetypen“, claude.ai-Sheet https://claude.ai/artifact/8XWaPdmbzzLxMLQLzdkMuc).
4. Orks haben immer exakt dieselben Einheiten wie die Menschen, nur mit anderen Namen.

### Wo steht was

| Ordner | Inhalt |
|---|---|
| `src/core/` | Spielregeln ohne Grafik: Simulation (`simulate.ts`, `sim*.ts`), Kampagne (`campaign.ts`), Wellen und Gegner-KI (`waves.ts`), Lauf und Gold (`run.ts`), Spielstand-Format (`save.ts`) |
| `src/content/` | Spieldaten mit Zod: Archetypen, Banner, Wetter, Relikte, Richtungen, Ereignisse, Erfolge |
| `src/scenes/` | Bildschirme; große Szenen haben Unterordner (`deploy/`, `battle/`, `map/`) |
| `src/gfx/` | Gemalte Grafik, Oberfläche (`ui.ts`), Fenster, Texte zu Spieldaten (`names.ts`) |
| `src/audio/` | Musik und Geräusche, im Programm erzeugt |
| `src/input/`, `src/platform/`, `src/i18n/`, `src/ui/` | Eingabe, Speichern und System, Sprachen, Fehlerbildschirm |
| `electron/` | Desktop-App |
| `tests/unit/`, `tests/e2e/` | Regeltests, Tests im echten Browser (Bilder unter `test-results/`) |

### Regeln für die Simulation

- Trupps: Fußtrupp 9 Krieger, Reiter 3. Die frühere Regel „3 Reiter so stark wie 9 Fußkrieger“ gilt nicht mehr (Wunsch des Nutzers); die Reiterwerte legt der Nutzer in der Archetypen-Tabelle fest. Rüstung bremst Reiterhiebe mit 3 statt 2 je Punkt.

- Nur Ganzzahlen (Milli-Kacheln, `SCALE = 1000`), fester Takt mit 20 Ticks/s. Kein `Math.random`, keine Gleitkommazahlen in der Logik. Wurzeln über `isqrt`.
- Zufall nur über `Rng` (mulberry32) mit Seed. Schaden wird pro Tick gesammelt und gleichzeitig angewendet.
- Nach Änderungen an `src/core/` oder `src/content/` muss `npm test` grün bleiben.
- `tests/unit/simGolden.test.ts` hält die Ergebnisse von 120 Schlachten fest. Bei reinen Umbauten darf er sich nie ändern; nach gewollten Regel- oder Werteänderungen mit `-u` neu festhalten.
- Spielstände: siehe Abschnitt „Spielstände“ oben und Entscheidung 004. Beispiel-Spielstände je Version in `tests/fixtures/savegames/`, Tests in `tests/unit/save.test.ts` und `tests/e2e/saves.spec.ts`. Die frühere Regel „jedes Update löscht alle Spielstände“ gilt nicht mehr.
