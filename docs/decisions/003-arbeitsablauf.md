# 003 – Arbeitsablauf mit Testversion im claude.ai-Artefakt

**Kontext:** Der Projektinhaber testet Änderungen selbst im Spiel. Ein Push auf `main` veröffentlicht die Browser-Version auf GitHub Pages.

**Entscheidung:** Nach `npm run check` wird zuerst das claude.ai-Artefakt aktualisiert. Größere Umbauten laufen auf einem Branch `feat/<name>`, der gepusht werden darf. Danach geht die fertige Änderung ohne Nachfrage direkt auf `main` (Wunsch vom 24. Dezember 2026; vom 22. bis 24. Dezember 2026 galt: nur auf ausdrückliche Ansage).

**Alternativen:** Erst nach seinem OK übernehmen (Ablauf bis 24. Dezember 2026). Sicherer, aber jede Änderung wartet auf ihn.

**Folgen:** Änderungen sind öffentlich, bevor er sie gesehen hat. Deshalb nie ohne fehlerfreies `npm run check` auf `main`; was ihm nicht gefällt, wird mit einem neuen Commit geändert oder zurückgenommen.
