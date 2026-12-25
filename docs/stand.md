# Stand des Spiels

Was es gibt, wie es sich verhalten soll und in welcher Datei es steht. Vor einer Änderung den passenden Abschnitt lesen,
danach hier nachtragen: ein Punkt je Tatsache, kurze Sätze, alte Aussagen ersetzen statt neue danebenzustellen.
Wünsche des Nutzers sind als solche gekennzeichnet und gelten, bis er etwas anderes sagt.

## Regeln und Spielinhalt

### Trupps und Waffen

- `src/core/units.ts` – Grundtypen (Fußtrupp, Reiter, Kriegsgerät) und 14 Waffen.
- Ein Trupp ist ein `Loadout` {base, weapon, ranged?, armor, shield?, offhand?}; das beschreibt nur noch Aussehen, Geschoss und Sonderregeln (Durchschlag, Ausweichen berittener Schützen).
- Gültig sind nur die 9 Archetypen: `unitDef()` nimmt alle Kampfwerte und den Preis aus `ARCH_STATS` und wirft bei anderen Ausrüstungen.
- `melee` ist die Nahkampfwaffe, auf die Schützen und Fernkampf-Maschinen wechseln, wenn ein Feind näher als 1 Feld ist (`MELEE_SWITCH`; ganzer Trupp, `inMelee`/`engaged` in `simState.ts`).
- Schild: 75 % Fernkampfschaden (`SHIELD_RANGED_PCT`).
- Alte Spielstände: `migrateLoadout` (Fernkampfwaffe in `weapon`, gestrichene Waffen mit Erstattung); Trupps, die danach keine Truppart sind, fallen beim Laden heraus.
- Die freie Ausrüstung (Waffen- und Rüstungspreise, Schild/Zweitwaffe frei wählbar) ist entfernt.

### Befehle

- Befehle (`Orders` in `types.ts`, optional an `SquadPlacement` und `Squad`), vereinfacht auf Wunsch des Nutzers: kein Zielbefehl und keine bevorzugten Ziele (jeder Trupp greift den nächsten Feind an, den er treffen kann; die Jagd-Eigenschaft `hunter` des Säbels ist entfernt), keine Verbände, keine Leibwache.
- Befehle in zwei Stufen (Wunsch des Nutzers, 25.12.2026): Bewegung und Startzeit, frei kombinierbar. „Abwarten“ gibt es nicht mehr als eigenen Befehl, es ist Vorrücken mit Wartezeit.
- Stufe 1, Bewegung (`Orders.move`, `MOVE_ORDERS`): Vorrücken, Flanke, Auf Reichweite (nur Fernkampf), Halten.
- Stufe 2, Startzeit (`Orders.start`, `ORDER_STARTS`): sofort, nach 5/10/15 s oder „Feind nah“. Halten hat keine Startzeit (`startOf` gibt dann 0).
- „Feind nah“: Der Trupp geht los, sobald ein Feind höchstens `NEAR_START` = 6000 Milli-Felder (3 Rasterzellen) von der Truppmitte entfernt ist, und wartet danach nie wieder (`wakeSquad` in `simulate.ts`). Kommt keiner, bleibt er stehen, auch unter Beschuss aus der Ferne. Im Feldlager zeigt ein grüner Kreis die Entfernung.
- Beim Warten greift ein Trupp an, was in Reichweite kommt (`moveFigure` in `simMove.ts`).
- Flanke automatisch oder mit gezeichnetem Weg (`Orders.path`, bis `PATH_MAX_POINTS` = 8 Wegpunkte als Versatz in Milli-Feldern zur Startzelle, wandert beim Verschieben mit; `pathHold` = am Ende stehen bleiben und halten, sonst bei Feindnähe abbrechen und angreifen).
- Zeichnen im Feldlager über „Selbst zeichnen“ (`pathDraw`, `addPathPoint`, `finishPath` in `DeployScene`), in der Sim `followPath` in `simMove.ts`.
- Ältere Befehle (`warten`, `hinterhalt`, `stellung`) stellt `migrateRun_v4_to_v5` in `save.ts` beim Laden um (Spielstand-Version 5).
- Der Gegner bekommt Befehle von `enemyOrders` in `waves.ts` (keine Flanke, kein „Feind nah“; sein Verhalten blieb bei der Umstellung gleich).
- Im Feldlager Knopf „Alle entlassen“ (mit Rückfrage), Knopf „Nochmal“ und Reiter „Befehle“ (Bewegung mit Unterwahl, darunter „Wann geht es los?“, Übernehmen für gleiche Truppart oder Grundtyp).
- Reiter „Profil“ und „Befehle“ im Trupp-Fenster; Profil und Feind-Auswahl zeigen das ausführliche Profil `profileDetail` in `DeployScene` (Werte je Waffe, Rüstungswirkung, Boni gegen Grundtypen, Veteranen, Befehlshaber-Boni, Anführer, Banner, Gelände).
- Knopf „Feindpläne“ unter dem Feld (`renderPlans`) zeichnet die besonderen Bewegungen aller Gegner; die Gegnerliste (`showEnemyList`) zeigt je Truppart eine Karte mit großem Bild, Anzahl und Bewegung.
- Im Trupp-Fenster steht unter dem Namen die Rolle der Truppart (`archDesc`), nicht die Ausrüstung; die Bewegungsknöpfe sind groß und tragen ihr Bildzeichen.
- Beim gewählten Trupp zeigt `drawIntent` in `DeployScene` auf dem Feld, was er vorhat (Pfeil, gestrichelt mit Wartezeit, Haltebalken, gezeichneter Weg, Kreis für „Feind nah“). Der Erklärtext unten im Fenster schrumpft bei großer Schrift (`setExplain`). Test: `tests/e2e/befehle.spec.ts`.

### Archetypen

- Archetypen (`src/content/archetypes.ts`: Ausrüstung, Werte, Preis aus der Tabelle des Nutzers; Namen und Texte in den Sprachdateien; `src/core/archetypes.ts`: Zuordnung und Preise): Es gibt nur noch diese 9 Trupparten (Schildwall, Schlächter, Speerträger mit Speer und Schild, Bogen, Armbrust, Jäger, Ritter, Reiterschützen, Steinschleuder; Orks mit eigenen Namen, gleichen Werten).
- Kein freies Ausrüsten mehr, kein Haken im Menü.
- `unitDef` überschreibt für Archetypen Leben, Rüstung, Tempo, Schaden, Abklingzeit, Reichweite und Boni mit `ARCH_STATS`, `loadoutCost` gibt ihren Preis.
- Spieler wirbt über „Anwerben ▸“ (`showArchetypePicker`) an; Gegner kauft nur Archetypen.
- Trupps mit anderer Ausrüstung fallen beim Laden aus dem Spielstand.
- Das Waffensystem in `units.ts` bleibt als Unterbau (Grafik, Namen, Bewegungsart der Fernkampfwaffen).

### Kampagne

Konzept und Zahlen: `docs/kampagne-konzept.md`. Regeln in `src/core/campaign.ts`, alle Stellschrauben in `BAL`.

**Schlachten und Gegnergold**

- Gegnergold (`enemyGold`): (350 + 38 × Nummer der Schlacht) × Stärke des Orts × Schwierigkeitsstufe.
- Sicherheitsnetz: nie weniger als `BAL.floorPct` = 25 % vom Wert des eigenen Heeres (`playerWorth`: Trupps mit Veteranenrängen plus ungenutztes Gold, beim Vormerken in `targetWorth` festgehalten) × Stufe.
- Eine Untergrenze von 100 % machte die Kampagne unschaffbar (Bot 0 %), weil Verluste bleiben und der Gegner frisch kommt.
- Gegner haben bis zu 12 Trupps, auch in Festungen; dort kommen Rivale und Leibgarde dazu. Verstärkung höchstens 3 Trupps, dafür 3 weniger im Hauptheer.
- Höchstens 3 Trupps je Truppart für Spieler und Gegner, auch im Wellen-Modus (`MAX_SAME_ARCH`; Spieler über `archFull` in `run.ts`, Wellen-Gegner in `generateWave`). Held und Rivale zählen nicht mit, die Leibgarde schon. Im Anwerbefenster steht dann „höchstens 3“ (Wunsch des Nutzers Dezember 2026).
- `applyCampaignResult` rechnet Verluste, Veteranen, Gold und Ruhm ab.
- Je normaler oder schwerer Schlacht ein Auftrag (`MapNode.task`, `TASKS`: Hauptheer, Vorhut, Schützenposten, Tross). Er verschiebt die Anteile und steht als Abzeichen auf der Karte und im Ortsfenster.
- Dazu eine zufällige Schlachtordnung der Aufstellung (`WaveOpts.formation`, `FORMATION_IDS` in `waves.ts`, Zuschläge in `formationScore`), nicht in Festungen.

