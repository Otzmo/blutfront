# Herkunft und Lizenzen

Alles Fremde und KI-Erzeugte, das mit dem Spiel ausgeliefert oder in der Werbung gezeigt wird. Stand: 23. Dezember 2026.
Eingetragen wird nur, was sich belegen lässt. Unklares steht unter „Offen“. Das ist eine Bestandsliste, keine Rechtsberatung.

## Fremde Bausteine im Spiel

Lizenzen aus den Lizenzdateien der installierten Pakete.

| Baustein | Version | Wofür | Lizenz | Urheber laut Lizenzdatei |
|---|---|---|---|---|
| Phaser | 3.90.0 | Spiel-Grundgerüst | MIT | Richard Davey, Phaser Studio Inc. |
| eventemitter3 (Teil von Phaser) | siehe `package-lock.json` | Ereignisse | MIT | Arnout Kazemier |
| Zod | 4.6.7 | Prüfung von Spieldaten und Spielständen | MIT | Colin McDonnell |
| Electron | 45.8.2 | Desktop-App | MIT; der enthaltene Browser Chromium hat eigene Lizenzen | Electron-Mitwirkende |
| Schrift Cinzel (`@fontsource/cinzel`) | 5.3.1 | Titel | SIL Open Font License 1.1 | The Cinzel Project Authors |
| Schrift EB Garamond (`@fontsource/eb-garamond`) | 5.3.1 | Fließtext, Kyrillisch | SIL Open Font License 1.1 | The EB Garamond Project Authors |

Electron legt `LICENSE.electron.txt` und `LICENSES.chromium.html` in den fertigen Programmordner (Linux-Paket geprüft am 23. Dezember 2026).

Die Lizenztexte stehen im Spiel unter Einstellungen → Lizenzen (`src/content/licenses/`, Entscheidung `docs/decisions/010-lizenzen.md`).

In Phaser stecken kleinere fremde Teile, unter anderem Matter.js, Earcut, RBush und Simplify.js (MIT, ISC, BSD, EDL). Vollständige Liste: `src/content/licenses/phaser-parts.txt`. Der Video-Ersatzteil `rvfc-polyfill` (GPL 3.0) wird beim Build entfernt. Das Audio-Ersatzteil von Chris Wilson (Apache 2.0) liegt nur im Quelltext von Phaser, nicht in der ausgelieferten Datei.

Chinesische Schrift und die Ersatzschrift Georgia kommen vom Gerät des Spielers und werden nicht mitgeliefert.
Werkzeuge nur für die Entwicklung (Vite, TypeScript, Vitest, Playwright, ESLint, Prettier, electron-builder) stehen nicht im Spiel und deshalb nicht hier.

## Mit Hilfe von KI erstellt

Vom Projektinhaber am 22. Dezember 2026 für die Steam-Angabe bestätigt: Grafik, Musik, Geräusche, Texte und Übersetzungen.

| Inhalt | Wo | Wie | Werkzeug | Zeitraum |
|---|---|---|---|---|
| Grafik (Figuren, Karten, Oberfläche, Effekte) | `src/gfx/`, `src/scenes/` | Entsteht im Programm, keine Bilddateien | Claude (Code) | Dezember 2026 |
| Musik und Geräusche | `src/audio/` | Entstehen im Programm, keine Tondateien | Claude (Code) | Dezember 2026 |
| Texte auf Deutsch | `src/i18n/de.json` | Geschrieben mit KI | Claude | Dezember 2026 |
| Übersetzungen (en, fr, es, ru, zh) | `src/i18n/` | Übersetzt mit KI, nicht von Muttersprachlern geprüft | Claude | Dezember 2026 |
| App-Symbole (gekreuzte Schwerter) | `public/icon-180.png`, `icon-192.png`, `icon-512.png` | Bilddateien, von Claude erstellt (Angabe des Projektinhabers, 23. Dezember 2026) | Claude | Dezember 2026 |
| Steam-Bilder, Trailer | Projektordner, nicht im Repository | Aus Spielszenen und Spielgrafik zusammengesetzt, Schriften wie im Spiel | Claude (Code) | 22. Dezember 2026 |

Es gibt keine gekauften oder heruntergeladenen Bilder, Töne oder Musikstücke im Repository. Die einzigen Bilddateien sind die App-Symbole.

## Offen

| Punkt | Was fehlt |
|---|---|
| Einzelne Angaben in Phaser-Teilen | Lizenztext von Gavin Kistner nicht abrufbar (Urheber und Link stehen im Spiel); klasse/vecmath nennen nur „BSD-2-Clause“ ohne eigene Copyright-Zeile |
| steamworks.js | Noch nicht eingebaut. Beim Einbau hier eintragen, auch die Steam-Bibliothek von Valve |

## Neue Einträge

Datei oder Paket, Quelle (Link), Lizenz, Urheber, Datum. Bei KI: Werkzeug und Datum. Ohne geklärte, kommerziell nutzbare Lizenz kommt nichts ins Spiel.
