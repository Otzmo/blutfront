# Architektur

Gehört nach `docs/architecture.md`. Ergänzt die Regeln in `CLAUDE.md`.
Bei Widersprüchen gilt `CLAUDE.md`. Änderungen an dieser Architektur als Entscheidung in `docs/decisions/` festhalten.

## 1. Ziel

Kommerzielles 2D-Spiel für Steam. Anforderungen, die von Anfang an gelten:

- Läuft stabil als Desktop-App (Electron) auf Windows und Steam Deck/Linux.
- Vollständig mit Controller spielbar.
- Sechs Sprachen: Deutsch (Vorlage), Englisch, Französisch, Spanisch, Russisch, Chinesisch (vereinfacht). Eine weitere Sprache braucht eine Datei in `src/i18n/` und einen Eintrag in `LANGS`.
- Spielstände überleben Updates.
- Spiellogik ist automatisch testbar, ohne Grafik.

## 2. Schichten

| Schicht | Ordner | Aufgabe | Darf nutzen |
|---|---|---|---|
| Core | `src/core/` | Regeln, Zustand, Berechnungen, Simulation | nur sich selbst, `src/content/` (Typen) |
| Content | `src/content/` | Spieldaten + Zod-Schemas | Zod |
| Presentation | `src/scenes/` | Phaser-Szenen, Sprites, Animation, Kamera, Effekte | Core, Content, Input, Assets |
| UI | `src/ui/` | Menüs, HUD, Einstellungen, Dialoge (HTML/CSS) | Core (lesend), Input, i18n |
| Input | `src/input/` | Tastatur, Maus, Controller → Spielaktionen | Browser-APIs |
| Platform | `src/platform/` | Speichern, Einstellungen, Logging, Steam | Electron-Bridge, Zod |
| i18n | `src/i18n/` | Übersetzungen und Textzugriff | – |

Abhängigkeiten zeigen nur nach innen: Presentation/UI → Core, nie umgekehrt.
Core meldet Ereignisse (z. B. `unitDied`, `levelCompleted`), Presentation und UI reagieren darauf.

## 3. Ordnerstruktur

```text
/
├── CLAUDE.md
├── docs/
│   ├── architecture.md
│   └── decisions/            # Architekturentscheidungen (ADR)
├── electron/
│   ├── main.ts               # Electron-Hauptprozess, Fenster, Steam-Init
│   └── preload.ts            # sichere Brücke zwischen Spiel und System
├── public/assets/
│   ├── images/
│   ├── audio/
│   └── fonts/
├── assets-licenses.md        # Herkunft und Lizenz jeder fremden Datei
├── src/
│   ├── core/
│   ├── content/
│   ├── scenes/
│   ├── ui/
│   ├── input/
│   ├── platform/
│   ├── i18n/
│   │   ├── de.json
│   │   ├── en.json
│   │   ├── fr.json, es.json, ru.json
│   │   └── zh.json
│   └── main.ts
└── tests/
    ├── unit/                 # optional, sonst Tests neben dem Code (*.test.ts)
    ├── fixtures/savegames/   # alte Beispiel-Spielstände je Version
    └── e2e/                  # Playwright
```

Neue Ordner nur, wenn ein bestehender eindeutig nicht passt.

## 4. Spielschleife

- Logik läuft mit festem Takt: 60 Updates pro Sekunde (Fixed Timestep), unabhängig von der Bildrate.
- Darstellung interpoliert zwischen Logik-Schritten.
- Ein zentraler, seedbarer Zufallsgenerator in `src/core/random.ts`. `Math.random()` ist im Core verboten.
- Gleicher Seed + gleiche Eingaben = gleiches Ergebnis. Darauf bauen Tests und Fehlersuche auf.

## 5. Phaser

- Standard für Spiele mit Echtzeit-Spielfeld, Animationen, Kamera oder Physik.
- Für rein menü-, karten- oder textbasierte Spiele: nur HTML/CSS bzw. Canvas. Entscheidung zu Projektbeginn in `docs/decisions/001-darstellung.md` festhalten.
- Phaser-Physik nur für Darstellung und einfache Kollisionen. Spielentscheidende Regeln (Schaden, Treffer, Siegbedingungen) liegen im Core.

## 6. Eingabe

- Alle Eingaben werden auf Aktionen abgebildet (z. B. `confirm`, `cancel`, `moveLeft`, `pause`).
- Unterstützt: Tastatur, Maus, Controller (Gamepad API, Xbox- und PlayStation-Layout).
- Tastenbelegung ist in den Einstellungen änderbar.
- Alle Menüs sind ohne Maus bedienbar (Fokus sichtbar, Navigation per Steuerkreuz).
- Angezeigte Tastensymbole passen sich dem zuletzt genutzten Gerät an.

## 7. Darstellung und Auflösung

