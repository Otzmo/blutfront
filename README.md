# Blutfront

Ein Auto-Battler mit Roguelike-Elementen in düsterer Fantasy: Menschen gegen Orks.
Du wirbst im Feldlager Trupps an, stellst sie auf und gibst ihnen Befehle. Die Schlacht läuft dann von selbst ab.

**Online spielen:** https://otzmo.github.io/blutfront/

## Das Spiel

- **Kampagne:** Du führst einen eigenen Helden durch drei Regionen, zufällig gezogen aus acht. Auf der Karte wählst du deinen Weg über Schlachten, Dörfer, Ereignisse und Relikte bis zur Festung deines Rivalen. Verluste bleiben, Überlebende werden zu Veteranen. Ruhm schaltet in der Ruhmeshalle Neues frei.
- **Wellen-Modus:** Endlose Schlachten gegen immer stärkere Gegner. Das Spiel merkt sich die höchste Welle.
- **Neun Trupparten**, vom Schildwall bis zur Steinschleuder. Orks haben dieselben Einheiten unter anderen Namen.
- **Befehle:** Vorrücken, Halten, Abwarten, Flanke (auch mit selbst gezeichnetem Weg), Auf Reichweite. Angegriffen wird immer der nächste Feind.
- **Gelände und Wetter** verändern jede Schlacht. Das Schlachtfeld hat 12 × 12 Felder.
- Spielbar mit Maus, Tastatur, Controller und auf dem Handy, in sechs Sprachen. Das Kriegshandbuch im Spiel (F1) erklärt alle Regeln.

## Starten

```bash
npm install
npm run dev             # Entwicklungsserver
npm test                # Regeltests
npm run build           # fertige Browser-Version in dist/
npm run check           # alle Prüfungen, auch die Tests im echten Browser
npm run electron:start  # Desktop-App (vorher build und electron:compile)
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/core/` | Spielregeln ohne Grafik. Einstieg in die Schlachtberechnung: `simulate.ts` |
| `src/content/` | Spieldaten: Trupparten, Banner, Wetter, Relikte, Ereignisse |
| `src/scenes/` | Bildschirme: Menü, Karte, Feldlager, Schlacht, Ruhmeshalle |
| `src/gfx/`, `src/audio/` | Grafik und Ton, vollständig im Programm erzeugt |
| `src/input/`, `src/platform/`, `src/i18n/` | Eingabe, Speichern, Sprachen |
| `electron/` | Desktop-App |
| `tests/` | Regeltests und Tests im echten Browser |

So läuft eine Schlacht: Die Simulation berechnet sie in einem Hintergrund-Prozess vollständig voraus, nur mit ganzen Zahlen und festem Zufall. Gleiche Aufstellung und gleicher Startwert ergeben immer denselben Verlauf. Danach spielt die Darstellung ihn ab.

## Weiterlesen

- [docs/stand.md](docs/stand.md): jedes System im Einzelnen, mit den zuständigen Dateien
- [docs/architecture.md](docs/architecture.md): Schichten und technische Regeln
- [docs/decisions/](docs/decisions/): wichtige Entscheidungen mit Begründung
- [docs/kampagne-konzept.md](docs/kampagne-konzept.md): Konzept und Zahlen der Kampagne

Jede Änderung wird auf GitHub automatisch geprüft. Nur wenn alle Prüfungen bestehen, geht ein Stand von `main` online.
