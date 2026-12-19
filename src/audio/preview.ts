// Hörproben ohne Lautsprecher: rendert Geräusche und Musik offline. Für Tests (Pegel prüfen) und zum Anhören als WAV.
import { barSeconds, scheduleBar, THEMES, type MusicKind } from './music';
import { playSound, SOUND_WET, type SoundName } from './sounds';
import { Synth } from './synth';

export interface Rendered {
  peak: number;
  rms: number;
  /** WAV-Datei (16 Bit Stereo) als Base64, nur wenn verlangt. */
  wav?: string;
}

/** Rendert ein Geräusch (`sfx:<name>`) oder einige Takte Musik (`music:<stück>`). */
export async function renderPreview(what: string, bars = 4, wav = false): Promise<Rendered> {
  const [kind, name] = what.split(':');
  const rate = 44100;
  const music = kind === 'music';
  if (music && !(name in THEMES)) throw new Error(`Unbekanntes Stück: ${name}`);
  const secs = music ? bars * barSeconds(name as MusicKind) + 3 : 4;
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * rate), rate);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.connect(ctx.destination);
  const bus = ctx.createGain();
  bus.gain.value = music ? 0.55 : 0.8;
  bus.connect(limiter);
  const s = new Synth(ctx, bus, bus);
  if (music) {
    const hall = ctx.createGain();
    hall.gain.value = name === 'battle' ? 0.35 : 0.55;
    const dry = ctx.createGain();
    dry.connect(bus);
    dry.connect(hall).connect(s.hallIn);
    for (let b = 0; b < bars; b++) scheduleBar(s, dry, name as MusicKind, b, 0.05 + b * barSeconds(name as MusicKind));
  } else {
    const out = ctx.createGain();
    out.connect(bus);
    const wet = ctx.createGain();
    wet.gain.value = SOUND_WET[name as SoundName] ?? 0;
    out.connect(wet).connect(s.roomIn);
    playSound(s, name as SoundName, 0.05, out);
  }
  const buf = await ctx.startRendering();
  let peak = 0;
  let sum = 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      if (v > peak) peak = v;
      sum += d[i] * d[i];
    }
  }
  return { peak, rms: Math.sqrt(sum / (buf.length * 2)), wav: wav ? toWav(buf) : undefined };
}

function toWav(buf: AudioBuffer): string {
  const n = buf.length;
  const bytes = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  bytes.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVEfmt ');
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 2, true);
  bytes.setUint32(24, buf.sampleRate, true);
  bytes.setUint32(28, buf.sampleRate * 4, true);
  bytes.setUint16(32, 4, true);
  bytes.setUint16(34, 16, true);
  str(36, 'data');
  bytes.setUint32(40, n * 4, true);
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  for (let i = 0; i < n; i++) {
    bytes.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true);
    bytes.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true);
  }
  let bin = '';
  const u8 = new Uint8Array(bytes.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
