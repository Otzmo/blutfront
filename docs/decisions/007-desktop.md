# 007 – Desktop-App mit Electron, Steam als Platzhalter

## Kontext

Das Spiel soll als Desktop-App auf Steam erscheinen (`docs/architecture.md` §1, §9, §10), aber weiter im Browser
laufen. Spielstände sollen als Dateien im Benutzerordner liegen (Steam Auto-Cloud), das Protokoll als Datei.

## Entscheidung

- `electron/` mit drei Dateien, als CommonJS (`.cts`) übersetzt nach `dist-electron/`:
  - `main.cts`: Fenster (1280×720, mindestens 960×540, ohne Menüleiste), lädt das Spiel über das eigene Protokoll
    `app://game/` aus `dist/` (Web Worker und Schriften verhalten sich wie im Browser). Nur eine Instanz.
    F11 und Alt+Enter schalten Vollbild. Abstürze des Spiels gehen ins Protokoll.
  - `preload.cts`: Brücke `window.blutfrontDesktop` mit genau der Schnittstelle `DesktopBridge`
    (`src/platform/desktop.ts`). Kontext-Isolation und Sandbox an, kein Node im Spiel. Synchron über
    `ipcRenderer.sendSync`, weil die Ablage (`src/platform/storage.ts`) synchron ist; Spielstände sind klein.
  - `files.cts`: Spielstände in `<userData>/saves/` (temporäre Datei, `fsync`, Umbenennen), Dateinamen geprüft;
    Protokoll `<userData>/logs/blutfront.log`, ab 1 MB nach `blutfront.1.log` verschoben.
- Steam: Platzhalter. Der Hauptprozess meldet `steam.available = false`; `src/platform/steam.ts` schreibt
  Erfolge dann nur ins Protokoll. steamworks.js wird eingebunden, wenn es eine Steam-App-ID gibt.
- Befehle: `electron:dev` (Vite-Server + App), `electron:start` (App aus `dist/` + `dist-electron/`),
  `electron:build` (Pakete für Linux und Windows mit electron-builder nach `release/`, je Ordner und Zip;
  `electron:build:linux`/`:win` einzeln). `npm run check` übersetzt und testet die App
  (`tests/e2e/desktop.spec.ts`, unter Linux ohne Bildschirm headless), packt sie aber nicht (dauert zu lange).
- Pakete: electron-builder (Rückfrage beantwortet). Steam verteilt einen Programmordner, darum kein
  Installationsprogramm, sondern `dir` (Inhalt eines Steam-Depots) und `zip` (zum Ausprobieren). Keine
  automatischen Updates (`publish: null`). Alle Bibliotheken sind von Vite gebündelt, darum stehen alle Pakete
  unter `devDependencies` und das Paket enthält keine `node_modules`. Auf Linux wird die Windows-.exe ohne
  Symbol gebaut (bräuchte Wine); der GitHub-Workflow `desktop.yml` baut sie auf Windows mit Symbol (nur von Hand gestartet, seit Dezember 2026).

## Alternativen

- Laden über `file://`: Module-Worker und manche Speicher-APIs sind dort eingeschränkt.
- Asynchrone Brücke (`invoke`): müsste die ganze Ablage und den Start des Spiels asynchron machen.
- @electron/packager statt electron-builder: nur Ordner, kein Zip, keine Symbole aus einem PNG.

## Folgen

- Gleicher Spielcode in Browser und Desktop; Unterschiede nur in `src/platform/`.
- Für eine Steam-Veröffentlichung fehlen noch: steamworks.js mit App-ID, Code-Signatur für Windows (optional), Test auf echter Hardware (Steam Deck, Overlay, Controller).
