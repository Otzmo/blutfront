# 002 – Simulationstakt 20 Ticks/s

**Kontext:** Die ursprüngliche Vorlage der Architektur nannte 60 Logik-Updates pro Sekunde. Blutfront berechnet jede Schlacht vorab deterministisch (Ganzzahlen, Seed) mit 20 Ticks/s und spielt das Ergebnis ab. Alle Werte, Preise und Balancing-Messungen beruhen auf diesem Takt.

**Entscheidung:** Der Takt bleibt 20 Ticks/s. Die Darstellung interpoliert zwischen den Ticks (bereits so umgesetzt) und läuft mit der Bildrate des Geräts.

**Alternativen:** 60 Ticks/s. Dreifache Rechenzeit, alle Zeitwerte umrechnen, Ergebnisse verändern sich, neues Balancing nötig, kein sichtbarer Gewinn.

**Folgen:** `docs/architecture.md` §4 nennt seit Dezember 2026 ebenfalls 20. Fester Takt, Seed-Determinismus und Tests bleiben wie verlangt.
