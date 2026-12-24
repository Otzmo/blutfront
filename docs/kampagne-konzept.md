# Kampagne – Konzept (umgesetzt)

Roguelike-Kampagne neben dem bisherigen Modus, der künftig **Wellen-Modus** heißt.
Umgesetzt (Etappen 1–4). Die Zahlen unten sind nach dem Balancing mit dem Kampagnen-Bot eingestellt; alle Stellschrauben stehen in `BAL` in `src/content/campaign.ts`.

## Grundregeln
- Es gibt nur die **Menschen-Kampagne**. Eine Ork-Kampagne ist nicht gewollt (`docs/nicht-gewollt.md`).
- Jeder Lauf neu erzeugt (Seed), Niederlage beendet den Lauf.
- **Nur Archetypen**, kein freies Ausrüsten.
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

## Heldenboni (aktueller Stand, Dezember 2026)
Der Held wählt 2 von 12 Boni (`HERO_BONUSES` in `src/content/campaign.ts`); 3 sind frei, 9 werden in der Ruhmeshalle mit Ruhm freigeschaltet. Boni derselben Gruppe (`group`) gehen nicht zusammen, damit kein Wert doppelt zählt (Schaden und Berserker).

| Bonus | Wirkung | Ruhm |
|---|---|---|
| Rüstung | alle Trupps +1 Rüstung | frei |
| Leben | alle Trupps +15 % Leben | frei |
| Schaden | alle Trupps +15 % Schaden | frei |
| Tempo | alle Trupps +15 % Tempo, −20 % Fernkampfschaden | 6 |
| Eifer | alle Trupps greifen 20 % schneller an | 10 |
| Berserker | alle Trupps +30 % Schaden, −10 % Leben | 12 |
| Heldentruppart | Truppart des Helden +30 % Schaden, +1 Rüstung, doppelte Kampferfahrung (steigt doppelt so schnell auf) | 10 |
| Nähe des Helden | eigene Trupps im Umkreis des Heldentrupps (wie ein Banner) +20 % Schaden und +2 Rüstung, solange er lebt | 6 |
| Sold | Anwerben 15 % billiger | 8 |
| Beutejäger | +20 % Gold aus jeder Schlacht | 8 |
| Wundarzt | Heilen 30 % billiger | 6 |
| Feldherr | 1 Trupp mehr im Heer | 12 |

Der Rivale zieht nur Boni, die in der Schlacht oder beim Anwerben wirken (nicht Beutejäger, Wundarzt, Feldherr). Gestrichen im Dezember 2026: Zäh, Wut, Panzer (nur größere Fassungen von Leben, Schaden, Rüstung); alte Spielstände bekommen den Ruhm zurück (`migrateProfile_v2_to_v3`), Held und Rivale laufender Kampagnen den einfachen Bonus (`migrateRun_v3_to_v4`). Gemessene Stärke: siehe „Messung der Freischaltungen“.

## Anführer (früheres Konzept: nur Boni, je zwei, gelten nur für den genannten Archetyp)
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
| Banner der Rache | fällt ein Trupp im Umkreis: +35 % Schaden für alle im Umkreis bis Schlachtende |
| Feldscherbanner | heilt 5 % Leben je Sekunde |
| Rostbanner | Feinde im Umkreis −2 Rüstung (nicht unter 0) |
| Wolfsbanner | nur Reiter: +25 % Tempo, +15 % Schaden |
| Mauerbanner | nur Fußtruppen: +3 Rüstung, −10 % Tempo |
| Fluchbanner | Feinde im Umkreis erleiden +20 % Schaden |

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

Rost-, Wolfs-, Mauer- und Fluchbanner sowie die Banner einzelner Trupparten kamen später dazu (14 Ruhm, Fluchbanner 16) und sind nicht nachgemessen. Im Dezember 2026 gestrichen (zu ähnlich zu anderen Bannern): Ansturmstandarte, Glutbanner, Schattenbanner, Bärenbanner, Ahnenbanner, Pfeilregen; alte Spielstände verlieren sie, der Ruhm fürs Freischalten wird erstattet (`migrateProfile_v1_to_v2`, `migrateRun_v2_to_v3`). Gemessen (zufällige Archetypen-Heere mit 1200 Gold, ein Banner auf einer Seite): jedes Banner bringt etwa 54–69 % Siege statt 53 %.

