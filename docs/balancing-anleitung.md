# Ein Balancing-System erstellen

Anleitung für jeden Spielteil, der ein eigenes Balancing braucht, zum Beispiel den Wellen-Modus.
Für die Kampagne gibt es das System schon: `docs/decisions/009-balancing.md`. Sie dient hier als Beispiel.

**Nur auf ausdrücklichen Auftrag des Projektinhabers**, sowohl das Bauen als auch jede Messung.
Jeder Spielteil bekommt sein eigenes System mit eigenen Zielen. Ein Auftrag gilt nur für den genannten Teil.

## 1. Ziele festlegen, bevor gemessen wird

Mit dem Projektinhaber klären und aufschreiben. Ohne Ziele keine Messung.

- **Messgröße:** eine Zahl, die er versteht. Kampagne: Siegquote. Wellen-Modus: zum Beispiel die erreichte Welle.
- **Zielwert je Fall:** jede Schwierigkeitsstufe, dazu Anfänger und Spieler mit allen Freischaltungen, falls es im Spielteil welche gibt.
- **Spanne:** wie weit das Ergebnis abweichen darf (Kampagne ±5 Punkte). Was darin liegt, bleibt, wie es ist.

Nur der Projektinhaber verschiebt Ziele.

## 2. Erlaubte Stellschrauben festlegen

- Eine **Hauptschraube**, die alles gleichmäßig leichter oder schwerer macht (Kampagne: Gegnergold).
- Wenige **Nebenschrauben** für einzelne Ausreißer (Kampagne: Stärke und Ruhmpreis der Freischaltungen, bei Trupparten nur der Preis).
- Eine Liste der Werte, die **auch in anderen Spielteilen wirken**. Sie werden nicht ohne Rückfrage geändert.

## 3. Einen festen Messbefehl bauen

Ein Befehl `npm run balance:<spielteil>`, Skript in `scripts/`. Vorhandenes erweitern, nicht neu daneben bauen (`scripts/campaignBalance.ts`, für die Wellen `scripts/balance.ts`).

- Misst immer **alle Fälle** aus Schritt 1 in einem Lauf, nicht nur den, um den es gerade geht.
- Der Bot spielt mit dem, was **echte Spieler haben** (Boni, Freischaltungen), mit derselben KI wie die Gegner und ohne Vorwissen über den Ausgang.
- **Feste Startzahlen:** gleiche Werte ergeben immer dasselbe Ergebnis. Andere Startzahlen sind für die Gegenprobe wählbar.
- **Genug Läufe**, damit der Zufall kleiner ist als die Spanne. Eine Siegquote schwankt bei 400 Läufen um etwa 5 Punkte.
- Ausgabe als Tabelle mit **Ampel** gegen die Ziele. Die Ziele stehen einmal im Skript und gleich in der Entscheidung.
- Neue Werte der Hauptschraube lassen sich als Option ausprobieren, ohne Spieldaten zu ändern.
- Ein kleiner Probelauf ohne Ampel zeigt nur, ob der Befehl läuft. Seine Zahlen werden nicht gemeldet.

## 4. Die feste Reihenfolge bei jedem Auftrag

1. **Vorher messen.** Alles grün: nichts ändern, Tabelle melden, fertig.
2. **Zuerst Ausreißer** mit den Nebenschrauben angleichen.
3. **Danach nur noch die Hauptschraube**, erst als Option ausprobieren, dann eintragen.
4. **Gegenprobe** mit anderen Startzahlen.
5. **Eine Tabelle vorher/nachher** an den Projektinhaber. Er entscheidet einmal mit Ja oder Nein.
6. Die gültigen Zahlen in der Doku festhalten.

Gebalanct wird gesammelt: neue Inhalte erst fertig bauen, dann einmal messen, nicht nach jeder Änderung.

## 5. Das Gefühl des Projektinhabers zählt mehr als der Bot

Der Bot spielt einfacher als ein Mensch. Sagt der Projektinhaber „zu leicht“ oder „zu schwer“, wird das **Ziel** verschoben, nicht ein einzelner Wert.

## 6. Festhalten

- Neue Entscheidung `docs/decisions/NNN-balancing-<spielteil>.md` mit Zielen, Stellschrauben, Befehl und Ablauf.
- Befehl in die Tabelle in `CLAUDE.md`, Abschnitt in `docs/stand.md`.

## Stand

| Spielteil | System | Was fehlt |
|---|---|---|
| Kampagne | fertig, Entscheidung 009 | – |
| Wellen-Modus | nur ein Messbefehl ohne Ziele und Ampel (`npm run balance`) | Auftrag und Ziele des Projektinhabers |
