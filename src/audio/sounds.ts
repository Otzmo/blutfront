// Geräusche des Spiels im Klang der 16-Bit-Konsolen: Rechteck- und Dreieckstöne, schnelle Tonhöhen-Sprünge,
// kurzes Rauschen, alles über `crush` grob gestuft und in den Höhen gedämpft. Jeder Aufruf klingt etwas anders
// (Zufall in Tonhöhe und Farbe), damit viele gleiche Treffer in der Schlacht nicht nach Maschine klingen.
import { hz, type Synth } from './synth';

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

export function playSound(s: Synth, name: SoundName, t: number, dest: AudioNode) {
  const out = s.crush(dest);
  switch (name) {
    case 'clash': {
      // Klinge trifft: heller Rechteck-Ping mit Tonfall, Metall, Knirschen
      const f = 1500 * r(0.2);
      s.tone(t, 'square', f, f * 0.7, 0.07, 0.13, out, 0.001);
      s.metal(t, f * 0.4, 0.22 * r(), 0.15, out);
      s.noiseBurst(t, 0.05, 'highpass', 3000, 0.7, 0.45, out);
      break;
    }
    case 'bow':
      // Sehne: kurzer Dreieck-Zupfer, dann ein fallender Pfeilzischer
      s.tone(t, 'triangle', 260 * r(), 140, 0.08, 0.3, out, 0.001);
      s.noiseBurst(t + 0.02, 0.18, 'bandpass', 3200, 2, 0.16, out, 1200);
      break;
    case 'whoosh':
      // Wurf: Rauschen, das schnell nach oben streicht
      s.noiseBurst(t, 0.22 * r(), 'bandpass', 500, 2, 0.45, out, 2600, 0.04);
      break;
    case 'boom': {
      // Einschlag: tiefer Rechteck-Fall und grobes Rauschen, wie eine Konsolen-Explosion
      s.tone(t, 'square', 160, 35, 0.5, 0.35, out, 0.002);
      s.tone(t, 'sine', 90, 30, 0.8, 0.6, out, 0.002);
      s.noiseBurst(t, 0.9, 'lowpass', 2200, 0.7, 0.7, out, 120);
      for (let i = 0; i < 4; i++) s.noiseBurst(t + 0.2 + Math.random() * 0.5, 0.06, 'bandpass', 1200 + Math.random() * 2000, 2, 0.06, out);
      break;
    }
    case 'thud':
      // Aufprall: dumpfer Dreieck-Schlag
      s.tone(t, 'triangle', 140 * r(), 50, 0.18, 0.55, out, 0.002);
      s.noiseBurst(t, 0.15, 'lowpass', 700, 1, 0.4, out, 120);
      break;
    case 'fire':
      // Feuer: fauchendes Rauschen mit Rechteck-Knistern
      s.noiseBurst(t, 0.5, 'bandpass', 900, 0.8, 0.35, out, 300, 0.03);
      for (let i = 0; i < 4; i++) s.tone(t + Math.random() * 0.45, 'square', 2400 * r(0.3), 1800, 0.015, 0.05, out, 0.001);
      break;
    case 'hex': {
      // Zauber: schnelles, schimmerndes Arpeggio nach oben mit Schweben
      const base = 330 * r(0.08);
      [1, 1.2, 1.5, 1.8, 2.4].forEach((k, i) => s.tone(t + i * 0.05, 'square', base * k, base * k * 1.01, 0.18, 0.07, out, 0.002));
      s.tone(t, 'sine', base * 2, base * 2.06, 0.6, 0.15, out, 0.08);
      s.noiseBurst(t, 0.4, 'bandpass', 4000, 6, 0.06, out, 2000, 0.05);
      break;
    }
    case 'death':
      // Fall eines Kriegers: kurzer, abwärts rutschender Ton und ein dumpfer Aufschlag
      s.tone(t, 'square', 420 * r(0.25), 90, 0.22 * r(), 0.13, out, 0.002);
      s.noiseBurst(t + 0.12, 0.12, 'lowpass', 500, 1, 0.4, out, 120);
      break;
    case 'horn':
      // Kriegshorn: zwei Töne in der Quinte, dazu ein Rechteck für den Konsolenklang
      s.brass(t, 45, 1.5, 0.26, out);
      s.brass(t + 0.05, 52, 1.4, 0.16, out);
      s.held(t, 'square', 110, 0.08, 1.2, 0.05, 0.3, out, 8);
      break;
    case 'victory': {
      // Sieges-Jingle in Dur: schnelles Arpeggio, dann ein gehaltener Schlusston mit Pauken und Glockenspiel
      const notes: [number, number, number][] = [
        [0, 67, 0.1],
        [0.1, 72, 0.1],
        [0.2, 76, 0.1],
        [0.3, 79, 0.3],
        [0.65, 77, 0.15],
        [0.8, 81, 0.15],
        [0.95, 84, 1.3],
      ];
      for (const [dt, m, len] of notes) {
        s.flute(t + dt, m, len, 0.14, out);
        s.held(t + dt, 'square', hz(m - 12), 0.01, len, 0.04, 0.15, out);
      }
      s.warm(t + 0.95, [60, 64, 67, 72], 1.6, 0.12, out);
      s.timpani(t, 0.35, out);
      s.timpani(t + 0.95, 0.45, out);
      s.glock(t + 0.95, 96, 0.08, out);
      break;
    }
    case 'defeat': {
      // Niederlage: langsam fallende Moll-Linie auf der Flöte über dunklen Flächen
      const notes: [number, number, number][] = [
        [0, 76, 0.55],
        [0.6, 74, 0.55],
        [1.2, 72, 0.55],
        [1.8, 71, 1.6],
      ];
      for (const [dt, m, len] of notes) s.flute(t + dt, m, len, 0.12, out);
      s.warm(t, [57, 60, 64], 1.8, 0.1, out);
      s.warm(t + 1.8, [52, 56, 59], 2, 0.1, out);
      [0, 1.8].forEach((dt) => s.timpani(t + dt, 0.3, out));
      break;
    }
    case 'click':
      // Knopf: kurzer Rechteck-Blip
      s.tone(t, 'square', 1250 * r(0.03), 1250, 0.03, 0.12, out, 0.001);
      break;
    case 'step':
      // Marschschritt: weicher Schlag
      s.tone(t, 'triangle', 110, 60, 0.12, 0.8, out, 0.002);
      s.noiseBurst(t, 0.06, 'lowpass', 600, 1, 0.25, out);
      break;
    case 'pick':
      // Trupp gewählt: zwei Töne nach oben und ein kurzes Klirren
      s.tone(t, 'square', 880, 880, 0.05, 0.09, out, 0.001);
      s.tone(t + 0.06, 'square', 1320, 1320, 0.07, 0.09, out, 0.001);
      s.metal(t + 0.02, 900 * r(0.1), 0.18, 0.07, out);
      break;
  }
}
