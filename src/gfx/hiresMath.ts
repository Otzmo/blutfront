// Rechnung zur Bildauflösung (ohne Phaser, damit testbar).

/** Höchster Faktor: Rechner bis 2560×1440, Handy bis 1920×1080 (Akku, Wärme). */
export const capScale = (mobile: boolean) => (mobile ? 1.5 : 2);

/** Faktor aus der Zahl echter Bildpunkte, über die das Bild breit ist; nie unter 1, nie über `cap`. */
export function pickScale(devicePixels: number, base: number, cap: number): number {
  if (!(devicePixels > 0)) return 1;
  return Math.round(Math.min(cap, Math.max(1, devicePixels / base)) * 1000) / 1000;
}

/** Nächstkleinere Stufe, wenn das Gerät nicht hinterherkommt. */
export const stepDown = (scale: number) => (scale > 1.5 ? 1.5 : scale > 1.25 ? 1.25 : 1);