## Relikte (Dezember 2026, Wunsch des Nutzers)
- 12 Relikte (`src/content/relics.ts`, Regeln `src/core/relics.ts`): dauerhafte Wirkung für den Rest des Laufs auf alle passenden eigenen Trupps (allgemein oder nur eine Rolle: Nahkampf, Fernkampf, Reiter, Kriegsgerät) bzw. zwischen den Schlachten. Seit 22. Dezember 2026 (Wunsch des Nutzers) sind es Fähigkeiten statt fester Prozentwerte, siehe Tabelle. Kein Tragen wie bei Bannern, keine Höchstzahl, jedes Relikt nur einmal je Lauf.
- Freischalten mit Ruhm in der Ruhmeshalle (Reiter „Relikte“, `Profile.relics`, `unlockRelic`); Blutkelch, Knochenamulett und Münzbeutel sind von Anfang an frei.

| Relikt | Wirkung | Ruhm |
|---|---|---|
| Blutkelch | Nahkampftreffer heilen den Angreifer um 8 % des Schadens | frei |
| Knochenamulett | der erste gefallene Trupp steht nach 2 s mit 25 % Leben wieder auf (einmal je Schlacht, nie der Held) | frei |
| Münzbeutel | +10 % Gold, ohne verlorenen Trupp +35 % | frei |
| Kettenhemd | Nahkampf: +3 Rüstung, wenn die Hälfte des Trupps gefallen ist | 8 |
| Wolfszahn | Nahkampf: +12 % Schaden je eigenem Trupp in der Nähe, höchstens 36 % | 8 |
| Himmelspfeil | Fernkampf: erster Schuss jeder Figur vierfach | 6 |
| Ahnenschild | Fernkampf: Nahkampf-Angreifer erleiden denselben Schaden | 6 |
| Goldhufeisen | Reiter: +10 % Tempo, erster Angriff doppelt | 8 |
| Rußzahnrad | Kriegsgerät: +20 % Schaden, Getroffene 3 s halb so schnell | 8 |
| Pilgerstab | erste 10 s: +40 % Tempo, −30 % Fernkampfschaden | 10 |
| Kriegssanduhr | ab 20 s: 25 % schnellere Angriffe | 12 |
| Salbentopf | nach jedem Sieg alle Überlebenden geheilt, Ersetzen 25 % billiger | 6 |

- Auch die Festungen der Regionen 1 und 2 geben ein Relikt (zwei zur Wahl), Relikt-Orte sind häufiger. Eine gewonnene Kampagne bringt dem Bot etwa 4 Relikte (vorher 1–2).
- Kampagne: neuer Ort **Relikt-Ort** (✦, alte Gruft, `NodeType` `relikt`, Stärke 110 %, ab Stufe 2, mindestens einer je Region). Nach dem Sieg zwei Relikte zur Wahl (`offerRelics`, Fenster `showRelicChoice` auf der Karte), ist nur eines frei, gibt es dieses; ist keines mehr frei, gibt es 400 Gold.
- Wellen-Modus: keine Relikte (Wunsch des Nutzers Dezember 2026, siehe unten).
- Anzeige: Kartenleiste „Relikte N“, Fenster „Held und Rivale“, Feldlager ☰-Menü „Relikte N“; Werte fließen ins Trupp-Profil ein. Gegner bekommen keine Relikte. Der Kampagnen-Bot (`scripts/campaignBalance.ts`) wählt Relikte zufällig.

