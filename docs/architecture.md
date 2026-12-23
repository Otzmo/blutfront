# Architektur

Ergänzt die Regeln in `CLAUDE.md`. Was es im Spiel gibt und wo es steht: `docs/stand.md`.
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
| Core | `src/core/` | Regeln, Zustand, Berechnungen, Simulation | nur sich selbst, `src/content/`, Zod |
| Content | `src/content/` | Spieldaten + Zod-Schemas | Zod |
| Szenen | `src/scenes/` | Bildschirme: Ablauf, Bedienung, Animation | alle anderen Ordner |
| Grafik | `src/gfx/` | Gemalte Bilder, Oberfläche (Knöpfe, Fenster), Texte zu Spieldaten | alles außer Szenen |
| Ton | `src/audio/` | Musik und Geräusche, im Programm erzeugt | Browser-APIs |
| UI | `src/ui/` | Fehlerbildschirm (HTML) | Platform |
| Input | `src/input/` | Tastatur, Maus, Controller → Spielaktionen | Browser-APIs |
| Platform | `src/platform/` | Speichern, Einstellungen, Logging, Steam, Rechen-Worker | Core, Electron-Brücke, Zod |
| i18n | `src/i18n/` | Übersetzungen und Textzugriff | – |

Abhängigkeiten zeigen nur nach innen: Szenen und Grafik → Core, nie umgekehrt.
Die Simulation berechnet eine Schlacht im Voraus und liefert den ganzen Verlauf samt Ereignissen; die Szene spielt ihn ab.
Die wichtigsten Grenzen prüft `tests/unit/architecture.test.ts`.

## 3. Ordnerstruktur

```text
/
├── CLAUDE.md                 # Arbeitsregeln
├── docs/
│   ├── architecture.md       # diese Datei
│   ├── stand.md              # jedes System: Verhalten, Wünsche, Dateien
│   ├── kampagne-konzept.md
│   ├── balancing-anleitung.md # so entsteht ein Balancing-System für einen Spielteil
│   ├── nicht-gewollt.md      # was der Projektinhaber bewusst nicht will
│   ├── assets-licenses.md    # Herkunft und Lizenzen aller Dateien
│   ├── steam-checkliste.md   # vor jeder Version für Steam
│   └── decisions/            # Entscheidungen mit Begründung
├── electron/                 # Desktop-App: Fenster, Dateien, Brücke zum Spiel
├── public/                   # Icons und App-Beschreibung (keine weiteren Bild- oder Tondateien)
├── scripts/                  # Messungen (Balance, Gegner-KI)
├── src/                      # siehe Tabelle oben, Start in main.ts
└── tests/
    ├── unit/                 # Regeltests (Vitest)
    ├── fixtures/             # alte Spielstände je Version, Beispiel-Schlachten
    └── e2e/                  # Tests im echten Browser (Playwright)
```

Neue Ordner nur, wenn ein bestehender eindeutig nicht passt.

## 4. Spielschleife

- Die Simulation rechnet mit festem Takt: 20 Schritte pro Sekunde, unabhängig von der Bildrate (`docs/decisions/002-simulationstakt.md`).
- Die Darstellung interpoliert zwischen den Schritten und läuft mit der Bildrate des Geräts.
- Ein zentraler, seedbarer Zufallsgenerator in `src/core/rng.ts`. `Math.random()` ist im Core verboten.
- Gleicher Seed + gleiche Eingaben = gleiches Ergebnis. Darauf bauen Tests und Fehlersuche auf.

## 5. Phaser

- Standard für Spiele mit Echtzeit-Spielfeld, Animationen, Kamera oder Physik.
- Auch Menüs und Anzeigen sind in Phaser gebaut (`docs/decisions/001-darstellung.md`).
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
- Kein Knopf dafür im Menü (Wunsch des Nutzers). Bei einem Fehler lässt sich das Protokoll im Fehlerbildschirm kopieren.
- Unbehandelte Fehler: Log schreiben, verständlichen Fehlerbildschirm zeigen, Spielstand nicht überschreiben.

## 12. Assets

- Nur Dateien mit geklärter, kommerziell nutzbarer Lizenz.
- Jede fremde oder KI-generierte Datei mit Quelle, Lizenz und Datum in `docs/assets-licenses.md` eintragen, ebenso jedes Paket, das im Spiel ausgeliefert wird. Unklares dort als offen markieren, nie raten.
- Grafik und Ton entstehen im Programm (`src/gfx/`, `src/audio/`), es gibt keine Bild- oder Tondateien außer den App-Symbolen. Die folgenden Punkte gelten nur, falls doch Dateien dazukommen:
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

### Bildschirm-Prüfung

Pflicht für jeden neuen oder geänderten Bildschirm und jedes Fenster. Grund: Die große Prüfung im Dezember 2026 fand einen Absturz und mehrere unlesbare Stellen, die nur unter diesen Bedingungen auftraten.

1. **Sprachen:** alle sechs, kein Text läuft über Fenster, Karte oder Knopf und keiner fehlt.
2. **Größte Schrift:** 130 % (`textSize: 130`), auch zusammen mit den Sprachen.
3. **Handy:** mit `?handy=1` im kleinen Querformat, ebenfalls in allen Sprachen.
4. **Offene Fenster beim Bildschirmwechsel:** Einstellungen, Steuerung und Handbuch öffnen und offen lassen, während die Szene wechselt (z. B. beim Marsch auf der Karte). Danach Ton, Sprache, Schrift und Grafikstufe ändern: kein Fehler.
5. **Volle Werte:** langes Heer, große Zahlen, lange Namen, viele Siege, nicht nur der frische Spielstand.
6. **Eingabe:** Maus, Tastatur und Controller (Q/E bzw. LB/RB wirken nur im obersten Fenster); mehrfaches schnelles Klicken löst nichts doppelt aus.

Was davon ein Fehler war oder leicht kaputtgeht, bekommt einen dauerhaften Playwright-Test (Beispiele: `tests/e2e/pruefung.spec.ts`, `tests/e2e/language.spec.ts`). Den Rest reicht es einmal mit Screenshots anzusehen.

## 14. Leistung

- Ziel: stabile 60 FPS auf dem Steam Deck.
- Keine Objekterzeugung pro Frame in heißen Schleifen. Häufige Objekte wiederverwenden (Pooling).
- Bei Leistungsproblemen erst messen, dann optimieren.

## 15. Build und Veröffentlichung

- `npm run build` erzeugt die Browser-Version, `npm run electron:build` die Desktop-Builds.
- Versionsnummer nach Schema `MAJOR.MINOR.PATCH`, sichtbar im Log, nicht im Hauptmenü (Wunsch des Nutzers).
- Vor jeder Version für Steam: `docs/steam-checkliste.md` vollständig abarbeiten.
- Hochladen zu Steam erfolgt erst nach ausdrücklicher Freigabe durch den Projektinhaber.