**Schwierigkeit und Balancing**

- `CampaignState.difficulty` aus `DIFFICULTIES`: Knappe 120 %, Kriegsherr 128 %, Blutfront 136 % Gegnergold, wirkt nur in `enemyGold`; fehlt die Angabe, gilt Knappe.
- Wahl im rechten Teil von `CampaignSetupScene` (letzte Wahl `Profile.lastDifficulty`), Anzeige in der Kartenleiste (`map.status`), gewonnene Stufen `Profile.wonDifficulty` im Hauptmenü.
- Startgold 600 (Wunsch des Nutzers Dezember 2026).
- Balancing Dezember 2026 nur über das Gegnergold. Ziel des Nutzers: Knappe 30 %, Kriegsherr 20 %, Blutfront 10 %; gemessen mit je 400 Kampagnen: 31 / 19 / 9 % (Stufen 100 / 108 / 115 %, Bot ganz ohne Boni).
- Neues Balancing 22. Dezember 2026 mit Freischaltungen: zuerst Stufen 118 / 128 / 140 %, Ruhmpreise der Richtungen gestaffelt. Danach Freischaltungen verstärkt (Heldenboni, Relikte, Richtungen), Ziel +20 Punkte durch alle Freischaltungen erreicht (+24 / +25 / +22; Anfänger 30 / 15 / 7 %, alles freigeschaltet 54 / 40 / 29 %). Nach dem Umbau der Relikte und Heldenboni gelten die heutigen Stufen 120 / 128 / 136 %: Anfänger 32 / 20 / 10 %, alles freigeschaltet 47 / 38 / 30 %: `docs/kampagne-konzept.md`, Abschnitt „Messung der Freischaltungen“.
- **Balancing nur auf ausdrücklichen Auftrag, Kampagne und Wellen-Modus getrennt** (Wünsche des Nutzers, 22. Dezember 2026). Ziele Anfänger 30 / 20 / 10 %, alles freigeschaltet 50 / 40 / 30 %, je ±5 Punkte; Ablauf in `docs/decisions/009-balancing.md`.
- Messbefehl `npm run balance:kampagne` (`scripts/campaignBalance.ts`): je 400 Kampagnen für alle drei Stufen, als Anfänger und mit allem freigeschaltet, Tabelle mit Ampel. Optionen `--laeufe`, `--start`, `--gegnergold`; unter 400 Läufen gilt es als Probelauf ohne Ampel. Rechnet auf allen Prozessorkernen.
- Der Bot kauft und stellt mit derselben KI auf wie die Gegner (`rivalArmy` mit zufälliger Kriegsordnung und der Heldentruppart als Lieblingstruppe; `placeAsPlayer` in `waves.ts`, Feld gespiegelt, auch der Held) und kämpft ohne Vorwissen über den Ausgang (Wünsche des Nutzers). Ereignisse, Relikte, Richtungen und Bannerträger wählt er zufällig. Die frühere Messung ganz ohne Boni gibt es nicht mehr.
- `scripts/sideFairness.ts` prüft die Fairness der Seiten (gleiche KI, Seiten getauscht: 47 %, Spiegelkämpfe 51 %).
- `scripts/archBalance.ts` misst die Preise der Archetypen (Zufallsheere gleichen Goldes, Siegquote gewichtet mit Goldanteil, Ziel 50 %).

**Eigener Held**

- Nur die Menschen sind spielbar (`PLAYABLE` in `MenuScene`), Orks sind nur Gegner (Wunsch des Nutzers). Feste Regionen alter Spielstände: `REGIONS_BY`/`regionsOf`.
- `HeroDef` in `run.ts`, Wahl in `CampaignSetupScene`: Name (zufällig, „Anderer Name“), Truppart (`HERO_ARCHS`: alle 9, Preis geht über `heroCost` vom Startgold ab) und 2 Boni (`HERO_BONUS_SLOTS`).
- 12 Boni in `HERO_BONUSES`, 3 frei, der Rest mit Ruhm in der Ruhmeshalle (`Profile.heroBonuses`, `unlockHeroBonus`); letzte Wahl in `Profile.lastHero`; nicht zwei aus derselben `group` (`bonusAllowed`).
- Werte für alle Trupps über `commanderBonus`; für die Heldentruppart und in der Nähe des Helden über `heroSquadBonus`. Die Nähe wirkt als `SquadPlacement.auraDmgPct` und `auraArmor` am Heldentrupp, weniger Fernkampfschaden (Tempo) als `arrowPct`, schnellerer Aufstieg der Heldentruppart als `archXp` in `applyCampaignResult` (`simModifiers.ts`, wie ein Banner-Umkreis).
- Feldzug-Boni: Gold `goldPct` in `applyCampaignResult`, Heilen `healOffPct` in `healCost(sq, leader)`, mehr Trupps `squadsAdd` in `maxSquads`.
- Zäh, Wut und Panzer sind gestrichen; alte Spielstände über `REMOVED_BONUSES`/`migrateBonusList` in `save.ts`.
- Veteranenrang kaufen im Trupp-Fenster (`promoteCost`/`buyPromotion`, `BAL.promotePct` = 60 % des Truppenpreises, Knopf „★ Veteran/Elite“ in `deploy/selection.ts`).

**Rivale**

- `RivalDef`, zufällig über `randomRival`: Name, Truppart, Kriegsordnung (`doctrine`, `DOCTRINES`: Anteile je Rolle), 2 Boni, Banner, Wetter seiner Festungen. Seine Boni gelten nur in Festungen.
- Seine Heere baut `rivalArmy` nach der Kriegsordnung, eigene Truppart etwa ein Viertel, kein Kontern; an `generateWave` über `WaveOpts.picks`.
- Er steht mit einem Elite-Trupp vor sich und flieht nach der Fluchtregel (`leader`).
- Er zeigt sich nach und nach (`rivalKnown`/`rivalLines`): jede gewonnene Schlacht eine Angabe, vor der Festung alles. Knopf „Held und Rivale ▸“ (`heroInfo` in `MapScene`), Unbekanntes als verschlossenes Kästchen (`PopLine.locked`).

**Karte und Fenster**

- Schmiede: `enterNode` merkt die offene Wahl in `CampaignState.forge` (optional, ohne Versionswechsel), `useForge` löst sie ein; nach dem Neuladen erscheint das Fenster wieder.
- Fällt ein Anführer als letzte Figur seiner Seite, steht auch das in `leaderEnd` (`simEnd.ts`; Erfolg „Kopf der Schlange“, Text der Niederlage).
- Szenen `CampaignSetupScene` (Wahl) und `MapScene` (Weltkarte, Dorf, Feldlager, Schmiede, Aufgeben); Wege erzeugt `generateRegion`.
- Aufgeben während eines Marsches setzt `gaveUp`: Die Ankunft speichert dann nichts mehr. Das Ortsfenster verspricht Ersatzgold für fehlende Banner nur in schweren Schlachten.
- Kartengrafik `src/gfx/mapArt.ts`: gemalte Landschaft je Region (`makeNoise`/`paintLand`), Bilder der Ortsarten `mn_*`, Nebel, Wolken, Krähen.
- `MapScene` legt alles Kartige in den Container `layer` (Maske aufs Kartenrechteck, zoomt im Kameraflug). Wege geschwungen (`curve`), die Heerfigur marschiert (`go` → `arrive`), Nebel nach Entfernung.
- Kapitelbeginn: Erzähltext vor der dunkel durchscheinenden Landschaft und Kameraflug (`intro`/`flyover`, gemerkt unter `blutfront.chapterSeen`).
- **Alle Fenster, die auf der Karte aufgehen, füllen den Bildschirm** (Wunsch des Nutzers, 23. Dezember 2026): dahinter ist nichts zu sehen und nichts anklickbar, bis das Fenster zu ist. Bausteine in `gfx/modal.ts`: `coverScreen` (undurchsichtige Fläche, fängt Klicks), `fullPanel` (Holzfenster), `closeCorner` („×“ oben rechts). Neue Kartenfenster immer damit bauen. `MapScene.popup` vergrößert die Schrift, solange der Text passt, und zeigt mit `art` das Bild des Ortes. Test `tests/e2e/kartenfenster.spec.ts`.
- Fenster als Schriftrolle über den ganzen Bildschirm (`scroll`), Umgebungston `sfx.ambience`. Grauer Text in Kartenfenstern nutzt das hellere `POP_DIM`. Die Heerleiste zeigt freie Plätze bis `maxSquads` als blasse Ringe.

