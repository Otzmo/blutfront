import { getSettings, updateSettings } from '../platform/save';
import { logError } from '../platform/logging';
import { MusicPlayer, type MusicKind } from './music';
import { playSound, SOUND_WET, type SoundName } from './sounds';
import { Synth } from './synth';
// Ton des Spiels (Web Audio, keine Audiodateien): Lautstärken, Hall, Begrenzer, Geräusche, Musik und Umgebung.
// Klangbausteine in synth.ts, Geräusche in sounds.ts, Musikstücke in music.ts.

export type { SoundName } from './sounds';
export type { MusicKind } from './music';

export type Volume = { master: number; music: number; sfx: number };
const FULL_VOLUME: Volume = { master: 10, music: 10, sfx: 10 };
type AmbKind = 'wind' | 'moor' | 'ash';

/** Mindestabstand gleicher Geräusche in Sekunden (viele Treffer gleichzeitig klingen sonst wie Rauschen). */
const GAP: Partial<Record<SoundName, number>> = {
  clash: 0.045,
  bow: 0.06,
  whoosh: 0.07,
  boom: 0.08,
  thud: 0.1,
  fire: 0.08,
  hex: 0.08,
  death: 0.07,
};

class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private synth!: Synth;
  private player: MusicPlayer | null = null;
  private last = new Map<SoundName, number>();
  private wantMusic: MusicKind | null = null;
  private playing: MusicKind | null = null;
  muted = false;
  /** Lautstärken 0–10 aus den Einstellungen. */
  private vol: Volume = { ...FULL_VOLUME };
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    this.muted = getSettings().muted;
    this.vol = { ...FULL_VOLUME, ...getSettings().volume };
  }

  private masterGain(): number {
    return this.muted ? 0 : 0.9 * (this.vol.master / 10);
  }
  private sfxGain = () => 0.8 * (this.vol.sfx / 10);
  private musicGain = () => 0.55 * (this.vol.music / 10);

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
    this.sfxBus.gain.setTargetAtTime(this.sfxGain(), now, 0.05);
    this.musicBus.gain.setTargetAtTime(this.musicGain(), now, 0.05);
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
      const ctx = this.ctx;
      // Begrenzer am Ende: viele gleichzeitige Geräusche übersteuern nicht
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 8;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.25;
      limiter.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.gain.value = this.masterGain();
      this.master.connect(limiter);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxGain();
      this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicGain();
      this.musicBus.connect(this.master);
      // Hall der Geräusche läuft über die Effektlautstärke, Hall der Musik über die Musiklautstärke
      this.synth = new Synth(ctx, this.sfxBus, this.musicBus);
      this.player = new MusicPlayer(this.synth, this.musicBus);
      if (this.wantMusic) this.music(this.wantMusic);
      if (this.wantAmb) this.startAmb(this.wantAmb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch((e: unknown) => logError('Ton lässt sich nicht fortsetzen', e));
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

  /** Spielt ein Geräusch. pan: -1 (links) bis 1 (rechts). Gleiche Geräusche werden gedrosselt. */
  play(name: SoundName, pan = 0, vol = 1) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < (GAP[name] ?? 0)) return;
    this.last.set(name, now);
    const out = this.ctx.createStereoPanner();
    out.pan.value = Math.max(-1, Math.min(1, pan));
    const vg = this.ctx.createGain();
    vg.gain.value = vol;
    out.connect(vg).connect(this.sfxBus);
    if (SOUND_WET[name] > 0) {
      const wet = this.ctx.createGain();
      wet.gain.value = SOUND_WET[name];
      vg.connect(wet).connect(this.synth.roomIn);
    }
    playSound(this.synth, name, now + 0.005, out);
  }

  // ---------------- Musik ----------------
  /** Wechselt das Musikstück (sanft überblendet); gleiches Stück läuft einfach weiter. */
  music(kind: MusicKind | null) {
    this.wantMusic = kind;
    if (!this.player || kind === this.playing) return;
    this.playing = kind;
    if (kind) this.player.start(kind);
    else this.player.stop();
  }

  // ---------------- Umgebung ----------------
  private ambNodes: AudioNode[] = [];
  private ambTimer: number | null = null;
  private wantAmb: AmbKind | null = null;

  /** Leises Rauschen der Landschaft (Wind, Moor, Glut) mit gelegentlichen Krähen, Unken oder Knistern. */
  ambience(kind: AmbKind | null) {
    if (kind === this.wantAmb && (this.ambNodes.length > 0 || !this.ctx)) return;
    this.wantAmb = kind;
    if (!this.ctx) return;
    this.stopAmb();
    if (kind) this.startAmb(kind);
  }

  private startAmb(kind: AmbKind) {
    const ctx = this.ctx!;
    const s = this.synth;
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.exponentialRampToValueAtTime(1, t + 2.5);
    bus.connect(this.sfxBus);
    const nodes: AudioNode[] = [bus];
    // zwei Rauschschichten, langsam schwankend (Böen)
    const layers: [BiquadFilterType, number, number, number, number][] =
      kind === 'wind'
        ? [
            ['bandpass', 420, 0.8, 0.08, 0.07],
            ['bandpass', 1100, 2.5, 0.03, 0.13],
          ]
        : kind === 'moor'
          ? [
              ['lowpass', 260, 0.6, 0.09, 0.05],
              ['bandpass', 700, 3, 0.015, 0.11],
            ]
          : [
              ['lowpass', 180, 0.7, 0.1, 0.04],
              ['bandpass', 340, 0.6, 0.05, 0.09],
            ];
    for (const [type, freq, q, gain, rate] of layers) {
      const src = ctx.createBufferSource();
      src.buffer = s.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const lg = ctx.createGain();
      lg.gain.value = freq * 0.5;
      lfo.connect(lg).connect(f.frequency);
      const lfo2 = ctx.createOscillator();
      lfo2.frequency.value = rate * 0.7;
      const lg2 = ctx.createGain();
      lg2.gain.value = gain * 0.6;
      lfo2.connect(lg2).connect(g.gain);
      src.connect(f).connect(g).connect(bus);
      src.start(t, Math.random());
      lfo.start(t);
      lfo2.start(t);
      nodes.push(src, lfo, lfo2);
    }
    this.ambNodes = nodes;
    const call = () => {
      if (!this.ctx || !this.ambNodes.length) return;
      const now = this.ctx.currentTime + 0.01;
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(bus);
      const wet = ctx.createGain();
      wet.gain.value = 0.5;
      pan.connect(wet).connect(s.roomIn);
      // Rufe im 16-Bit-Klang: Rechteck- und Dreieckstöne, grob gestuft
      const o = s.crush(pan);
      if (kind === 'moor') {
        // Unke: zwei, drei tiefe Dreieck-Blubber, dazu ab und zu ein Wassertropfen
        const n = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          s.tone(now + i * 0.28, 'triangle', 190, 140, 0.07, 0.09, o, 0.004);
          s.tone(now + i * 0.28 + 0.08, 'triangle', 170, 130, 0.06, 0.07, o, 0.004);
        }
        if (Math.random() < 0.6) s.tone(now + 1.2 + Math.random(), 'sine', 700, 1500, 0.05, 0.05, o, 0.002);
      } else if (kind === 'ash') {
        // Glut knistert als Rechteck-Knacken, ab und zu grollt der Berg
        for (let i = 0; i < 8; i++) s.tone(now + Math.random() * 1.2, 'square', 1800 + Math.random() * 2400, 1500, 0.012, 0.03, o, 0.001);
        if (Math.random() < 0.3) {
          s.tone(now, 'square', 55, 38, 2, 0.03, o, 0.4);
          s.noiseBurst(now, 2.5, 'lowpass', 120, 0.7, 0.12, pan, 50, 0.8);
        }
      } else {
        // Krähe: rauer Rechteck-Ruf nach unten, zwei- bis dreimal; manchmal pfeift der Wind
        const n = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          s.tone(now + i * 0.32, 'square', 620, 430, 0.14, 0.035, o, 0.01);
          s.noiseBurst(now + i * 0.32, 0.12, 'bandpass', 1300, 3, 0.03, o);
        }
        if (Math.random() < 0.4) s.held(now + 1.5, 'sine', 880, 0.8, 0.6, 0.02, 0.9, o, 40);
      }
      this.ambTimer = window.setTimeout(call, 6000 + Math.random() * 10000);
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
    const bus = nodes[0] as GainNode | undefined;
    if (bus) {
      const t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    }
    setTimeout(() => {
      for (const n of nodes) {
        if (n instanceof AudioScheduledSourceNode) n.stop();
        n.disconnect();
      }
    }, 1000);
  }
}

export const sfx = new Sfx();
