# Kampagne – Konzept (umgesetzt)

Roguelike-Kampagne neben dem bisherigen Modus, der künftig **Wellen-Modus** heißt.
Umgesetzt (Etappen 1–4). Die Zahlen unten sind nach dem Balancing mit dem Kampagnen-Bot eingestellt; alle Stellschrauben stehen in `BAL` in `src/content/campaign.ts`.

## Grundregeln
- Zuerst die **Menschen-Kampagne**; die Ork-Kampagne folgt (Menschen-Anführer werden dort Rivalen).
- Jeder Lauf neu erzeugt (Seed), Niederlage beendet den Lauf.
- **Nur Archetypen**, kein freies Ausrüsten. **Keine Ereignisse.**
- **Anwerben vor jeder Schlacht**, höchstens **12 Trupps**.
- **Verluste bleiben**: gefallene Figuren fehlen, vernichtete Trupps sind weg, **Verwundete bleiben verwundet**. Auffüllen und Heilen kostet Gold, im Feldlager kostenlos.
- **Verkäufe bringen immer die Hälfte** (Trupps: Hälfte des Werts der lebenden Figuren; Banner: Hälfte).
- **Veteranen**: Rekrut → Veteran (2 überlebte Schlachten, +10 % Leben/Schaden) → Elite (5, +20 %). Aufgefüllte Figuren übernehmen den Rang, vernichteter Trupp verliert ihn. Winkel über dem Trupp.

## Start
1. Anführer wählen (3 Menschen), 2. Rivalen wählen (3 Orks), 3. Beginn in der Grenzmark.
Der Rivale ist Boss jedes Kapitels, flieht zweimal, fällt im Finale. Er kauft bevorzugt seine beiden Archetypen.
**Rivalen-Boni gelten nur in Bossschlachten.**

## Gegnerheere
- Gegner haben **keine Veteranen**.
- In **schweren Schlachten** trägt der Gegner Banner.

## Kapitelwechsel
- Nach jedem Boss gibt es eine **Rast** vor der nächsten Region (wirkt wie ein Feldlager: kostenlos auffüllen und heilen).

## Anführer (nur Boni, je zwei, gelten nur für den genannten Archetyp)
| Anführer | Bonus 1 | Bonus 2 |
|---|---|---|
| Markgraf Ulrich Eisenhand | Ritter +15 % Leben | Jäger +25 % Anlaufschaden |
| Hauptfrau Mechthild vom Grauen Turm | Bogenschützen +1 Feld Reichweite | Armbrustschützen laden 15 % schneller |
| Bruder Anselm, Feldprediger | Schildwall +1 Rüstung | Pikeniere +20 % Schaden |

| Rivale (Ork) | Bonus 1 | Bonus 2 |
|---|---|---|
| Murgash der Schädelsammler | Schädelspalter +15 % Schaden | Steinwerfer −15 % Preis |
| Vrakka Wolfsmutter | Wolfshetzer +15 % Tempo und +15 % Leben | Wolfsschützen +1 Feld Reichweite |
| Dhurok Steinrufer | Felsschleuder +25 % Flächenradius | Eisenhaut +25 % Leben |

## Weltkarte
- Eine Karte West → Ost: **Grenzmark** (Wald) → **Schwarzmoor** (Sumpf) → **Aschberge** (Hügel, Ruinen; Orkland).
- Aktuelle Region sichtbar, folgende im Nebel (Umrisse und Boss-Ort).
- Je Region 6 Stufen + Boss, 2–4 Orte je Stufe, jeder Ort führt zu 1–2 Orten der nächsten Stufe, Wege kreuzen sich nicht.
- Regeln: Stufe 1 immer Schlacht; Stufe 6 immer Rast (Feldlager/Schmiede); schwere Schlachten ab Stufe 3; jeder Weg ≥ 3 Schlachten; nie zwei Ruhe-Orte hintereinander.
- Orte: ⚔ Schlacht (Gold), ☠ Schwere Schlacht (stärker, oft ein Rivalen-Archetyp mehr, Belohnung Banner), 🏘 Dorf (alle Archetypen billiger), ⛺ Feldlager (Verluste auffüllen), ⚒ Schmiede (ein Trupp +1 Veteranenrang), 🏰 Festung (Boss). Kein Wachturm.
- Vor der Wahl sichtbar: Gelände, Bedingung, Stärke (1–3 Totenköpfe), Belohnung, grober Hinweis auf das Gegnerheer.
- Speichern nach jedem Ort. Nach dem Boss flieht der Rivale (Zwischenszene), Nebel der nächsten Region hebt sich. Niederlage: Rückblick auf den gegangenen Weg.
- Handy quer: eine Region füllt den Bildschirm, Wischen zwischen Regionen.
- Hauptmenü: „Wellen-Modus“, „Kampagne“ (Orks gesperrt: „folgt“).