**Spielstand und Simulation**

- `RunState.campaign` und `Squad.hp`/`xp`/`leader`; eigener Spielstand `blutfront.campaign.v1`, Umschalten über `setMode` (`run.ts`).
- `SquadPlacement.hp` (Leben je Figur in Promille), `armorAdd`, `dmgPct`, `leader` ('hold' = fällt er, verliert die Seite; 'flee' = flieht bei halbem Leben). Ergebnis: `SquadStats.endHp` und `leaderEnd`.

### Banner und Wetter

- Wetter und 25 Banner in `src/content/effects.ts`, Wirkung in `src/core/simModifiers.ts` (Umkreis `BANNER_RADIUS`). Banner tragen, verkaufen und wählen in `campaign.ts`.
- 9 Banner gelten nur für eine Truppart (Feld `arch`; außerhalb der Sim `bannerFits`, Text mit `{arch}` über `bannerText`). Als Beute (`bannerPool`) nur, wenn die Truppart im Heer ist; Rivale und Feinde tragen nur allgemeine oder zur eigenen Truppart passende.
- 6 Banner im Dezember 2026 gestrichen, alte Spielstände über `REMOVED_BANNERS` in `save.ts` mit Ruhm-Erstattung.
- Leuchten in Bannerfarbe (`glowColor`) unter jedem gestärkten eigenen Trupp: `drawBannerGlow` in `deploy/placement.ts` und `battle/hud.ts`.
- Karte: Fenster „Banner N“ (`bannerList`, eigene und mögliche Beute, Seiten zu 10), Bannerwahl nach der Festung als zwei Karten (`bannerChoice`). Ortsfenster schwerer Schlachten und Festungen nennen die möglichen Banner. Je Banner ein Zeichen in `emblem` (`sceneArt.ts`).
- Ruhmeshalle `FameScene`: Reiter Banner und Heldenboni, Banner in Seiten zu 14 mit ◂/▸, Freischalten je Fraktion mit Ruhm (`Profile.banners`).

### Festungen

- Je Region eine Regel (`RegionDef.boss`, `bossTerrain`), dazu Verstärkung (`SquadPlacement.arrive`).
- Fluss mit Furten (`addRiver`), zwei Flüsse (`addTwoRivers`), Schlucht (`addCanyon`, `T_CLIFF`), Grabhügel (`addBarrows`, `T_BARROW`).
- Palisade (`addPalisade`: Deckung gegen Fernkampf, von Kriegsgerät zerstörbar, `EV_WALL`), Wagenburg (`addWagons`, `T_WAGON`, wie Palisade, `isWall`).
- Feuer (`addFire`, `T_FIRE`, `FIRE_PCT` Leben je Sekunde).
- Sperren umgeht die Bewegung über Lücken (`routeAround` in `simField.ts`).

### Regionen

- Regionen (Wunsch des Nutzers Dezember 2026; Konzept und Tabelle in `docs/kampagne-konzept.md`, „Acht Regionen“): 8 Regionen in `REGION_POOL` (`src/core/regions.ts`: Grenzmark, Schwarzmoor, Aschberge, Frosthang, Totenfelder, Sengende Ebene, Flussland, Brennender Forst), jede Kampagne zieht 3 (`pickRegions`, gespeichert in `CampaignState.regions`, optional; alte Spielstände behalten die feste Reihenfolge `REGIONS_BY` über `campaignRegions`/`regionsOf`).
- Neues Wetter Staubsturm (`staubsturm`).
- Bildstil je Region in `src/gfx/regionStyle.ts` (Boden, Licht, Figurenlicht `LIGHT` in `gfx/units.ts`, Wetter, Kartenlandschaft, Requisiten in `regionProps.ts`).
- Festungsname Kapitel 1/2 je Region (`boss.<region>`), Kapitel 3 `boss.final`; Erzähltext `map.story.start/<region>/final`.
- Texte gibt es nur für die Kampagne der Menschen (eine Ork-Kampagne gibt es nicht; ihre Texte im Dezember 2026 auf Wunsch des Nutzers gelöscht).
- Tests `tests/unit/regions.test.ts`, `tests/e2e/regions.spec.ts`; Wellen-Modus `tests/unit/waveRegions.test.ts`, `tests/e2e/wellenRegionen.spec.ts`.

### Relikte

- Relikte (Wunsch des Nutzers Dezember 2026; Konzept in `docs/kampagne-konzept.md`): 12 Relikte in `src/content/relics.ts` (Wirkung auf alle eigenen Trupps oder eine Rolle, Gold `goldPct`, Heilen `healOffPct`), Regeln in `src/core/relics.ts` (`unlockedRelics`/`unlockRelic` mit Ruhm, `relicPool`, `offerRelics` zwei zur Wahl, `chooseRelic`, `relicBonus` und `relicPerks` je Trupp, `relicSum`, `healsWounded`, `addBonus`).
- Fähigkeiten (Dezember 2026): `Perks` in `core/types.ts`, am Trupp als `SquadPlacement.perks`; Wirkung in `simModifiers.ts` (`applyPerks`), `simDamage.ts` (`applyHitPerks`, `reviveSquads`), `simFigure.ts`, `simMove.ts`. Das Wiederaufstehen zeigt `raiseDead` in `scenes/battle/effects.ts`. Gold ohne Verlust `flawlessPct`, Heilen nach dem Sieg `healWounded`.
- Besitz in `RunState.relics`, Wahl in `RunState.relicChoice` (beide optional, ohne Versionswechsel), freigeschaltet in `Profile.relics`.
- Nur Kampagne: Ort `relikt` (Stärke `RELIC_NODE_STR`, mindestens einer je Region in `generateRegion`), Sieg dort oder in der Festung der Regionen 1 und 2 in `applyCampaignResult` (beide Wahlen nacheinander auf der Karte: erst Relikt, dann Banner); im Wellen-Modus geben `relicPool`, `relicBonus` und `relicSum` nichts.
- Wirkung in `campaignPlacements`, Heilen über den dritten Wert von `healCost`.
- Anzeige `src/gfx/relicUi.ts` (Bild `relicIcon`, Wahl `showRelicChoice` in `MapScene`, Liste `showRelicList` über die Kartenleiste und das ☰-Menü des Feldlagers, dort nur in der Kampagne), Reiter „Relikte“ in `FameScene`, Ortsbild `mn_relikt` in `mapArt.ts`.
- Tests `tests/unit/relics.test.ts`, `tests/unit/perks.test.ts`, `tests/e2e/relics.spec.ts`, `tests/e2e/perks.spec.ts`.

### Spezialisierungen

