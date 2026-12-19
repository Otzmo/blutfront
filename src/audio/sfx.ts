import { getSettings, updateSettings } from '../platform/save';
import { logError } from '../platform/logging';
// Synthetisierte Soundeffekte und Musik (Web Audio), keine Audiodateien nötig.

export type SoundName =
  'clash' | 'bow' | 'whoosh' | 'boom' | 'thud' | 'fire' | 'hex' | 'death' | 'horn' | 'victory' | 'defeat' | 'click' | 'pick' | 'step';

export type Volume = { master: number; music: number; sfx: number };
const FULL_VOLUME: Volume = { master: 10, music: 10, sfx: 10 };

class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<SoundName, number>();
  private musicNodes: AudioNode[] = [];
  private musicTimer: number | null = null;
  private wantMusic: 'menu' | 'battle' | null = null;
  muted = false;
  /** Lautstärken 0–10 aus den Einstellungen. */
  private vol: Volume = { ...FULL_VOLUME };
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    this.muted = getSettings().muted;
    this.vol = { ...FULL_VOLUME, ...getSettings().volume };
  }

  private masterGain(): number {
    return this.muted ? 0 : 0.8 * (this.vol.master / 10);
  }

  getVolume(): Volume {
    return { ...this.vol };
  }

  /** Ändert eine Lautstärke (0–10), sofort hörbar und in den Einstellungen gespeichert. */
  setVolume(part: keyof Volume, v: number) {
    this.vol = { ...this.vol, [part]: Math.max(0, Math.min(10, Math.round(v))) };
    updateSettings({ volume: this.vol });
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.masterGain(), now, 0.05);
    this.sfxBus.gain.setTargetAtTime(0.7 * (this.vol.sfx / 10), now, 0.05);
    this.musicBus.gain.setTargetAtTime(0.35 * (this.vol.music / 10), now, 0.05);
  }

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Browser-Regel). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        logError('Ton nicht verfügbar', e);
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.7 * (this.vol.sfx / 10);
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.35 * (this.vol.music / 10);
      this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.wantMusic) this.startMusic(this.wantMusic);
      if (this.wantAmb) this.startAmb(this.wantAmb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
  }

  /** Meldet Änderungen am Stummschalter (z. B. für die Knöpfe in den Szenen). */
  onMuteChange(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  toggleMute() {
    this.unlock();
    this.setMuted(!this.muted);
  }

  setMuted(m: boolean) {
    this.muted = m;
    for (const fn of this.listeners) fn(m);
    if (getSettings().muted !== m) updateSettings({ muted: m });
    if (this.ctx) this.master.gain.setTargetAtTime(this.masterGain(), this.ctx.currentTime, 0.05);
  }

  // ---------------- Bausteine ----------------
  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private noiseBurst(
    t: number,
    dur: number,
    type: BiquadFilterType,
    freq: number,
    q: number,
    peak: number,
    out: AudioNode,
    freqEnd?: number,
  ) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, 0.004, peak, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, out: AudioNode, attack = 0.005) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  /** Spielt einen Effekt. pan: -1 (links) bis 1 (rechts). Gleiche Effekte werden gedrosselt. */
  play(name: SoundName, pan = 0, vol = 1) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const gap = { clash: 0.045, bow: 0.06, whoosh: 0.07, boom: 0.08, thud: 0.1, fire: 0.08, hex: 0.08, death: 0.07 }[name as string] ?? 0;
    if (now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    const out = this.ctx.createStereoPanner();
    out.pan.value = Math.max(-1, Math.min(1, pan));
    const vg = this.ctx.createGain();
    vg.gain.value = vol;
    out.connect(vg).connect(this.sfxBus);
    const t = now + 0.005;
    const r = () => 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'clash':
        this.noiseBurst(t, 0.07, 'bandpass', 3200 * r(), 3, 0.5, out);
        this.tone(t, 'square', 1400 * r(), 900, 0.08, 0.06, out);
        this.tone(t, 'sine', 2600 * r(), 2300, 0.12, 0.05, out);
        break;
      case 'bow':
        this.tone(t, 'triangle', 420 * r(), 180, 0.09, 0.25, out);
        this.noiseBurst(t, 0.05, 'highpass', 2500, 1, 0.15, out);
        break;
      case 'whoosh':
        this.noiseBurst(t, 0.18, 'bandpass', 600, 1.5, 0.3, out, 1800);
        break;
      case 'boom':
        this.noiseBurst(t, 0.9, 'lowpass', 900, 0.7, 0.9, out, 80);
        this.tone(t, 'sine', 90, 35, 0.7, 0.7, out);
        break;
      case 'thud':
        this.noiseBurst(t, 0.22, 'lowpass', 400, 1, 0.7, out, 90);
        this.tone(t, 'sine', 70, 40, 0.25, 0.6, out);
        break;
      case 'fire':
        this.noiseBurst(t, 0.45, 'bandpass', 900, 0.8, 0.45, out, 300);
        this.tone(t, 'sawtooth', 120, 60, 0.3, 0.08, out);
        break;
      case 'hex':
        this.tone(t, 'sine', 300 * r(), 900, 0.3, 0.18, out);
        this.tone(t, 'sine', 305 * r(), 600, 0.35, 0.12, out);
        this.noiseBurst(t, 0.25, 'highpass', 3000, 1, 0.08, out);
        break;
      case 'death':
        this.tone(t, 'sawtooth', 180 * r(), 70, 0.28, 0.12, out, 0.01);
        this.noiseBurst(t, 0.12, 'lowpass', 700, 1, 0.2, out);
        break;
      case 'horn':
        this.tone(t, 'sawtooth', 110, 104, 1.4, 0.18, out, 0.25);
        this.tone(t, 'sawtooth', 165, 158, 1.4, 0.12, out, 0.3);
        this.tone(t + 0.05, 'sine', 55, 54, 1.4, 0.25, out, 0.3);
        break;
      case 'victory':
        [220, 277, 330, 440].forEach((f, i) => this.tone(t + i * 0.12, 'triangle', f, f, 1.4 - i * 0.15, 0.16, out, 0.03));
        break;
      case 'defeat':
        [196, 185, 147, 98].forEach((f, i) => this.tone(t + i * 0.35, 'sawtooth', f, f * 0.98, 1.2, 0.1, out, 0.08));
        this.tone(t, 'sine', 49, 45, 2.4, 0.3, out, 0.2);
        break;
      case 'click':
        this.tone(t, 'triangle', 700, 500, 0.05, 0.12, out);
        break;
      case 'step':
        this.tone(t, 'sine', 95, 45, 0.2, 0.3, out);
        this.noiseBurst(t, 0.08, 'lowpass', 500, 1, 0.12, out);
        break;
      case 'pick':
        this.tone(t, 'triangle', 330, 330, 0.5, 0.15, out, 0.01);
        this.tone(t + 0.08, 'triangle', 495, 495, 0.6, 0.12, out, 0.01);
        this.noiseBurst(t, 0.3, 'highpass', 5000, 1, 0.05, out);
        break;
    }
  }

  // ---------------- Umgebung ----------------
  private ambNodes: AudioNode[] = [];
  private ambTimer: number | null = null;
  private wantAmb: 'wind' | 'moor' | 'ash' | null = null;

  /** Leises Rauschen der Landschaft (Wind, Moor, Glut) mit gelegentlichen Krähen oder Unken. */
  ambience(kind: 'wind' | 'moor' | 'ash' | null) {
    if (kind === this.wantAmb && (this.ambNodes.length > 0 || !this.ctx)) return;
    this.wantAmb = kind;
    if (!this.ctx) return;
    this.stopAmb();
    if (kind) this.startAmb(kind);
  }

  private startAmb(kind: 'wind' | 'moor' | 'ash') {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.exponentialRampToValueAtTime(1, t + 2.5);
    bus.connect(this.sfxBus);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = kind === 'moor' ? 'lowpass' : 'bandpass';
    f.frequency.value = kind === 'wind' ? 500 : kind === 'moor' ? 260 : 340;
    f.Q.value = kind === 'wind' ? 0.9 : 0.6;
    const g = ctx.createGain();
    g.gain.value = kind === 'ash' ? 0.07 : 0.09;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lg = ctx.createGain();
    lg.gain.value = kind === 'wind' ? 280 : 120;
    lfo.connect(lg).connect(f.frequency);
    src.connect(f).connect(g).connect(bus);
    src.start();
    lfo.start();
    this.ambNodes = [src, lfo, bus];
    const call = () => {
      if (!this.ctx || !this.ambNodes.length) return;
      const now = this.ctx.currentTime + 0.01;
      if (kind === 'moor') {
        for (let i = 0; i < 2; i++) this.tone(now + i * 0.22, 'square', 130, 95, 0.14, 0.025, bus);
      } else if (kind === 'ash') {
        for (let i = 0; i < 5; i++) this.noiseBurst(now + Math.random() * 0.6, 0.03, 'highpass', 2500, 1, 0.05, bus);
      } else {
        for (let i = 0; i < 2; i++) {
          this.tone(now + i * 0.28, 'sawtooth', 820, 560, 0.16, 0.03, bus, 0.01);
          this.noiseBurst(now + i * 0.28, 0.12, 'bandpass', 1400, 3, 0.04, bus);
        }
      }
      this.ambTimer = window.setTimeout(call, 5000 + Math.random() * 9000);
    };
    this.ambTimer = window.setTimeout(call, 2500);
  }

  private stopAmb() {
    if (this.ambTimer !== null) {
      clearTimeout(this.ambTimer);
      this.ambTimer = null;
    }
    if (!this.ctx) return;
    const nodes = this.ambNodes;
    this.ambNodes = [];
    const bus = nodes[2] as GainNode | undefined;
    if (bus) {
      const t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    }
    setTimeout(() => {
      for (const n of nodes) {
        if (n instanceof AudioScheduledSourceNode) {
          // stop() wirft nur, wenn der Ton schon gestoppt ist: das ist hier erwünscht.
          try {
            n.stop();
          } catch (e) {
            if (!(e instanceof DOMException)) throw e;
          }
        }
        n.disconnect();
      }
    }, 1000);
  }

  // ---------------- Musik ----------------
  /** Dunkler Dröhnteppich mit vereinzelten Glockentönen. */
  music(kind: 'menu' | 'battle' | null) {
    if (kind === this.wantMusic && (this.musicNodes.length > 0 || !this.ctx)) return;
    this.wantMusic = kind;
    if (!this.ctx) return;
    this.stopMusic();
    if (kind) this.startMusic(kind);
  }

  private startMusic(kind: 'menu' | 'battle') {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.exponentialRampToValueAtTime(1, t + 3);
    bus.connect(this.musicBus);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'battle' ? 520 : 380;
    filter.Q.value = 4;
    filter.connect(bus);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = kind === 'battle' ? 0.13 : 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    const root = kind === 'battle' ? 41.2 : 36.7; // E1 / D1
    const voices: AudioNode[] = [lfo, bus];
    for (const [mul, det, type] of [
      [1, -6, 'sawtooth'],
      [1, 7, 'sawtooth'],
      [1.5, 3, 'sawtooth'],
      [2, -4, 'triangle'],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = root * mul;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = 0.12;
      o.connect(g).connect(filter);
      o.start();
      voices.push(o);
    }
    this.musicNodes = voices;
    // Glocken in Moll, gelegentlich
    const scale = [0, 3, 5, 7, 10, 12];
    const bell = () => {
      if (!this.ctx || this.musicNodes.length === 0) return;
      const now = this.ctx.currentTime;
      const f = root * 8 * Math.pow(2, scale[Math.floor(Math.random() * scale.length)] / 12);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(kind === 'battle' ? 0.05 : 0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4);
      o.connect(g).connect(bus);
      o.start(now);
      o.stop(now + 4.1);
      if (kind === 'battle') {
        // Kriegstrommel
        for (let i = 0; i < 2; i++) this.tone(now + i * 0.45, 'sine', 80, 40, 0.35, 0.35, bus);
      }
      this.musicTimer = window.setTimeout(bell, (kind === 'battle' ? 2500 : 5000) + Math.random() * 4000);
    };
    this.musicTimer = window.setTimeout(bell, 1500);
  }

  private stopMusic() {
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const nodes = this.musicNodes;
    this.musicNodes = [];
    const bus = nodes[1] as GainNode | undefined;
    if (bus) {
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    }
    setTimeout(() => {
      for (const n of nodes) {
        if (n instanceof OscillatorNode) {
          // stop() wirft nur, wenn der Ton schon gestoppt ist: das ist hier erwünscht.
          try {
            n.stop();
          } catch (e) {
            if (!(e instanceof DOMException)) throw e;
          }
        }
        n.disconnect();
      }
    }, 1400);
  }
}

export const sfx = new Sfx();
