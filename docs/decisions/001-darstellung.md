# 001 – Darstellung mit Phaser, Menüs ebenfalls in Phaser

**Kontext:** Blutfront hat ein Echtzeit-Schlachtfeld (Figuren, Animation, Effekte) und viele gemalte Bildschirme (Hauptmenü, Karte, Ruhmeshalle). Die Architektur sieht Phaser für Spielfelder und HTML/CSS für Menüs vor. Alle Menüs waren bereits in Phaser gebaut, im Stil Holz, Pergament und Schriftrolle mit code-gemalten Texturen.

**Entscheidung:** Phaser 3 für Spielfeld **und** Menüs/HUD. Kein Umbau der Menüs auf HTML/CSS.

**Alternativen:** Menüs in HTML/CSS neu bauen. Sehr großer Aufwand, der gemalte Stil müsste neu entstehen, zwei Oberflächensysteme parallel.

**Folgen:** Texte laufen trotzdem über i18n (`t()`), Fokus und Controller-Navigation baut das Aktionssystem in `src/input/` für Phaser-Knöpfe. Abweichung von `docs/architecture.md` §2 (Schicht UI) bewusst; `src/ui/` bleibt leer, bis ein HTML-Teil wirklich nötig ist.