- Spezialisierungen („Richtungen“, Wunsch des Nutzers Dezember 2026; Konzept in `docs/kampagne-konzept.md`): 18 Richtungen in `src/content/specs.ts` (je Truppart zwei, Werte `armorAdd`, `dmgPct`, `hpPct`, `speedPct`, `cdPct`, `rangeAdd`, `splashPct`, 4 bis 14 Ruhm nach gemessener Stärke), Regeln in `src/core/specs.ts` (`unlockedSpecs`/`unlockSpec` mit Ruhm, `availableSpecs`: im Wellen-Modus alle sofort, in der Kampagne nur freigeschaltete; `canChooseSpec` ab Veteran, nicht der Anführer, nur einmal; `chooseSpec`; `specBonus` als Elite doppelt).
- Feld `Squad.spec` und `Profile.specs` (optional, ohne Versionswechsel; alte Veteranen wählen später).
- Veteranenränge sind jetzt auch im Wellen-Modus kaufbar (gleicher Preis) und wirken dort (`vet` in `battlePlacements`)
- `armyValue` zählt Ränge mit (`rankedValue`), damit Rangkäufe die Untergrenze des Gegnergolds nicht senken
- Entlassen erstattet das Rang-Gold mit (Wellen-Modus voll, Kampagne zur Hälfte; Wunsch des Nutzers).
- Gegner und Bots haben nie eine Richtung.
- Anzeige: Knopf „Richtung wählen ▸“ im Trupp-Fenster (`deploy/selection.ts`), Wahlfenster `src/gfx/specUi.ts`, Untertitel „Veteran · Bollwerk“, Raute neben den Rangwinkeln (`squadMarks`), Reiter „Richtungen“ in `FameScene`, Texte `spec.*` (Wirkung über `specText` aus den Werten).
- Tests `tests/unit/specs.test.ts`, `tests/e2e/specs.spec.ts`.

### Ereignisse

- Ereignisse (Wunsch des Nutzers Dezember 2026; Konzept in `docs/kampagne-konzept.md`): 17 Ereignisse in `src/content/events.ts` (Wahlen mit Kosten und Ausgängen mit Wahrscheinlichkeit, Wirkungen `gold`, `fame`, `heal`, `wound`, `xp`, `recruit`, `lose`, `relic`, `banner`, `enemy`; `campaign: true` = Kennzeichen aus der Zeit, als es Ereignisse auch im Wellen-Modus gab; heute gibt es Ereignisse nur in der Kampagne), Regeln in `src/core/events.ts` (`eventPool` im Wellen-Modus leer, `eventChoices`, `pickEvent` ohne Wiederholung, `canChooseEvent`, `chooseEvent` mit festem Zufall, `withEventPct`).
- Felder `RunState.event`, `seenEvents`, `nextEnemyPct` (optional, ohne Versionswechsel; `nextEnemyPct` wirkt in `enemyGold`/`currentWave` und wird nach der Schlacht gelöscht).
- Kampagne: Ort `ereignis` (Ruhe-Ort, mindestens einer je Region in `generateRegion`, `enterNode` merkt das Ereignis vor).
- Fenster `showEvent` in `src/gfx/eventUi.ts` (Karte), Ortsbild `mn_ereignis`, Texte `event.*`.
- Tests `tests/unit/events.test.ts`, `tests/e2e/events.spec.ts`.

### Wellen-Modus

- Regeländerungen gelten immer für Kampagne und Wellen-Modus (Wunsch des Nutzers Dezember 2026; Test `tests/unit/wellenRegeln.test.ts`).
- Ausnahme: Relikte, Ereignisse und Banner gibt es nur in der Kampagne. Alte Wellen-Spielstände behalten Relikte ohne Wirkung; offene Relikt-Wahlen und Ereignisse werden nicht gezeigt.
- `run.ts`: Startgold `START_GOLD` 600 wie in der Kampagne, Gold, Anwerben, Entlassen mit voller Erstattung, Spielstand `blutfront.run.v2`, Profil mit bester Welle je Fraktion.
- `waves.ts`: endlose Wellen. Gegner-Befehle ab Welle 2 je nach Einheit, ab Welle 3 Konter gegen `run.scouted` (Heer der letzten gewonnenen Schlacht).
- **Jede Welle eine andere Region** (Wunsch des Nutzers, 24. Dezember 2026): `waveRegion` in `regions.ts` mischt alle acht zufällig, erst danach wird neu gemischt, nie zweimal dieselbe hintereinander. Ergibt sich aus Seed und Welle, steht nicht im Spielstand.
- Aussehen und Geländestücke kommen aus der Region (Tabelle „Acht Regionen“). Das Wetter der Region und die Sonderregeln der Festungen gelten im Wellen-Modus nicht.
- Fluss mit zwei Furten in der Mitte (`waveHasRiver`): im Flussland immer, sonst in `WAVE_RIVER_PCT` = 20 % der Wellen. Er liegt zufällig in Reihe 5 oder 6, damit keine Seite immer näher am Wasser steht; alle Geländestücke bleiben daneben vollständig.
- Name der Region und Hinweis auf den Fluss stehen oben im Feldlager, der Name auch in der Ansage vor der Schlacht. Nach dieser Änderung wurde nicht neu gemessen oder balanciert (nur auf Auftrag).
- Gegnergold wächst jede Welle und ist nie kleiner als `BAL.floorPct` des eigenen Heereswerts plus ungenutztes Gold (`currentWave`).
- Gegner höchstens 12 Trupps (`MAX_SQUADS`), übriges Gold macht sie zu Veteranen. Eigenes Heer höchstens 12 (`CAMPAIGN_MAX_SQUADS`; Wunsch des Nutzers Dezember 2026); alte Spielstände mit mehr Trupps behalten sie, werben aber nicht mehr an.

### Gegner-KI

- `placeEnemy` bewertet jedes Feld nach Rolle, Gelände und dem Weg durchs Niemandsland: zähe Trupps vorn, Schützen hinter eigenen Nahkämpfern und auf Hügel oder im Wald, Nahkämpfer zu Fuß gern in Ruinen und Wald und gegen viele Reiter im Sumpf, Reiter auf die Flanke mit dem freieren Weg, Kriegsgerät hinten.
- `enemyOrders` gibt Befehle nach Einheit, Platz und Gelände: Schützen immer „Auf Reichweite“, Reiter in der Mitte immer als abwartende Reserve (`npm run ai-strength`: Siegquote der KI 64 → 70 %). Schützen im Gelände „Halten“ zu lassen hat geschadet.
- Eigene automatische Aufstellung: `autoplace.ts`.

### Gelände

- `src/core/terrain.ts` – Gelände je Rasterzelle: pro Schlacht die 3×3-Stücke der Region (ohne Angabe je eins aus Wald, Sumpf, Hügel, Ruinen) an zufälliger Stelle, mindestens zwei freie Felder Abstand untereinander.
- **Wirkung je Truppenart** (Wunsch des Nutzers, 24. Dezember 2026): Jeder Trupp ist Infanterie oder Reiter und dazu Nahkampf oder Fernkampf (`troopGroups`), beide Wirkungen gelten zusammen. Je Gelände ein Vorteil und ein Nachteil, sonst nichts; Ebene neutral. Tabelle `TERRAIN_EFFECTS`, Abfrage `groundOn`:

| Gelände | Vorteil | Nachteil |
|---|---|---|
| Toter Wald | Infanterie −40 % Fernkampfschaden erlitten | Reiter −50 % Tempo |
| Sumpf | Infanterie +20 % Schaden gegen Reiter | Reiter −60 % Tempo |
| Hügel | Fernkampf +25 % Reichweite | Infanterie −30 % Tempo |
| Ruinen, Grabhügel | Nahkampf −50 % Fernkampfschaden erlitten | Reiter −65 % Tempo |
| Furt | Reiter nur −30 % Tempo | Infanterie −50 % Tempo |

- Die Steinschleuder zählt im Gelände wie Reiter mit Fernkampf (Wunsch des Nutzers, 24. Dezember 2026), ist sonst aber kein Reiter: Boni gegen Reiter, auch der im Sumpf, wirken nicht gegen sie. Im Handbuch steht sie extra.
- Es zählt immer, wo die Figur selbst steht (beim Sumpf der Angreifer). Fluss, Felswand, Palisade, Wagen und Feuer wirken wie bisher auf alle.
- Die Geländetexte im Spiel entstehen aus der Tabelle (`terrainLines`, im Trupp-Profil nur die eigenen Wirkungen: `terrainLinesFor`, beide `campaignText.ts`; Wortteile unter `ground` in den Sprachdateien). Das Handbuch erklärt die Kategorien auf einer eigenen Seite.
- Tests `tests/unit/terrainEffects.test.ts`, `tests/e2e/gelaende.spec.ts`. Nach dieser Änderung wurde nicht neu gemessen oder balanciert (nur auf Auftrag).
- Karte 12×12 Zellen: Gegner Reihen 0–2, Niemandsland 3–8, Spieler 9–11.

