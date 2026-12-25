// Hilfe: Regelseiten als Fenster über der aktuellen Szene.
import { MOBILE } from './mobile';
import Phaser from 'phaser';
import { closeCorner, fullPanel } from './modal';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, text, title } from './ui';
import { loadoutCost, unitDef } from '../core/units';
import {
  T_BARROW,
  T_FORD,
  T_FOREST,
  T_HILL,
  T_PLAIN,
  T_RUINS,
  T_SWAMP,
  troopGroups,
  type TerrainId,
  type TroopGroup,
} from '../core/terrain';
import { ARCHETYPES } from '../core/archetypes';
import { MOVE_CHOICES, moveName, moveText, pathAttackText, pathHoldText, pathText, startHelp } from './orderText';
import { moveIcon } from './orderIcons';
import { ensureUnitTexture } from './unitArt';
import { ensureTrees, treeKeys } from './groundArt';
import { archDesc, archName, archStrong, archWeak } from './names';
import { groundEffectText, groupName, terrainLines, terrainName } from './campaignText';
import { t, tList } from '../i18n';
import { actionGlyph } from './glyphs';
import type { Action } from '../input/actions';
import { setHelpOpener } from './focus';

interface Page {
  id: string;
  /** Besondere Darstellung: Karten mit Bildern statt Fließtext. */
  kind?: 'units' | 'groups' | 'terrain' | 'orders';
  /** Zusätzliche Zeilen nach dem festen Text. */
  extra?: () => string[];
}

const PAGES: Page[] = [
  { id: 'flow' },
  { id: 'campaign' },
  { id: 'combat' },
  {
    id: 'units',
    kind: 'units',
    extra: () =>
      ARCHETYPES.map((a) =>
        t('help.units.entry', {
          human: archName(a.id, 'menschen'),
          orc: archName(a.id, 'orks'),
          cost: loadoutCost(a.unit),
          desc: archDesc(a.id),
          strong: archStrong(a.id),
          weak: archWeak(a.id),
        }),
      ),
  },
  { id: 'groups', kind: 'groups' },
  { id: 'terrain', kind: 'terrain' },
  {
    id: 'orders',
    kind: 'orders',
    extra: () => [...MOVE_CHOICES.map((m) => `• ${moveText(m)}`), `• ${pathText()}`, `• ${pathAttackText()}`, `• ${pathHoldText()}`],
  },
  {
    id: 'controls',
    extra: () => {
      const g = (a: Action, pad: boolean) => actionGlyph(a, pad);
      return [
        '',
        t('help.controls.keyboard', {
          confirm: g('confirm', false),
          back: g('back', false),
          undo: g('undo', false),
          help: g('help', false),
        }),
        t('help.controls.pad', { confirm: g('confirm', true), back: g('back', true), tab: `${g('tabPrev', true)}/${g('tabNext', true)}` }),
      ];
    },
  },
];

const pageName = (p: Page) => t(`help.${p.id}.name`);

/** Platz für den Seiteninhalt im Hilfefenster. */
interface Area {
  scene: Phaser.Scene;
  add: <T extends Phaser.GameObjects.GameObject>(o: T) => T;
  left: number;
  top: number;
  inner: number;
  bottom: number;
  fs: number;
}

const GOLD_TXT = '#e0c27a';
const CARD_FILL = 0x000000;

function card(a: Area, x: number, y: number, w: number, h: number) {
  const g = a.add(a.scene.add.graphics());
  g.fillStyle(CARD_FILL, 0.26).fillRoundedRect(x, y, w, h, 8);
  g.lineStyle(1, 0x8a7246, 0.55).strokeRoundedRect(x, y, w, h, 8);
}

/**
 * Fließtext in zwei Spalten: „Stichwort: Text“ wird zu goldener Überschrift mit Absatz darunter.
 * Passt es nicht, wird die Schrift kleiner.
 */
