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

## Ergänzung Dezember 2026: Bild in echter Bildschirmauflösung

Bis dahin wurde das Bild mit 1280×720 gemalt und vergrößert; auf Full HD war alles unscharf.

- Die Logik bleibt bei 1280×720. Nur die Zeichenfläche dahinter hat jetzt so viele Bildpunkte wie die Anzeige:
  Faktor 1 bis 2 (höchstens 2560×1440), auf dem Handy bis 1,5. Berechnung `src/gfx/hiresMath.ts`, Umsetzung
  `src/gfx/hires.ts` (`installHires` vor dem Start, `fitHires` bei jeder Größenänderung).
- Phaser 3 kann das nicht selbst. Der Faktor wird zwischen Phaser und WebGL eingeschoben (`viewport`, `scissor`,
  `bindFramebuffer`), damit keine Szene etwas davon wissen muss. Bei einem Phaser-Update ist diese Datei zu prüfen.
- Texte bekommen den Faktor als `resolution`. Gemalte Bilder (`createCanvas`) sind doppelt so fein, wenn der Bildschirm
  breiter als 1280 Bildpunkte ist; ihre Maße melden sie weiter in Spielpunkten. Ausnahmen (Figuren mit eigener
  Auflösung, weiche Lichtflächen) stehen in `COARSE`. `ctx.shadowBlur` misst in echten Bildpunkten und muss mit
  `ctx.getTransform().a` malgenommen werden.
- `preFX` auf einzelnen Objekten verträgt sich damit nicht (Bild wird abgeschnitten); stattdessen fertig gemalte Bilder nutzen.
- Drei Grafikstufen (Einstellung „Grafik“, `quality`): hoch (Faktor bis 2, Handy 1,5), mittel (bis 1,25, 60 % der Teilchen,
  halber Nebel), niedrig (1, 35 % der Teilchen, ohne Wolkenschatten, Zier-Nebel, Krähen und Hitzeflimmern). Wetter,
  Treffer und Ringe bleiben auf jeder Stufe sichtbar. Start ist hoch.
- Läuft das Spiel 5 Sekunden lang unter 38 Bildern je Sekunde, sinkt die Stufe um eins (`watchHires`, Protokolleintrag,
  Hinweis in den Einstellungen). Das wird nicht gespeichert: Beim nächsten Start gilt wieder die Einstellung.

## Alternativen

- Alle Szenen auf 1920×1080 umrechnen: jede Zahl im Layout müsste sich ändern, und auf dem Steam Deck wäre es zu fein.
- Spielfläche an das Seitenverhältnis anpassen (mehr Feld bei 21:9): jede Szene müsste ihr Layout neu berechnen.
- Ränder mit Bild füllen statt schwarz: später möglich, ändert nichts an der Logik.

## Folgen

- Auf dem Steam Deck läuft das Spiel 1:1 (Faktor 1,0) mit 40 Bildpunkten Rand oben und unten.
- Die kleinsten Texte (13 Bildpunkte, z. B. Fußzeile) sind auf dem Deck lesbar, aber klein. Größere Schrift wäre eine
  Gestaltungsfrage für den Projektinhaber.