## Ruhm und Freischaltungen
- Ruhm nach jedem Lauf, auch bei Niederlage: für Schlachten, schwere Schlachten, Bosse, Feldzugssieg (Mengen erst beim Balancing).
- **Drei Schwierigkeitsstufen** (Dezember 2026, löst die frühere Regel „keine Härtegrade“ ab): Knappe (das bisherige Spiel), Kriegsherr, Blutfront. Es ändert sich nur das Gold der Gegner: 120 / 128 / 136 % (`DIFFICULTIES` in `src/content/campaign.ts`, angewandt in `enemyGold`). Gewählt vor der Kampagne, fest für die ganze Kampagne; alte Spielstände ohne Angabe laufen als Knappe. Ruhm ist auf allen Stufen gleich. Balancing Dezember 2026 (Auftrag des Nutzers, Stellschrauben nur Startgold, Gegnergold-Zuwachs, Gold je Schlacht und Stufenaufschlag; Ziel für den Bot Knappe 50–60 %, Kriegsherr 25–35 %, Blutfront 10–15 %): Startgold 700 → 850, Zuwachs 80 → 30, Gold je Schlacht bleibt 250, Aufschlag 120 / 135 %. Bot mit 400 Kampagnen je Stufe: Knappe 55 %, Kriegsherr 28 %, Blutfront 12 % (vorher 0 / 0 / 0 %). Startgold und Gold je Schlacht wirken beim Bot kaum, weil er nach 12 Trupps kein Gold mehr sinnvoll ausgeben kann; der Zuwachs des Gegnergolds entscheidet. Damalige Regel fürs Messen (seit dem 22. Dezember 2026 gilt `docs/decisions/009-balancing.md`): Der Kampagnen-Bot (`scripts/campaignBalance.ts`, Stufe mit `--stufe=…`) spielt immer ohne Heldenboni und ohne Banner (Beute verkauft er sofort), damit die Zahlen nur die Stufe zeigen. Er stellt mit derselben Aufstellungs- und Befehls-KI auf wie die Gegner (`placeAsPlayer` in `waves.ts`, Feld gespiegelt; der Held hinten in der Mitte), kauft zufällig dazu und kämpft ohne Ausprobieren (kein Vorwissen über den Ausgang; Wunsch des Nutzers). Aufruf `npx vite-node scripts/campaignBalance.ts -- <Läufe> [BAL] [Preise] --stufe=…`, Standard 100 Läufe. Änderung Dezember 2026 (Auftrag des Nutzers): Startgold 600, Gegner auch in Festungen bis 12 Trupps (`bossMax` 12/12/12), und das Gegnergold ist nie kleiner als der Wert des eigenen Heeres × Stufe (`playerWorth`: Preis aller Trupps, Held voll, je Veteranenrang +60 %, plus ungenutztes Gold; festgehalten beim Vormerken der Schlacht in `CampaignState.targetWorth`, damit Heilen oder Kaufen im Feldlager den Gegner nicht verändert). Neues Balancing Dezember 2026 (Auftrag des Nutzers, nur Gegnergold; Ziel Knappe 30 %, Kriegsherr 20 %, Blutfront 10 %): Der Bot kauft jetzt mit der Kauf-KI des Gegners (`rivalArmy`) und stellt auch den Helden mit der KI auf (vorher stand er nur hinten; das allein kostete in der ersten Schlacht 33 → 57 %). Mit Untergrenze 100 % gewann der Bot 0 %, auch mit fairem Bot (Verluste bleiben, Gegner frisch). Ergebnis: Zuwachs 30 → 38, Untergrenze 100 → 25 % (`BAL.floorPct`, nur noch Sicherheitsnetz), Stufen 100 / 108 / 115 % (vorher 120 / 135). Messung mit je 400 Kampagnen: Knappe 31 %, Kriegsherr 19 %, Blutfront 9 %. Seiten-Fairness (`scripts/sideFairness.ts`): 47 % bei getauschten Heeren, 51 % im Spiegelkampf. Anführer, Rivalen und Archetypen sind von Anfang an offen.
- **Freigeschaltet werden nur neue Banner** (Ruhmeshalle im Hauptmenü). Freigeschaltete Banner kommen in den Beutepool und können in Läufen als Belohnung auftauchen. Banner einer Truppart nur, wenn diese Truppart im Heer ist (`bannerPool`, `bannerFits`). Der Rivale und Feinde in schweren Schlachten tragen ein allgemeines Banner oder eines ihrer eigenen Truppart.
- **Am Anfang kein Banner** im Beutepool; alle Banner werden mit Ruhm freigeschaltet. Solange der Pool leer ist, geben schwere Schlachten statt eines Banners mehr Gold.
- **Ruhm und Freischaltungen getrennt** für Menschen und Orks.
- Freischaltbar: Eiserne Linie, Blutbanner, Sturmbanner, Wolkenschild, Pfahlwall, Falkenauge, Rabenbanner, Wetterfahne sowie (Vorschlag) Kriegstrommel (−10 % Nachladezeit), Schreckensbanner (Feinde −10 % Tempo), Banner der Rache (fällt ein Trupp im Umkreis, +15 % Schaden für die übrigen), Feldscherbanner (Trupps im Umkreis heilen langsam).

