# Blutfront

Ein Auto-Battler mit Roguelike-Elementen für den Browser, im Dark-Fantasy-Stil: Menschen gegen Orks.
Du stellst dein Heer auf einem Raster auf, danach kämpfen die Einheiten selbstständig.
Ein Feldzug hat 10 Wellen mit Bossen in Welle 5 und 10. Nach jedem Sieg wählst du eine von drei Belohnungen.

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # statischer Build in dist/
npm test           # Determinismus-Tests der Simulation
npm run balance    # automatische Balance-Durchläufe
```

## Online spielen

Bei jedem Push auf `main` baut eine GitHub Action das Spiel und veröffentlicht es über GitHub Pages:
https://otzmo.github.io/blutfront/

## Aufbau

- `src/sim/`: deterministische Kampfsimulation ohne Phaser.
  Sie rechnet nur mit Ganzzahlen, läuft mit festem Takt von 20 Ticks pro Sekunde
  und nutzt einen eigenen Zufallsgenerator mit Seed. Ein Web Worker rechnet den Kampf komplett vorab.
- `src/game/`: Logik des Feldzugs, also Wellen-Generator, Belohnungen, Auto-Aufstellung und Speicherstand.
- `src/gfx/`: isometrische Projektion und Grafiken, die zur Laufzeit per Canvas gezeichnet werden.
- `src/scenes/`: Phaser-Szenen für Menü, Aufstellung, Schlacht, Beute und Ende.

Der Spielstand liegt im `localStorage` des Browsers.
