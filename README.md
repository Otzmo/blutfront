# Blutfront

Ein Auto-Battler mit Roguelike-Elementen für den Browser, im Dark-Fantasy-Stil: Menschen gegen Orks.
Im Feldlager wirbst du mit Gold Fußtruppen, Reiter und Kriegsgerät an und rüstest jeden Trupp mit Nahkampfwaffe, optionaler Fernkampfwaffe und Rüstung aus.
Wird ein Schützentrupp im Nahkampf angegriffen, wechselt der ganze Trupp auf seine Nahkampfwaffe.
Danach stellst du das Heer auf einem Raster auf, und die Einheiten kämpfen selbstständig.
Jedem Trupp kannst du vorher Befehle geben: welche Feinde er zuerst angreift (streng oder bevorzugt) und wie er sich bewegt (vorrücken, halten, warten, Hinterhalt, Abstand halten, Flanke, Stellung halten).
Die Wellen gehen endlos weiter. Jeder Sieg bringt Gold, der Gegner wird jede Welle etwas stärker,
und das Spiel merkt sich die höchste erreichte Welle. Die Karte hat 12 × 12 Felder mit je 3 Reihen pro Heer und 6 Reihen Niemandsland. Je ein 3×3-Stück Wald, Sumpf, Hügel und Ruinen liegt an zufälliger Stelle und verändert jeden Kampf.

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
- `src/game/`: Logik des Feldzugs, also Gold und Ausrüstung, Wellen-Generator, Auto-Aufstellung und Speicherstand.
- `src/gfx/`: isometrische Projektion und Grafiken, die zur Laufzeit per Canvas gezeichnet werden.
  Jede Figur wird aus Körper, Rüstung und Waffe zusammengesetzt, für Menschen und Orks getrennt.
- `src/scenes/`: Phaser-Szenen für Menü, Feldlager, Schlacht und Ende.

Der Spielstand liegt im `localStorage` des Browsers.