function columns(a: Area, lines: string[]) {
  const gap = 28;
  const colW = (a.inner - gap) / 2;
  const paras: { head?: string; body: string; gap?: boolean }[] = [];
  for (const ln of lines) {
    if (!ln.trim()) {
      paras.push({ body: '', gap: true });
      continue;
    }
    const m = /^((?:\d+\. )?[^:•]{2,34}):\s*(.*)$/.exec(ln);
    const prev = paras[paras.length - 1];
    // Überschrift ohne Text („Schlacht:“) bleibt mit der nächsten Zeile zusammen
    if (prev && prev.head && !prev.body && !m) prev.body = ln;
    else if (prev && prev.head && prev.body && !m && ln.startsWith('•')) prev.body += `\n${ln}`;
    else if (m) paras.push({ head: m[1], body: m[2] });
    else paras.push({ body: ln });
  }
  const objs: Phaser.GameObjects.GameObject[] = [];
  const place = (fs: number): boolean => {
    objs.forEach((o) => o.destroy());
    objs.length = 0;
    let col = 0;
    let y = a.top;
    const x = () => a.left + col * (colW + gap);
    // Gesamthöhe messen, damit beide Spalten etwa gleich voll werden
    const probe = text(a.scene, 0, 0, '', fs, COLOR.text, { wordWrap: { width: colW }, lineSpacing: 2 });
    const probeH = title(a.scene, 0, 0, 'X', fs + 1, GOLD_TXT);
    const total = paras.reduce(
      (sum, p) => (p.gap ? sum + fs * 0.6 : sum + (p.head ? probeH.height : 0) + (p.body ? probe.setText(p.body).height : 0) + 6),
      0,
    );
    probe.destroy();
    probeH.destroy();
    const half = Math.min(a.bottom - a.top, total / 2 + fs);
    for (const p of paras) {
      if (p.gap) {
        if (y > a.top) y += fs * 0.6;
        continue;
      }
      const parts: Phaser.GameObjects.Text[] = [];
      if (p.head) parts.push(title(a.scene, 0, 0, p.head, fs + 1, GOLD_TXT));
      if (p.body) parts.push(text(a.scene, 0, 0, p.body, fs, COLOR.text, { wordWrap: { width: colW }, lineSpacing: 2 }));
      const h = parts.reduce((s, o) => s + o.height, 0) + 6;
      if ((y + h > a.bottom || (col === 0 && y - a.top + h / 2 > half)) && y > a.top) {
        if (col === 1) {
          parts.forEach((o) => o.destroy());
          return false;
        }
        col = 1;
        y = a.top;
      }
      for (const o of parts) {
        o.setPosition(x(), y);
        a.add(o);
        objs.push(o);
        y += o.height;
      }
      y += 6;
    }
    return true;
  };
  let fs = a.fs;
  while (!place(fs) && fs > 11) fs--;
  // Trennlinie zwischen den Spalten
  const g = a.add(a.scene.add.graphics());
  g.lineStyle(1, 0x8a7246, 0.35).lineBetween(a.left + colW + gap / 2, a.top, a.left + colW + gap / 2, a.bottom - 6);
}

/** Einführungssatz oben; gibt die Unterkante zurück. */
function intro(a: Area, s: string, fs: number): number {
  const tx = a.add(text(a.scene, a.left, a.top - 4, s, fs, COLOR.dim, { wordWrap: { width: a.inner }, lineSpacing: 1 }));
  return tx.y + tx.height + 8;
}

