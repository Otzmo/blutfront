// Musik: ein eigenes Stück für das ganze Spiel („Ansturm“, e-Moll, 138 Schläge pro Minute) im Klang der
// 16-Bit-Konsolen: Flöte, Harfe, Glockenspiel, warme Flächen, Zupfbass, Pauken und viel Echo.
// Takt für Takt kurz im Voraus geplant (Web-Audio-Zeit, nicht Bildrate) und endlos wiederholt.
// Die 16 Takte laufen in drei Fassungen nacheinander, damit die Schleife nicht eintönig wird:
// 0 = Flöte und Streicher, ab der Mitte Blech und Chor; 1 = Streicher und Harfe führen, Glockenspiel dazu;
// 2 = Atempause ohne Melodie und mit leichteren Trommeln, ab der Mitte wieder voll.
import { midiOf, type Synth } from './synth';

export type MusicKind = 'main';

/** Akkordname wie „Em“, „C“, „B“ in Midi-Töne (Grundton in Oktave 3). */
function chord(name: string): { root: number; tones: number[] } {
  const minor = name.endsWith('m');
  const root = midiOf(`${minor ? name.slice(0, -1) : name}3`);
  return { root, tones: [root, root + (minor ? 3 : 4), root + 7] };
}

/** Melodiezeile eines Taktes: „A4:1 C5:0.5 -:1“ = Note:Schläge, „-“ ist Pause. */
function line(src: string): { beat: number; midi: number | null; len: number }[] {
  let beat = 0;
  return src
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const [n, l] = tok.split(':');
      const len = Number(l);
      const out = { beat, midi: n === '-' ? null : midiOf(n), len };
      beat += len;
      return out;
    });
}

interface Theme {
  bpm: number;
  chords: string[];
  /** Melodie je Takt (leer = keine); jede Zeile füllt genau 4 Schläge. */
  melody: string[];
  /** Anteil des langen Halls. */
  hall: number;
  bar(s: Synth, out: AudioNode, bar: number, t: number, beat: number): void;
}

/** Harfe in Sechzehnteln: Abstand zum Grundton (Terz wird dem Akkord angepasst). */
const OSTINATO = [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 7, 12, 7];
/** Pauken in Sechzehnteln: Stelle → Stärke. */
const TIMPANI: [number, number][] = [
  [0, 1],
  [3, 0.4],
  [6, 0.6],
  [8, 0.9],
  [10, 0.4],
  [11, 0.5],
  [12, 0.8],
  [14, 0.6],
  [15, 0.4],
];

