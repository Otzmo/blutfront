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
- Befehle: `electron:dev` (Vite-Server + App), `electron:build` (Browser-Build + Übersetzen), `electron:start`.
  `npm run check` baut und testet die App mit (`tests/e2e/desktop.spec.ts`, unter Linux ohne Bildschirm headless).

## Alternativen

- Laden über `file://`: Module-Worker und manche Speicher-APIs sind dort eingeschränkt.
- Asynchrone Brücke (`invoke`): müsste die ganze Ablage und den Start des Spiels asynchron machen.
- Installationspaket jetzt (electron-builder o. ä.): neue Abhängigkeit, erst nach Rückfrage.

## Folgen

- Gleicher Spielcode in Browser und Desktop; Unterschiede nur in `src/platform/`.
- Für eine Steam-Veröffentlichung fehlen noch: Werkzeug für Installationspakete (Windows/Linux), steamworks.js
  mit App-ID, Test auf echter Hardware (Steam Deck, Overlay, Controller).
