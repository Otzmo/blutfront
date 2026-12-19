# 002 – Simulationstakt 20 Ticks/s

**Kontext:** Die Architektur nennt 60 Logik-Updates pro Sekunde. Blutfront berechnet jede Schlacht vorab deterministisch (Ganzzahlen, Seed) mit 20 Ticks/s und spielt das Ergebnis ab. Alle Werte, Preise und Balancing-Messungen beruhen auf diesem Takt.

**Entscheidung:** Der Takt bleibt 20 Ticks/s. Die Darstellung interpoliert zwischen den Ticks (bereits so umgesetzt) und läuft mit der Bildrate des Geräts.

**Alternativen:** 60 Ticks/s. Dreifache Rechenzeit, alle Zeitwerte umrechnen, Ergebnisse verändern sich, neues Balancing nötig, kein sichtbarer Gewinn.

**Folgen:** Abweichung von `docs/architecture.md` §4. Fester Takt, Seed-Determinismus und Tests bleiben wie verlangt.
