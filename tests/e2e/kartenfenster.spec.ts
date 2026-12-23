// Fenster auf der Kampagnenkarte füllen den Bildschirm: dahinter ist nichts zu sehen und nichts anklickbar.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickText, findText, settle, waitForScene } from './helpers';

type Obj = {
  type: string;
  active: boolean;
  alpha: number;
  fillAlpha: number;
  input?: object | null;
  list?: Obj[];
  getBounds(): { x: number; y: number; width: number; height: number; centerX: number; centerY: number };
};
type Pointer = { x: number; y: number };
type MapLike = {
  view: number;
  busy: boolean;
  children: { list: Obj[] };
  layer: { list: Obj[] };
  run: { campaign: { region: number; map: { t: string }[][][] } };
  input: { activePointer: Pointer; hitTestPointer(p: Pointer): Obj[]; sortGameObjects(o: Obj[], p: Pointer): Obj[] };
};
type Win = {
  __game: { scene: { getScene(k: string): MapLike }; canvas: HTMLCanvasElement; scale: { width: number; height: number } };
  __under?: Obj[];
};

type Campaign = Record<string, unknown> & { region: number };
type Run = Record<string, unknown> & { seed: number; squads: { xp?: number; leader?: boolean }[]; campaign: Campaign };

async function openMap(page: Page, change: (r: Run) => void = () => {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const r = JSON.parse(readFileSync(new URL('../fixtures/savegames/run-kampagne-v2.json', import.meta.url), 'utf8')) as Run;
  delete r.campaign.target;
  change(r);
  await page.addInitScript(
    ([run, settings]) => {
      localStorage.clear();
      localStorage.setItem('blutfront.campaign.v1', run);
      localStorage.setItem('blutfront.settings', settings);
    },
    [
      JSON.stringify(r),
      JSON.stringify({ version: 1, muted: true, mode: 'kampagne', chapterSeen: `${r.seed}:${r.campaign.region}` }),
    ] as const,
  );
  await page.goto('/');
  await waitForScene(page, 'Menu');
  await settle(page, 800);
  await clickText(page, 'Fortsetzen');
  await waitForScene(page, 'Map');
  await settle(page, 1200);
  return errors;
}

/** Merkt sich alles Anklickbare der Karte, solange kein Fenster offen ist. */
const rememberMap = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Win;
    const under: Obj[] = [];
    const walk = (list: Obj[]) => {
      for (const o of list) {
        if (o.input) under.push(o);
        if (o.list) walk(o.list);
      }
    };
    walk(w.__game.scene.getScene('Map').children.list);
    w.__under = under;
    return under.length;
  });

/** Wie viele der gemerkten Kartenziele erreicht ein Klick in ihre Mitte, und deckt eine undurchsichtige Fläche alles ab? */
const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Win;
    const s = w.__game.scene.getScene('Map');
    const p = s.input.activePointer;
    const old = { x: p.x, y: p.y };
    const reachable = (w.__under ?? []).filter((o) => {
      if (!o.active) return false;
      const b = o.getBounds();
      p.x = b.centerX;
      p.y = b.centerY;
      return s.input.sortGameObjects(s.input.hitTestPointer(p), p)[0] === o;
    }).length;
    p.x = old.x;
    p.y = old.y;
    const { width, height } = w.__game.scale;
    const covered = s.children.list.some((o) => {
      if (o.type !== 'Rectangle' || !o.input || o.alpha !== 1 || o.fillAlpha !== 1) return false;
      const b = o.getBounds();
      return b.x <= 0 && b.y <= 0 && b.x + b.width >= width && b.y + b.height >= height;
    });
    return { reachable, covered };
  });

/** Bildschirmposition des ersten Ortes der Art `type`. */
const nodeAt = (page: Page, type: string) =>
  page.evaluate((type) => {
    const g = (window as unknown as Win).__game;
    const s = g.scene.getScene('Map');
    const i = s.run.campaign.map[s.run.campaign.region].flat().findIndex((n) => n.t === type);
    const b = s.layer.list.filter((o) => o.type === 'Zone')[i].getBounds();
    const r = g.canvas.getBoundingClientRect();
    return { x: r.left + (b.centerX * r.width) / g.scale.width, y: r.top + (b.centerY * r.height) / g.scale.height };
  }, type);

const blocked = { reachable: 0, covered: true };

test('Ortsfenster: verdeckt die Karte, Klicks dahinter bewirken nichts', async ({ page }) => {
  const errors = await openMap(page);
  const all = await rememberMap(page);
  expect(all).toBeGreaterThan(20);
  expect(await state(page)).toEqual({ reachable: all, covered: false });
  for (const type of ['dorf', 'schlacht', 'schwer', 'lager', 'schmiede', 'boss']) {
    const at = await nodeAt(page, type);
    await page.mouse.click(at.x, at.y);
    await settle(page, 100);
    expect(await state(page), type).toEqual(blocked);
    await clickText(page, '×');
    expect(await state(page), `${type} geschlossen`).toEqual({ reachable: all, covered: false });
  }
  // Ein echter Klick auf einen anderen Ort und auf den Hauptmenü-Knopf hinter dem Fenster
  const village = await nodeAt(page, 'dorf');
  const forge = await nodeAt(page, 'schmiede');
  const menu = (await findText(page, 'Hauptmenü'))!;
  await page.mouse.click(village.x, village.y);
  await settle(page, 100);
  for (const p of [forge, menu]) {
    await page.mouse.click(p.x, p.y);
    await settle(page, 500);
    expect(await findText(page, 'Dorf')).not.toBeNull();
    expect(await findText(page, 'Schmiede')).toBeNull();
  }
  // „Zurück“ (Esc) schließt das Fenster
  await page.keyboard.press('Escape');
  await settle(page, 100);
  expect(await state(page)).toEqual({ reachable: all, covered: false });
  expect(errors).toEqual([]);
});

test('Fenster aus der Leiste verdecken die Karte', async ({ page }) => {
  const errors = await openMap(page);
  const all = await rememberMap(page);
  for (const label of ['Held und Rivale ▸', 'Banner 1', 'Relikte 0', '☰']) {
    await clickText(page, label);
    expect(await state(page), label).toEqual(blocked);
    if (label === '☰') {
      for (const sub of ['Anpassen ▸', 'Kriegshandbuch ▸', 'Ansehen ▸']) {
        await clickText(page, sub);
        expect(await state(page), sub).toEqual(blocked);
        await clickText(page, '×');
        await clickText(page, '☰');
      }
    }
    await clickText(page, '×');
    expect(await state(page), `${label} geschlossen`).toEqual({ reachable: all, covered: false });
  }
  expect(errors).toEqual([]);
});

const forced: [string, (r: Run) => void][] = [
  ['Schmiede', (r) => ((r.campaign.forge = true), r.squads.forEach((q) => !q.leader && (q.xp = 0)))],
  ['Bannerwahl', (r) => (r.campaign.bannerChoice = ['eiserne_linie', 'blutbanner'])],
  ['Reliktwahl', (r) => (r.relicChoice = ['blutkelch', 'knochenamulett'])],
  ['Ereignis', (r) => (r.event = 'schrein')],
];
for (const [name, change] of forced)
  test(`${name}: verdeckt die Karte`, async ({ page }) => {
    const errors = await openMap(page, change);
    expect((await state(page)).covered).toBe(true);
    expect(errors).toEqual([]);
  });