- Feste interne Auflösung, Skalierung auf das Fenster mit Letterboxing.
- Getestete Seitenverhältnisse: 16:9, 16:10 (Steam Deck 1280×800), 21:9.
- Fenstermodus und Vollbild, umschaltbar in den Einstellungen.
- Text auf dem Steam Deck lesbar (Mindestgröße bei 1280×800 prüfen).

## 8. Texte und Sprachen

- Keine sichtbaren Texte im Code. Zugriff nur über Schlüssel, z. B. `t('menu.start')`.
- Fehlender Schlüssel = Fehler im Test, nicht stillschweigend leerer Text.
- Ein Test prüft, dass alle Sprachdateien dieselben Schlüssel und Platzhalter wie `de.json` haben.
- Layouts vertragen 30 % längere Texte (Deutsch ist oft länger).

## 9. Spielstände und Einstellungen

- Speicherort: Electron-Benutzerordner (`app.getPath('userData')`), im Browser `localStorage` als Ersatz.
- Format: JSON mit `version`, validiert mit Zod beim Laden.
- Speichern atomar: erst temporäre Datei schreiben, dann umbenennen. Vorherigen Stand als Backup behalten.
- Migrationen: `migrate_v1_to_v2`, `migrate_v2_to_v3` … nacheinander ausführen. Jede Version hat einen Beispiel-Spielstand in `tests/fixtures/savegames/` und einen Test.
- Beschädigter Spielstand: Backup laden, Spieler informieren, Fehler loggen. Nie stillschweigend neu beginnen.
- Steam Cloud: Speicherordner so wählen, dass Steam Auto-Cloud ihn synchronisieren kann.

## 10. Steam-Anbindung

- Über `steamworks.js` im Electron-Hauptprozess, Zugriff aus dem Spiel nur über `src/platform/steam`.
- Das Spiel muss ohne Steam lauffähig bleiben (Browser, Tests): Steam-Funktionen dann als Platzhalter ohne Wirkung, mit Logeintrag.
- Achievements und Statistiken zentral in `src/content/achievements` definieren.
- Steam-App-ID und Zugangsdaten nie im Repository. Nutzung über Umgebungsvariablen bzw. lokale, ignorierte Dateien.
- Steam-Overlay und Controller-Konfiguration früh auf echter Hardware testen, nicht erst vor Release.

## 11. Logging und Absturzberichte

- Logdatei im Benutzerordner, rotierend (maximale Größe begrenzt).
- Inhalt: Spielversion, Betriebssystem, Zeit, Fehler mit Stacktrace. Keine persönlichen Daten.
- Menüpunkt „Logordner öffnen“, damit Spieler Logs an den Support schicken können.
- Unbehandelte Fehler: Log schreiben, verständlichen Fehlerbildschirm zeigen, Spielstand nicht überschreiben.

## 12. Assets

- Nur Dateien mit geklärter, kommerziell nutzbarer Lizenz.
- Jede fremde oder KI-generierte Datei mit Quelle, Lizenz und Datum in `assets-licenses.md` eintragen.
- Dateinamen: Kleinbuchstaben, Bindestriche, kein Leerzeichen (`player-idle.png`).
- Sprites als Spritesheets/Atlas bündeln. Audio als `.ogg`, zusätzlich `.m4a` nur bei Bedarf.

## 13. Tests

| Art | Werkzeug | Was |
|---|---|---|
| Unit | Vitest | Core-Logik, Berechnungen, Migrationen, Content-Validierung, i18n-Schlüssel |
| Smoke/E2E | Playwright | Spiel startet, Hauptmenü erscheint, neues Spiel startbar, Speichern/Laden, Einstellungen, Sprache wechseln |
| Visuell | Playwright-Screenshots | Hauptbildschirme in 1920×1080 und 1280×800 |
| Manuell | Projektinhaber | Spielspaß, Schwierigkeit, Gefühl der Steuerung |

Claude Code nutzt Playwright-Screenshots, um selbst zu prüfen, ob Bildschirme korrekt aussehen.

## 14. Leistung

- Ziel: stabile 60 FPS auf dem Steam Deck.
- Keine Objekterzeugung pro Frame in heißen Schleifen. Häufige Objekte wiederverwenden (Pooling).
- Bei Leistungsproblemen erst messen, dann optimieren.

## 15. Build und Veröffentlichung

- `npm run build` erzeugt die Browser-Version, `npm run electron:build` die Desktop-Builds.
- Versionsnummer nach Schema `MAJOR.MINOR.PATCH`, sichtbar im Hauptmenü und im Log.
- Vor jedem Release: `npm run check`, Desktop-Build starten, Smoke-Test auf Windows und Steam Deck, alter Spielstand lädt.
- Hochladen zu Steam erfolgt erst nach ausdrücklicher Freigabe durch den Projektinhaber.
