// Grafikstufen (ohne Phaser, damit testbar). Die Stufe ändert nur die Darstellung, nie die Schlacht.

export const QUALITIES = ['hoch', 'mittel', 'niedrig'] as const;
export type Quality = (typeof QUALITIES)[number];

/** Höchster Faktor der Bildauflösung: hoch bis 2560×1440 (Handy 1920×1080, Akku und Wärme), niedrig 1280×720. */
export const capScale = (q: Quality, mobile: boolean) => (q === 'hoch' ? (mobile ? 1.5 : 2) : q === 'mittel' ? 1.25 : 1);

/** Anteil der Teilchen (Funken, Staub, Regen …), der gezeigt wird. */
export const particleShare = (q: Quality) => (q === 'hoch' ? 1 : q === 'mittel' ? 0.6 : 0.35);

/** Nächstkleinere Stufe, wenn das Gerät nicht hinterherkommt. */
export const stepDown = (q: Quality): Quality => (q === 'hoch' ? 'mittel' : 'niedrig');

/** Nächste Stufe beim Druck auf den Knopf (hoch → mittel → niedrig → hoch). */
export const nextQuality = (q: Quality): Quality => QUALITIES[(QUALITIES.indexOf(q) + 1) % QUALITIES.length];

/** Anzahl kürzen; der Rest hinter dem Komma entscheidet per Zufall (`r` 0–1), damit auch einzelne Teilchen seltener werden. */
export const thin = (count: number, share: number, r: number) => Math.floor(count * share + r);