### Simulation

- Deterministisch, ohne Phaser, läuft im Web Worker (`src/platform/simWorker.ts`), Ersatz im Hauptthread. Takt 20 Ticks/s (Entscheidung 002).
- `simulate.ts` zeigt den Ablauf eines Ticks und nennt die Teile: `simState.ts` (Figuren und Trupps), `simField.ts` (Gelände, Sperren), `simModifiers.ts` (Banner, Held, Wetter), `simFigure.ts` (Ziel, Angriff), `simMove.ts` (Bewegung, Gedränge), `simDamage.ts` (Schaden), `simEnd.ts` (Sieg, Ergebnis), `intMath.ts` (Ganzzahl-Rechnung).
- Ein neues Banner oder Wetter braucht einen Eintrag in den Tabellen in `simModifiers.ts`.
- Festgehaltene Ergebnisse: `tests/unit/simGolden.test.ts` mit den Schlachten aus `tests/fixtures/battles.ts`.

## Bedienung und Technik

### Einstellungen

- Einstellungen: Fenster `src/gfx/settings.ts` (Lautstärke Gesamt/Musik/Effekte 0–10, Ton, Sprache, Schriftgröße 100/115/130 %, Grafik, Vollbild, Kamerawackeln, Steuerung, Hilfe, Lizenzen), erreichbar über den Knopf ☰ (`menuButton` in `settings.ts`): oben rechts in Hauptmenü, Ruhmeshalle, Feldzugwahl und Endbildschirm, in der Leiste von Karte und Schlacht (in der Schlacht ohne Neuaufbau), im Feldlager über dessen ☰-Menü.
- Eigene Ton- und „?“-Knöpfe, den Sprachknopf und den Knopf „Fehlerprotokoll“ gibt es nicht mehr (Wunsch des Nutzers Dezember 2026); Ton, Sprache und Hilfe liegen nur in den Einstellungen, Tasten M und F1/H wirken weiter.
- Solange Einstellungen, Steuerung oder Handbuch offen sind, steht die Schlacht still: Die Fenster decken über `coverScreen` den ganzen Bildschirm ab (überall im Spiel, auch in Menü und Schlacht), `BattleScene.update` fragt `windowOpen` (`gfx/modal.ts`).
- Wechselt die Szene mit offenem Einstellungsfenster (z. B. beim Aufbruch auf der Karte), meldet sich das Fenster beim Zerstören seines Hintergrunds ab (`dim.once(DESTROY)`), sonst stürzt das Spiel beim nächsten Tastendruck ab.
- Feldzugwahl: Held, Boni und Schwierigkeit bleiben beim Neuaufbau nach Sprach- oder Schriftwechsel erhalten.
- Einstellungen `volume`, `shake`, `textSize` (optional, ohne Versionswechsel).
- Schriftgröße: `text()`, `title()`, `button()` in `ui.ts` rechnen über `fpx()`; Knopftexte schrumpfen auf Knopfbreite; enge feste Stellen mit `fitBox` (nie kleiner als normal; mit `min` auch darunter, z. B. Bannerliste). Trupp-Profil und Einheitenkarten im Handbuch schrumpfen, bis sie in ihr Fenster passen.
- Sprache oder Schriftgröße geändert: der Bildschirm baut sich beim Schließen neu auf (`onRebuild`).
- Lizenzen (Wunsch des Nutzers 23. Dezember 2026): Fenster `src/gfx/licenses.ts`, links die fremden Bausteine, rechts der Lizenztext zum Durchblättern (englisches Original aus `src/content/licenses/`, Liste und Umbruch in `src/content/licenses.ts`). Der Build entfernt einen GPL-Teil aus Phaser (`vite.config.ts`). Entscheidung `docs/decisions/010-lizenzen.md`, Test `tests/unit/licenses.test.ts`.
- Test `tests/e2e/settings.spec.ts`.

### Texte und Sprachen

- Texte: alle sichtbaren Texte in `src/i18n/de.json` (Vorlage) und den Übersetzungen `en.json`, `fr.json`, `es.json`, `ru.json`, `zh.json` (gleiche Schlüssel; Französisch, Spanisch, Russisch und Chinesisch auf Wunsch des Nutzers Dezember 2026, übersetzt von Claude, nicht von Muttersprachlern geprüft; neue Texte immer in alle sechs Dateien), Zugriff über `t(key, {param})`/`tList` aus `src/i18n`.
- Namen und Beschreibungen aus Spieldaten über `src/gfx/names.ts` (Trupp-Name immer über `unitName(loadout, fraktion)`, nie die technische Ausrüstung) und `src/gfx/campaignText.ts` (Schlüssel aus der Kennung, z. B. `arch.<id>.name.<fraktion>`).
- Sprache aus den Einstellungen (`language`), sonst Systemsprache; Umschalter in den Einstellungen.
- Kyrillisch über die Schriftteile `@fontsource/eb-garamond/cyrillic-*` (Cinzel hat keins, Ersatz Georgia), Chinesisch über Schriften des Systems (`FONT_TITLE`/`FONT_BODY` in `ui.ts`, keine eigene Schriftdatei)
- Schriftteile lädt `loadLangFonts` (`src/gfx/langSupport.ts`), chinesischer Zeilenumbruch zwischen Zeichen über `installCjkWrap`/`wrapCjk` (`src/gfx/cjkWrap.ts`, Test `tests/unit/languages.test.ts`).
- Tests: `tests/unit/i18n.test.ts` (gleiche Schlüssel und Platzhalter in allen Sprachen, jeder Schlüssel im Code vorhanden, keine deutschen Texte im Darstellungscode außer Protokolleinträgen), `tests/e2e/language.spec.ts` (je Sprache Menü, Kampagnenwahl, Karte und Handbuch, Bilder `test-results/lang-*.png`), `tests/e2e/endText.spec.ts` (drei Siegtexte der Kampagne, zufällig gewählt in `EndScene`, passen in jeder Sprache auf die Schriftrolle).
- Playwright läuft mit `locale: 'de-DE'`.

### Eingabe

- Eingabe: Aktionssystem in `src/input/` (Belegung `actions.ts`, Gamepad/Tastatur `hub.ts`), Fokus und Fokusrahmen `src/gfx/focus.ts` (jeder `button()` meldet sich an, andere Ziele mit `registerFocus`; Szenen beantworten eigene Aktionen mit `sceneActions`), Controller-Stick bewegt einen Zeiger mit echten Mausereignissen, Fenster „Steuerung“ `src/gfx/controls.ts`, Symbole `src/gfx/glyphs.ts`.
- Im Feldlager zusätzlich ein Feldzeiger für Steuerkreuz/Pfeiltasten (`src/scenes/deploy/padField.ts`, über `sceneEdge`/`pauseFocus`).
- Entscheidung `docs/decisions/005-eingabe.md`.

### Bedienung

- Bedienung: `src/gfx/help.ts` (Kriegshandbuch, öffnet über die Einstellungen, das ☰-Menü des Feldlagers oder Taste F1/H; Textseiten in zwei Spalten mit goldenen Stichwörtern aus „Stichwort: Text“, Einheiten als 3×3-Karten mit Mensch und Ork, Kategorien als vier Karten mit Trupps und Geländewirkung und einem Streifen für die Steinschleuder, Gelände als Karten mit kleinem Bild, Befehle mit Bildzeichen `moveIcon` aus `orderIcons.ts`; zu lange Seiten werden kleiner gesetzt), `src/gfx/orderIcons.ts` (Befehlsabzeichen über Trupps mit Bildzeichen für die Bewegung, darüber Sanduhr mit Sekunden oder Auge für „Feind nah“, auch beim Gegner), `src/gfx/orderText.ts` (Befehlstexte aus den Sprachdateien).
- Feldlager: Mehrfachauswahl (Umschalt+Klick, Rahmen) zum gemeinsamen Verschieben und Befehligen, Rückgängig (Knopf und Strg+Z, Schnappschuss von Gold/Trupps).
- Schlacht: Klick auf eine Figur zeigt Trupp, Befehl und Verluste; Schützen wechseln sichtbar die Figur im Nahkampf.
- Touch in `button()` (`ui.ts`): kurzes Antippen löst sofort aus, langes Drücken zeigt nur die Erklärung (bis zum nächsten Antippen).

