import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseProfile, parseRun, PROFILE_VERSION, RUN_VERSION } from '../../src/core/save';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/savegames/${name}`, import.meta.url), 'utf8')) as unknown;

describe('Spielstände: alte Beispiele laden', () => {
  it('Wellen-Modus Version 2', () => {
    const run = parseRun(fixture('run-wellen-v2.json'));
    expect(run.wave).toBe(4);
    expect(run.squads.map((q) => q.unit.base)).toEqual(['fuss', 'fuss', 'reiter']);
    expect(run.squads[0]).toMatchObject({ cx: 5, cy: 10 });
  });
  it('Kampagne Version 2', () => {
    const run = parseRun(fixture('run-kampagne-v2.json'));
    expect(run.campaign?.leader.name).toBe('Hauptfrau Mechthild');
    expect(run.squads[0]).toMatchObject({ leader: true, banner: 'blutbanner', xp: 2 });
    expect(run.campaign?.map.length).toBe(3);
    // ältere Kampagnen haben keine Schwierigkeit und laufen als Knappe weiter
    expect(run.campaign?.difficulty).toBeUndefined();
  });
  it('Profil Version 0 wird zur aktuellen Version', () => {
    const p = parseProfile(fixture('profile-v0.json'));
    expect(p.version).toBe(PROFILE_VERSION);
    expect(p.best).toEqual({ menschen: 7, orks: 0 });
    expect(p.fame).toEqual({ menschen: 12, orks: 0 });
    expect(p.banners).toEqual({ menschen: ['eiserne_linie'], orks: [] });
    expect(p.lastHero?.menschen?.name).toBe('Ritter Konrad');
  });
  it('Kampagne Version 2 mit gestrichenen Bannern wird zu Version 3', () => {
    const run = parseRun(fixture('run-kampagne-v2-alte-banner.json'));
    expect(run.version).toBe(RUN_VERSION);
    expect(run.squads[0].banner).toBeUndefined();
    expect(run.campaign?.rival.banner).toBe('blutbanner');
    expect(run.campaign?.banners).toEqual(['blutbanner']);
    expect(run.campaign?.bannerChoice).toEqual(['falkenauge']);
  });
  it('Profil Version 1: gestrichene Banner fallen weg, Ruhm wird erstattet', () => {
    const p = parseProfile(fixture('profile-v1.json'));
    expect(p.version).toBe(PROFILE_VERSION);
    expect(p.banners).toEqual({ menschen: ['eiserne_linie'], orks: [] });
    expect(p.fame).toEqual({ menschen: 5 + 12 + 12, orks: 0 });
  });
  it('Kampagne Version 3 mit gestrichenen Heldenboni wird zu Version 4', () => {
    const run = parseRun(fixture('run-kampagne-v3-alte-boni.json'));
    expect(run.version).toBe(RUN_VERSION);
    // Zäh wird Leben; Leben ist dann doppelt und weicht der Rüstung
    expect(run.campaign?.leader.bonuses).toEqual(['leben', 'ruestung']);
    // Wut wird Schaden; Schaden doppelt wird Rüstung
    expect(run.campaign?.rival.bonuses).toEqual(['schaden', 'ruestung']);
  });
  it('Wellen-Modus Version 4: Befehle bekommen eine Startzeit', () => {
    const run = parseRun(fixture('run-wellen-v4-befehle.json'));
    expect(run.version).toBe(RUN_VERSION);
    expect(run.squads.map((q) => q.orders)).toEqual([
      { move: 'vorruecken', start: 5 },
      { move: 'abstand', start: 0 },
      { move: 'flanke', start: 0, path: [-4000, -2000, -4000, -8000], pathHold: true },
      { move: 'halten', start: 0 },
      undefined,
      { move: 'halten', start: 0 },
      { move: 'vorruecken', start: 15 },
    ]);
  });
  it('Profil Version 2: gestrichene Heldenboni fallen weg, Ruhm wird erstattet', () => {
    const p = parseProfile(fixture('profile-v2.json'));
    expect(p.version).toBe(PROFILE_VERSION);
    expect(p.heroBonuses).toEqual({ menschen: ['tempo'], orks: [] });
    expect(p.fame).toEqual({ menschen: 4 + 10 + 12, orks: 0 });
    expect(p.lastHero?.menschen?.bonuses).toEqual(['ruestung', 'schaden']);
    // alte Profile haben noch keine Statistik und keine Erfolge
    expect(p.stats).toBeUndefined();
    expect(p.achievements).toBeUndefined();
  });
  it('Profil mit Statistik und Erfolgen bleibt beim Laden erhalten', () => {
    const raw = {
      ...(fixture('profile-v2.json') as object),
      version: PROFILE_VERSION,
      stats: { battles: 3, won: 2, lost: 1, kills: 40, fallen: 9, dealt: 9000, byArch: { ritter: 5000 } },
      achievements: ['erster_sieg'],
    };
    const p = parseProfile(raw);
    expect(p.stats?.byArch).toEqual({ ritter: 5000 });
    expect(p.achievements).toEqual(['erster_sieg']);
  });
  it('kaputte Daten werden abgelehnt, nicht still verändert', () => {
    expect(() => parseRun({ version: 2, squads: 'x' })).toThrow();
    expect(() => parseRun({ ...(fixture('run-wellen-v2.json') as object), gold: 'viel' })).toThrow();
    expect(() => parseProfile({ version: 3, best: { menschen: 'x', orks: 0 }, campaigns: 0 })).toThrow();
  });
});

describe('Spielstand: unmögliche Werte', () => {
  type Raw = { gold: number; wave: number; squads: { id: number; hp?: number[] }[]; campaign: Record<string, unknown> };
  const broken = (change: (r: Raw) => void) => {
    const r = fixture('run-kampagne-v2.json') as Raw;
    change(r);
    return () => parseRun(r);
  };
  it('Orte außerhalb der Karte werden abgelehnt (dann greift die Sicherung)', () => {
    expect(broken((r) => (r.campaign.region = 99))).toThrow(/Region/);
    expect(broken((r) => (r.campaign.stage = 50))).toThrow(/Standort/);
    expect(broken((r) => (r.campaign.target = [9, 9]))).toThrow(/Ziel/);
    expect(broken((r) => (r.campaign.map = []))).toThrow(/Regionen/);
    expect(broken((r) => ((r.campaign.map as { links: number[] }[][][])[0][0][0].links = [7]))).toThrow(/Wege/);
  });
  it('Gold, Welle, Leben und doppelte Nummern werden gerade gezogen', () => {
    const run = broken((r) => {
      r.gold = -500;
      r.wave = -3;
      r.squads.push({ ...structuredClone(r.squads[0]), hp: [-5, 9000] });
    })();
    expect([run.gold, run.wave]).toEqual([0, 1]);
    expect(new Set(run.squads.map((q) => q.id)).size).toBe(run.squads.length);
    expect(run.squads.at(-1)!.hp).toEqual([1000]);
  });
});

describe('Ablage: Sicherung und beschädigte Stände', () => {
  let mem: Map<string, string>;
  beforeEach(async () => {
    vi.resetModules();
    mem = new Map();
    const storage = await import('../../src/platform/storage');
    storage.useBackend({
      get: (n) => mem.get(n) ?? null,
      set: (n, t) => void mem.set(n, t),
      remove: (n) => void mem.delete(n),
      names: () => [...mem.keys()],
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  const parse = (raw: unknown) => {
    if (typeof raw !== 'object' || raw === null || !('n' in raw)) throw new Error('ungültig');
    return raw as { n: number };
  };
  it('schreibt den vorherigen Stand als Sicherung', async () => {
    const s = await import('../../src/platform/storage');
    s.writeDoc('x', { n: 1 });
    s.writeDoc('x', { n: 2 });
    expect(JSON.parse(mem.get('x.bak')!)).toEqual({ n: 1 });
    expect(s.readDoc('x', parse)).toEqual({ n: 2 });
  });
  it('lädt bei Beschädigung die Sicherung und meldet es', async () => {
    const s = await import('../../src/platform/storage');
    s.writeDoc('x', { n: 1 });
    s.writeDoc('x', { n: 2 });
    mem.set('x', '{kaputt');
    expect(s.readDoc('x', parse)).toEqual({ n: 1 });
    expect(mem.get('x.defekt')).toBe('{kaputt');
    expect(s.takeNotices()).toEqual(['backup']);
  });
  it('voller Speicher: die gute Sicherung wird trotzdem gelesen und nie durch den kaputten Stand ersetzt', async () => {
    const s = await import('../../src/platform/storage');
    s.writeDoc('x', { n: 1 });
    s.writeDoc('x', { n: 2 });
    mem.set('x', '{kaputt');
    let full = true;
    s.useBackend({
      get: (n) => mem.get(n) ?? null,
      set: (n, t) => {
        if (full) throw new Error('Speicher voll');
        mem.set(n, t);
      },
      remove: (n) => void mem.delete(n),
      names: () => [...mem.keys()],
    });
    expect(s.readDoc('x', parse)).toEqual({ n: 1 });
    expect(s.takeNotices()).toEqual(['backup']);
    full = false;
    s.writeDoc('x', { n: 3 });
    expect(JSON.parse(mem.get('x.bak')!)).toEqual({ n: 1 });
    expect(s.readDoc('x', parse)).toEqual({ n: 3 });
    full = true;
    s.removeDoc('x');
    expect(mem.has('x')).toBe(false);
  });
  it('ohne Sicherung: Meldung statt stillem Neubeginn', async () => {
    const s = await import('../../src/platform/storage');
    mem.set('x', '{"falsch":1}');
    expect(s.readDoc('x', parse)).toBeNull();
    expect(s.takeNotices()).toEqual(['lost']);
    expect(mem.get('x.defekt')).toBe('{"falsch":1}');
  });
});
