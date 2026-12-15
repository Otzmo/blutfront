# Blutfront – Hinweise für Claude

Browser-Auto-Battler-Roguelike (Menschen gegen Orks, düstere Fantasy). Eigenes Spiel: nur Genre-Mechaniken übernehmen, keine Namen, Grafiken oder Inhalte anderer Spiele.

Antworten an den Nutzer immer auf Deutsch.

## Arbeitsablauf (wichtig)

1. Änderung umsetzen, dann `npm test` und `npm run build`.
2. **Zuerst das claude.ai-Artefakt aktualisieren** (Slug `509cfb9a-eec7-41f8-9ebc-3db7cac14d44`) mit den Dateien aus `dist/` (`publish_files`; vorher `get_artifact` für Version und Freigabe, alte gehashte Assets mit `mode: "replace"` entfernen).
3. Auf das OK des Nutzers warten. Er testet im Artefakt.
4. **Erst nach OK** committen/pushen auf `main`. Ein Push löst das öffentliche Deployment auf GitHub Pages aus (https://otzmo.github.io/blutfront/).
5. PvP erst bauen, wenn der Nutzer es ausdrücklich sagt.

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm test` – Vitest (Determinismus der Simulation)
- `npm run build` – Typprüfung + Vite-Build nach `dist/`
- `npm run balance -- <runs> <versuche>` – Bot kauft pro Welle mehrere zufällige Heere gegen die bekannte Welle und nimmt das beste; zeigt die erreichte Welle

## Architektur

- `src/sim/` – deterministische Simulation, ohne Phaser. Läuft im Web Worker (`worker.ts`), Fallback im Hauptthread.
- `src/sim/units.ts` – Grundtypen (Fußtrupp, Reiter, Kriegsgerät), 14 Waffen, 3 Rüstungen. Ein Trupp ist ein `Loadout` {base, weapon, ranged?, armor, shield?, offhand?}: `weapon` ist immer eine Nahkampfwaffe (beim Kriegsgerät die Maschine), `ranged` eine optionale Fernkampfwaffe. `unitDef()` berechnet daraus die Werte; `melee` ist die Ausweichwaffe (Nahkampfwaffe des Schützen bzw. Mannschaft der Fernkampf-Maschinen). Wird ein Teil eines Schützentrupps im Nahkampf angegriffen, wechselt der ganze Trupp darauf (jede Figur gegen den nächsten Feind), bis kein Feind mehr näher als 1 Feld ist (`sqMelee`/`sqEngaged` in `simulate.ts`). Alte Spielstände mit Fernkampfwaffe in `weapon` werden über `migrateLoadout` umgestellt. Die Gegner-KI gibt Schützen nur die Standard-Nahkampfwaffe (`allLoadouts()` ohne `full`). Rüstung ist reine Verteidigung, Boni gegen Grundtypen über `bonusVs` (nur Fußtruppen-Waffen; Reiterwaffen haben keine Boni, ihre Fernkampfwaffen beschreiben im Feld `move` die Bewegung). Schild (`shield`, +1 Rüstung, −25 % Fernkampfschaden über `rangedTakenPct`) nur mit einhändiger Nahkampfwaffe und ohne zweihändige Fernkampfwaffe (`twoHanded`: Bogen, Armbrust, Reiterbogen, Reiterarmbrust; alle Nahkampfwaffen der Fußtrupps und Reiter sind einhändig); sonst Zweitwaffe (`offhand`, einhändig, +50 % ihres Schadens je Hieb, ihr `bonusVs` wird zur Hauptwaffe addiert, Preis Waffe + 30). Fußschützen kämpfen im Nahkampf mit halbem Schaden (`ARCHER_MELEE_PCT`). `canShield`/`offhandsFor`/`fitExtras` in `units.ts`, Umrüsten über `changeLoadout`/`changeCost` in `run.ts`.
- Befehle (`Orders` in `types.ts`, optional an `SquadPlacement` und `Squad`): Zielbefehl (Nächster, Fußtruppen, Reiter, Kriegsgerät, Schützen, Verwundete; streng oder bevorzugt = halbe Entfernung) und Bewegungsbefehl (Vorrücken, Halten, Warten 5/10/15 s, Hinterhalt, Abstand, Flanke, Stellung). Umgesetzt in `findTarget` und der Bewegung in `simulate.ts`; der Gegner bekommt seine Befehle von `waves.ts`. Im Feldlager Knopf „Alle entlassen“ (mit Rückfrage, volle Erstattung), Knopf „Nochmal“ (gleiche Ausrüstung und Befehle neu anwerben) und Reiter „Befehle“ (eine Seite: Ziel mit Schalter „Nur dieses Ziel“, Bewegung, Verband/Leibwache, Übernehmen für gleiche Ausrüstung oder Grundtyp). Die Oberfläche fasst Bewegungen zusammen (`MOVE_CHOICES`/`moveChoice` in `orderText.ts`): Halten + „Verfolgen“ = `stellung`, Abwarten 5/10/15 s = `warten`, Abwarten „Feind nah“ = `hinterhalt`; „Auf Reichweite“ (`abstand`) nur bei Fernkampf. Die Sim-Werte in `MoveOrder` bleiben unverändert. Beim gewählten Trupp zeigt `drawIntent` in `DeployScene` auf dem Feld, was er vorhat (Pfeil, Haltebalken, Verfolgungs- bzw. Hinterhaltskreis).
- Verbände und Leibwache: `GroupOrders` in `types.ts` (bis `MAX_GROUPS` = 6 je Heer, Verhalten kombinierbar: Beistand = alle greifen den Angreifer an, auch bei Beschuss; Geschlossen = Tempo des langsamsten, keiner läuft vor; Gemeinsames Ziel = alle auf den Feind nächst am Verbandszentrum; in jedem Verband gilt außerdem fest: Kontakt eines Trupps beendet Warten/Hinterhalt für alle). `guard` = Id des Schützlings: die Leibwache bleibt vor ihm und greift seine Angreifer an. Umgesetzt in `simulate.ts` (`grpFocus`, `grpTarget`, `grpContact`, `guardFocus`), im Feldlager Reiter „Verband“ (`renderVerband`), Funktionen in `run.ts` (`formGroup`, `setGuard`, …), Gegner ab Welle 3 über `enemyGroups` in `waves.ts`.
- Bedienung: `src/gfx/help.ts` (Kriegshandbuch, „?“-Knopf in Menü, Feldlager und Schlacht), `src/gfx/orderIcons.ts` (Befehlsabzeichen über Trupps mit Bildzeichen für Bewegung und Ziel, auch beim Gegner), `src/game/orderText.ts` (Befehlstexte). Feldlager: Mehrfachauswahl (Umschalt+Klick, Rahmen) zum gemeinsamen Verschieben und Befehligen, Rückgängig (Knopf und Strg+Z, Schnappschuss von Gold/Trupps). Schlacht: Klick auf eine Figur zeigt Trupp, Befehl und Verluste; Schützen wechseln sichtbar die Figur im Nahkampf. Touch in `button()` (`ui.ts`): Knöpfe mit Erklärung brauchen zwei Tipps, außer mit `tapDirect` (Ausrüstungsknöpfe wirken sofort).
- `src/sim/terrain.ts` – Gelände je Rasterzelle: pro Welle genau ein 3×3-Stück je Art (Wald, Sumpf, Hügel, Ruinen) an zufälliger Stelle, mindestens zwei freie Felder Abstand untereinander. Karte 12×12 Zellen: Gegner Reihen 0–2, Niemandsland 3–8, Spieler 9–11.
- `src/game/` – Feldzug: `run.ts` (Gold, Anwerben, Umrüsten und Entlassen mit voller Erstattung, Spielstand `blutfront.run.v2`, Profil mit bester Welle je Fraktion), `waves.ts` (endlose Wellen, Gegner-Befehle ab Welle 2 je nach Einheit, ab Welle 3 Konter gegen `run.scouted` = Heer der letzten gewonnenen Schlacht, Gegner-Gold wächst jede Welle, max. 36 Trupps, Restgold wird Veteranen-Bonus), `autoplace.ts`.
- `src/gfx/` – Ansicht „schräg von vorn“ (`iso.ts`: Feld als Rechteck, eigenes Heer links, Gegner rechts, Welt-x läuft in die Tiefe; `PX`/`PY` Bildpunkte je Feld), Feldlager mit Bedienleiste oben (`BAR_H`) und Knöpfen unter dem Feld, prozedurale Canvas-Texturen (`textures.ts` für Boden, Gelände, Geschosse, Effekte; `unitArt.ts` setzt Figuren aus Körper, Rüstung und Waffe zusammen, erzeugt bei Bedarf `u_<fraktion>_<waffe>_<rüstung>` plus `_anim` mit idle/w1/w2/atk), `terrainView.ts`, UI-Helfer.
- Darstellung: Ring in Heerfarbe unter jeder Figur (`teamRing` in `gfx/units.ts`, gold = eigenes Heer, rot = Feind), Karte als Platte mit Erd-/Felswänden (`drawCliffs` in `field.ts`), Hügel als Erhebung über den 3×3-Block (`hill_mound`), Abendlicht und Nebel. Schlacht: Hauptkamera zoomt (Mausrad, +/−, Ziehen verschiebt), zweite Kamera `uiCam` für Bedienelemente; Objekte ab Tiefe `DEPTH_FX + 10` zeigt nur die zweite Kamera (Zuordnung jedes Bild in `postupdate`). Lebensbalken je verwundetem Trupp, Staub hinter Reitern, Schweife hinter Geschossen.
- `src/audio/sfx.ts` – Web-Audio-Synthese für Effekte und Musik. Freigabe nach dem ersten Klick, Stummschalten mit M bzw. Knopf oben links neben „Menü“.
- `src/scenes/` – Boot, Menu, Deploy (Feldlager: anwerben, ausrüsten, aufstellen; Klick zeigt Reichweite bzw. Geländewirkung), Battle (spielt das vorberechnete Ergebnis ab), End.

## Regeln für die Simulation

- Nur Ganzzahlen (Milli-Kacheln, `SCALE = 1000`), fester Takt mit 20 Ticks/s. Kein `Math.random`, keine Gleitkommazahlen in der Logik. Wurzeln über `isqrt`.
- Zufall nur über `Rng` (mulberry32) mit Seed. Schaden wird pro Tick gesammelt und gleichzeitig angewendet.
- Nach Änderungen an `src/sim/` muss `npm test` grün bleiben.
- Spielstände sind versioniert (`blutfront.run.v2`). Alte Spielstände muss man nicht prüfen, testen oder eigens umstellen (Wunsch des Nutzers: egal).