/** Einheiten: 3×3 Karten mit Mensch und Ork, Preis, Rolle, Stärken und Schwächen. */
function unitCards(a: Area, lead: string) {
  const fs = Math.max(12, a.fs - 3);
  const y0 = intro(a, lead, fs);
  const gap = 10;
  const cw = (a.inner - 2 * gap) / 3;
  const ch = (a.bottom - y0 - 2 * gap) / 3;
  const pic = Math.min(ch - 24, 80);
  ARCHETYPES.forEach((arch, i) => {
    const x = a.left + (i % 3) * (cw + gap);
    const y = y0 + Math.floor(i / 3) * (ch + gap);
    card(a, x, y, cw, ch);
    // Ork etwas zurückversetzt hinter dem Menschen
    const orc = a.add(
      a.scene.add
        .image(x + 10 + pic * 0.95, y + ch - 22, ensureUnitTexture(a.scene, 'orks', arch.unit))
        .setOrigin(0.5, 1)
        .setFlipX(true),
    );
    const hum = a.add(a.scene.add.image(x + 6 + pic / 2, y + ch - 8, ensureUnitTexture(a.scene, 'menschen', arch.unit)).setOrigin(0.5, 1));
    hum.setScale(Math.min(pic / hum.height, pic / hum.width));
    orc.setScale(hum.scale * 0.85);
    const tx = x + pic * 1.45 + 12;
    const tw = cw - (tx - x) - 8;
    const wrap = { wordWrap: { width: tw }, lineSpacing: -1 };
    const name = a.add(title(a.scene, tx, y + 6, archName(arch.id, 'menschen'), fs + 2, GOLD_TXT));
    const sub = a.add(
      text(a.scene, tx, 0, t('help.units.card', { orc: archName(arch.id, 'orks'), cost: loadoutCost(arch.unit) }), fs - 1, COLOR.dim),
    );
    const desc = a.add(text(a.scene, tx, 0, archDesc(arch.id), fs, COLOR.text, wrap));
    const vs = a.add(
      text(a.scene, tx, 0, t('help.units.vs', { strong: archStrong(arch.id), weak: archWeak(arch.id) }), fs - 1, '#b8c890', wrap),
    );
    // Untereinander setzen; reicht die Karte nicht (große Schrift), schrumpft der Text gemeinsam
    const place = (k: number) => {
      for (const o of [name, sub]) o.setScale(Math.min(k, tw / o.width));
      for (const o of [desc, vs]) o.setScale(k).setWordWrapWidth(tw / k);
      sub.setY(name.y + name.displayHeight - 2);
      desc.setY(sub.y + sub.displayHeight + 2);
      vs.setY(desc.y + desc.displayHeight + 2);
      return vs.y + vs.displayHeight <= y + ch - 4;
    };
    for (let k = 1; !place(k) && k > 0.5; k -= 0.04);
  });
}

/** Kleines Bild einer Geländeart. */
function terrainPic(a: Area, id: number, x: number, y: number, s: number) {
  const g = a.add(a.scene.add.graphics());
  const base: Record<number, number> = { 0: 0x5a5a34, 6: 0x5a5236, 1: 0x2e4a1e, 2: 0x2a4a44, 3: 0x7a6a3a, 4: 0x6a6660 };
  g.fillStyle(0x000000, 0.35).fillEllipse(x, y + s * 0.28, s * 1.1, s * 0.42);
  g.fillStyle(base[id] ?? 0x555555, 1).fillEllipse(x, y + s * 0.22, s, s * 0.38);
  if (id === 1) {
    ensureTrees(a.scene);
    const keys = treeKeys(3);
    [-0.22, 0.2, 0].forEach((dx, k) => {
      const tr = a.add(a.scene.add.image(x + dx * s, y + s * (0.26 + k * 0.04), keys[k % keys.length]).setOrigin(0.5, 0.95));
      tr.setScale((s * 0.7) / tr.height);
    });
  } else if (id === 2) {
    g.fillStyle(0x3a6a8a, 0.9).fillEllipse(x - s * 0.1, y + s * 0.22, s * 0.5, s * 0.18);
    g.lineStyle(2, 0x8a9a4a, 1);
    for (const dx of [-0.32, -0.26, 0.22, 0.28, 0.34]) g.lineBetween(x + dx * s, y + s * 0.22, x + dx * s + 2, y - s * 0.08);
  } else if (id === 3) {
    g.fillStyle(0x9a8a4a, 1).fillEllipse(x, y + s * 0.1, s * 0.8, s * 0.42);
    g.fillStyle(0xb0a060, 1).fillEllipse(x - s * 0.08, y + s * 0.02, s * 0.4, s * 0.2);
  } else if (id === 4) {
    g.fillStyle(0x8a8680, 1);
    g.fillRect(x - s * 0.3, y - s * 0.2, s * 0.1, s * 0.42);
    g.fillRect(x + s * 0.12, y - s * 0.08, s * 0.1, s * 0.3);
    g.fillRect(x - s * 0.12, y + s * 0.12, s * 0.22, s * 0.1);
    g.lineStyle(1, 0x2a2826, 1).strokeRect(x - s * 0.3, y - s * 0.2, s * 0.1, s * 0.42);
  } else if (id === T_FORD) {
    g.fillStyle(0x3a6a8a, 1).fillRect(x - s * 0.16, y + s * 0.045, s * 0.32, s * 0.35);
    g.fillStyle(0x9a948a, 1);
    for (const [dx, dy] of [
      [-0.1, 0.12],
      [0.07, 0.19],
      [-0.06, 0.26],
      [0.09, 0.33],
    ])
      g.fillEllipse(x + dx * s, y + dy * s, s * 0.13, s * 0.06);
  } else if (id === T_PLAIN) {
    g.lineStyle(2, 0x8a8a4a, 1);
    for (const dx of [-0.25, 0.05, 0.28]) g.lineBetween(x + dx * s, y + s * 0.24, x + dx * s + 2, y + s * 0.12);
  }
}

