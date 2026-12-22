// Aktuelle Grafikstufe: Start „hoch“, sinkt von selbst, wenn das Gerät zu langsam ist (`watchHires`), oder per Einstellung.
// Wirkt sofort: Bildauflösung (`hires.ts`), Zahl der Teilchen, Zierde (Wolkenschatten, Nebelschwaden), Hitzeflimmern.
import Phaser from 'phaser';
import { particleShare, QUALITIES, thin, type Quality } from './qualityMath';

let level: Quality = 'hoch';
let lowered = false;
const listeners = new Set<() => void>();

export const getQuality = () => level;
/** Hat das Spiel die Stufe seit dem Start selbst gesenkt? */
export const wasLowered = () => lowered;

export function setQuality(q: Quality, auto = false): void {
  level = q;
  lowered = auto;
  listeners.forEach((fn) => fn());
}

/** Meldet Änderungen; gibt eine Funktion zum Abmelden zurück. */
export function onQuality(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Zierde, die erst ab der Stufe `min` zu sehen ist (nur für Dinge ohne Bedeutung fürs Spiel). */
export function deco(o: Phaser.GameObjects.Image, min: Quality): void {
  const show = () => o.setVisible(QUALITIES.indexOf(level) <= QUALITIES.indexOf(min));
  show();
  o.once(Phaser.GameObjects.Events.DESTROY, onQuality(show));
}

/** Vor dem Start des Spiels aufrufen: Alle Teilchen laufen durch diese eine Stelle. */
export function installParticleShare(): void {
  const proto = Phaser.GameObjects.Particles.ParticleEmitter.prototype;
  const emit = proto.emitParticle;
  proto.emitParticle = function (count, x, y) {
    if (level === 'hoch') return emit.call(this, count, x, y);
    const n = count ?? (this.ops.quantity as unknown as { onEmit(): number }).onEmit();
    return emit.call(this, thin(n, particleShare(level), Math.random()), x, y);
  };
}
