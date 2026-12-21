// Klangbausteine aus Web Audio: Hüllkurven, Rauschen, Hall und die Instrumente der Musik.
// Alles wird zur Laufzeit erzeugt, es gibt keine Audiodateien. Funktioniert mit jedem BaseAudioContext,
// also auch offline (für Tests und Hörproben).

/** Midi-Nummer in Hertz (A4 = 69 = 440 Hz). */
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Notenname wie „C#5“ oder „Bb3“ in Midi-Nummer. */
export function midiOf(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Unbekannte Note: ${name}`);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Synth {
  readonly noise: AudioBuffer;
  /** Hallraum: kurzer Halleffekt für Geräusche, langer für Musik. */
  readonly roomIn: GainNode;
  readonly hallIn: GainNode;
  private steps: Float32Array<ArrayBuffer>;

  /** `roomOut`/`hallOut`: wohin der kurze bzw. lange Hall klingt (Effekt- bzw. Musiklautstärke). */
  constructor(
    readonly ctx: BaseAudioContext,
    roomOut: AudioNode,
    hallOut: AudioNode,
  ) {
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.roomIn = this.reverb(roomOut, 0.9, 3.2, 0.5);
    this.hallIn = this.reverb(hallOut, 3.4, 2.2, 0.6);
    // grobe Stufen wie bei Samples alter Konsolen (8 Bit)
    this.steps = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) this.steps[i] = Math.round(((i / 4095) * 2 - 1) * 128) / 128;
  }

  /** Hall aus einer erzeugten Impulsantwort: abklingendes, gefiltertes Rauschen in Stereo. */
  private reverb(out: AudioNode, seconds: number, decay: number, level: number): GainNode {
    const ctx = this.ctx;
    const n = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        // dunkler werdender Nachhall: Tiefpass, der mit der Zeit stärker glättet
        const a = 0.25 + 0.7 * k;
        lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
        d[i] = lp * Math.pow(1 - k, decay) * (i < 30 ? i / 30 : 1);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const inp = ctx.createGain();
    const wet = ctx.createGain();
    wet.gain.value = level;
    inp.connect(conv).connect(wet).connect(out);
    return inp;
  }

  env(p: AudioParam, t: number, a: number, peak: number, d: number) {
    p.setValueAtTime(0.0001, t);
    p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    p.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  /** Hüllkurve mit Haltephase: Anstieg, Halten, Ausklingen. */
  adsr(p: AudioParam, t: number, a: number, hold: number, peak: number, r: number) {
    p.setValueAtTime(0.0001, t);
    p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    p.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
    p.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  }

  noiseBurst(
    t: number,
    dur: number,
    type: BiquadFilterType,
    freq: number,
    q: number,
    peak: number,
    out: AudioNode,
    freqEnd?: number,
    attack = 0.003,
  ) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rnd(0.85, 1.15);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g.gain, t, attack, peak, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, rnd(0, 1.5));
    src.stop(t + attack + dur + 0.05);
  }

  tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, out: AudioNode, attack = 0.004) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
    const g = this.ctx.createGain();
    this.env(g.gain, t, attack, peak, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  /** Metallklang: unharmonische Teiltöne mit kurzem Abklingen (Klingen, Glocken, Rüstung). */
  metal(t: number, base: number, dur: number, peak: number, out: AudioNode) {
    const ratios = [1, 2.76, 5.4, 8.93, 13.3];
    ratios.forEach((r, i) =>
      this.tone(t, 'sine', base * r * rnd(0.99, 1.01), base * r * 0.995, dur / (1 + i * 0.6), peak / (1 + i * 0.7), out, 0.001),
    );
  }

  /** 16-Bit-Klang: grob gestufte Lautstärke und gedämpfte Höhen zwischen Quelle und Ausgang. */
  crush(out: AudioNode): AudioNode {
    const ws = this.ctx.createWaveShaper();
    ws.curve = this.steps;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 9000;
    ws.connect(lp).connect(out);
    return ws;
  }

  /** Stimme mit Vokalfarbe (Formanten): Schreie, Chor. */
  voice(t: number, f0: number, f1: number, dur: number, peak: number, out: AudioNode, vowel: 'a' | 'o' | 'u' = 'a', attack = 0.02) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + attack + dur);
    const vib = ctx.createOscillator();
    vib.frequency.value = rnd(4.5, 6);
    const vg = ctx.createGain();
    vg.gain.value = f0 * 0.012;
    vib.connect(vg).connect(o.frequency);
    const g = ctx.createGain();
    this.env(g.gain, t, attack, peak, dur);
    const forms = { a: [750, 1150, 2800], o: [500, 850, 2500], u: [330, 800, 2300] }[vowel];
    forms.forEach((f, i) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 7 + i * 2;
      const fg = ctx.createGain();
      fg.gain.value = [1, 0.6, 0.25][i] * 2.2;
      o.connect(bp).connect(fg).connect(g);
    });
    g.connect(out);
    o.start(t);
    vib.start(t);
    o.stop(t + attack + dur + 0.05);
    vib.stop(t + attack + dur + 0.05);
  }

  // ---------------- Instrumente der Musik ----------------

  /** Männerchor auf „a“ bzw. „o“: mehrere leicht verstimmte Stimmen je Ton. */
  choir(t: number, midis: number[], dur: number, vel: number, out: AudioNode, vowel: 'a' | 'o' = 'o') {
    for (const m of midis)
      for (let k = 0; k < 2; k++)
        this.voice(t + rnd(0, 0.05), hz(m) * rnd(0.997, 1.003), hz(m), dur, vel / midis.length, out, vowel, Math.min(0.6, dur * 0.3));
  }

  /** Blechbläser: Sägezahn mit sich öffnendem Filter, etwas Vibrato. */
  brass(t: number, midi: number, dur: number, vel: number, out: AudioNode) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.5;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.08);
    f.frequency.exponentialRampToValueAtTime(1300, t + Math.max(0.12, dur));
    const g = ctx.createGain();
    this.adsr(g.gain, t, 0.05, Math.max(0.02, dur - 0.12), vel, 0.25);
    f.connect(g).connect(out);
    for (const det of [-5, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(midi);
      o.detune.value = det;
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.2;
      const vg = ctx.createGain();
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(6, t + Math.min(0.6, dur));
      vib.connect(vg).connect(o.detune);
      o.connect(f);
      o.start(t);
      vib.start(t);
      o.stop(t + dur + 0.4);
      vib.stop(t + dur + 0.4);
    }
  }

  /** Ton mit Hüllkurve (Anstieg, Halten, Ausklingen) und auf Wunsch spätem Vibrato in Cent. */
  held(t: number, type: OscillatorType, f: number, a: number, hold: number, peak: number, r: number, out: AudioNode, vib = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    this.adsr(g.gain, t, a, hold, peak, r);
    const end = t + a + hold + r + 0.1;
    if (vib) {
      const v = ctx.createOscillator();
      v.frequency.value = 5.2;
      const vg = ctx.createGain();
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(vib, t + Math.min(0.6, a + hold));
      v.connect(vg).connect(o.detune);
      v.start(t);
      v.stop(end);
    }
    o.connect(g).connect(out);
    o.start(t);
    o.stop(end);
  }

  /** Helle Flöte: Sinus mit etwas Dreieck, Anblasgeräusch, spätes Vibrato. */
  flute(t: number, midi: number, dur: number, vel: number, out: AudioNode) {
    const hold = Math.max(0.02, dur - 0.06);
    this.held(t, 'sine', hz(midi), 0.04, hold, vel, 0.22, out, 14);
    this.held(t, 'triangle', hz(midi), 0.04, hold, vel * 0.35, 0.18, out, 14);
    this.noiseBurst(t, 0.06, 'bandpass', hz(midi) * 2, 3, vel * 0.12, out, undefined, 0.01);
  }

  /** Harfe: gezupft, klingt lange aus. */
  harp(t: number, midi: number, vel: number, out: AudioNode) {
    this.tone(t, 'triangle', hz(midi), hz(midi), 1.4, vel, out, 0.003);
    this.tone(t, 'sine', hz(midi) * 2, hz(midi) * 2, 0.5, vel * 0.3, out, 0.002);
  }

  /** Glockenspiel: heller Anschlag, kurzer Oberton. */
  glock(t: number, midi: number, vel: number, out: AudioNode) {
    this.tone(t, 'sine', hz(midi), hz(midi), 1.2, vel, out, 0.001);
    this.tone(t, 'sine', hz(midi) * 3.9, hz(midi) * 3.9, 0.25, vel * 0.25, out, 0.001);
  }

  /** Warme Streicherfläche: verstimmte Sägezähne hinter einem Tiefpass. Auch als gehaltene Melodiestimme. */
  warm(t: number, midis: number[], dur: number, vel: number, out: AudioNode) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1300;
    f.connect(out);
    for (const m of midis)
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = det;
        const g = ctx.createGain();
        this.adsr(g.gain, t, Math.min(0.5, dur * 0.3), dur * 0.6, vel / midis.length, dur * 0.4);
        o.connect(g).connect(f);
        o.start(t);
        o.stop(t + dur * 1.4 + 0.1);
      }
  }

  /** Zupfbass: Dreieck mit Unteroktave. */
  pluck(t: number, midi: number, dur: number, vel: number, out: AudioNode) {
    this.held(t, 'triangle', hz(midi), 0.005, dur * 0.5, vel, dur * 0.4, out);
    this.held(t, 'sine', hz(midi) / 2, 0.005, dur * 0.5, vel * 0.5, dur * 0.4, out);
  }

  /** Pauke: weicher, tiefer Schlag. */
  timpani(t: number, vel: number, out: AudioNode) {
    this.tone(t, 'sine', 95, 70, 0.7, vel, out, 0.003);
    this.noiseBurst(t, 0.05, 'lowpass', 500, 0.7, vel * 0.3, out);
  }

  /** Kleine Trommel, trocken. */
  snare(t: number, vel: number, out: AudioNode) {
    this.noiseBurst(t, 0.12, 'bandpass', 2400, 0.8, vel, out);
    this.tone(t, 'triangle', 220, 180, 0.06, vel * 0.5, out, 0.002);
  }

  /** Schelle/Becken, ganz kurz. */
  hat(t: number, vel: number, out: AudioNode) {
    this.noiseBurst(t, 0.035, 'highpass', 7000, 0.7, vel, out);
  }
}
