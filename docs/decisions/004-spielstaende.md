# 004 – Spielstände überleben Updates

**Kontext:** Bis Dezember 2026 löschte jede neue Version alle Spielstände außer dem Ruhm (Wunsch des Projektinhabers während der frühen Entwicklung). Die Architektur verlangt, dass Spielstände Updates überleben.

**Entscheidung:** Kein Zurücksetzen mehr. Formate, Prüfung (Zod) und Migrationen stehen in `src/core/save.ts`, Lesen und Schreiben in `src/platform/save.ts` und `src/platform/storage.ts` (Sicherung `<name>.bak` bei jedem Schreiben, beschädigter Stand bleibt als `<name>.defekt`, Meldung im Hauptmenü). Der Core darf Zod benutzen (reine Rechenbibliothek, kein Browser), damit Migrationen ohne Grafik testbar sind. Der Core greift aufs Profil nur über `src/core/profile.ts` zu; die Plattform setzt beim Start ihren Speicher ein.

**Ergänzung Dezember 2026:** `parseRun` lehnt Feldzüge ab, deren Standort, Ziel oder Wege nicht zur Karte passen (`checkCampaign`, sonst stürzte schon das Hauptmenü ab); Gold, Welle, Leben und doppelte Trupp-Nummern werden gerade gezogen (`repairValues`). Bei vollem Speicher wird die Sicherung trotzdem gelesen und nie durch den beschädigten Stand ersetzt.

**Alternativen:** Weiter bei jedem Update zurücksetzen. Für ein Steam-Spiel nicht vertretbar.

**Folgen:** Jede Formatänderung braucht eine neue Version, eine Migrationsfunktion und einen Beispiel-Spielstand in `tests/fixtures/savegames/` mit Test.