### Handy und Zoom

- Handy-Modus (`src/gfx/mobile.ts`, `MOBILE` = Touch und kleiner Bildschirm, zum Testen `?handy=1`): größere Leisten im Feldlager und in der Schlacht, Knopf „Gegner ▸“ statt Gegner-Übersicht (`showEnemyList`), kein Maus-Hinweis unten. In der Kampagne ist „Anwerben“ schmaler, damit neben „Alle heilen“ genug Platz für „Zum Kampf!“ bleibt (Test in `tests/e2e/pruefung.spec.ts`).
- Auswahlfenster werden mit `wrapScaled`/`wrapAdd` (`ui.ts`) als vergrößerter Container an den Rand gelegt (`finishPanel`/`padd` in `DeployScene`, Objekte unter `DEPTH_UI` wie Feldbeschriftungen bleiben draußen).
- Zoom: `setupZoom` (`src/gfx/zoomCam.ts`) in Schlacht und Feldlager (`enabled: true`; Feldlager seit Dezember 2026 auf Wunsch des Nutzers, `src/scenes/deploy/zoom.ts`: Mausrad, zwei Finger, rechte Maustaste verschiebt, Q/E bzw. LB/RB wenn kein Trupp-Fenster offen ist, Knöpfe − / + unten links über der Leiste, Zurück zeigt alles, wenn kein Fenster offen ist; der Feldzeiger hält die Ansicht über `zc.reveal` mit).
- Schlacht: Mausrad, Zwei-Finger-Zoom, Knöpfe − / + in der Leiste (nicht auf dem Handy), Q/E bzw. LB/RB, ziehen oder Pfeiltasten verschieben, Esc/Zurück zeigt alles
- Vergrößert folgt die Kamera nach 4 s ohne Eingabe (`FOLLOW_PAUSE_MS`) der Mitte der lebenden Figuren bzw. dem gewählten Trupp (`follow` in `BattleScene`, `zc.drift`).
- Klicks aufs Feld über `zc.world(p)`.
- Test `tests/e2e/zoom.spec.ts`.
- `main.ts` passt das Spiel an `visualViewport` an.
- App vom Home-Bildschirm: `public/manifest.webmanifest` und Icons (`public/icon-*.png`), Hinweis im Menü; hochkant zeigt `index.html` „Bitte das Handy quer halten“.

### Bildschirm und Grafikstufen

- Bildschirm: feste Fläche 1280×720, `Scale.FIT` mit schwarzen Rändern, gemalt in echter Bildschirmauflösung (seit Dezember 2026: `src/gfx/hires.ts`, Faktor 1–2, Handy bis 1,5, Grafikstufen hoch/mittel/niedrig in `src/gfx/quality.ts` und `qualityMath.ts`, Start hoch, sinkt bei unter 38 Bildern/s von selbst und nur bis zum Neustart (Wunsch des Nutzers Dezember 2026), Einstellung `quality`; Teilchen aller Szenen laufen durch `installParticleShare`, Zierde mit `deco` anmelden, nie Dinge mit Bedeutung fürs Spiel; kein `preFX` auf Objekten, `shadowBlur` mit `ctx.getTransform().a` malnehmen)
- Vollbild über `src/platform/display.ts` (Knopf im Hauptmenü, Einstellung `fullscreen`).
- Entscheidung `docs/decisions/006-bildschirm.md`, Bilder in 3 Größen aus `tests/e2e/screens.spec.ts`.

### Desktop-App

- Schutz (`main.cts`): `CONTENT_POLICY` erlaubt nur mitgelieferte Dateien und keine Verbindung ins Netz; Wechsel auf fremde Seiten wird blockiert und protokolliert.
- Desktop: Electron in `electron/` (`main.cts` Fenster, Protokoll `app://game/`, F11/Alt+Enter; `preload.cts` Brücke `DesktopBridge` aus `src/platform/desktop.ts`, synchron, nur `electron` importieren; `files.cts` Spielstände in `<userData>/saves` atomar, Protokoll `<userData>/logs` rotierend).
- Vollbild durch F11 oder Alt+Enter meldet der Hauptprozess (`bf:fullscreenChanged`, `onFullscreenChange` in `platform/display.ts`); das Spiel speichert es und zeigt es in den Einstellungen.
- Übersetzt nach `dist-electron/` (`tsconfig.electron.json`).
- Steam nur Platzhalter (`src/platform/steam.ts`, im Hauptprozess `steam.available = false`), steamworks.js noch nicht eingebunden.
- Pakete mit electron-builder (`electron-builder.yml`): `npm run electron:build` legt Ordner und Zip für Linux und Windows in `release/` ab
- GitHub-Workflow „Desktop-Builds“ (`.github/workflows/desktop.yml`) baut beide zum Herunterladen, nur von Hand gestartet (Automatik bei Push auf Wunsch des Nutzers Dezember 2026 abgeschaltet; Pakete nach dem Abholen auf GitHub löschen).
- Test `tests/e2e/desktop.spec.ts` (Headless unter Linux ohne Bildschirm), Testordner über `BLUTFRONT_USER_DATA`.
- Entscheidung `docs/decisions/007-desktop.md`.

### Szenen und ihre Dateien

- `src/scenes/` – Boot, Menu, Deploy (Feldlager: anwerben, ausrüsten, aufstellen; Klick zeigt Reichweite bzw. Geländewirkung), Battle (spielt das vorberechnete Ergebnis ab), End.
- Die großen Szenen sind aufgeteilt: Die Klasse hält Zustand, `create` und Eingabe
- Teile liegen als Funktionen `(scene, …)` in `src/scenes/deploy/` (`camp` Leiste und ☰-Menü, `selection` Trupp-Fenster, `pickers` Anwerben/Gegnerliste, `placement` Feld, Wege, Feindpläne, `shared` Maße und `profileDetail`), `src/scenes/battle/` (`playback`, `effects`, `hud`, `intro` mit Schlussbild) und `src/scenes/map/` (`region` Zeichnen, `panels` Fenster und Leiste, `intro`).
- Wo oben „in `DeployScene`“ usw. steht, ist der jeweilige Unterordner gemeint.

### Prüfungen auf GitHub

- `.github/workflows/check.yml` prüft jeden Branch: Typen, Lint, Regeltests und alle Browser-Tests, verteilt auf 8 Rechner (etwa 6 Minuten). `deploy.yml` ruft sie für `main` auf; nur bei Erfolg geht die Webseite online.
- Die Rechner dort zeichnen sehr langsam. In Browser-Tests deshalb `settle`, `clickText` und `expect.poll` benutzen, nie feste Wartezeiten.

## Grafik und Ton

### Ansicht und Figuren

