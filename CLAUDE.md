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

TypeScript (`strict: true`) · Vite · Phaser 3 für Echtzeit-Spielfelder · HTML/CSS für Menüs und HUD · Zod für Laufzeitdaten · Vitest · Playwright · ESLint · Prettier · Electron · steamworks.js · Git/GitHub.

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
| Browser-Build | `npm run build` |
| Desktop starten | `npm run electron:dev` (mit Vite-Server) bzw. `npm run electron:start` (fertiger Build) |
| Desktop-Build | `npm run electron:build` (Linux + Windows nach `release/`) |
| Alles prüfen | `npm run check` (typecheck + lint + test + build + test:e2e) |

Fehlen Skripte, zuerst in `package.json` anlegen.

## Definition of Done

Eine Aufgabe ist erst fertig, wenn **alle** Punkte erfüllt sind:

1. `npm run check` läuft ohne Fehler und ohne neue Warnungen.
2. Neue oder geänderte Spiellogik in `src/core/` hat Vitest-Tests.
3. Neue Bildschirme oder Abläufe sind im Playwright-Smoke-Test abgedeckt.
4. Alle neuen Texte liegen in den Sprachdateien (`de`, `en`), keine Texte im Code.
5. Bedienung funktioniert mit Tastatur/Maus **und** Controller.
6. Betroffene Dokumentation (`docs/`) ist aktualisiert.
7. Commit ist erstellt.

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
- Nach erfolgreichem `npm run check` auf GitHub pushen.
- Nie: Force-Push auf `main`, Historie umschreiben, Zugangsdaten/Steam-Schlüssel/`.env` committen.

## Arbeitsablauf bei neuen Anforderungen

1. Betroffene Systeme im Code und in `docs/` prüfen.
2. Einfachste passende Lösung kurz vorschlagen. Bei Spieldesign-Fragen erst Rückmeldung abwarten.
3. In kleinen Schritten umsetzen.
4. `npm run check` ausführen, Fehler beheben.
5. Zusammenfassung an den Projektinhaber (siehe Kommunikation).

## Entscheidungen dokumentieren

Wichtige technische Entscheidungen als kurze Datei in `docs/decisions/NNN-titel.md`:
Kontext · Entscheidung · Alternativen · Folgen. Bestehende Entscheidungen nicht stillschweigend umgehen.

## Stand und offene Widersprüche

Diese Regeln gelten ab jetzt als Ziel. Der bestehende Code (siehe „Blutfront: bisheriger Stand“ unten) erfüllt sie noch nicht.
Bis der Projektinhaber entscheidet, gelten bei diesen Punkten weiter seine früheren Anweisungen:

- Einstellungen: Fenster `src/gfx/settings.ts` (Lautstärke Gesamt/Musik/Effekte 0–10, Ton, Sprache, Schriftgröße 100/115/130 %, Vollbild, Kamerawackeln, Steuerung, Hilfe), erreichbar im Hauptmenü, im ☰-Menü des Feldlagers und über ⚙ auf der Karte. Einstellungen `volume`, `shake`, `textSize` (optional, ohne Versionswechsel). Schriftgröße: `text()`, `title()`, `button()` in `ui.ts` rechnen über `fpx()`; Knopftexte schrumpfen auf Knopfbreite; enge feste Stellen mit `fitBox` (nie kleiner als normal). Sprache oder Schriftgröße geändert: der Bildschirm baut sich beim Schließen neu auf (`onRebuild`). Test `tests/e2e/settings.spec.ts`.
- Spielstände: überleben Updates (`docs/decisions/004-spielstaende.md`). Format und Migrationen `src/core/save.ts`, Ablage mit Sicherung `src/platform/storage.ts`, Zugriff `src/platform/save.ts`, Protokoll `src/platform/logging.ts`, Fehlerbildschirm `src/ui/errorScreen.ts`.
- Ordner: Spiellogik in `src/core/`, Spieldaten mit Zod in `src/content/` (Archetypen, Wetter, Banner, Zahlen der Kampagne).
- Texte: alle sichtbaren Texte in `src/i18n/de.json` und `en.json` (gleiche Schlüssel), Zugriff über `t(key, {param})`/`tList` aus `src/i18n`. Namen und Beschreibungen aus Spieldaten über `src/gfx/names.ts` (Trupp-Name immer über `unitName(loadout, fraktion)`, nie die technische Ausrüstung) und `src/gfx/campaignText.ts` (Schlüssel aus der Kennung, z. B. `arch.<id>.name.<fraktion>`). Sprache aus den Einstellungen (`language`), sonst Systemsprache; Umschalter unten links im Hauptmenü. Tests: `tests/unit/i18n.test.ts` (gleiche Schlüssel und Platzhalter, jeder Schlüssel im Code vorhanden, keine deutschen Texte im Darstellungscode außer Protokolleinträgen), `tests/e2e/language.spec.ts`. Playwright läuft mit `locale: 'de-DE'`.
- Eingabe: Aktionssystem in `src/input/` (Belegung `actions.ts`, Gamepad/Tastatur `hub.ts`), Fokus und Fokusrahmen `src/gfx/focus.ts` (jeder `button()` meldet sich an, andere Ziele mit `registerFocus`; Szenen beantworten eigene Aktionen mit `sceneActions`), Controller-Stick bewegt einen Zeiger mit echten Mausereignissen, Fenster „Steuerung“ `src/gfx/controls.ts`, Symbole `src/gfx/glyphs.ts`. Im Feldlager zusätzlich ein Feldzeiger für Steuerkreuz/Pfeiltasten (`src/scenes/deploy/padField.ts`, über `sceneEdge`/`pauseFocus`). Entscheidung `docs/decisions/005-eingabe.md`.
- Bildschirm: feste Fläche 1280×720, `Scale.FIT` mit schwarzen Rändern; Vollbild über `src/platform/display.ts` (Knopf im Hauptmenü, Einstellung `fullscreen`). Entscheidung `docs/decisions/006-bildschirm.md`, Bilder in 3 Größen aus `tests/e2e/screens.spec.ts`.
- Desktop: Electron in `electron/` (`main.cts` Fenster, Protokoll `app://game/`, F11/Alt+Enter; `preload.cts` Brücke `DesktopBridge` aus `src/platform/desktop.ts`, synchron, nur `electron` importieren; `files.cts` Spielstände in `<userData>/saves` atomar, Protokoll `<userData>/logs` rotierend). Übersetzt nach `dist-electron/` (`tsconfig.electron.json`). Steam nur Platzhalter (`src/platform/steam.ts`, im Hauptprozess `steam.available = false`), steamworks.js noch nicht eingebunden. Pakete mit electron-builder (`electron-builder.yml`): `npm run electron:build` legt Ordner und Zip für Linux und Windows in `release/` ab; GitHub-Workflow „Desktop-Builds“ (`.github/workflows/desktop.yml`) baut beide zum Herunterladen. Test `tests/e2e/desktop.spec.ts` (Headless unter Linux ohne Bildschirm), Testordner über `BLUTFRONT_USER_DATA`. Entscheidung `docs/decisions/007-desktop.md`.
- Takt: bleibt 20 Ticks/s (Entscheidung `docs/decisions/002-simulationstakt.md`). Menüs bleiben in Phaser (`001-darstellung.md`).
- Git: Umbauten auf `feat/<name>`, Artefakt zum Testen, nach OK nach `main` (`003-arbeitsablauf.md`).
- Befehle: Unit-Tests in `tests/unit/`, Playwright in `tests/e2e/` (Screenshots unter `test-results/`).