## Bedingungen (gelten für beide Seiten, auf der Karte sichtbar)
| Gegen | Bedingung | Wirkung (Richtwert) |
|---|---|---|
| Schützen | Regen | Fernkampfschaden −25 % |
| Schützen | Nebel | Fernkampf-Reichweite höchstens 4 Felder |
| Schützen | Nacht | Reichweite −2 Felder, Hinterhalte stärker |
| Fußtruppen | Glutsommer | Fußtruppen −15 % Tempo, schwere Rüstung zusätzlich |
| Fußtruppen | Frost | Fußtruppen −15 % Tempo, −10 % Schaden |
| Reiter | Schlamm | Reiter −30 % Tempo, kein Anlauf |
| Reiter | Glatteis | Reiter ohne Anlauf, Lanze/Säbel −15 % |

Grenzmark (30 % der Schlachten): Regen, Nebel, Nacht, Frost, Glatteis. Schwarzmoor (60 %): Regen, Nebel, Schlamm, Nacht. Aschberge (70 %): Glutsommer, Nacht, Nebel, Frost, Glatteis. Schwere Schlachten immer.
Bossschlachten immer mit einer zum Rivalen passenden Bedingung.

## Banner
- **Jedes Banner nur einmal** (keine Doppelten). Ein Trupp trägt ein Banner (höchstens eins je Trupp), höchstens **3** Banner getragen; weitere kann man **verkaufen** (Hälfte).
- Wirkung im Umkreis von 2 Feldern um den Träger (Mitte zu Mitte 3,5 Felder) auf eigene Trupps; Fahne und Kreis sichtbar.
- Träger vernichtet: Banner fällt **nur für diese Schlacht**.
- Auch der Rivale trägt in Bossschlachten ein Banner.

| Banner | Wirkung im Umkreis |
|---|---|
| Wolkenschild | −35 % Fernkampfschaden |
| Eiserne Linie | +2 Rüstung |
| Pfahlwall | +75 % Schaden gegen Reiter |
| Falkenauge | Schützen +1,5 Felder Reichweite, +10 % Fernkampfschaden |
| Sturmbanner | +20 % Tempo, +15 % Ansturmschaden |
| Blutbanner | +20 % Schaden |
| Rabenbanner | Feinde im Umkreis −30 % Schaden |
| Wetterfahne | Bedingungen wirken nicht im Umkreis |
| Kriegstrommel | greifen 20 % schneller an |
| Schreckensbanner | Feinde im Umkreis −30 % Tempo, greifen 15 % langsamer an |
| Ahnenbanner | wie ein Rang höher (+10 % Schaden, −10 % erlittener Schaden); Elite +15 % Schaden |
| Ansturmstandarte | +75 % Ansturmschaden, +10 % Tempo |
| Banner der Rache | fällt ein Trupp im Umkreis: +35 % Schaden für alle im Umkreis bis Schlachtende |
| Feldscherbanner | heilt 5 % Leben je Sekunde |
| Pfeilregen | +25 % Fernkampfschaden |
| Bärenbanner | −20 % erlittener Schaden |
| Schattenbanner | −20 % erlittener Fernkampfschaden, +15 % Tempo |
| Rostbanner | Feinde im Umkreis −2 Rüstung (nicht unter 0) |
| Wolfsbanner | nur Reiter: +25 % Tempo, +15 % Schaden |
| Mauerbanner | nur Fußtruppen: +3 Rüstung, −10 % Tempo |
| Fluchbanner | Feinde im Umkreis erleiden +20 % Schaden |
| Glutbanner | +15 % Schaden; Feinde im Umkreis −15 % Tempo |

Banner einzelner Trupparten (wirken nur auf diese Truppart im Umkreis, je 10 Ruhm; Feld `arch` in `effects.ts`):

| Banner | Truppart | Wirkung |
|---|---|---|
| Bollwerk | Schildwall | +3 Rüstung, −25 % erlittener Fernkampfschaden |
| Hackbeil | Schlächter | +30 % Schaden, +10 % Tempo |
| Speerwald | Speerträger | +100 % Schaden gegen Reiter, +1 Rüstung |
| Langbogenbanner | Bogenschützen | +2 Felder Reichweite, +15 % Schaden |
| Bolzenbanner | Armbrustschützen | laden 30 % schneller nach |
| Jagdbanner | Jäger | +30 % Tempo, +20 % Schaden |
| Lanzenbanner | Ritter | +25 % Schaden, +2 Rüstung |
| Steppenbanner | Reiterschützen | +20 % Tempo, +1,5 Felder Reichweite |
| Belagerungsbanner | Steinschleuder | +25 % Schaden, laden 20 % schneller nach |