- Ansicht „schräg von vorn“ (`iso.ts`): Feld als Rechteck, eigenes Heer links, Gegner rechts, Welt-x läuft in die Tiefe; `PX`/`PY` Bildpunkte je Feld.
- Feld oben (`ORIGIN_Y` = 32, damit Figuren der hintersten Reihe nicht über den Bildrand ragen), alle Anzeigen und Knöpfe in einer schmalen Leiste unten ab `PANEL_TOP`.
- Leiste im Feldlager: Welle/Gold, Anwerben, Aufstellen, Zurück, Feindpläne, Gegner ▸, ☰-Menü (Alle entlassen, Einstellungen, Hauptmenü), in der Kampagne „Alle heilen“, Zum Kampf.
- Leiste in der Schlacht: Welle, ☰, Kräfte, Tempo, Überspringen. Wiedergabe mit `PLAY_SPEED` = 2, 1× ist also doppelte Echtzeit.
- Feldlager-Fenster decken genau die Aufstellungszone des Gegners ab (`ZONE_X0`/`ZONE_X1`/`ZONE_Y0`/`ZONE_Y1`, `PW`, `sidePanelX`, Rahmen über `frame`), auf dem Handy nicht vergrößert. Der Schlacht-Trupp steht oben rechts.
- Alle Bilder entstehen im Programm: `textures.ts` für Boden, Gelände, Geschosse und Effekte, `unitArt.ts` für Figuren aus Körper, Rüstung und Waffe.
- Namen der Figurenbilder: `u_<fraktion>_<waffe>_<rüstung>[_v1|_v2]` plus `_anim` mit `idle`, Laufzyklus `w0`…`w5` (`WALK_FRAMES`) und Angriff `a0`…`a3` (`ATTACK_A`: Ausholen, Schwung, Treffer, Nachschwingen).
- Glieder werden über stufenlose Werte gestellt (`Pose`: Schritt `s`, Schlag `a`, Laufphase `ph` für Räder; Fernkampf über `on`/`drawPull`).
- Gemalt 1,5-mal größer als die Textur (`SS`) und heruntergerechnet, mit Lichtkante, Formschatten (Schattenseite rechts unten), Umriss und Bodenschatten.
- Schützen bekommen ihr Nahkampfbild schon beim Laden der Schlacht (sonst Ruckler beim Waffenwechsel).
- Drei Varianten je Trupp (`UNIT_VARIANTS`: Hautton, Haare/Bart, Kriegsbemalung, Fell- und Pferdefarbe), Figur i nutzt Variante i % 3.
- Gelände obenauf: `terrainView.ts`.

### Schlachtfeld-Boden

- Schlachtfeld-Boden: `src/gfx/groundArt.ts` malt den ganzen Boden als ein Bild (`paintGround`, direkt als Bild gezeigt, die letzten drei bleiben im Speicher, feines Korn `grain` in voller Auflösung; Ränder der Geländearten in `weight` buchtig statt an Zellkanten, Fluss und Furt als ein Wasserlauf `stream`, jeder Hügelblock als eigene Kuppe mit Licht von oben links; Stil je Region über `groundStyleFor` und `styleOfRegion` in `regionStyle.ts`, 3 = Wellen-Modus; Helligkeit `LIFT` und Farbkraft `SAT`, Waldboden `FOREST_FLOOR`, damit das Feld klar lesbar ist) mit weichen Übergängen zwischen Geländearten, Spuren, Pfützen, Trümmern
- Felswand `paintCliff`, Bäume `ensureTrees`/`treeKeys`.
- `drawField(scene, {style, terrain})` in `field.ts` nutzt es, `terrainView.ts` zeichnet bei gemaltem Boden nur noch Bäume, Schilf, Ruinen, Fluss/Palisade obenauf; Bäume und hohes Schilf werden durchsichtig, solange eine Figur dahinter steht (`fadeOverUnits`).

### Figuren und Darstellung

- Darstellung: Ring in Heerfarbe unter jeder Figur (`teamRing` in `gfx/units.ts`, gold und geschlossen = eigenes Heer, rot und unterbrochen = Feind, damit die Heere auch bei Rot-Grün-Schwäche zu unterscheiden sind), versetzte Glieder im Trupp (`rankShift` in `gfx/units.ts`, nur Darstellung: jedes zweite Glied ein paar Bildpunkte seitlich, in der Schlacht `BattleScene.shiftX`; die Simulation kennt das nicht), Figuren-Texturen in dreifacher Auflösung, auf dem Handy doppelt (`UNIT_RES` in `unitArt.ts`, `UNIT_SCALE` entsprechend kleiner; feste Bildgrößen immer aus `img.height` rechnen; gemessen Dezember 2026 in einer Schlacht 12 gegen 12: etwa 80 MB Figurenbilder, Ladezeit +0,8 s, Rechenzeit je Bild unverändert etwa 3 ms), Licht der Region als Farbton auf allen Figuren (`setUnitLight`/`unitLight` in `gfx/units.ts`, gesetzt von `drawField`), Karte als Platte mit Erd-/Felswänden (`drawCliffs` in `field.ts`), Abendlicht und Nebel.
- Speerträger tragen einen kleinen hellen Rundschild (`spearShield` in `unitArt.ts`), der Schildwall einen großen; Ringe mit dunklem Saum.
- Schlacht und Feldlager: Hauptkamera zoomt (`setupZoom`), zweite Kamera `uiCam` für Bedienelemente; Objekte ab Tiefe `DEPTH_FX + 10` zeigt nur die zweite Kamera (Zuordnung jedes Bild in `postupdate`).
- Lebensbalken je verwundetem Trupp, Staub hinter Reitern, Schweife hinter Geschossen.

### Licht und Wetter

- Licht und Wetter: `src/gfx/atmosphere.ts`.
- `addAmbience(scene, style)` (aus `drawField`) gibt jeder Region eine Tageszeit (Grenzmark Abenddämmerung mit Abendstaub und Rauchsäule, Schwarzmoor Zwielicht mit Irrlichtern und dichterem Nebel, Aschberge Glut von unten mit Ascheregen und Rauchsäulen), dazu Wolkenschatten und Krähenschwärme.
- `addWeather(scene, cond, k)` zeigt die Bedingung (Schlacht voll, Feldlager mit k = 0,5): Regen mit Spritzern und Blitzen, Schlamm mit Nieselregen und nassem Glanz, dichte Nebelbänke, Mondlicht bei Nacht, Raureif am Rand und Schnee bei Frost, Eisglanz bei Glatteis, Hitzeflimmern (WebGL-Verschiebung der Hauptkamera) bei Glutsommer
- Atemwölkchen bei Frost/Glatteis (`breathPuff`).

### Schlachteffekte

- Schlachteffekte (`BattleScene`, Texturen in `src/gfx/battleFx.ts`): Vorspann mit Kinobalken, Ort, Gegner und Wetter (`playIntro`, Klick überspringt), Zeitlupe nur in der Darstellung (`slowMo`) beim ersten Zusammenprall, beim Fall eines Anführers (`leaderFell`, Lichtsäule) und beim letzten Tod (`finalTick`)
- Aufprall von Reitern/Streitwagen, Splitter (`splinter`), bleibende Blutspritzer, steckende Pfeile und Bolzen, Krater, Wrack mit Rauchsäule, fallengelassene Waffen und Schilde (`droppedWeapon`), Schatten unter Geschossen, Leuchten unter Anführer und Rivale
- Schlussbild `endBackdrop` (Sieg: Strahlen, Funken, Banner; Niederlage: Glut, Asche, zerrissenes Banner).
- Effekte entfallen beim Überspringen, Zeitlupe ab 4×.
- Figuren: Atmen im Stand, Laufzyklus, Hieb und Schuss mit eigenem Rhythmus je Waffe (`battle/blowMath.ts`, Zeiten in Takten; `startBlows` schaut in den Ereignissen voraus, damit der Schwung genau beim Schaden trifft; Waffenspur `weaponTrail`), Treffer als kurzer heller Abdruck (`flashHit`, keine rote Färbung), Figuren rücken im Gedränge auseinander (`battle/spread.ts`, nur Darstellung), Felseinschlag mit Staub und Erdbrocken ohne Feuer
- Test `tests/unit/battleView.test.ts`, Zurückzucken bei Treffern (`hitUntil`), Sturz nach hinten mit Nachfedern
- Fahnen wehen (`drawFlag(..., t)` in `campaignMarks.ts`)
- Bei Nacht und Nebel trägt jede vierte Figur eine Fackel (`torches`).

### Hauptmenü

- Hauptmenü (`MenuScene`): zwei gleich große Holzkarten „Wellen-Modus“ und „Kampagne“ in der Bildmitte direkt unter dem Titel (`CY` = 205; Bild, Beschreibung, Zahlen: beste Welle bzw. Ruhm, Siege und höchste gewonnene Schwierigkeit, immer auf Kartenbreite; mit Spielstand ist „Fortsetzen“ der rote Hauptknopf mit Stand darunter, „Neu“ klein mit Rückfrage; Ruhmeshalle in der Kampagnenkarte), Heere groß unter den Karten links und rechts (Maßstab 2,2), Karten mit weichem Schatten, Wellen-Karte ohne Spielstand mit Hinweiszeile, oben rechts nur ☰, in der Desktop-App unten rechts „Beenden“.
- Gemaltes Bild `ensureMenuBackdrop` in `src/gfx/menuArt.ts` (glühender Himmel mit Licht hinter dem Titel und Rauchwolken aus weichen Ballen, helle Ebene mit rotem Schein und Speeren, Vulkan, brennende Burg links, Orklager rechts, Ebene mit Speeren), flackernde Feuer mit Rauch (`MENU_FIRES`), Nebel, Bodennebel, Funken aus dem Feld, Blitze über dem Vulkan (`volcanoLightning`), Glut, Krähen (`menuCrows`)
- Titel als Text mit Eisen-Blut-Verlauf, Glühen (roter Text mit Schatten dahinter) und herablaufenden Tropfen (`ensureDrip`)
- Kriegsbanner (`ensureWarBanner`) hinter den Heeren.

