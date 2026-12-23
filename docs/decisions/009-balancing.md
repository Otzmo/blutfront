# 009 – Fester Ablauf fürs Balancing

**Kontext:** Das Balancing war ein Hin und Her. Die Ziele kamen nach und nach dazu, und gemessen wurde anfangs ohne Heldenboni und Relikte, die echte Spieler haben. Der Projektinhaber will ein festes System (22. Dezember 2026).

**Entscheidung:**

## Wann

- Eine Balancing-Messung oder -Änderung gibt es **nur, wenn der Projektinhaber sie ausdrücklich verlangt**. Nie nebenbei, nie „zur Kontrolle“ nach einer anderen Änderung. Neue Inhalte erst fertig bauen, dann gesammelt messen.
- **Kampagne und Wellen-Modus werden immer getrennt gebalanct.** Ein Auftrag für die Kampagne gilt nicht für den Wellen-Modus. Der Wellen-Modus kommt nur dran, wenn der Projektinhaber ihn nennt.
- Ein Probelauf mit wenigen Kampagnen (`--laeufe=4`) ist nur erlaubt, um nach einem Umbau zu sehen, ob der Befehl läuft. Seine Zahlen zählen nicht und werden nicht als Ergebnis gemeldet.

## Ziele der Kampagne

Siegquote des Bots, jeweils ±5 Punkte. Was in der Spanne liegt, bleibt, wie es ist.

| Stufe | Anfänger | alles freigeschaltet |
|---|---|---|
| Knappe | 30 % | 50 % |
| Kriegsherr | 20 % | 40 % |
| Blutfront | 10 % | 30 % |

- Anfänger: Boni Schaden und Leben, die drei freien Relikte, Ereignisse, gekaufte Ränge.
- Alles: Boni Eifer und Berserker, alle Relikte, Richtungen und Banner, zufällig gewählt.
- Die Ziele stehen auch in `GOALS` in `scripts/campaignBalance.ts`. Nur der Projektinhaber verschiebt sie.
- Für den Wellen-Modus hat er noch keine Ziele genannt. Vor dem ersten Auftrag dort danach fragen.

## Ablauf bei einem Auftrag für die Kampagne

1. **Messen:** `npm run balance:kampagne` (je 400 Kampagnen für alle sechs Felder, immer dieselben Startzahlen). Das ist der Stand „vorher“.
2. **Alles grün:** nichts ändern, Tabelle melden, fertig.
3. **Zuerst Ausreißer:** Weicht der Abstand zwischen Anfänger und „alles“ vom Ziel ab, einzelne viel zu starke oder zu schwache Freischaltungen angleichen (Stärke, Ruhmpreis). Trupparten nur über den Preis.
4. **Danach nur noch das Gegnergold** der drei Stufen (`DIFFICULTIES`). Werte erst mit `-- --gegnergold=120,128,136` ausprobieren, dann eintragen.
5. **Gegenprobe** mit anderen Startzahlen (`-- --start=5000`), damit die Werte nicht nur zu den festen Startzahlen passen.
6. **Eine Tabelle vorher/nachher** an den Projektinhaber, er sagt einmal Ja oder Nein. Danach die Zahlen in `docs/kampagne-konzept.md` festhalten.

Werte, die auch im Wellen-Modus wirken, bei einem Kampagnen-Auftrag nicht ohne Rückfrage ändern: Truppenpreise und Truppenwerte, Stärke der Richtungen, Rangpreis (`BAL.promotePct`), Untergrenze des Gegnergolds (`BAL.floorPct`). Nur in der Kampagne wirken Relikte, Banner, Heldenboni, Ruhmpreise und die Stufen in `DIFFICULTIES`; Heldenboni und Banner stärken dort aber auch den Rivalen.

## Gefühl des Projektinhabers

Der Bot spielt einfacher als ein Mensch. Sagt der Projektinhaber nach eigenen Kampagnen „zu leicht“ oder „zu schwer“, wird das **Ziel** verschoben, nicht ein einzelner Wert.

**Alternativen:** Nach jeder Änderung nachmessen (bisher): viel Rechenzeit und ständig neue Zahlen. Automatisches Einstellen ohne Rückfrage: Der Projektinhaber verliert die Kontrolle über die Schwierigkeit.

**Folgen:** Eine Messung mit 400 Kampagnen je Feld schwankt um etwa 5 Punkte; kleinere Unterschiede sagen nichts aus. Gleiche Spielwerte und Startzahlen ergeben immer genau dasselbe Ergebnis. Zwischen zwei Aufträgen kann die Schwierigkeit durch neue Inhalte von den Zielen abweichen, das ist gewollt.

**Vorlage für andere Spielteile:** Wie so ein System aufgebaut wird, steht in `docs/balancing-anleitung.md`.
