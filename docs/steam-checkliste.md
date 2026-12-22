# Checkliste vor jeder Version für Steam

Vor **jedem** Hochladen vollständig durchgehen, auch bei kleinen Updates. Ergebnis je Punkt an den Projektinhaber melden: erfüllt, nicht erfüllt oder nicht geprüft. Hochgeladen und veröffentlicht wird nur nach seinem ausdrücklichen Ja.

**Wer:** C = Claude, P = Projektinhaber (braucht echte Geräte oder seine Entscheidung).

## Bei jeder Version

| | Punkt | Wer |
|---|---|---|
| ☐ | `npm run check` ohne Fehler, Prüfung auf GitHub grün | C |
| ☐ | Versionsnummer in `package.json` erhöht | C |
| ☐ | Alte Spielstände laden noch: Tests mit allen Beispielen in `tests/fixtures/savegames/`, dazu ein Spielstand aus der zuletzt veröffentlichten Version | C |
| ☐ | Kein Testmodus im Paket: gebaut mit `npm run build`, nicht mit `build:artefakt` (dort ist alles freigeschaltet) | C |
| ☐ | Desktop-Pakete für Windows und Linux gebaut (Workflow „Desktop-Builds“ von Hand starten, Pakete danach auf GitHub löschen) | C |
| ☐ | Windows: entpackt oder über Steam geladen, gestartet, eine Schlacht gespielt, beendet, Spielstand wieder da | P |
| ☐ | Steam Deck oder Linux: ebenso, dazu Lesbarkeit und flüssiges Bild | P |
| ☐ | Echter Controller: vom Hauptmenü bis zum Ende einer Schlacht ohne Maus | P |
| ☐ | Ton angehört: Musik und Geräusche, nichts übersteuert | P |
| ☐ | Bildschirm-Prüfung (`docs/architecture.md` §13) für alles, was sich geändert hat | C |
| ☐ | Texte in allen sechs Sprachen vollständig | C |
| ☐ | Lizenzen: `docs/assets-licenses.md` vollständig, nichts Wichtiges unter „Offen“, Lizenztexte im Paket | C |
| ☐ | KI-Angabe bei Steam stimmt noch mit `docs/assets-licenses.md` überein | C, P bestätigt |
| ☐ | Bilder, Texte und Trailer der Steam-Seite zeigen das Spiel, wie es jetzt ist | C, P bestätigt |
| ☐ | Keine Zugangsdaten, Steam-Schlüssel oder privaten Daten im Paket und im Repository | C |
| ☐ | Die App baut keine Verbindung ins Netz auf, außer zu Steam | C |
| ☐ | Steam: Erfolge, Overlay und Cloud-Spielstände funktionieren; ohne Steam startet das Spiel trotzdem | C und P |

## Einmal vor der ersten Veröffentlichung

Stand 22. Dezember 2026, aus der großen Prüfung und der Vorbereitung der Steam-Seite. Umgesetzt wird jeder Punkt erst auf Ansage.

| | Punkt | Wer |
|---|---|---|
| ☐ | Steam-Anbindung einbauen (bisher Platzhalter, braucht die App-ID) | C |
| ☐ | Erfolge erst nach der Schlacht an Steam melden, bisher stehen sie schon zu Beginn fest und würden den Ausgang verraten | C |
| ☐ | Rechtschreibprüfung in Electron abschalten, sie fragt vermutlich beim Start bei Google an | C |
| ☐ | Lizenztexte ins Spiel aufnehmen, Herkunft der App-Symbole klären | C |
| ☐ | Entscheiden: Bleiben die kostenlose Vollversion im Browser und der öffentliche Programmcode? | P |
| ☐ | Entscheiden: Erscheinungstermin | P |
| ☐ | Fremde Spieler haben das Spiel getestet | P |

## Regeln von Steam

Vor dem Einreichen dort nachlesen, sie können sich ändern: [Fragebogen zum Inhalt mit KI-Angabe](https://partner.steamgames.com/doc/gettingstarted/contentsurvey), [Prüfung durch Steam](https://partner.steamgames.com/doc/store/review_process), [Ablauf der Veröffentlichung](https://partner.steamgames.com/doc/store/releasing).