### Nebenbildschirme

- Nebenbildschirme (`src/gfx/sceneArt.ts`): Pergament `ensureParchment`, Schriftrolle `ensureScroll`, Medaillon mit Bildnis (`ensureMedallion` + `ensureMedallionBg`, Maske), Ruhmeshalle `ensureHallBackdrop` mit Bannern `ensureHallBanner` (verhüllt = gesperrt).
- `CampaignSetupScene`: Pergamentkarten mit großem Bildnis vor dem Menübild.
- Beginnt man einen neuen Feldzug, während ein alter läuft, wird dessen Ruhm wie beim Aufgeben gutgeschrieben (`bankFame`).
- `FameScene`: Halle mit Fackeln.
- „Neuer Rekord!“ im Wellen-Modus nur, wenn die Bestmarke übertroffen wurde, nicht beim Einstellen (`raiseBest` in `core/profile.ts`).
- `EndScene`: Sieg mit Strahlen und jubelndem Heer, Niederlage mit brennendem Feld; Bilanz auf der Schriftrolle.

### Oberflächenstil

- Oberflächenstil (`src/gfx/ui.ts`): `panel()` als dunkles Holz mit Brettern, Eisenrahmen, Eckbeschlägen und Nieten
- `button()` als Holz bzw. rot lackiert (primary) mit Eisenkante und Nieten
- Farbverläufe nur über `fillVertical`: ohne Grafikbeschleunigung (Canvas) malt Phaser Verläufe schwarz, dort ersetzen sie Streifen.
- Rückfrage auf dem Knopf selbst („Wirklich?“, „Alten verwerfen?“): `askTwice`, verfällt nach 6 Sekunden (echte Zeit, nicht Spieluhr).
- Symbole `icon(scene, 'gold'|'fame'|'troops'|'orders', …)` (Feldlager-Gold, Kartenleiste, Kräfteanzeige der Schlacht, Reiter „Befehle“)
- Ereignisse einer Szene (`update` usw.) immer über `whileActive` (`gfx/sceneEvents.ts`) anmelden: Phaser räumt sie beim Neuaufbau nicht selbst weg.
- Während des Vorhangs ist die Eingabe der alten Szene aus (`fadeTo`), damit kein Knopf mehrfach wirkt.
- Szenenwechsel über `fadeTo` mit Vorhang (zwei rauchige Hälften mit Glutkante schließen sich, öffnen sich in der neuen Szene beim Ereignis `create`).

### Ton

- Ton (`src/audio/`, nur Web-Audio-Synthese, keine Dateien; Entscheidung `docs/decisions/008-ton.md`; seit Dezember 2026 im 16-Bit-Klang): `sfx.ts` Zentrale (Lautstärken, Begrenzer, Geräusche mit Raumhall, Musik, Umgebung mit Rufen im 16-Bit-Klang), `synth.ts` Klangbausteine und Instrumente (Hall aus erzeugter Impulsantwort, Metall, Stimme mit Formanten, Chor, Blech, Flöte, Harfe, Glockenspiel, warme Fläche, Zupfbass, Pauke, Trommel, Schelle; `crush` stuft grob ab und dämpft die Höhen), `sounds.ts` die 11 Geräusche (alle über `crush`; Kriegshorn, Sieg- und Niederlagen-Klang auf Wunsch des Nutzers ganz entfernt), `music.ts` ein Stück für alles („Ansturm“, `MusicKind = 'main'`, alle Szenen rufen `sfx.music('main')`, läuft beim Szenenwechsel weiter; drei Fassungen, Schleife `LOOP_BARS` = 48 Takte; Klangweg mit Echo `musicChain`) mit Taktplaner `MusicPlayer`, `preview.ts` rendert offline (Test `tests/e2e/audio.spec.ts` prüft Pegel über `window.__audioPreview`; damit lassen sich auch WAV-Hörproben erzeugen; Unit-Test `tests/unit/music.test.ts` prüft, dass jede Melodiezeile genau einen Takt füllt).
- Freigabe nach dem ersten Klick, Stummschalten mit M bzw. in den Einstellungen.

## Auswertung

### Auswertung nach der Schlacht

- Auswertung nach jeder Schlacht: Knopf „Auswertung ▸“ im Ergebnisfenster öffnet `showReport` (`src/scenes/battle/report.ts`) mit den Reitern Übersicht (Summen beider Seiten, Kräfteverlauf als Kurve, Dauer, Wendepunkt, Hinweise wie bester/schwächster Wert fürs Gold je Truppart), Dein Heer und Feinde (jeder Trupp einzeln, Verluste, Schaden, Erlitten, Getötet, Schaden je 100 Gold, Seiten zu 12).
- Q/E bzw. LB/RB wechseln in der offenen Auswertung den Reiter (`scene.reportTab`); Zoom und Verschieben der Schlacht ruhen so lange, einmal Zurück schließt sie.
- Rechnung in `src/core/battleReport.ts` (`battleReport`, Verlauf aus `frames` mit `TIMELINE_POINTS` Messpunkten).
- Nach einer Niederlage heißt der beste Trupp „Tapferster Trupp“.
- „Held der Schlacht“, „Tapferster Trupp“ und „Gefährlichster Feind“ im Ergebnisfenster zählen den einzelnen Trupp, wie in der Auswertung; nur die Tabelle fasst Trupparten zusammen.
- Grund des Ausgangs im Ergebnisfenster: `battle/resultText.ts`. Endet die Schlacht nach 90 Sekunden durch Zeitablauf (`r.timeout`), sagt der Text das und behauptet nicht, der Rivale sei gefallen oder das Heer vernichtet; auch der Endbildschirm nennt dann nicht seinen Tod. Die Zeitregel steht im Kriegshandbuch unter Kampf.
- Das Geländefenster zeigt in der Schlacht nur echtes Gelände (`terrainInfo(..., onlySpecial)`).

### Statistik und Erfolge

- Statistik und Erfolge: `persistOutcome` (`battle/playback.ts`) ruft nach jeder Schlacht `recordBattle` (`src/core/achievements.ts`) auf
- Das zählt in `Profile.stats` (Schlachten, Siege, Niederlagen, Feinde, Gefallene, Schaden, Schaden je Truppart) und schaltet Erfolge aus `src/content/achievements.ts` frei (`Profile.achievements`, beide Felder optional, ohne Versionswechsel).
- Jeder Erfolg braucht eine Prüfung in `CHECKS`, sonst wirft `recordBattle`.
- Der Erfolg `eine_art` verlangt 3 Trupps derselben Truppart, höchstens so viele wie `MAX_SAME_ARCH` erlaubt.
- Neue Erfolge erscheinen als Schilder unten links neben dem Ergebnisfenster, auf dem Handy kurz oben (`showAchievements` in `BattleScene`). Die Kennung ist zugleich die Steam-Kennung.
- An Steam gehen sie erst mit diesem Fenster (`unlockAchievement` in `platform/steam.ts`), nicht schon beim Speichern vor der gezeigten Schlacht: Sonst verriete die Steam-Meldung den Ausgang. Wer das Spiel mitten in der Schlacht beendet, verliert nichts: Das Hauptmenü meldet alle erreichten Erfolge erneut (`syncAchievements`). Test `tests/e2e/erfolge.spec.ts`.
- Ruhmeshalle: dritter Reiter „Erfolge“ mit allen Erfolgen und der Statistik.
- Texte `achievement.<id>.name/desc`.
