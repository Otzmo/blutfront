// Geräusche des Spiels aus den Klangbausteinen. Jeder Aufruf klingt etwas anders (Zufall in Tonhöhe und Farbe),
// damit viele gleiche Treffer in der Schlacht nicht nach Maschine klingen.
import type { Synth } from './synth';

export type SoundName =
  'clash' | 'bow' | 'whoosh' | 'boom' | 'thud' | 'fire' | 'hex' | 'death' | 'horn' | 'victory' | 'defeat' | 'click' | 'pick' | 'step';

export const SOUND_NAMES: SoundName[] = [
  'clash',
  'bow',
  'whoosh',
  'boom',
  'thud',
  'fire',
  'hex',
  'death',
  'horn',
  'victory',
  'defeat',
  'click',
  'pick',
  'step',
];

/** Anteil im Hall je Geräusch (Raumgefühl): kurze Bedienklänge trocken, Hörner und Explosionen weit. */
export const SOUND_WET: Record<SoundName, number> = {
  clash: 0.25,
  bow: 0.15,
  whoosh: 0.15,
  boom: 0.5,
  thud: 0.25,
  fire: 0.35,
  hex: 0.5,
  death: 0.3,
  horn: 0.7,
  victory: 0.6,
  defeat: 0.6,
  click: 0,
  pick: 0.12,
  step: 0.2,
};

const r = (k = 0.1) => 1 - k + Math.random() * 2 * k;

export function playSound(s: Synth, name: SoundName, t: number, out: AudioNode) {
  switch (name) {
    case 'clash': {
      // Klinge auf Klinge oder Schild: harter Anschlag, metallisches Klingen, etwas Holz
      const base = 520 * r(0.2);
      s.noiseBurst(t, 0.04, 'highpass', 3500, 0.7, 0.45, out);
      s.metal(t, base, 0.35 * r(), 0.16, out);
      if (Math.random() < 0.4) s.noiseBurst(t, 0.09, 'bandpass', 600 * r(), 2, 0.25, out);
      break;
    }
    case 'bow':
      // Sehne schnalzt, dann zischt der Pfeil davon
      s.tone(t, 'triangle', 190 * r(), 120, 0.12, 0.3, out, 0.001);
      s.tone(t, 'sine', 380 * r(), 260, 0.06, 0.12, out, 0.001);
      s.noiseBurst(t + 0.02, 0.22, 'bandpass', 2400, 1.2, 0.14, out, 900);
      break;
    case 'whoosh':
      s.noiseBurst(t, 0.28 * r(), 'bandpass', 380, 1.4, 0.32, out, 1700, 0.06);
      break;
    case 'boom': {
      // Einschlag: tiefer Stoß, Druckwelle, nachrieselnde Trümmer
      const d = s.drive(out);
      s.tone(t, 'sine', 110, 32, 0.9, 0.9, d, 0.002);
      s.noiseBurst(t, 1.2, 'lowpass', 1400, 0.7, 0.8, d, 70);
      s.noiseBurst(t, 0.12, 'highpass', 2000, 0.5, 0.35, out);
      for (let i = 0; i < 6; i++) s.noiseBurst(t + 0.15 + Math.random() * 0.6, 0.05, 'bandpass', 1500 + Math.random() * 2500, 2, 0.06, out);
      break;
    }
    case 'thud':
      // Aufprall von Reitern oder schweren Körpern
      s.tone(t, 'sine', 85 * r(), 42, 0.3, 0.65, out, 0.002);
      s.noiseBurst(t, 0.25, 'lowpass', 600, 1, 0.55, out, 90);
      s.noiseBurst(t, 0.05, 'bandpass', 900, 1.5, 0.2, out);
      break;
    case 'fire':
      // Brandgeschoss: Fauchen und Knistern
      s.noiseBurst(t, 0.6, 'bandpass', 700, 0.7, 0.4, out, 260, 0.03);
      for (let i = 0; i < 5; i++) s.noiseBurst(t + Math.random() * 0.5, 0.02, 'highpass', 3000, 1, 0.12, out);
      break;
    case 'hex':
      // Unheimliches: schwebende, verstimmte Töne mit Flüstern
      s.tone(t, 'sine', 300 * r(), 900, 0.5, 0.14, out, 0.05);
      s.tone(t, 'sine', 303 * r(), 620, 0.6, 0.1, out, 0.05);
      s.noiseBurst(t, 0.5, 'bandpass', 2500, 4, 0.1, out, 1200, 0.1);
      break;
    case 'death': {
      // kurzer Schmerzensschrei, mal höher, mal tiefer, dazu ein dumpfer Fall
      const f = 150 * r(0.3);
      s.voice(t, f * 1.25, f * 0.7, 0.32 * r(), 0.45, out, Math.random() < 0.5 ? 'a' : 'o', 0.015);
      s.noiseBurst(t + 0.12, 0.12, 'lowpass', 500, 1, 0.2, out, 120);
      break;
    }
    case 'horn':
      // Kriegshorn: zwei Töne in der Quinte, Ansatz mit Luft
      s.brass(t, 45, 1.6, 0.3, out);
      s.brass(t + 0.05, 52, 1.5, 0.18, out);
      s.noiseBurst(t, 0.25, 'bandpass', 600, 1, 0.08, out, undefined, 0.05);
      break;
    case 'victory': {
      // Fanfare in Dur mit Pauken
      const notes: [number, number, number][] = [
        [0, 57, 0.22],
        [0.22, 57, 0.12],
        [0.36, 61, 0.22],
        [0.6, 64, 0.5],
        [1.15, 69, 1.4],
      ];
      for (const [dt, m, len] of notes) {
        s.brass(t + dt, m, len, 0.16, out);
        s.brass(t + dt, m - 12, len, 0.08, out);
      }
      s.taiko(t, 0.35, out);
      s.taiko(t + 1.15, 0.45, out);
      s.bell(t + 1.15, 81, 0.05, out);
      break;
    }
    case 'defeat': {
      // absteigendes Horn in Moll, Trommeln wie ein Trauerzug
      const notes: [number, number][] = [
        [0, 50],
        [0.7, 48],
        [1.4, 46],
        [2.1, 45],
      ];
      notes.forEach(([dt, m], i) => s.brass(t + dt, m, i === 3 ? 2 : 0.6, 0.16, out));
      [0, 0.7, 1.4, 2.1].forEach((dt) => s.taiko(t + dt, 0.3, out, 0.8));
      s.choir(t + 0.7, [38, 45], 2.6, 0.05, out, 'o');
      break;
    }
    case 'click':
      // Holz: kurzer, trockener Klopfer
      s.tone(t, 'sine', 900 * r(0.05), 600, 0.035, 0.16, out, 0.001);
      s.noiseBurst(t, 0.02, 'bandpass', 2200, 3, 0.12, out, undefined, 0.001);
      break;
    case 'step':
      s.taiko(t, 0.3, out, 0.7);
      s.noiseBurst(t, 0.1, 'lowpass', 500, 1, 0.12, out);
      break;
    case 'pick':
      // Ausrüstung klirrt, Trupp nimmt Aufstellung
      s.noiseBurst(t, 0.05, 'bandpass', 900, 1.5, 0.22, out);
      s.metal(t + 0.02, 700 * r(0.1), 0.25, 0.07, out);
      s.metal(t + 0.09, 940 * r(0.1), 0.3, 0.06, out);
      break;
  }
}