## Bossschlachten
Die Region bestimmt Ort und Sonderregel (seit Dezember 2026, siehe „Acht Regionen“ unten), das Kapitel die Stärke (Kapitel 3: Feste des Rivalen, Kampf bis zum Tod), der Rivale Heer, Banner und Wetter.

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

Ursprüngliche Reihenfolge (gilt weiter für alte Spielstände ohne `regions`):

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
Zum Vergleich Wellen-Modus: 600 Startgold (seit Dezember 2026, vorher 500), 250 Gold je Sieg; Gegnergold mindestens eigener Heereswert plus Gold, höchstens 3 Trupps je Truppart wie in der Kampagne.

**Heer und Gold**
| Wert | Startwert |
|---|---|
| Startgold | 600 (der Heldentrupp kostet seinen Preis davon; Dezember 2026 auf Wunsch des Nutzers, vorher 850) |
| Höchstzahl Trupps | 12 (inkl. Anführer), höchstens 3 je Truppart (Anführer extra) |
| Gold: Schlacht | 250 |
| Gold: schwere Schlacht | 250 + Banner (Pool leer: 400) |
| Gold: Bossschlacht (Kap. 1/2) | 450 + Wahl aus zwei Bannern |
| Dorf | alle Archetypen −25 % beim nächsten Anwerben |
| Auffüllen/Heilen | 40 % des Truppenpreises × fehlender Anteil (Leben) |
| Feldlager, Rast | Auffüllen und Heilen kostenlos |
| Schmiede | ein Trupp +1 Veteranenrang |
| Rang kaufen (Feldlager, Trupp-Fenster) | 60 % des Truppenpreises je Rang (`BAL.promotePct`, nicht nachgemessen), bis Elite, nicht für den Helden |
| Verkaufen (Trupp, Banner) | 50 % (Trupp: nach lebendem Anteil) |

**Anführer**
- Anführer-Trupp hat von Anfang an Elite-Werte (+20 % Leben und Schaden) und dazu +40 % Leben (Garde), kann nicht entlassen werden, startet mit „Stellung halten“. Elite-Werte gelten auch für den Rivalen.
- Rivale flieht in Kapitel 1/2 bei 50 % Leben seines Trupps.

**Veteranen**: Veteran nach 2 überlebten Schlachten (+10 % Leben/Schaden), Elite nach 5 (+20 %).

**Gegner**
- Gegnergold = (350 + 38 × Nummer der Schlacht im Lauf) × Faktor × Stufe (Knappe 120 %, Kriegsherr 128 %, Blutfront 136 %), mindestens aber 25 % des Werts des eigenen Heeres (Trupps mit Veteranenrängen plus ungenutztes Gold) × Stufe.
- Faktor: Schlacht 0,9 / 1,0 / 1,1 (1 / 1 / 2 Totenköpfe), schwere Schlacht 1,3 (3 Totenköpfe), Boss 1,3 / 1,4 / 1,45 (Kap. 1/2/3).
- Höchstens 12 Trupps, auch in Festungen (dazu dort Rivale und Leibgarde). Höchstens 3 Trupps je Truppart, beim Spieler ohne den Helden, beim Gegner ohne den Rivalen (die Leibgarde zählt mit).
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
4. Ork-Kampagne: gestrichen (Wunsch des Nutzers).