## Blutfront: bisheriger Stand


Browser-Auto-Battler-Roguelike (Menschen gegen Orks, düstere Fantasy). Eigenes Spiel: nur Genre-Mechaniken übernehmen, keine Namen, Grafiken oder Inhalte anderer Spiele.

Antworten an den Nutzer immer auf Deutsch.

### Arbeitsablauf (wichtig)

1. Änderung umsetzen, dann `npm test` und `npm run build`.
2. **Zuerst das claude.ai-Artefakt aktualisieren** (Slug `509cfb9a-eec7-41f8-9ebc-3db7cac14d44`) mit den Dateien aus `dist/` (`publish_files`; vorher `get_artifact` für Version und Freigabe, alte gehashte Assets mit `mode: "replace"` entfernen).
3. Auf das OK des Nutzers warten. Er testet im Artefakt.
4. **Erst nach OK** committen/pushen auf `main`. Ein Push löst das öffentliche Deployment auf GitHub Pages aus (https://otzmo.github.io/blutfront/).
5. PvP erst bauen, wenn der Nutzer es ausdrücklich sagt.
6. Kein Balancing (Werte ändern, Preise anpassen, nachmessen) ohne ausdrücklichen Auftrag des Nutzers, auch nicht nebenbei bei anderen Änderungen.
7. Balancing (auch mit Auftrag) nur noch über den Preis. Die Werte der Archetypen legt der Nutzer fest (Tabelle „Blutfront Archetypen“, claude.ai-Sheet https://claude.ai/artifact/8XWaPdmbzzLxMLQLzdkMuc).
8. Orks haben immer exakt dieselben Einheiten wie die Menschen, nur mit anderen Namen.

### Befehle

- `npm run dev` – Entwicklungsserver
- `npm test` – Vitest (Determinismus der Simulation)
- `npm run build` – Typprüfung + Vite-Build nach `dist/`
- `npm run ai-strength -- <paarungen>` – Stärke von Aufstellung und Befehlen der Gegner-KI: gleiche Zufallsheere gegen die automatische Aufstellung, Siegquote der KI (`scripts/aiStrength.ts`)
- `npm run balance -- <runs> <versuche>` – Bot kauft pro Welle mehrere zufällige Heere gegen die bekannte Welle und nimmt das beste; zeigt die erreichte Welle

### Architektur

- `src/core/` – deterministische Simulation, ohne Phaser. Läuft im Web Worker (`src/platform/simWorker.ts`), Fallback im Hauptthread.
- `src/core/units.ts` – Grundtypen (Fußtrupp, Reiter, Kriegsgerät) und 14 Waffen. Ein Trupp ist ein `Loadout` {base, weapon, ranged?, armor, shield?, offhand?}; das beschreibt nur noch Aussehen, Geschoss und Sonderregeln (Durchschlag, Ausweichen berittener Schützen). Gültig sind nur die 9 Archetypen: `unitDef()` nimmt alle Kampfwerte und den Preis aus `ARCH_STATS` und wirft bei anderen Ausrüstungen. `melee` ist die Nahkampfwaffe, auf die Schützen und Fernkampf-Maschinen wechseln, wenn ein Feind näher als 1 Feld ist (`MELEE_SWITCH`; ganzer Trupp, `sqMelee`/`sqEngaged` in `simulate.ts`). Schild: 75 % Fernkampfschaden (`SHIELD_RANGED_PCT`). Alte Spielstände: `migrateLoadout` (Fernkampfwaffe in `weapon`, gestrichene Waffen mit Erstattung); Trupps, die danach keine Truppart sind, fallen beim Laden heraus. Die freie Ausrüstung (Waffen- und Rüstungspreise, Schild/Zweitwaffe frei wählbar) ist entfernt.
- Befehle (`Orders` in `types.ts`, optional an `SquadPlacement` und `Squad`), vereinfacht auf Wunsch des Nutzers: kein Zielbefehl und keine bevorzugten Ziele (jeder Trupp greift den nächsten Feind an, den er treffen kann; die Jagd-Eigenschaft `hunter` des Säbels ist entfernt), keine Verbände, keine Leibwache. Bewegung (`MOVE_ORDERS`): Vorrücken, Halten, Abwarten 5/10/15 s, Flanke, Auf Reichweite (nur Fernkampf). Flanke automatisch oder mit gezeichnetem Weg (`Orders.path`, bis `PATH_MAX_POINTS` = 8 Wegpunkte als Versatz in Milli-Feldern zur Startzelle, wandert beim Verschieben mit; `pathHold` = am Ende stehen bleiben und halten, sonst bei Feindnähe abbrechen und angreifen). Zeichnen im Feldlager über „Selbst zeichnen“ (`pathDraw`, `addPathPoint`, `finishPath` in `DeployScene`), in der Sim `sqPath`/`sqPathHold`/`pathIdx`. Ältere Befehle (Ziele, `stellung`, `hinterhalt`) deutet `squadOrders` in `run.ts` um. Der Gegner bekommt Befehle von `enemyOrders` in `waves.ts` (keine Flanke). Im Feldlager Knopf „Alle entlassen“ (mit Rückfrage), Knopf „Nochmal“ und Reiter „Befehle“ (Bewegung mit Unterwahl, Übernehmen für gleiche Truppart oder Grundtyp). Reiter „Profil“ und „Befehle“ im Trupp-Fenster; Profil und Feind-Auswahl zeigen das ausführliche Profil `profileDetail` in `DeployScene` (Werte je Waffe, Rüstungswirkung, Ansturm, Boni gegen Grundtypen, Veteranen, Befehlshaber-Boni, Anführer, Banner, Gelände). Knopf „Feindpläne“ unter dem Feld (`renderPlans`) zeichnet die besonderen Bewegungen aller Gegner; die Gegnerliste (`showEnemyList`) zeigt je Truppart eine Karte mit großem Bild, Anzahl und Bewegung. Im Trupp-Fenster steht unter dem Namen die Rolle der Truppart (`archDesc`), nicht die Ausrüstung; die Bewegungsknöpfe sind groß und tragen ihr Bildzeichen. Beim gewählten Trupp zeigt `drawIntent` in `DeployScene` auf dem Feld, was er vorhat (Pfeil, Haltebalken, gezeichneter Weg).
- Bedienung: `src/gfx/help.ts` (Kriegshandbuch, „?“-Knopf in Menü, Feldlager und Schlacht; Textseiten in zwei Spalten mit goldenen Stichwörtern aus „Stichwort: Text“, Einheiten als 3×3-Karten mit Mensch und Ork, Gelände als Karten mit kleinem Bild, Befehle mit Bildzeichen `moveIcon` aus `orderIcons.ts`; zu lange Seiten werden kleiner gesetzt), `src/gfx/orderIcons.ts` (Befehlsabzeichen über Trupps mit Bildzeichen für die Bewegung, auch beim Gegner), `src/gfx/orderText.ts` (Befehlstexte aus den Sprachdateien). Feldlager: Mehrfachauswahl (Umschalt+Klick, Rahmen) zum gemeinsamen Verschieben und Befehligen, Rückgängig (Knopf und Strg+Z, Schnappschuss von Gold/Trupps). Schlacht: Klick auf eine Figur zeigt Trupp, Befehl und Verluste; Schützen wechseln sichtbar die Figur im Nahkampf. Touch in `button()` (`ui.ts`): kurzes Antippen löst sofort aus, langes Drücken zeigt nur die Erklärung (bis zum nächsten Antippen).
- Handy-Modus (`src/gfx/mobile.ts`, `MOBILE` = Touch und kleiner Bildschirm, zum Testen `?handy=1`): größere Leisten im Feldlager und in der Schlacht, Knopf „Gegner ▸“ statt Gegner-Übersicht (`showEnemyList`), kein Maus-Hinweis unten. Auswahlfenster werden mit `wrapScaled`/`wrapAdd` (`ui.ts`) als vergrößerter Container an den Rand gelegt (`finishPanel`/`padd` in `DeployScene`, Objekte unter `DEPTH_UI` wie Feldbeschriftungen bleiben draußen). Zoom: `setupZoom` (`src/gfx/zoomCam.ts`) nur in der Schlacht eingeschaltet (`enabled: true`; Feldlager bleibt ohne Zoom, Wunsch des Nutzers: dort immer die ganze Karte sehen): Mausrad, Zwei-Finger-Zoom, Knöpfe − / + in der Leiste (nicht auf dem Handy), Q/E bzw. LB/RB, ziehen oder Pfeiltasten verschieben, Esc/Zurück zeigt alles; vergrößert folgt die Kamera nach 4 s ohne Eingabe (`FOLLOW_PAUSE_MS`) der Mitte der lebenden Figuren bzw. dem gewählten Trupp (`follow` in `BattleScene`, `zc.drift`). Klicks aufs Feld über `zc.world(p)`. Test `tests/e2e/zoom.spec.ts`. `main.ts` passt das Spiel an `visualViewport` an. App vom Home-Bildschirm: `public/manifest.webmanifest` und Icons (`public/icon-*.png`), Hinweis im Menü; hochkant zeigt `index.html` „Bitte das Handy quer halten“.
- Archetypen (`src/content/archetypes.ts`: Ausrüstung, Werte, Preis aus der Tabelle des Nutzers; Namen und Texte in den Sprachdateien; `src/core/archetypes.ts`: Zuordnung und Preise): Es gibt nur noch diese 9 Trupparten (Schildwall, Schlächter, Speerträger mit Speer und Schild, Bogen, Armbrust, Jäger, Ritter, Reiterschützen, Steinschleuder; Orks mit eigenen Namen, gleichen Werten). Kein freies Ausrüsten mehr, kein Haken im Menü. `unitDef` überschreibt für Archetypen Leben, Rüstung, Tempo, Schaden, Abklingzeit, Reichweite und Boni mit `ARCH_STATS` (kein Ansturm), `loadoutCost` gibt ihren Preis. Spieler wirbt über „Anwerben ▸“ (`showArchetypePicker`) an; Gegner kauft nur Archetypen. Trupps mit anderer Ausrüstung fallen beim Laden aus dem Spielstand. Das Waffensystem in `units.ts` bleibt als Unterbau (Grafik, Namen, Bewegungsart der Fernkampfwaffen).
- Kampagne (Konzept und Zahlen: `docs/kampagne-konzept.md`): `src/core/campaign.ts` (Anführer/Rivalen, Regionen, Karte `generateRegion`, Gegner `campaignWave` mit Gold (350 + 30 × Schlacht) × Stärke × Stufe, Rivale mit Elite-Trupp vor sich und Fluchtregel, `applyCampaignResult` für Verluste, Veteranen, Gold, Ruhm), Veteranenrang kaufen im Trupp-Fenster des Feldlagers (`promoteCost`/`buyPromotion`, Preis `BAL.promotePct` = 60 % des Truppenpreises, Knopf „★ Veteran/Elite“ in `deploy/selection.ts`), Szenen `CampaignSetupScene` (Wahl) und `MapScene` (Weltkarte, Dorf/Feldlager/Schmiede, Aufgeben). Kartengrafik in `src/gfx/mapArt.ts` (gemalte Landschaft je Region mit Rauschen `makeNoise`/`paintLand`, Bilder der Ortsarten `mn_*`, Nebel, Wolken, Krähen); `MapScene` legt alles Kartige in den Container `layer` (Maske aufs Kartenrechteck, zoomt im Kameraflug), geschwungene Wege (`curve`), Heerfigur marschiert (`go` → `arrive`), Nebel nach Entfernung, Kapitelbeginn mit Erzähltext vor der dunkel durchscheinenden Landschaft der Region und Kameraflug (`intro`/`flyover`, gemerkt unter `blutfront.chapterSeen`), Fenster als Schriftrolle (`scroll`), Umgebungston `sfx.ambience`. `RunState.campaign` und `Squad.hp`/`xp`/`leader`; eigener Spielstand `blutfront.campaign.v1`, Umschalten über `setMode` (`run.ts`), Menü mit „Wellen-Modus“ und „Kampagne“. Sim: `SquadPlacement.hp` (Leben je Figur in Promille), `armorAdd`, `dmgPct`, `leader` ('hold' = fällt er, verliert die Seite; 'flee' = flieht bei halbem Leben), Ergebnis `SquadStats.endHp` und `leaderEnd`. Alle Stellschrauben (Gold, Gegnergold, Bossstärke, Heilkosten, Anführer-Garde) stehen in `BAL` in `campaign.ts`; Startgold 850, Gegnergold-Zuwachs 30 (Balancing Dezember 2026 mit dem Bot ohne Ausprobieren: Knappe 55 %, Kriegsherr 28 %, Blutfront 12 %; Ziel 50–60 / 25–35 / 10–15 %). Archetypen-Preise per `scripts/archBalance.ts` (Zufallsheere gleichen Goldes, Siegquote gewichtet mit Goldanteil, Ziel 50 %). Vorerst nur die Menschen spielbar (`PLAYABLE` in `MenuScene`, Orks-Karte ausgeblendet, Orks nur als Gegner; Wunsch des Nutzers), Regionen je Fraktion `REGIONS_BY`/`regionsOf`. Eigener Held (`HeroDef` in `run.ts`): in `CampaignSetupScene` Name (zufällig, „Anderer Name“), Truppart (`HERO_ARCHS`: alle 9 Archetypen, Preis geht über `heroCost` vom Startgold ab) und 2 Boni (`HERO_BONUS_SLOTS`) aus 12 `HERO_BONUSES` (3 frei, Rest in der Ruhmeshalle mit Ruhm freischalten, `Profile.heroBonuses`, `unlockHeroBonus`; letzte Wahl in `Profile.lastHero`; nicht zwei aus derselben `group`, Prüfung `bonusAllowed`; Werte für alle Trupps über `commanderBonus`, je Trupp mit Heldentruppart und Nähe-Bonus über `heroSquadBonus` (Nähe: `SquadPlacement.auraDmgPct` am Heldentrupp, in `computeMods` wie ein Banner-Umkreis); Feldzug-Boni Gold `goldPct` in `applyCampaignResult`, Heilen `healOffPct` in `healCost(sq, leader)`, Trupps `squadsAdd` in `maxSquads`; Zäh/Wut/Panzer gestrichen, alte Spielstände über `REMOVED_BONUSES`/`migrateBonusList` in `save.ts`). Schwierigkeit: `CampaignState.difficulty` aus `DIFFICULTIES` (Knappe 100 %, Kriegsherr 120 %, Blutfront 135 % Gegnergold, nur in `enemyGold`; fehlt = Knappe), Wahl im rechten Teil von `CampaignSetupScene` (letzte Wahl `Profile.lastDifficulty`), Anzeige in der Kartenleiste (`map.status`), gewonnene Stufen `Profile.wonDifficulty` im Hauptmenü. Der Kampagnen-Bot (`scripts/campaignBalance.ts`, `--stufe=…`) spielt immer ohne Heldenboni und ohne Banner (Wunsch des Nutzers). Er stellt mit derselben Aufstellungs- und Befehls-KI auf wie die Gegner (`placeAsPlayer` in `waves.ts`, Feld gespiegelt; der Held hinten in der Mitte), kauft zufällig dazu und kämpft ohne Ausprobieren (kein Vorwissen über den Ausgang; Wunsch des Nutzers). Aufruf `npx vite-node scripts/campaignBalance.ts -- <Läufe> [BAL] [Preise] --stufe=…`, Standard 100 Läufe. Rivale (`RivalDef`) zufällig über `randomRival`: Name, Truppart, Kriegsordnung (`doctrine`, `DOCTRINES`: Anteile je Rolle), 2 Boni, Banner, Wetter seiner Festungen; seine Heere baut `rivalArmy` (Anteile der Kriegsordnung, eigene Truppart etwa ein Viertel, höchstens `MAX_SAME_ARCH` = 3 je Truppart, kein Kontern; an `generateWave` über `WaveOpts.picks`); je normaler/schwerer Schlacht ein Auftrag (`MapNode.task`, `TASKS`: Hauptheer, Vorhut, Schützenposten, Tross; verschiebt die Anteile, steht als Abzeichen auf der Karte und im Ortsfenster) und eine zufällige Schlachtordnung der Aufstellung (`WaveOpts.formation`, `FORMATIONS` in `waves.ts`, Zuschläge in `formationScore`; nicht in Festungen); zeigt sich nach und nach (`rivalKnown`/`rivalLines`: jede gewonnene Schlacht eine Angabe, vor der Festung alles), Karte: Knopf „Held und Rivale ▸“ (`heroInfo` in `MapScene`; Unbekanntes als verschlossenes Kästchen, `PopLine.locked`). Grauer Text in Kartenfenstern nutzt das hellere `POP_DIM`; die Heerleiste zeigt freie Plätze bis `maxSquads` als blasse Ringe. Seine Boni gelten nur in Festungen. Bedingungen (Wetter) und 25 Banner in `src/content/effects.ts` (davon 9 nur für eine Truppart: Feld `arch`, Prüfung über `BANNER_ARCH`/`sqArch` in `simulate.ts`, außerhalb der Sim über `bannerFits`; Text mit `{arch}` über `bannerText`; als Beute (`bannerPool`) nur, wenn die Truppart im Heer ist, Rivale und Feinde nur allgemeine oder zur eigenen Truppart passende; 6 Banner im Dezember 2026 gestrichen, alte Spielstände über `REMOVED_BANNERS` in `save.ts` mit Ruhm-Erstattung). Wirkung sichtbar: Leuchten in Bannerfarbe unter jedem gestärkten eigenen Trupp in Feldlager (`drawBannerGlow` in `deploy/placement.ts`) und Schlacht (`drawBannerGlow` in `battle/hud.ts`, Farbe `glowColor`), Karte: Fenster „Banner N“ (`bannerList`, Karten mit Bannerbild und Wirkung, eigene und mögliche Beute, Seiten zu 10), Bannerwahl nach der Festung als zwei Karten (`bannerChoice`), Ortsfenster schwerer Schlachten und Festungen nennen die möglichen Banner (je Banner ein eigenes Zeichen in `emblem`, `sceneArt.ts`) (Umkreis `BANNER_RADIUS`, Werte in `computeMods` in `simulate.ts`), Banner tragen/verkaufen/wählen in `campaign.ts`, Ruhmeshalle `FameScene` (Reiter Banner und Heldenboni, Banner in Seiten zu 14 mit ◂/▸, Freischalten je Fraktion mit Ruhm, `Profile.banners`). Festungen: Kapitel 1 Verstärkung (`SquadPlacement.arrive`), Kapitel 2 Fluss mit Furten (`addRiver`), Kapitel 3 Palisade (`addPalisade`, Deckung gegen Fernkampf, von Kriegsgerät zerstörbar, `EV_WALL`); Sperren umgeht die Bewegung über Lücken (`route` in `simulate.ts`).
- `src/core/terrain.ts` – Gelände je Rasterzelle: pro Welle genau ein 3×3-Stück je Art (Wald, Sumpf, Hügel, Ruinen) an zufälliger Stelle, mindestens zwei freie Felder Abstand untereinander. Karte 12×12 Zellen: Gegner Reihen 0–2, Niemandsland 3–8, Spieler 9–11.
- `src/core/` – Feldzug: `run.ts` (Gold, Anwerben, Umrüsten und Entlassen mit voller Erstattung, Spielstand `blutfront.run.v2`, Profil mit bester Welle je Fraktion), `waves.ts` (endlose Wellen, Gegner-Befehle ab Welle 2 je nach Einheit, ab Welle 3 Konter gegen `run.scouted` = Heer der letzten gewonnenen Schlacht, Gegner-Gold wächst jede Welle, Gegner max. 36 Trupps, eigenes Heer wie in der Kampagne max. 12 (`CAMPAIGN_MAX_SQUADS`, Wunsch des Nutzers Dezember 2026; alte Spielstände mit mehr Trupps behalten sie, werben aber nicht mehr an), Restgold wird Veteranen-Bonus; Aufstellung `placeEnemy` bewertet jedes Feld nach Rolle, Gelände und dem Weg durchs Niemandsland: zähe Trupps vorn, Schützen hinter eigenen Nahkämpfern und auf Hügel/Ruinen/Wald, Reiter auf die Flanke mit dem freieren Weg, Kriegsgerät hinten; `enemyOrders` gibt Befehle nach Einheit, Platz und Gelände: Schützen immer „Auf Reichweite“, Reiter in der Mitte immer als Reserve abwartend (gemessen mit `npm run ai-strength`, Siegquote der KI 64 → 70 %). Schützen im Gelände „Halten“ zu lassen hat im Vergleich geschadet), `autoplace.ts`.
- `src/gfx/` – Ansicht „schräg von vorn“ (`iso.ts`: Feld als Rechteck, eigenes Heer links, Gegner rechts, Welt-x läuft in die Tiefe; `PX`/`PY` Bildpunkte je Feld), Feld oben (`ORIGIN_Y` = 32, etwas Luft, damit Figuren der hintersten Reihe nicht über den Bildrand ragen), alle Anzeigen und Knöpfe in einer schmalen Leiste unten ab `PANEL_TOP` (Feldlager: Welle/Gold, Anwerben, Aufstellen, Zurück, Feindpläne, Gegner ▸, ☰-Menü mit Alle entlassen/Hilfe/Ton/Hauptmenü, in der Kampagne „Alle heilen“, Zum Kampf; Schlacht: Welle, Ton, Hilfe, Kräfte, Tempo, Überspringen; Wiedergabe läuft mit `PLAY_SPEED` = 2, d. h. 1× ist doppelte Echtzeit); Feldlager-Fenster decken immer genau die Aufstellungszone des Gegners ab, gleiche Breite und Höhe (`ZONE_X0`/`ZONE_X1`/`ZONE_Y0`/`ZONE_Y1`, `PW`, `sidePanelX`, Rahmen über `frame` in `DeployScene`; auf dem Handy nicht vergrößert), Schlacht-Trupp oben rechts, prozedurale Canvas-Texturen (`textures.ts` für Boden, Gelände, Geschosse, Effekte; `unitArt.ts` setzt Figuren aus Körper, Rüstung und Waffe zusammen, erzeugt bei Bedarf `u_<fraktion>_<waffe>_<rüstung>[_v1|_v2]` plus `_anim` mit idle/w1/w2/atk; gemalt dreifach groß (`SS`) und heruntergerechnet, mit Lichtkante, Außenumriss und Bodenschatten; drei Varianten je Trupp (`UNIT_VARIANTS`: Hautton, Haare/Bart, Kriegsbemalung, Fell- und Pferdefarbe), Figur i eines Trupps bzw. Einheit i der Schlacht nutzt Variante i % 3), `terrainView.ts`, UI-Helfer.
- Schlachtfeld-Boden: `src/gfx/groundArt.ts` malt den ganzen Boden als ein Bild (`paintGround`, Stil je Region über `groundStyleFor`: 0 Grenzmark, 1 Schwarzmoor, 2 Aschberge, 3 Wellen-Modus; Helligkeit `LIFT` und Farbkraft `SAT`, Waldboden `FOREST_FLOOR`, damit das Feld klar lesbar ist) mit weichen Übergängen zwischen Geländearten, Spuren, Pfützen, Trümmern; Felswand `paintCliff`, Bäume `ensureTrees`/`treeKeys`. `drawField(scene, {style, terrain})` in `field.ts` nutzt es, `terrainView.ts` zeichnet bei gemaltem Boden nur noch Bäume, Schilf, Ruinen, Fluss/Palisade obenauf; Bäume und hohes Schilf werden durchsichtig, solange eine Figur dahinter steht (`fadeOverUnits`).
- Darstellung: Ring in Heerfarbe unter jeder Figur (`teamRing` in `gfx/units.ts`, gold = eigenes Heer, rot = Feind), versetzte Glieder im Trupp (`rankShift` in `gfx/units.ts`, nur Darstellung: jedes zweite Glied ein paar Bildpunkte seitlich, in der Schlacht `BattleScene.shiftX`; die Simulation kennt das nicht), Figuren-Texturen in doppelter Auflösung (`UNIT_RES` in `unitArt.ts`, `UNIT_SCALE` entsprechend kleiner; feste Bildgrößen immer aus `img.height` rechnen), Karte als Platte mit Erd-/Felswänden (`drawCliffs` in `field.ts`), Hügel als Erhebung über den 3×3-Block (`hill_mound`), Abendlicht und Nebel. Schlacht und Feldlager: Hauptkamera zoomt (`setupZoom`), zweite Kamera `uiCam` für Bedienelemente; Objekte ab Tiefe `DEPTH_FX + 10` zeigt nur die zweite Kamera (Zuordnung jedes Bild in `postupdate`). Lebensbalken je verwundetem Trupp, Staub hinter Reitern, Schweife hinter Geschossen.
- Licht und Wetter: `src/gfx/atmosphere.ts`. `addAmbience(scene, style)` (aus `drawField`) gibt jeder Region eine Tageszeit (Grenzmark Abenddämmerung mit Abendstaub und Rauchsäule, Schwarzmoor Zwielicht mit Irrlichtern und dichterem Nebel, Aschberge Glut von unten mit Ascheregen und Rauchsäulen), dazu Wolkenschatten und Krähenschwärme. `addWeather(scene, cond, k)` zeigt die Bedingung (Schlacht voll, Feldlager mit k = 0,5): Regen mit Spritzern und Blitzen, Schlamm mit Nieselregen und nassem Glanz, dichte Nebelbänke, Mondlicht bei Nacht, Raureif am Rand und Schnee bei Frost, Eisglanz bei Glatteis, Hitzeflimmern (WebGL-Verschiebung der Hauptkamera) bei Glutsommer; Atemwölkchen bei Frost/Glatteis (`breathPuff`).
- Auswertung nach jeder Schlacht: Knopf „Auswertung ▸“ im Ergebnisfenster öffnet `showReport` (`src/scenes/battle/report.ts`) mit den Reitern Übersicht (Summen beider Seiten, Kräfteverlauf als Kurve, Dauer, Wendepunkt, Hinweise wie bester/schwächster Wert fürs Gold je Truppart), Dein Heer und Feinde (jeder Trupp einzeln, Verluste, Schaden, Erlitten, Getötet, Schaden je 100 Gold, Seiten zu 12). Rechnung in `src/core/battleReport.ts` (`battleReport`, Verlauf aus `frames` mit `TIMELINE_POINTS` Messpunkten). Nach einer Niederlage heißt der beste Trupp „Tapferster Trupp“. Das Geländefenster zeigt in der Schlacht nur echtes Gelände (`terrainInfo(..., onlySpecial)`).
- Schlachteffekte (`BattleScene`, Texturen in `src/gfx/battleFx.ts`): Vorspann mit Kinobalken, Ort, Gegner und Wetter (`playIntro`, Klick überspringt), Zeitlupe nur in der Darstellung (`slowMo`) beim ersten Zusammenprall, beim Fall eines Anführers (`leaderFell`, Lichtsäule) und beim letzten Tod (`finalTick`); Aufprall von Reitern/Streitwagen, Splitter (`splinter`), bleibende Blutspritzer, steckende Pfeile und Bolzen, Krater, Wrack mit Rauchsäule, fallengelassene Waffen und Schilde (`droppedWeapon`), Schatten unter Geschossen, Leuchten unter Anführer und Rivale; Schlussbild `endBackdrop` (Sieg: Strahlen, Funken, Banner; Niederlage: Glut, Asche, zerrissenes Banner). Effekte entfallen beim Überspringen, Zeitlupe ab 4×. Figuren: Atmen im Stand, Ausholen und Stoß (`LUNGE_MS`), Zurückzucken bei Treffern (`hitUntil`), Sturz nach hinten mit Nachfedern; Fahnen wehen (`drawFlag(..., t)` in `campaignMarks.ts`); bei Nacht und Nebel trägt jede vierte Figur eine Fackel (`torches`).
- Hauptmenü (`MenuScene`): zwei gleich große Holzkarten „Wellen-Modus“ und „Kampagne“ in der Mitte (Bild, Beschreibung, Zahlen: beste Welle bzw. Ruhm und Siege; mit Spielstand ist „Fortsetzen“ der rote Hauptknopf mit Stand darunter, „Neu“ klein mit Rückfrage; Ruhmeshalle in der Kampagnenkarte), Heere schmal an den Rändern, Fußzeile mit Feldzügen und Version (`__APP_VERSION__` aus `package.json` über `define` in `vite.config.ts`). Gemaltes Bild `ensureMenuBackdrop` in `src/gfx/menuArt.ts` (glühender Himmel, Vulkan, brennende Burg links, Orklager rechts, Ebene mit Speeren), flackernde Feuer mit Rauch (`MENU_FIRES`), Nebel, Glut, Krähen (`menuCrows`); Titel als Text mit Eisen-Blut-Verlauf, Glühen (`preFX.addGlow`) und herablaufenden Tropfen (`ensureDrip`); Kriegsbanner (`ensureWarBanner`) hinter den Heeren.
- Nebenbildschirme (`src/gfx/sceneArt.ts`): Pergament `ensureParchment`, Schriftrolle `ensureScroll`, Medaillon mit Bildnis (`ensureMedallion` + `ensureMedallionBg`, Maske), Wachssiegel `ensureSeal`, Ruhmeshalle `ensureHallBackdrop` mit Bannern `ensureHallBanner` (verhüllt = gesperrt). `CampaignSetupScene`: Pergamentkarten mit großem Bildnis vor dem Menübild. `FameScene`: Halle mit Fackeln. `EndScene`: Sieg mit Strahlen und jubelndem Heer, Niederlage mit brennendem Feld; Bilanz auf der Schriftrolle.
- Oberflächenstil (`src/gfx/ui.ts`): `panel()` als dunkles Holz mit Brettern, Eisenrahmen, Eckbeschlägen und Nieten; `button()` als Holz bzw. rot lackiert (primary) mit Eisenkante und Nieten; Symbole `icon(scene, 'gold'|'fame'|'troops'|'orders', …)` (Feldlager-Gold, Kartenleiste, Kräfteanzeige der Schlacht, Reiter „Befehle“); Szenenwechsel über `fadeTo` mit Vorhang (zwei rauchige Hälften mit Glutkante schließen sich, öffnen sich in der neuen Szene beim Ereignis `create`).
- Ton (`src/audio/`, nur Web-Audio-Synthese, keine Dateien; Entscheidung `docs/decisions/008-ton.md`): `sfx.ts` Zentrale (Lautstärken, Begrenzer, Geräusche mit Raumhall, Musik, Umgebung), `synth.ts` Klangbausteine und Instrumente (Hall aus erzeugter Impulsantwort, Metall, Stimme mit Formanten, Fläche, Chor, Blech, Streicher, Bass, Pfeife, Glocke, Trommeln), `sounds.ts` die 14 Geräusche, `music.ts` drei eigene Stücke (`menu` d-Moll, `march` Feldzug in a-Moll für Karte und Feldlager, `battle` e-Moll) mit Taktplaner `MusicPlayer`, `preview.ts` rendert offline (Test `tests/e2e/audio.spec.ts` prüft Pegel über `window.__audioPreview`; damit lassen sich auch WAV-Hörproben erzeugen). Freigabe nach dem ersten Klick, Stummschalten mit M bzw. Knopf oben links.
- `src/scenes/` – Boot, Menu, Deploy (Feldlager: anwerben, ausrüsten, aufstellen; Klick zeigt Reichweite bzw. Geländewirkung), Battle (spielt das vorberechnete Ergebnis ab), End. Die großen Szenen sind aufgeteilt: Die Klasse hält Zustand, `create` und Eingabe; Teile liegen als Funktionen `(scene, …)` in `src/scenes/deploy/` (`camp` Leiste und ☰-Menü, `selection` Trupp-Fenster, `pickers` Anwerben/Gegnerliste, `placement` Feld, Wege, Feindpläne, `shared` Maße und `profileDetail`), `src/scenes/battle/` (`playback`, `effects`, `hud`, `intro` mit Schlussbild) und `src/scenes/map/` (`region` Zeichnen, `panels` Fenster und Leiste, `intro`). Wo oben „in `DeployScene`“ usw. steht, ist der jeweilige Unterordner gemeint.

### Regeln für die Simulation

- Trupps: Fußtrupp 9 Krieger, Reiter 3. Die frühere Regel „3 Reiter so stark wie 9 Fußkrieger“ gilt nicht mehr (Wunsch des Nutzers); die Reiterwerte legt der Nutzer in der Archetypen-Tabelle fest. Rüstung bremst Reiterhiebe mit 3 statt 2 je Punkt.

- Nur Ganzzahlen (Milli-Kacheln, `SCALE = 1000`), fester Takt mit 20 Ticks/s. Kein `Math.random`, keine Gleitkommazahlen in der Logik. Wurzeln über `isqrt`.
- Zufall nur über `Rng` (mulberry32) mit Seed. Schaden wird pro Tick gesammelt und gleichzeitig angewendet.
- Nach Änderungen an `src/core/` oder `src/content/` muss `npm test` grün bleiben.
- Spielstände: siehe Abschnitt „Spielstände“ oben und Entscheidung 004. Beispiel-Spielstände je Version in `tests/fixtures/savegames/`, Tests in `tests/unit/save.test.ts` und `tests/e2e/saves.spec.ts`. Die frühere Regel „jedes Update löscht alle Spielstände“ gilt nicht mehr.
