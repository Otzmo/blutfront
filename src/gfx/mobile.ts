/**
 * Handy-Modus: kleiner Touch-Bildschirm. Dann werden Schrift und Knöpfe größer,
 * Fenster füllen den Bildschirm, und der Bedienhinweis für die Maus entfällt.
 * Zum Ausprobieren am Rechner: ?handy=1 (bzw. ?handy=0 zum Abschalten).
 */
function detect(): boolean {
  const q = new URLSearchParams(location.search).get('handy');
  if (q === '1') return true;
  if (q === '0') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const small = Math.min(screen.width, screen.height) < 700;
  return coarse && small;
}

export const MOBILE = detect();

/** Läuft die Seite als App vom Home-Bildschirm (ohne Browserleisten)? */
export const STANDALONE =
  window.matchMedia?.('(display-mode: standalone)').matches ||
  window.matchMedia?.('(display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Höchste Vergrößerung für Fenster im Handy-Modus. */
export const MOBILE_PANEL_SCALE = 1.6;