## Spezialisierungen / Richtungen (Dezember 2026, Wunsch des Nutzers)
- Wird ein eigener Trupp Veteran (durch Kampferfahrung, Schmiede oder Kauf im Feldlager), kann er eine von zwei Richtungen seiner Truppart einschlagen (Knopf „Richtung wählen ▸“ im Trupp-Fenster). Die Wahl bleibt für immer. Als Elite wirkt die Richtung doppelt. Der normale Veteranenbonus (+10 / +20 % Leben und Schaden) bleibt.
- 18 Richtungen (`src/content/specs.ts`, Regeln `src/core/specs.ts`), z. B. Schildwall: Bollwerk (+2 Rüstung, −10 % Tempo) oder Sturmschild (+15 % Schaden, +10 % Tempo).
- Kampagne: Jede Richtung muss erst in der Ruhmeshalle (Reiter „Richtungen“) mit 4 bis 14 Ruhm freigeschaltet werden (nach gemessener Stärke, siehe „Messung der Freischaltungen“). Wellen-Modus: alle Richtungen sind sofort wählbar.
- Wellen-Modus: Veteranenränge sind dort jetzt auch kaufbar (60 % des Truppenpreises, wie in der Kampagne) und wirken in der Schlacht. Der Heereswert zählt Ränge mit, damit die Untergrenze des Gegnergolds fair bleibt. Entlassen erstattet auch das Gold der Ränge (Wellen-Modus voll, Kampagne die Hälfte wie beim Truppenpreis; `rankedValue` in `run.ts`).
- Der Anführer (Held), Gegner und Bots haben nie eine Richtung. Alte Spielstände: Veteranen und Elite-Trupps wählen ihre Richtung später im Trupp-Fenster.

## Messung der Freischaltungen (22. Dezember 2026, Auftrag des Nutzers)
Ziel des Nutzers: mit allen Freischaltungen +20 Punkte Siegquote gegenüber einem Anfänger. Der Nutzer hat dafür erlaubt, Ruhmpreis und Stärke aller Freischaltungen zu ändern (Relikte, Banner, Richtungen, Heldenboni).

Gültige Ziele und Ablauf für künftiges Balancing: `docs/decisions/009-balancing.md`, Messbefehl `npm run balance:kampagne`.

Siegquote des Bots je 400 Kampagnen (jede Zahl ± etwa 5 Punkte). Anfänger: Boni Schaden und Leben, drei freie Relikte, Ereignisse, gekaufte Ränge. Alles: Boni Eifer und Berserker, dazu alle Relikte, Richtungen und Banner, zufällig gewählt.

| Stufe | Gegnergold | Anfänger | alles freigeschaltet | Unterschied |
|---|---|---|---|---|
| Knappe | 120 % | 32 % | 47 % | +15 |
| Kriegsherr | 128 % | 20 % | 38 % | +18 |
| Blutfront | 136 % | 10 % | 30 % | +20 |

Das ist der Stand nach dem Umbau der Relikte zu Fähigkeiten und dem Angleichen der Heldenboni (Auftrag des Nutzers). Vorher (Gegnergold 118 / 128 / 140 %): Anfänger 30 / 15 / 7 %, alles 54 / 40 / 29 %.

Einzeln gemessen nach dem Umbau (600 bis 1200 Schlachten, Zuwachs in Punkten):
- Heldenboni: Eifer 32, Berserker 31, Tempo 27, Schaden 26, Leben 23, Nähe des Helden 18, Rüstung 17, Heldentruppart 14 (ohne den schnelleren Aufstieg).
- Relikte: Pilgerstab 21 (mit −50 % Fernkampfschaden, danach auf −30 % gesenkt), Kriegssanduhr 15, Knochenamulett 11, Kettenhemd 9, Goldhufeisen 9, Rußzahnrad 8, Wolfszahn 7, Blutkelch 4, Himmelspfeil 4, Ahnenschild 4.

Ältere Schritte:

- Zuerst waren die Stufen 100 / 120 / 140 % (Knappe 54 → 69 %, Kriegsherr 28 → 52 %). Das war dem Nutzer zu leicht; Ziel jetzt Anfänger 30 / 20 / 10 %, alles freigeschaltet 50 / 40 / 30 %.
- Der Zuwachs kommt vor allem aus den Heldenboni. Mit den freien Boni Schaden und Leben statt Eifer und Berserker lag er vorher nur bei +12 bis +16.
- Stärkere Relikte und Richtungen allein änderten an der ganzen Kampagne nichts Messbares, mehr Gold für schwere Schlachten mit Banner (400 oder 550 statt 250) auch nicht.
- Eifer (Tempo der Angriffe 15 → 25 %), Berserker (Schaden 25 → 40 %), Heldentruppart (Schaden 20 → 30 %) und Nähe des Helden (10 → 20 %) gelten auch für gegnerische Anführer, die sie ziehen.
- Einzeln gemessen (1200 Schlachten bei den alten, 1920 bei den neuen Werten, Zuwachs in Punkten; Richtungen auf drei Elite-Trupps):
  - Richtungen: Eisenreiter 50 → 42 (jetzt +1 Rüstung, +10 % Leben), Brandschleuder 39, Schnelllader 36, Leibreiter 34, Bollwerk 32, Speerwall 30, Setzschild 30, Weitschütze 16 → 30, Schnellschütze 23, Sattelkrieger 23, Steppenauge 13 → 23, Schwere Lanze 20, Henker 20, Plünderer 5 → 17, Panzerbrecher 14 → 17, Sturmschild 8 → 15, Speerläufer 12 → 15, Berserker 6 → 6.
  - Relikte: Kriegssanduhr 15 → 24, Goldhufeisen 8 → 17, Himmelspfeil 10 → 16, Knochenamulett 12, Rußzahnrad 7 → 12, Kettenhemd 8 → 12, Wolfszahn 4 → 10, Ahnenschild 4 → 8, Blutkelch 6, Pilgerstab 4.
- Ruhmpreise danach: Richtungen Eisenreiter 14; Brandschleuder, Schnelllader 10; Bollwerk, Speerwall, Setzschild, Weitschütze, Leibreiter 9; Berserker 4; übrige 6. Relikte Kriegssanduhr 12, Goldhufeisen 10, Himmelspfeil 8. Boni Berserker 14, Eifer 12.

## Ereignisse (Dezember 2026, Wunsch des Nutzers)
- Zwischen den Schlachten passiert etwas: ein kurzer Text mit Zeichen und 2–3 Wahlmöglichkeiten (`src/content/events.ts`, Regeln `src/core/events.ts`, Fenster `src/gfx/eventUi.ts`). Jede Wahl zeigt vorher ihre Folgen, bei Risiko mit Wahrscheinlichkeit („60 %: ein Relikt · 40 %: nichts“). Manche Wahlen kosten Gold und sind ohne Gold gesperrt.
- Wirkungen nutzen nur Vorhandenes: Gold, Ruhm, Heilen, Verwunden, Rangaufstieg, Trupp gratis (zufällige Truppart, mit Rang), Trupp verloren, Relikt, Banner, Gegnergold der nächsten Schlacht (`RunState.nextEnemyPct`, −30 bis +40 %, gilt für genau eine Schlacht). Ist etwas nicht möglich (kein Platz, kein Relikt frei), gibt es 100 Gold.
- 17 Ereignisse, alle von Anfang an da (kein Freischalten). Keins doppelt, bis alle einmal dran waren (`RunState.seenEvents`). Der Ausgang folgt dem festen Zufall des Laufs: Neuladen ändert ihn nicht.
- Kampagne: neuer Ort **Ereignis** (`?`, Wegweiser mit Laterne, `NodeType` `ereignis`, zählt als Ruhe-Ort, mindestens einer je Region). Ruhm, Heilen, Verwunden und Banner gibt es nur hier (Ereignis bzw. Wahl mit `campaign: true`).
- Wellen-Modus: keine Ereignisse (Wunsch des Nutzers Dezember 2026).
- Ereignisse lösen keine Schlacht aus (Hinterhalt = Verluste bzw. stärkerer Gegner). Der Kampagnen-Bot entscheidet keine Ereignisse.

## Wellen-Modus ohne Relikte, Ereignisse und Banner (Dezember 2026, Wunsch des Nutzers)
- Der Wellen-Modus hat keine Relikte, keine Ereignisse und keine Banner. Er bleibt bei Gold, Anwerben, Veteranenrängen und Richtungen.
- Alte Wellen-Spielstände: vorhandene Relikte bleiben im Spielstand, wirken aber nicht; eine offene Relikt-Wahl oder ein offenes Ereignis wird nicht mehr gezeigt.

