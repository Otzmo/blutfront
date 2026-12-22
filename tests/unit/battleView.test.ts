// Darstellung der Schlacht: Hieb trifft im Takt des Schadens, Figuren rücken auseinander, Bildschärfe.
import { describe, expect, it } from 'vitest';
import { blowFrame, blowPose, blowProgress, blowStyle, lead, MAX_LEAD, SHOT } from '../../src/scenes/battle/blowMath';
import { createSpread, SPREAD_MAX_X, SPREAD_MAX_Y, stepSpread } from '../../src/scenes/battle/spread';
import { pickScale } from '../../src/gfx/hiresMath';
import { capScale, nextQuality, particleShare, stepDown, thin } from '../../src/gfx/qualityMath';
import { ARCH_STATS } from '../../src/content/archetypes';

const styles = ARCH_STATS.map((a) => blowStyle(a.unit.weapon, a.unit.base));

describe('Hiebe', () => {
  it('Trefferbild und größter Ausfall liegen genau auf dem Takt des Schadens', () => {
    for (const s of [...styles, SHOT]) {
      const t = blowProgress(s, 100, 100);
      expect(t).toBeCloseTo(s.hit, 6);
      expect(blowFrame(s, t + 1e-6)).toBe(2);
      expect(blowFrame(s, blowProgress(s, 100, 99.9))).toBe(1);
      expect(blowPose(s, t).step).toBeCloseTo(s.reach, 5);
      // vorher wird ausgeholt (Schritt zurück)
      expect(blowPose(s, blowProgress(s, 100, 100 - lead(s) * 0.4)).step).toBeLessThan(0);
      expect(blowProgress(s, 100, 100 - lead(s) - 0.1)).toBe(-1);
      expect(lead(s)).toBeLessThanOrEqual(MAX_LEAD);
    }
  });
  it('jeder Hieb ist fertig, bevor der nächste beginnt', () => {
    ARCH_STATS.forEach((a, i) => expect(styles[i].dur).toBeLessThanOrEqual(a.melee.cooldown));
  });
  it('die Axt schlägt langsamer als Schwert und Speer', () => {
    expect(blowStyle('axt', 'fuss').dur).toBeGreaterThan(blowStyle('schwert', 'fuss').dur);
    expect(blowStyle('schwert', 'fuss').dur).toBeGreaterThan(blowStyle('speer', 'fuss').dur);
  });
});

describe('Auseinanderrücken', () => {
  const run = (pts: [number, number][], steps = 120) => {
    const s = createSpread(pts.length);
    pts.forEach(([x, y], i) => ((s.x[i] = x), (s.y[i] = y)));
    for (let k = 0; k < steps; k++) stepSpread(s, () => true, 1);
    return s;
  };
  it('trennt Figuren, die aufeinander stehen, bleibt aber in den Grenzen', () => {
    const s = run([
      [100, 100],
      [100, 100],
      [102, 101],
      [98, 99],
    ]);
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(s.ox[i])).toBeLessThanOrEqual(SPREAD_MAX_X);
      expect(Math.abs(s.oy[i])).toBeLessThanOrEqual(SPREAD_MAX_Y);
      for (let j = i + 1; j < 4; j++)
        expect(Math.hypot(s.x[i] + s.ox[i] - s.x[j] - s.ox[j], s.y[i] + s.oy[i] - s.y[j] - s.oy[j])).toBeGreaterThan(4);
    }
  });
  it('lässt eine lockere Aufstellung in Ruhe', () => {
    const s = run([
      [0, 0],
      [30, 0],
      [0, 16],
      [30, 16],
    ]);
    for (let i = 0; i < 4; i++) expect(Math.abs(s.ox[i]) + Math.abs(s.oy[i])).toBeLessThan(0.01);
  });
});

describe('Bildschärfe', () => {
  it('folgt dem Bildschirm in festen Grenzen', () => {
    expect(pickScale(1280, 1280, 2)).toBe(1);
    expect(pickScale(1920, 1280, 2)).toBe(1.5);
    expect(pickScale(3840, 1280, capScale('hoch', false))).toBe(2);
    expect(pickScale(2400, 1280, capScale('hoch', true))).toBe(1.5);
    expect(pickScale(800, 1280, 2)).toBe(1);
    expect(pickScale(0, 1280, 2)).toBe(1);
  });
});

describe('Grafikstufen', () => {
  it('sinken bis niedrig und lassen sich reihum wählen', () => {
    expect(stepDown('hoch')).toBe('mittel');
    expect(stepDown('mittel')).toBe('niedrig');
    expect(stepDown('niedrig')).toBe('niedrig');
    expect(nextQuality('niedrig')).toBe('hoch');
  });
  it('jede Stufe malt weniger als die vorige', () => {
    for (const mobile of [true, false]) {
      expect(capScale('hoch', mobile)).toBeGreaterThan(capScale('mittel', mobile));
      expect(capScale('mittel', mobile)).toBeGreaterThan(capScale('niedrig', mobile));
    }
    expect(capScale('niedrig', false)).toBe(1);
    expect(particleShare('mittel')).toBeGreaterThan(particleShare('niedrig'));
  });
  it('kürzt Teilchen im Schnitt auf den Anteil', () => {
    let n = 0;
    for (let i = 0; i < 100; i++) n += thin(1, 0.35, (i + 0.5) / 100);
    expect(n).toBe(35);
    expect(thin(10, 0.6, 0)).toBe(6);
  });
});