Pfeilregen bis Glutbanner und die Banner einzelner Trupparten kamen später dazu (14 Ruhm, Fluch- und Glutbanner 16) und sind nicht nachgemessen. Gemessen (zufällige Archetypen-Heere mit 1200 Gold, ein Banner auf einer Seite): jedes Banner bringt etwa 54–69 % Siege statt 53 %.

## Ruhm und Freischaltungen
- Ruhm nach jedem Lauf, auch bei Niederlage: für Schlachten, schwere Schlachten, Bosse, Feldzugssieg (Mengen erst beim Balancing).
- **Keine Härtegrade.** Anführer, Rivalen und Archetypen sind von Anfang an offen.
- **Freigeschaltet werden nur neue Banner** (Ruhmeshalle im Hauptmenü). Freigeschaltete Banner kommen in den Beutepool und können in Läufen als Belohnung auftauchen.
- **Am Anfang kein Banner** im Beutepool; alle Banner werden mit Ruhm freigeschaltet. Solange der Pool leer ist, geben schwere Schlachten statt eines Banners mehr Gold.
- **Ruhm und Freischaltungen getrennt** für Menschen und Orks.
- Freischaltbar: Eiserne Linie, Blutbanner, Sturmbanner, Wolkenschild, Pfahlwall, Falkenauge, Rabenbanner, Wetterfahne sowie (Vorschlag) Kriegstrommel (−10 % Nachladezeit), Schreckensbanner (Feinde −10 % Tempo), Ahnenbanner (+1 Veteranenrang im Umkreis; bei Elite stattdessen Schadensbonus), Ansturmstandarte (+25 % Anlaufschaden), Banner der Rache (fällt ein Trupp im Umkreis, +15 % Schaden für die übrigen), Feldscherbanner (Trupps im Umkreis heilen langsam).

## Bossschlachten
Kapitel bestimmt Ort und Sonderregel, der Rivale Heer, Banner und Wetter (9 Kombinationen).

**Anführer auf dem Feld**
- Die **Anführer-Figur ist ein Trupp des Archetyps, den sein Bonus stärkt** (sein Bonus gilt auch für ihn). Gilt ebenso für den Rivalen.
  Ulrich = Ritter, Mechthild = Bogenschützen, Anselm = Schildwall; Murgash = Schädelspalter, Vrakka = Wolfshetzer, Dhurok = Eisenhaut.
  Der Anführer **zählt zu den 12 Trupps**. Gegner zielen **nicht gezielt** auf ihn.
- Der **eigene Anführer** steht in **jeder** Schlacht als eigene Figur auf dem Feld und **darf nicht sterben**: Fällt er, ist die Schlacht verloren und der Lauf vorbei. Er flieht nicht und ist zu Beginn jeder Schlacht wieder voll geheilt.
- Der **Rivale** steht nur in Bossschlachten auf dem Feld.
- Rivale: Leibwache aus einem Elite-Trupp seines Lieblings-Archetyps (Befehl „Leibwache“).
- Eigener Anführer: wird vom Spieler aufgestellt; jeder eigene Trupp kann ihm als Leibwache zugeteilt werden.
- Kapitel 1 und 2: Verliert der Rivale die Hälfte seines Lebens, flieht er → Sieg.
- Kapitel 3: Kampf bis zum Tod; Sieg erst mit dem Fall des Rivalen.

| Kapitel | Schlacht | Sonderregel |
|---|---|---|
| 1 Grenzmark | Der Überfall auf Wolfsbrück (brennendes Dorf, Wald) | Verstärkung: nach 20 s erscheint ein zweiter Schwarm am Rand |
| 2 Schwarzmoor | Die Krähenfurt | Fluss quer übers Feld, nur über zwei Furten passierbar (langsam) |
| 3 Aschberge | Die Feste des Rivalen | Palisade mit zwei Lücken vor der Feindzone; Schützen dahinter geschützt, Steinschleudern zerstören Palisadenstücke; deutlich mehr Gegner |

| Rivale | Heer | Banner | Wetter (ersetzt das der Region) |
|---|---|---|---|
| Murgash | Schädelspalter + Steinwerfer in Masse | Blutbanner | Nebel |
| Vrakka | Wolfshetzer + Wolfsschützen | Sturmbanner | Frost |
| Dhurok | Felsschleudern hinter Eisenhaut | Wolkenschild | Glutsommer |