const ANSTURM: Theme = {
  bpm: 138,
  hall: 0.3,
  chords: ['Em', 'C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'C', 'D', 'Bm', 'Em', 'C', 'D', 'B', 'B'],
  melody: [
    '',
    '',
    'D5:1 E5:0.5 F#5:0.5 A5:1 F#5:1',
    'G5:1.5 F#5:0.5 E5:2',
    'B4:0.5 E5:0.5 G5:1 F#5:0.5 E5:0.5 D5:1',
    'E5:1 C5:1 G5:1 E5:1',
    'F#5:1 A5:1 D6:1 A5:1',
    'B5:2 A5:0.5 G5:0.5 F#5:1',
    'G5:1.5 E5:0.5 C5:1 E5:1',
    'F#5:1.5 D5:0.5 A4:1 D5:1',
    'F#5:1 B5:1 A5:0.5 G5:0.5 F#5:1',
    'E5:3 -:1',
    'E5:0.5 G5:0.5 C6:1 B5:1 G5:1',
    'A5:0.5 F#5:0.5 D5:1 E5:1 F#5:1',
    'D#5:1 F#5:1 B5:2',
    'B5:3 -:1',
  ],
  bar(s, out, bar, t, beat) {
    const i = bar % 16;
    const version = Math.floor(bar / 16) % 3;
    const big = i >= 8;
    const calm = version === 2 && !big;
    const c = chord(this.chords[i]);
    const step = beat / 4;
    const third = c.tones[1] - c.root;
    s.warm(
      t,
      c.tones.map((m) => m + 12),
      beat * 4,
      big ? 0.07 : 0.05,
      out,
    );
    // treibender Bass in Achteln
    [0, 0, 12, 0, 0, 0, 12, 7].forEach((d, j) => s.pluck(t + (j * beat) / 2, c.root - 12 + d, beat * 0.45, j % 2 ? 0.13 : 0.19, out));
    OSTINATO.forEach((d, j) => {
      const dd = d % 12 === 3 || d % 12 === 4 ? d - (d % 12) + third : d;
      s.harp(t + j * step, c.root + 12 + dd, j % 4 ? 0.035 : 0.055, out);
    });
    // Schlagwerk; in der Atempause nur Pauke auf 1 und 3 und Schellen
    if (calm) {
      s.timpani(t, 0.18, out);
      s.timpani(t + beat * 2, 0.14, out);
    } else {
      for (const [k, v] of TIMPANI) s.timpani(t + k * step, v * 0.22, out);
      s.snare(t + beat, 0.06, out);
      s.snare(t + beat * 3, 0.07, out);
    }
    for (let j = 0; j < 8; j++) s.hat(t + (j * beat) / 2, j % 2 ? 0.02 : 0.03, out);
    if (i === 0 || i === 8) s.noiseBurst(t, 1.4, 'highpass', 6000, 0.5, 0.05, out, 3500, 0.002);
    // Wirbel vor jedem neuen Abschnitt
    if (i % 8 === 7)
      for (let j = 0; j < 8; j++) {
        s.timpani(t + beat * 3 + (j * beat) / 8, 0.05 + j * 0.02, out);
        s.snare(t + beat * 3 + (j * beat) / 8, 0.02 + j * 0.008, out);
      }
    if (!calm)
      for (const n of line(this.melody[i])) {
        if (n.midi === null) continue;
        const at = t + n.beat * beat;
        const len = n.len * beat * 0.92;
        if (big) {
          s.brass(at, n.midi - 12, len, 0.07, out);
          s.flute(at, n.midi + 12, len, 0.045, out);
          s.warm(at, [n.midi], len, 0.05, out);
        } else if (version === 1) {
          s.warm(at, [n.midi], len, 0.08, out);
          s.harp(at, n.midi + 12, 0.06, out);
          s.glock(at, n.midi + 12, 0.025, out);
        } else {
          s.flute(at, n.midi, len, 0.08, out);
          s.warm(at, [n.midi - 12], len, 0.06, out);
        }
      }
    if (big) {
      s.choir(t, [c.tones[0] + 12, c.tones[2] + 12], beat * 4, 0.04, out, 'a');
      for (const p of [0, 2.5]) for (const m of c.tones) s.brass(t + p * beat, m, beat * 0.3, 0.03, out);
    }
    if (i % 4 === 0) s.glock(t, c.root + 36, 0.05, out);
  },
};

export const THEMES: Record<MusicKind, Theme> = { main: ANSTURM };

/** Takte, nach denen sich das Stück genau wiederholt (16 Takte in drei Fassungen). */
export const LOOP_BARS = 48;

/** Dauer eines Taktes in Sekunden. */
export const barSeconds = (kind: MusicKind) => (4 * 60) / THEMES[kind].bpm;

/** Plant einen Takt (auch offline nutzbar). */
export function scheduleBar(s: Synth, out: AudioNode, kind: MusicKind, bar: number, t: number) {
  const th = THEMES[kind];
  th.bar(s, out, bar, t, 60 / th.bpm);
}

/**
 * Klangweg der Musik: gedämpfte Höhen wie bei alten Konsolen, langer Hall und ein Echo links und rechts
 * (punktierte Achtel bzw. Viertel, mit Rückkopplung, die dumpfer wird). Gibt den Eingang zurück.
 */
export function musicChain(s: Synth, kind: MusicKind, out: AudioNode): AudioNode {
  const ctx = s.ctx;
  const beat = 60 / THEMES[kind].bpm;
  const input = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 11000;
  input.connect(tone).connect(out);
  const hall = ctx.createGain();
  hall.gain.value = THEMES[kind].hall;
  input.connect(hall).connect(s.hallIn);
  for (const [side, beats] of [
    [-0.6, 0.75],
    [0.6, 1],
  ] as const) {
    const d = ctx.createDelay(2);
    d.delayTime.value = beat * beats;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const send = ctx.createGain();
    send.gain.value = 0.22;
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    input.connect(send).connect(d);
    d.connect(lp).connect(fb).connect(d);
    lp.connect(pan).connect(tone);
  }
  return input;
}

/** Spielt ein Stück als Schleife: plant immer gut eine halbe Sekunde im Voraus. */
export class MusicPlayer {
  private timer: number | null = null;
  private bus: GainNode | null = null;

  constructor(
    private s: Synth,
    private out: AudioNode,
  ) {}

  start(kind: MusicKind) {
    this.stop();
    const ctx = this.s.ctx;
    const t0 = ctx.currentTime + 0.1;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t0);
    bus.gain.exponentialRampToValueAtTime(1, t0 + 2.5);
    bus.connect(this.out);
    const input = musicChain(this.s, kind, bus);
    this.bus = bus;
    let bar = 0;
    let next = t0;
    const tick = () => {
      while (next < ctx.currentTime + 0.6) {
        scheduleBar(this.s, input, kind, bar, next);
        next += barSeconds(kind);
        bar = (bar + 1) % LOOP_BARS;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 100);
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const bus = this.bus;
    if (!bus) return;
    this.bus = null;
    const t = this.s.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    // bereits geplante Töne enden von selbst; danach den Bus lösen
    window.setTimeout(() => bus.disconnect(), 4000);
  }
}
