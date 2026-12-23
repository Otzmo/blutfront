# 010 – Lizenztexte im Spiel, GPL-Teil aus Phaser entfernt

Datum: 23. Dezember 2026

## Kontext

Das Spiel liefert fremde Bausteine mit aus (Phaser, EventEmitter3, Zod, Electron, die Schriften Cinzel und EB Garamond). Ihre Lizenzen verlangen, dass Urheber und Lizenztext dabei sind. In Phaser stecken außerdem weitere fremde Teile. Einer davon, `rvfc-polyfill` (Ersatzfunktion für Videos), steht laut seinem Paket und Repository unter der GPL 3.0. Die GPL würde verlangen, den Quelltext des verkauften Spiels offenzulegen.

## Entscheidung

- Fenster „Lizenzen“ in den Einstellungen (`src/gfx/licenses.ts`), Texte im englischen Original in `src/content/licenses/`, Liste in `src/content/licenses.ts`.
- Teile in Phaser gesammelt in `phaser-parts.txt`, ermittelt aus den Hinweisen in `phaser/dist/phaser.js`, Lizenztexte aus den Originalprojekten.
- `vite.config.ts` schneidet `rvfc-polyfill` beim Build aus Phaser heraus. Das Spiel zeigt keine Videos. Fehlt die Stelle nach einem Update, bricht der Build ab.

## Alternativen

- Nur eine Textdatei neben dem Spiel: in der Browser-Version nicht auffindbar.
- GPL-Teil drinlassen: Risiko beim Verkauf ohne jeden Nutzen.

## Folgen

- Neuer ausgelieferter Baustein: Eintrag in `src/content/licenses.ts` und in der Lizenzliste.
- Update eines Bausteins: `tests/unit/licenses.test.ts` meldet geänderte Texte. Bei Phaser zusätzlich nach neuen fremden Teilen suchen und `phaser-parts.txt` anpassen.
- Sollte das Spiel je Videos über Phaser abspielen, fehlt die Ersatzfunktion in sehr alten Browsern.
- Nicht im Original geprüft: der Lizenztext von Gavin Kistner (Seite nicht erreichbar, nur Urheber und Link übernommen, wie in Matter.js) und die Copyright-Zeile von klasse/vecmath (die Pakete nennen nur „BSD-2-Clause“).
- Das ist keine Rechtsberatung.