Belohnung: Kapitel 1/2 viel Gold und Ruhm, dazu Wahl aus zwei Bannern (falls Pool nicht leer). Kapitel 3: Feldzug gewonnen, Ruhmbonus.

Neue Technik: Anführer-Figuren (Rivale mit Fluchtregel), Verstärkung während der Schlacht, Fluss mit Furten, zerstörbare Palisade.

## Spielstand
- Je **ein Spielstand** für Kampagne und Wellen-Modus, unabhängig voneinander.
- Ein Kampagnenlauf kann **aufgegeben** werden (zählt als Niederlage, Ruhm gibt es trotzdem).

## Zahlen (nach Balancing)
Zum Vergleich Wellen-Modus: 500 Startgold, 250 Gold je Sieg.

**Heer und Gold**
| Wert | Startwert |
|---|---|
| Startgold | 700 (der Heldentrupp kostet seinen Preis davon) |
| Höchstzahl Trupps | 12 (inkl. Anführer) |
| Gold: Schlacht | 250 |
| Gold: schwere Schlacht | 250 + Banner (Pool leer: 400) |
| Gold: Bossschlacht (Kap. 1/2) | 450 + Wahl aus zwei Bannern |
| Dorf | alle Archetypen −25 % beim nächsten Anwerben |
| Auffüllen/Heilen | 40 % des Truppenpreises × fehlender Anteil (Leben) |
| Feldlager, Rast | Auffüllen und Heilen kostenlos |
| Schmiede | ein Trupp +1 Veteranenrang |
| Verkaufen (Trupp, Banner) | 50 % (Trupp: nach lebendem Anteil) |

**Anführer**
- Anführer-Trupp hat von Anfang an Elite-Werte (+20 % Leben und Schaden) und dazu +40 % Leben (Garde), kann nicht entlassen werden, startet mit „Stellung halten“. Elite-Werte gelten auch für den Rivalen.
- Rivale flieht in Kapitel 1/2 bei 50 % Leben seines Trupps.

**Veteranen**: Veteran nach 2 überlebten Schlachten (+10 % Leben/Schaden), Elite nach 5 (+20 %).

**Gegner**
- Gegnergold = (350 + 80 × Nummer der Schlacht im Lauf) × Faktor.
- Faktor: Schlacht 0,9 / 1,0 / 1,1 (1 / 1 / 2 Totenköpfe), schwere Schlacht 1,3 (3 Totenköpfe), Boss 1,3 / 1,4 / 1,45 (Kap. 1/2/3).
- Höchstens 12 Trupps (Boss Kap. 1/2: 10, Kap. 3: 12).
- Boss Kap. 1: 30 % des Gegnergolds kommen als Verstärkung nach 20 s.
- Schwere Schlacht: 1 Gegnerbanner, Boss: Rivalenbanner.

**Karte**
- 6 Stufen + Boss je Region, 2–4 Orte je Stufe.
- Ortsmischung (ohne feste Stufen): Schlacht 50 %, schwere Schlacht 15 % (ab Stufe 3), Dorf 15 %, Feldlager 10 %, Schmiede 10 %.
- Bedingung bei normalen Schlachten: Grenzmark 30 %, Schwarzmoor 60 %, Aschberge 70 %; schwere Schlachten immer.

**Banner**: Umkreis 2 Felder, Werte wie in der Banner-Tabelle.

**Messung** (Bot: kauft vor jeder Schlacht 4 zufällige Heere, nimmt das beste; je Paarung 16 Läufe): Feldzugssiege je nach Paarung 15–75 %, im Mittel rund 45 %; die meisten Läufe erreichen Kapitel 3. Ein Mensch, der Konter baut und Befehle gibt, sollte besser abschneiden.

**Ruhm**
| Wofür | Ruhm |
|---|---|
| Schlacht gewonnen | 1 |
| Schwere Schlacht gewonnen | 2 |
| Boss geschlagen | 5 |
| Feldzug gewonnen | 10 |
| Banner freischalten | 8 (Eiserne Linie, Blutbanner, Sturmbanner, Wolkenschild), sonst 12 |

## Umsetzung in Etappen (alle erledigt)
1. Ein Anführer gegen einen Rivalen: Weltkarte mit 3 Regionen, Orte, Verluste, Veteranen, Anführer-Trupps, Bossschlachten, Spielstand, Aufgeben, Menü „Wellen-Modus“/„Kampagne“.
2. Übrige Anführer und Rivalen.
3. Bedingungen, Banner, Ruhmeshalle, Sonderregeln der Festungen (Verstärkung, Fluss mit Furten, Palisade).
4. Ork-Kampagne (Aschberge → Schwarzmoor → Grenzmark).
