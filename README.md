# Blutfront

Ein Auto-Battler mit Roguelike-Elementen für den Browser, im Dark-Fantasy-Stil: Menschen gegen Orks.
Im Feldlager wirbst du mit Gold Fußtruppen, Reiter und Kriegsgerät an und rüstest jeden Trupp mit Nahkampfwaffe, optionaler Fernkampfwaffe, Rüstung und wahlweise Schild oder Zweitwaffe aus.
Wird ein Schützentrupp im Nahkampf angegriffen, wechselt der ganze Trupp auf seine Nahkampfwaffe.
Danach stellst du das Heer auf einem Raster auf, und die Einheiten kämpfen selbstständig.
Jedem Trupp kannst du vorher Befehle geben: welche Feinde er zuerst angreift (bevorzugt oder „nur dieses Ziel“) und wie er sich bewegt (vorrücken, halten mit oder ohne Verfolgen, abwarten 5/10/15 s oder bis ein Feind nah ist, Flanke, auf Reichweite bleiben). Ein Pfeil auf dem Feld zeigt, was der gewählte Trupp vorhat.
Befehle stehen als kleine Abzeichen über den Trupps. Ab Welle 2 gibt auch der Gegner seinen Trupps Befehle, und ab Welle 3 stellt er sein Heer gegen dein zuletzt siegreiches Heer auf.
Mehrere Trupps wählst du mit Umschalt+Klick oder einem Rahmen und verschiebst oder befehligst sie gemeinsam. „Rückgängig“ (Strg+Z) nimmt die letzten Schritte im Feldlager zurück.
Mehrere Trupps lassen sich zu einem Verband zusammenschließen (bis zu 6). Kombinierbare Verhalten: Beistand (wird einer angegriffen, auch beschossen, greifen alle den Angreifer an), Geschlossen vorrücken und Gemeinsames Ziel. Sobald ein Trupp des Verbands kämpft, endet das Abwarten für alle. Ein einzelner Trupp kann außerdem Leibwache für einen anderen sein. Der Gegner nutzt Verbände und Leibwachen ab Welle 3.
In der Schlacht zeigt ein Klick auf eine Figur ihren Trupp mit Befehl und Verlusten. Das Kriegshandbuch („?“) erklärt alle Regeln.
In der Schlacht zoomst du mit dem Mausrad oder +/− und verschiebst die Ansicht durch Ziehen. Ein Ring unter jeder Figur zeigt, zu welchem Heer sie gehört (gold: deins, rot: Feind).
Auf Touch-Geräten zeigt der erste Tipp auf einen Knopf mit Erklärung die Vorschau, der zweite führt ihn aus.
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
- `src/gfx/`: Ansicht schräg von vorn (eigenes Heer links, Gegner rechts) und Grafiken, die zur Laufzeit per Canvas gezeichnet werden.
  Jede Figur wird aus Körper, Rüstung und Waffe zusammengesetzt, für Menschen und Orks getrennt.
- `src/scenes/`: Phaser-Szenen für Menü, Feldlager, Schlacht und Ende.

Der Spielstand liegt im `localStorage` des Browsers.
