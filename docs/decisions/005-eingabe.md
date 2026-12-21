# 005 – Eingabe: Aktionen, Fokus und Controller-Zeiger

## Kontext

Das Spiel soll mit Tastatur/Maus und Controller bedienbar sein, alle Menüs ohne Maus, Tasten änderbar,
Symbole passend zum zuletzt benutzten Gerät (`docs/architecture.md` §6). Bisher fragten Szenen Tasten direkt ab,
und viele Bildschirme bestehen aus Knöpfen, die nur auf Mausklicks reagierten. Feldlager und Schlacht brauchen
außerdem freies Zeigen und Ziehen auf dem Spielfeld.

## Entscheidung

- `src/input/` (nur Browser-APIs): Aktionen und Belegung (`actions.ts`), Richtungswahl als reine Geometrie
  (`nav.ts`), Eingabe-Zentrale (`hub.ts`) für Tastatur, Gamepad API und das zuletzt benutzte Gerät.
- Fokus in der Darstellung (`src/gfx/focus.ts`): Jeder `button()` meldet sich selbst an, weitere Ziele (Orte der
  Karte) über `registerFocus`. Ein Ziel ist nur wählbar, wenn an seiner Mitte nichts anderes Anklickbares darüber
  liegt; offene Fenster sperren so automatisch alles darunter. „Zurück“ löst den obersten Schließen-Knopf aus,
  Szenen können Aktionen selbst beantworten (`sceneActions`, z. B. Rückgängig im Feldlager).
- Controller: Steuerkreuz und Knöpfe wie Tastatur. Der linke Stick bewegt einen Zeiger, der echte Mausereignisse
  auf dem Spielfeld auslöst; so funktionieren Aufstellen, Ziehen und Anklicken ohne eigene Controller-Logik je Szene.
- Tastenbelegung in den Einstellungen (`keys`, nur Abweichungen; optionales Feld, alte Einstellungen bleiben gültig),
  Fenster „Steuerung“ im Hauptmenü.

## Alternativen

- Phaser-Tastatur- und Gamepad-Plugins: an Szenen gebunden, kein gemeinsamer Fokus, Belegung pro Szene.
- Eigene Controller-Bedienung je Szene (z. B. Raster-Cursor im Feldlager): mehr Code, doppelte Wege.

## Folgen

- Neue Knöpfe sind ohne Zusatzarbeit mit Tastatur und Controller bedienbar.
- Andere anklickbare Objekte (keine Knöpfe) müssen sich mit `registerFocus` anmelden.
- Tests: `tests/unit/input.test.ts`, `tests/e2e/input.spec.ts`; `tests/unit/architecture.test.ts` verbietet direkte
  Tastenabfragen außerhalb von `src/input/`.

## Nachtrag: Feldzeiger im Feldlager

Der Stick-Zeiger allein war zum Aufstellen zu fummelig. Deshalb gibt es im Feldlager doch einen Raster-Zeiger
(`src/scenes/deploy/padField.ts`): „Hoch“ aus der unteren Leiste (wenn darüber kein Knopf liegt) betritt das Feld,
Richtungen springen Feld für Feld (passend zur schrägen Ansicht), „Bestätigen“ nimmt einen eigenen Trupp auf und stellt
ihn (bzw. die Mehrfachauswahl) wieder hin, zeigt Gegner oder Gelände; „Zurück“ bricht das Tragen ab bzw. führt zu den Knöpfen.
Dafür hat `focus.ts` zwei kleine Erweiterungen: `sceneEdge` (Richtung ohne Ziel) und `pauseFocus` (Fokusrahmen ruht).
Wege zeichnen und Mehrfachauswahl gehen weiterhin nur mit Maus bzw. Stick-Zeiger. Test `tests/e2e/padfield.spec.ts`.

## Nachtrag: Zoom in der Schlacht

In der Schlacht belegen `tabPrev`/`tabNext` (Q/E, LB/RB) das Herauszoomen und Hineinzoomen, die Richtungen verschieben das vergrößerte Bild, `back` zeigt wieder die ganze Karte. Nicht vergrößert bleiben die Richtungen beim Fokus der Knöpfe. Im Feldlager (seit Dezember 2026) ebenso, aber nur, wenn kein Trupp-Fenster offen ist (dort wechseln Q/E die Reiter); die Richtungen gehören dort dem Feldzeiger, der die vergrößerte Ansicht mitzieht.
