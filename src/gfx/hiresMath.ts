// Rechnung zur Bildauflösung (ohne Phaser, damit testbar).

/** Faktor aus der Zahl echter Bildpunkte, über die das Bild breit ist; nie unter 1, nie über `cap`. */
export function pickScale(devicePixels: number, base: number, cap: number): number {
  if (!(devicePixels > 0)) return 1;
  return Math.round(Math.min(cap, Math.max(1, devicePixels / base)) * 1000) / 1000;
}