/** Überschrift mit Zeilen darunter; der Text schrumpft, bis er in die Höhe passt. */
function cardText(a: Area, x: number, y: number, w: number, h: number, head: string, headW: number, lines: string[], fs: number) {
  const top = a.add(title(a.scene, x, y, head, fs + 3, GOLD_TXT));
  top.setScale(Math.min(1, headW / top.width));
  const body = a.add(text(a.scene, x, 0, lines.join('\n'), fs, COLOR.text, { wordWrap: { width: w }, lineSpacing: 1 }));
  body.setY(top.y + top.displayHeight + 2);
  for (let k = 1; body.y + body.displayHeight > y + h && k > 0.5; k -= 0.04) body.setScale(k).setWordWrapWidth(w / k);
}

/** Geländearten mit Wirkung, wie sie die Hilfe zeigt; Ruinen und Grabhügel wirken gleich und stehen zusammen. */
const GROUND_CARDS: TerrainId[] = [T_FOREST, T_SWAMP, T_HILL, T_RUINS, T_FORD];
const groundCardName = (id: TerrainId) =>
  id === T_RUINS ? `${terrainName(id)}${t('ground.sep')}${terrainName(T_BARROW)}` : terrainName(id);

/** Kategorien: vier Karten mit Trupps und Geländewirkung, darunter die Steinschleuder als Sonderfall. */
function groupCards(a: Area, lead: string) {
  const fs = a.fs - 2;
  const y0 = intro(a, lead, a.fs - 1);
  const gap = 10;
  const cw = (a.inner - gap) / 2;
  const free = a.bottom - y0 - 2 * gap;
  const [h1, h2, h3] = [free * 0.42, free * 0.29, free * 0.29];
  const machine = ARCHETYPES.filter((arch) => arch.unit.base === 'geraet');
  const draw = (g: TroopGroup | 'steinschleuder', x: number, y: number, w: number, h: number) => {
    card(a, x, y, w, h);
    const single = g === 'steinschleuder';
    const members = single ? machine : ARCHETYPES.filter((arch) => !machine.includes(arch) && troopGroups(unitDef(arch.unit)).includes(g));
    const groups = single ? troopGroups(unitDef(machine[0].unit)) : [g];
    const effectOf = (id: TerrainId) =>
      groups
        .map((k) => groundEffectText(id, k))
        .filter(Boolean)
        .join(t('ground.sep'));
    const PIC = 42;
    members.forEach((arch, i) => {
      const im = a.add(
        a.scene.add
          .image(x + w - 10 - (members.length - i - 0.5) * PIC, y + 8 + PIC, ensureUnitTexture(a.scene, 'menschen', arch.unit))
          .setOrigin(0.5, 1),
      );
      im.setScale(Math.min(PIC / im.height, PIC / im.width));
    });
    const effects = GROUND_CARDS.filter(effectOf).map((id) => t('ground.line', { name: groundCardName(id), text: effectOf(id) }));
    // Die Steinschleuder nennt schon die Überschrift
    const names = !single ? [members.map((arch) => archName(arch.id, 'menschen')).join(t('ground.sep'))] : [];
    // Der breite, flache Streifen der Steinschleuder nennt alles in einem Absatz
    const list = single ? [effects.join(' · ')] : effects.map((e) => `• ${e}`);
    const lines = [t(`help.groups.desc.${g}`), ...names, ...list];
    cardText(
      a,
      x + 14,
      y + 8,
      w - 28 - (single ? PIC : 0),
      h - 14,
      single ? archName(machine[0].id, 'menschen') : groupName(g),
      w - 36 - members.length * PIC,
      lines,
      fs,
    );
  };
  const right = a.left + cw + gap;
  draw('infanterie', a.left, y0, cw, h1);
  draw('reiter', right, y0, cw, h1);
  draw('nahkampf', a.left, y0 + h1 + gap, cw, h2);
  draw('fernkampf', right, y0 + h1 + gap, cw, h2);
  draw('steinschleuder', a.left, y0 + h1 + h2 + 2 * gap, a.inner, h3);
}