## Acht Regionen (Dezember 2026, Wunsch des Nutzers)
- Jede Kampagne zieht **3 von 8 Regionen** zufällig (`pickRegions` in `src/core/campaign.ts`, Vorrat `REGION_POOL` in `src/core/regions.ts`), festgehalten in `CampaignState.regions` (optional, ohne Versionswechsel). Alte Spielstände ohne Angabe behalten Grenzmark, Schwarzmoor, Aschberge (`campaignRegions`).
- Jede Region hat Geländestücke, Wetter und eine eigene **Festung** (`RegionDef.boss`, Gelände über `bossTerrain`). Die Stärke der Festung hängt weiter vom Kapitel ab (`BAL.bossStr`), im letzten Kapitel ist es immer die Feste des Rivalen (Kampf bis zum Tod).
- Festungsnamen: Kapitel 1 und 2 je Region (`boss.<region>`), Kapitel 3 `boss.final`. Erzähltext: Auftakt (`map.story.start`), Text der Region, im letzten Kapitel der Rivale (`…final`).

| Region | Gelände | Wetter | Festung |
|---|---|---|---|
| Grenzmark | Wald, Wald, Hügel, Sumpf | Regen, Nebel, Nacht, Frost, Glatteis | Verstärkung nach 20 s |
| Schwarzmoor | Sumpf, Sumpf, Wald, Ruinen | Regen, Nebel, Schlamm, Nacht | Fluss mit zwei Furten |
| Aschberge | Hügel, Hügel, Ruinen, Ruinen | Glutsommer, Nacht, Nebel, Frost, Glatteis | Palisade mit zwei Lücken |
| Frosthang | Hügel, Hügel, Wald, Ruinen | Frost, Glatteis, Nebel, Nacht | Schlucht: Felswände in zwei Reihen, ein Durchgang von 3–4 Feldern (`addCanyon`, `T_CLIFF`) |
| Totenfelder | Ruinen, Ruinen, Sumpf, Hügel | Nebel, Nacht, Regen | 6 Grabhügel verstreut im Niemandsland, Deckung wie Ruinen (`addBarrows`, `T_BARROW`) |
| Sengende Ebene | Hügel, Ruinen (fast offen) | Glutsommer, Staubsturm, Nacht | Wagenburg vor dem Feind, Durchgänge nur ganz außen, Steinschleudern zerschlagen Wagen (`addWagons`, `T_WAGON`) |
| Flussland | Sumpf, Sumpf, Wald, Wald | Regen, Schlamm, Nebel | Zwei Flüsse mit je zwei Furten (`addTwoRivers`) |
| Brennender Forst | Wald, Wald, Wald, Ruinen | Nacht, Glutsommer, Nebel | Drei brennende Streifen à 3 Felder: jede Sekunde 5 % des vollen Lebens (`addFire`, `T_FIRE`, `FIRE_PCT`) |

- Der Wellen-Modus nutzt seit dem 24. Dezember 2026 Aussehen und Gelände derselben Tabelle, jede Welle eine andere Region (`docs/stand.md`, „Wellen-Modus“).
- Neues Wetter **Staubsturm**: Schützen −15 % Schaden und −1 Feld Reichweite (auch als Rivalenwetter möglich).
- Diese Werte (Feuer 5 %, Staubsturm −15 % / −1 Feld) sind Spielregeln der neuen Festungen, nicht nachgemessen; Balancing nur auf Auftrag.
- Darstellung: Bildstil je Region `src/gfx/regionStyle.ts` (0–2 alt, 3 Dämmerung ohne Spielstand, 4–8 neu): Boden `groundArt.ts`, Licht und Wetter `atmosphere.ts`, Kartenlandschaft `paintLand`/`drawRegionIcon` in `mapArt.ts`, Requisiten (Fels, Wagen, Grabstein, Flammen) `regionProps.ts`.
- Tests `tests/unit/regions.test.ts`, `tests/e2e/regions.spec.ts`.
