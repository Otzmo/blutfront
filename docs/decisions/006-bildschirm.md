# 006 – Bildschirm: feste Auflösung, schwarze Ränder, Vollbild

## Kontext

Steam-Spieler nutzen Full HD, das Steam Deck (1280×800, 16:10) und Breitbild (21:9). Das Spiel ist für eine feste
Fläche von 1280×720 (16:9) gezeichnet; Felder, Fenster und Leisten sind darauf ausgelegt.

## Entscheidung

- Feste Spielfläche 1280×720, Phaser skaliert sie mit `Scale.FIT` auf das Fenster und zentriert sie. Andere
  Seitenverhältnisse bekommen schwarze Ränder (oben/unten beim Deck, links/rechts bei 21:9). Nichts wird abgeschnitten.
- Vollbild über `src/platform/display.ts`: in der Desktop-App über das Fenster (`DesktopBridge.setFullscreen`),
  im Browser über die Fullscreen-API (nur direkt nach Klick oder Taste erlaubt). Knopf „Vollbild“/„Fenster“ im
  Hauptmenü; die Wahl steht in den Einstellungen (`fullscreen`, optional) und gilt in der Desktop-App beim Start.
- Prüfung: `tests/e2e/screens.spec.ts` lädt Hauptmenü und Feldlager in 1920×1080, 1280×800 und 2560×1080, prüft,
  dass die Spielfläche ganz sichtbar, mittig und 16:9 ist, und legt Bilder unter `test-results/` ab; ein weiterer
  Test schaltet Vollbild ein und aus.

## Alternativen

- Spielfläche an das Seitenverhältnis anpassen (mehr Feld bei 21:9): jede Szene müsste ihr Layout neu berechnen.
- Ränder mit Bild füllen statt schwarz: später möglich, ändert nichts an der Logik.

## Folgen

- Auf dem Steam Deck läuft das Spiel 1:1 (Faktor 1,0) mit 40 Bildpunkten Rand oben und unten.
- Die kleinsten Texte (13 Bildpunkte, z. B. Fußzeile) sind auf dem Deck lesbar, aber klein. Größere Schrift wäre eine
  Gestaltungsfrage für den Projektinhaber.