/** Gelände: Karten mit Bild und Wirkung. */
function terrainCards(a: Area, lead: string) {
  const y0 = intro(a, lead, a.fs - 1);
  const gap = 12;
  const cw = (a.inner - 2 * gap) / 3;
  const ch = (a.bottom - y0 - gap) / 2;
  const pic = 72;
  ([T_PLAIN, ...GROUND_CARDS] as TerrainId[]).forEach((id, i) => {
    const x = a.left + (i % 3) * (cw + gap);
    const y = y0 + Math.floor(i / 3) * (ch + gap);
    card(a, x, y, cw, ch);
    terrainPic(a, id, x + 12 + pic / 2, y + ch / 2 - pic * 0.1, pic);
    const tx = x + pic + 26;
    const tw = cw - (tx - x) - 10;
    const lines = terrainLines(id).map((l) => (id === T_PLAIN ? l : `• ${l}`));
    cardText(a, tx, y + 12, tw, ch - 20, groundCardName(id), tw, lines, a.fs - 1);
  });
}

/** Befehle: Einleitung, dann je Bewegung eine Zeile mit Bildzeichen; dazu die Startzeit und der gezeichnete Weg. */
function orderRows(a: Area, lead: string) {
  // „Name: Erklärung“ → Name als Überschrift, Erklärung darunter
  const split = (s: string) => {
    const m = /^([^:：]{2,40})[:：]\s*(.*)$/s.exec(s);
    return m ? { head: m[1], body: m[2] } : { head: '', body: s };
  };
  const rows: { icon: (typeof MOVE_CHOICES)[number] | null; head: string; body: string }[] = [
    ...MOVE_CHOICES.map((m) => ({ icon: m, head: moveName(m), body: split(moveText(m)).body })),
    ...[startHelp(), pathText(), pathAttackText(), pathHoldText()].map((s) => ({ icon: null, ...split(s) })),
  ];
  const IC = 34;
  // Schrift so lange verkleinern, bis alles ins Fenster passt
  for (let fs = Math.max(12, a.fs - 1); ; fs--) {
    const made: Phaser.GameObjects.GameObject[] = [];
    const mk = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      made.push(o);
      return a.add(o);
    };
    let y = intro({ ...a, add: mk }, lead, fs);
    for (const r of rows) {
      const rx = a.left + IC + 14;
      const parts: Phaser.GameObjects.Text[] = [];
      if (r.head) parts.push(mk(title(a.scene, rx, y, r.head, fs + 1, GOLD_TXT)));
      const ty = parts.length ? parts[0].y + parts[0].height : y;
      parts.push(mk(text(a.scene, rx, ty, r.body, fs, COLOR.text, { wordWrap: { width: a.inner - IC - 14 }, lineSpacing: 1 })));
      const h = parts.reduce((sum, o) => sum + o.height, 0);
      if (r.icon) {
        const g = mk(a.scene.add.graphics());
        g.fillStyle(0x1a1412, 0.9).fillRoundedRect(a.left, y + 2, IC, IC, 7);
        g.lineStyle(1, 0x8a7246, 1).strokeRoundedRect(a.left, y + 2, IC, IC, 7);
        mk(moveIcon(a.scene, a.left + IC / 2, y + 2 + IC / 2, r.icon, 2));
      }
      y += (r.icon ? Math.max(h, IC + 4) : h) + (fs > 13 ? 8 : 4);
    }
    if (y <= a.bottom || fs <= 11) return;
    made.forEach((o) => o.destroy());
  }
}
const pageBody = (p: Page) => [...tList(`help.${p.id}.lines`), ...(p.extra?.() ?? [])].join('\n');

