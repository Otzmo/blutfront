import { describe, expect, it } from 'vitest';
import { LOOP_BARS, THEMES } from '../../src/audio/music';
import { midiOf } from '../../src/audio/synth';

describe('Musik', () => {
  it('jede Melodiezeile füllt genau einen Takt und nennt nur gültige Noten', () => {
    for (const [kind, th] of Object.entries(THEMES)) {
      expect(th.melody.length, kind).toBe(th.chords.length);
      th.melody.forEach((src, i) => {
        const toks = src.split(/\s+/).filter(Boolean);
        if (!toks.length) return;
        let beats = 0;
        for (const tok of toks) {
          const [n, l] = tok.split(':');
          if (n !== '-') expect(() => midiOf(n), `${kind} Takt ${i}: ${n}`).not.toThrow();
          beats += Number(l);
        }
        expect(beats, `${kind} Takt ${i}`).toBe(4);
      });
    }
  });

  it('die Schleife umfasst ganze Durchläufe des Stücks', () => {
    for (const th of Object.values(THEMES)) expect(LOOP_BARS % th.chords.length).toBe(0);
  });
});
