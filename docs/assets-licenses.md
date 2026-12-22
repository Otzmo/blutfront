# Herkunft und Lizenzen

Alles Fremde und KI-Erzeugte, das mit dem Spiel ausgeliefert oder in der Werbung gezeigt wird. Stand: 22. Dezember 2026.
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

In Phaser stecken kleinere fremde Teile mit eigenen Hinweisen im Quelltext, unter anderem Matter.js (Liam Brummitt), Earcut (Mapbox, ISC), Simplify (Vladimir Agafonkin, BSD-artig) und ein Audio-Ersatzteil von Chris Wilson (Apache 2.0).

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
| Steam-Bilder, Trailer | Projektordner, nicht im Repository | Aus Spielszenen und Spielgrafik zusammengesetzt, Schriften wie im Spiel | Claude (Code) | 22. Dezember 2026 |

Es gibt keine gekauften oder heruntergeladenen Bilder, Töne oder Musikstücke im Repository. Die einzigen Bilddateien sind die App-Symbole.

## Offen

| Punkt | Was fehlt |
|---|---|
| App-Symbole `public/icon-180.png`, `icon-192.png`, `icon-512.png` | Seit 19. Dezember 2026 im Repository, von Claude eingecheckt. Wie sie erstellt wurden, ist nirgends festgehalten. Vor dem Verkauf klären oder neu aus dem Programm erzeugen |
| Lizenztexte im Spiel | Der Browser-Build enthält sie nicht. MIT und Open Font License verlangen, dass Urheberhinweis und Lizenztext mitgeliefert werden. Vor dem Verkauf einbauen, einschließlich der Teile in Phaser |
| Lizenzdateien von Electron und Chromium | Im fertigen Desktop-Paket prüfen, dass sie dabei sind |
| steamworks.js | Noch nicht eingebaut. Beim Einbau hier eintragen, auch die Steam-Bibliothek von Valve |

## Neue Einträge

Datei oder Paket, Quelle (Link), Lizenz, Urheber, Datum. Bei KI: Werkzeug und Datum. Ohne geklärte, kommerziell nutzbare Lizenz kommt nichts ins Spiel.
