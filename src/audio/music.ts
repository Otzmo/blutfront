// Musik: drei eigene Stücke, Takt für Takt kurz im Voraus geplant (Web-Audio-Zeit, nicht Bildrate).
// Menü: langsam und düster in d-Moll. Feldzug: Marsch mit Pfeife und Trommeln in a-Moll. Schlacht: Kriegstrommeln,
// treibende Streicher und Bläser in e-Moll. Jedes Stück läuft als Schleife; Abschnitte bringen Abwechslung.
import { midiOf, type Synth } from './synth';

export type MusicKind = 'menu' | 'march' | 'battle';

/** Akkordname wie „Dm“, „Bb“, „A“ in Midi-Töne (Grundton in Oktave 3). */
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
  /** Melodie je Takt (leer = keine). */
  melody: string[];
  bar(s: Synth, out: AudioNode, bar: number, t: number, beat: number): void;
}

const pattern = (p: Record<number, number>) => Object.entries(p).map(([k, v]) => [Number(k), v] as const);

const MENU: Theme = {
  bpm: 66,
  chords: ['Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'A', 'A', 'Dm', 'F', 'C', 'Gm', 'Dm', 'Bb', 'A', 'A'],
  melody: [
    '',
    '',
    '',
    '',
    'D5:2 C5:1 Bb4:1',
    'A4:3 -:1',
    'C#5:2 D5:1 E5:1',
    'E5:4',
    'F5:2 E5:1 D5:1',
    'C5:3 A4:1',
    'G4:2 C5:1 E5:1',
    'D5:3 -:1',
    'A5:2 G5:1 F5:1',
    'F5:1 E5:1 D5:2',
    'E5:2 C#5:2',
    'A4:4',
  ],
  bar(s, out, bar, t, beat) {
    const i = bar % 16;
    const c = chord(this.chords[i]);
    const len = beat * 4;
    s.pad(t, c.tones, len, 0.11, out, 750);
    s.bass(t, c.root - 12, len, 0.2, out);
    if (i >= 8) s.choir(t, [c.tones[0] + 12, c.tones[1] + 12], len, 0.05, out, 'o');
    if (i % 8 === 0) s.bell(t, c.root + 24, 0.05, out);
    if (i >= 4) {
      // Herzschlag der Rahmentrommel
      s.frame(t, 0.22, out);
      s.frame(t + beat * 0.35, 0.14, out);
      s.frame(t + beat * 2, 0.18, out);
      s.frame(t + beat * 2.35, 0.1, out);
    }
    for (const n of line(this.melody[i])) if (n.midi !== null) s.brass(t + n.beat * beat, n.midi - 12, n.len * beat * 0.95, 0.07, out);
  },
};

const MARCH: Theme = {
  bpm: 84,
  chords: ['Am', 'Am', 'F', 'G', 'Am', 'F', 'E', 'E'],
  melody: [
    'A4:1 C5:0.5 B4:0.5 A4:1 E5:1',
    'D5:1.5 C5:0.5 B4:2',
    'C5:1 A4:1 F4:1 A4:1',
    'B4:1.5 C5:0.5 D5:2',
    'E5:1 D5:0.5 C5:0.5 B4:1 A4:1',
    'C5:1 F5:1 E5:1 D5:1',
    'B4:1 G#4:1 B4:1 D5:1',
    'E5:3 -:1',
  ],
  bar(s, out, bar, t, beat) {
    const i = bar % 8;
    const cycle = Math.floor(bar / 8);
    const c = chord(this.chords[i]);
    const step = beat / 4;
    s.pad(t, c.tones, beat * 4, 0.05, out, 650);
    s.bass(t, c.root - 12, beat * 1.9, 0.18, out);
    s.bass(t + beat * 2, c.root - 5, beat * 1.9, 0.14, out);
    for (const [k, v] of pattern({ 0: 1, 4: 0.4, 6: 0.5, 7: 0.3, 8: 0.8, 12: 0.4, 14: 0.6, 15: 0.35 }))
      s.snare(t + k * step, v * 0.13, out);
    s.taiko(t, 0.22, out, 0.8);
    s.taiko(t + beat * 2, 0.16, out, 0.8);
    // Melodie: erst Pfeife, im nächsten Durchgang tiefer auf dem Horn, dann eine Runde nur Trommeln
    const mode = cycle % 3;
    for (const n of line(this.melody[i])) {
      if (n.midi === null || mode === 2) continue;
      if (mode === 0) s.fife(t + n.beat * beat, n.midi + 12, n.len * beat * 0.9, 0.07, out);
      else s.brass(t + n.beat * beat, n.midi - 12, n.len * beat * 0.9, 0.06, out);
    }
  },
};

const BATTLE: Theme = {
  bpm: 112,
  chords: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'Am', 'B', 'C', 'D', 'Em', 'Em', 'Am', 'B', 'Em', 'Em'],
  melody: [
    '',
    '',
    '',
    '',
    'E4:1.5 G4:0.5 B4:2',
    'A4:1 G4:1 F#4:2',
    'E4:1.5 A4:0.5 C5:2',
    'B4:3 -:1',
    'C5:1.5 B4:0.5 A4:1 G4:1',
    'F#4:1 A4:1 D5:2',
    'B4:1.5 A4:0.5 G4:1 F#4:1',
    'E4:4',
    '',
    '',
    '',
    '',
  ],
  bar(s, out, bar, t, beat) {
    const i = bar % 16;
    const c = chord(this.chords[i]);
    const step = beat / 4;
    s.pad(t, c.tones, beat * 4, 0.05, out, 900);
    s.bass(t, c.root - 12, beat * 1.9, 0.2, out);
    s.bass(t + beat * 2, c.root - 12, beat * 1.9, 0.17, out);
    // treibende Streicher in Sechzehnteln
    const ost = [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 7, 12, 7];
    ost.forEach((d, k) => s.strings(t + k * step, c.root + d, step * 0.9, k % 4 === 0 ? 0.075 : 0.045, out));
    for (const [k, v] of pattern({ 0: 1, 3: 0.45, 6: 0.7, 8: 1, 10: 0.45, 11: 0.5, 12: 0.8, 14: 0.6, 15: 0.4 }))
      s.taiko(t + k * step, v * 0.32, out, v < 0.6 ? 1.35 : 1);
    s.frame(t + 4 * step, 0.12, out);
    s.frame(t + 12 * step, 0.12, out);
    if (i === 0 || i === 8) s.noiseBurst(t, 1.6, 'highpass', 5000, 0.5, 0.05, out, 3000, 0.002);
    if (i >= 8) s.choir(t, [c.tones[0] + 12, c.tones[2] + 12], beat * 4, 0.045, out, 'a');
    for (const n of line(this.melody[i])) if (n.midi !== null) s.brass(t + n.beat * beat, n.midi, n.len * beat * 0.95, 0.09, out);
    if (i >= 12) for (const k of [0, 6]) for (const m of c.tones) s.brass(t + k * step, m + 12, beat * 0.35, 0.035, out);
  },
};

export const THEMES: Record<MusicKind, Theme> = { menu: MENU, march: MARCH, battle: BATTLE };

/** Dauer eines Taktes in Sekunden. */
export const barSeconds = (kind: MusicKind) => (4 * 60) / THEMES[kind].bpm;

/** Plant einen Takt (auch offline nutzbar). */
export function scheduleBar(s: Synth, out: AudioNode, kind: MusicKind, bar: number, t: number) {
  const th = THEMES[kind];
  th.bar(s, out, bar, t, 60 / th.bpm);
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
    const hall = ctx.createGain();
    hall.gain.value = kind === 'battle' ? 0.35 : 0.55;
    bus.connect(hall).connect(this.s.hallIn);
    this.bus = bus;
    let bar = 0;
    let next = t0;
    const tick = () => {
      while (next < ctx.currentTime + 0.6) {
        scheduleBar(this.s, bus, kind, bar, next);
        next += barSeconds(kind);
        bar++;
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