let openNow = false;
setHelpOpener((scene) => {
  if (!openNow) openHelp(scene);
});

/** Öffnet das Hilfefenster. */
export function openHelp(scene: Phaser.Scene, start = 0) {
  openNow = true;
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  // Seiteninhalt (`page`) liegt nicht in `objs` und muss mit weg
  let page: Phaser.GameObjects.GameObject[] = [];
  const close = () => [...objs, ...page].forEach((o) => o.destroy());
  const { cover, frame } = fullPanel(scene, D);
  add(cover);
  add(frame);
  // Gilt auch, wenn die Szene wechselt und das Fenster mit ihr verschwindet
  cover.once(Phaser.GameObjects.Events.DESTROY, () => (openNow = false));
  // Handy: größere Schrift und Reiter
  const M = MOBILE;
  const FS = M ? 22 : 19;
  const TW = Math.min(196, Math.floor((W - 48) / PAGES.length) - 6);
  add(title(scene, 24, 14, t('help.title'), M ? 30 : 28)).setDepth(D + 2);
  add(closeCorner(scene, D + 3, close));
  // Inhalt der aktuellen Seite; wird beim Reiterwechsel neu aufgebaut
  const padd = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    page.push(o);
    (o as unknown as { setDepth(d: number): void }).setDepth(D + 2);
    return o;
  };
  const top = 124;
  const bottom = H - 18;
  const left = 28;
  const inner = W - 56;
  const tabs = PAGES.map((pg, i) => {
    const b = button(scene, 24 + TW / 2 + i * (TW + 6), 90, TW, M ? 44 : 38, pageName(pg), () => show(i), {
      size: M ? 19 : 17,
    });
    add(b.container).setDepth(D + 3);
    return b;
  });
  const show = (i: number) => {
    tabs.forEach((b, k) => b.setActive(k === i));
    page.forEach((o) => o.destroy());
    page = [];
    const pg = PAGES[i];
    const area: Area = { scene, add: padd, left, top, inner, bottom, fs: FS };
    if (pg.kind === 'units') unitCards(area, tList(`help.${pg.id}.lines`)[0]);
    else if (pg.kind === 'groups') groupCards(area, tList(`help.${pg.id}.lines`)[0]);
    else if (pg.kind === 'terrain') terrainCards(area, tList(`help.${pg.id}.lines`)[0]);
    else if (pg.kind === 'orders') orderRows(area, tList(`help.${pg.id}.lines`)[0]);
    else columns(area, pageBody(pg).split('\n'));
  };
  show(start);
}
