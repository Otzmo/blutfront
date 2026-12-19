# 003 – Arbeitsablauf mit Testversion im claude.ai-Artefakt

**Kontext:** Der Projektinhaber testet jede Änderung selbst, bevor sie veröffentlicht wird. Ein Push auf `main` veröffentlicht die Browser-Version auf GitHub Pages.

**Entscheidung:** Nach `npm run check` wird zuerst das claude.ai-Artefakt aktualisiert. Größere Umbauten laufen auf einem Branch `feat/<name>`, der gepusht werden darf. Erst nach dem OK des Projektinhabers wird nach `main` übernommen.

**Alternativen:** Direkt auf `main` arbeiten (bisheriger Ablauf). Riskanter, weil jeder Push sofort öffentlich ist.

**Folgen:** `main` bleibt immer die zuletzt abgenommene Version.
