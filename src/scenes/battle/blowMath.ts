// Bewegung eines Hiebs oder Schusses je Waffe (nur Darstellung, ohne Phaser, damit testbar).
// Alle Zeiten in Takten der Schlacht: So läuft der Hieb in Zeitlupe langsam und trifft bei jedem Tempo genau dann,
// wenn der Schaden fällt.
import type { WeaponId } from '../../core/units';

export interface BlowStyle {
  /** Dauer der ganzen Bewegung in Takten (1 s zwischen zwei Hieben = 20 Takte). */
  dur: number;
  /** Anteil der Dauer bis zum Treffer. */
  hit: number;
  /** Schritt zurück beim Ausholen und nach vorn beim Treffer, in Bildpunkten. */
  back: number;
  reach: number;
  /** Neigung in Grad: zurück beim Ausholen, nach vorn beim Treffer. */
  lean: number;
  chop: number;
  /** Anheben des Körpers beim Ausholen (schwere Waffen). */
  lift: number;
  /** Sichtbare Spur der Waffe. */
  trail: 'none' | 'arc' | 'bigarc' | 'thrust';
}

const SWORD: BlowStyle = { dur: 13, hit: 0.55, back: 2, reach: 5, lean: 7, chop: 10, lift: 0, trail: 'arc' };
const AXE: BlowStyle = { dur: 18, hit: 0.64, back: 3, reach: 6, lean: 15, chop: 19, lift: 4, trail: 'bigarc' };
const SPEAR: BlowStyle = { dur: 10, hit: 0.5, back: 3.5, reach: 8, lean: 2, chop: 3, lift: 0, trail: 'thrust' };
const LANCE: BlowStyle = { dur: 13, hit: 0.5, back: 3, reach: 8, lean: 3, chop: 5, lift: 0, trail: 'thrust' };
const SABRE: BlowStyle = { dur: 12, hit: 0.5, back: 1.5, reach: 5, lean: 6, chop: 9, lift: 1, trail: 'arc' };
const CREW: BlowStyle = { dur: 13, hit: 0.5, back: 1, reach: 2, lean: 1, chop: 2, lift: 0, trail: 'none' };
const BY_WEAPON: Partial<Record<WeaponId, BlowStyle>> = { schwert: SWORD, axt: AXE, speer: SPEAR, lanze: LANCE, saebel: SABRE };

/** Bogen und Armbrust: spannen, loslassen, nachfedern. */
export const SHOT: BlowStyle = { dur: 14, hit: 0.5, back: 0.8, reach: -1, lean: 2, chop: -2, lift: 0, trail: 'none' };

export const blowStyle = (w: WeaponId, base: string): BlowStyle => (base === 'geraet' ? CREW : (BY_WEAPON[w] ?? SWORD));

/** So viele Takte vor dem Treffer beginnt die Bewegung. */
export const lead = (s: BlowStyle) => s.dur * s.hit;
/** Größter Vorlauf aller Waffen (so weit schaut die Wiedergabe voraus). */
export const MAX_LEAD = Math.ceil(Math.max(...[SWORD, AXE, SPEAR, LANCE, SABRE, CREW, SHOT].map(lead)));

/** Fortschritt 0…1, außerhalb der Bewegung -1. `hitTick` = Takt des Treffers. */
export function blowProgress(s: BlowStyle, hitTick: number, now: number): number {
  const t = (now - hitTick + lead(s)) / s.dur;
  return t >= 0 && t < 1 ? t : -1;
}

/** Bild 0…3 (Ausholen, Schwung, Treffer, Nachschwingen): Der Treffer beginnt genau beim Schaden. */
export function blowFrame(s: BlowStyle, t: number): number {
  if (t < s.hit * 0.68) return 0;
  if (t < s.hit) return 1;
  return t < s.hit + (1 - s.hit) * 0.45 ? 2 : 3;
}

/** Körperhaltung: Schritt entlang der Schlagrichtung, Neigung (nach vorn positiv), Anheben. */
export function blowPose(s: BlowStyle, t: number): { step: number; lean: number; lift: number } {
  const wind = s.hit * 0.68;
  if (t < wind) {
    // Ausholen: weich nach hinten
    const k = Math.sin(((t / wind) * Math.PI) / 2);
    return { step: -s.back * k, lean: -s.lean * k, lift: s.lift * k };
  }
  if (t < s.hit) {
    // Schwung: beschleunigt nach vorn
    const u = (t - wind) / (s.hit - wind);
    const k = u * u;
    return { step: -s.back + (s.back + s.reach) * k, lean: -s.lean + (s.lean + s.chop) * k, lift: s.lift * (1 - k) };
  }
  // Treffer kurz halten, dann zurück
  const u = (t - s.hit) / (1 - s.hit);
  const k = u < 0.2 ? 1 : 1 - ((u - 0.2) / 0.8) ** 2 * (3 - 2 * ((u - 0.2) / 0.8));
  return { step: s.reach * k, lean: s.chop * k, lift: 0 };
}
