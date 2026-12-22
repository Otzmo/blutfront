// Weltkarte: Leiste, Ortsfenster, Held und Rivale, Banner.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { drawFlag, squadMarks } from '../../gfx/campaignMarks';
import { DEPTH_UI } from '../../gfx/field';
import { menuButton } from '../../gfx/settings';
import { H, W } from '../../gfx/iso';
import { MOBILE } from '../../gfx/mobile';
import { askTwice, button, COLOR, fadeTo, fitBox, icon, markObjects, panel, text, title } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { archetypeOf } from '../../core/archetypes';
import {
  campaignWave,
  enemyGold,
  playerWorth,
  isBattle,
  missingPermille,
  nodeAt,
  rankOf,
  bankFame,
  heroBonuses,
  archetypeById,
  BANNER_VALUE,
  bannerPool,
  chooseBanner,
  sellBanner,
  MAX_CARRIED,
  taskOf,
  difficultyOf,
} from '../../core/campaign';
import { BANNERS, CONDITIONS, type BannerId } from '../../content/effects';
import { BAL } from '../../content/campaign';
import { ensureHallBanner } from '../../gfx/sceneArt';
import { t } from '../../i18n';
import { archName, bannerName, bannerText, bonusText, condName, condText, relicName, relicText, taskName, taskText } from '../../gfx/names';
import { relicDefs, relicPool } from '../../core/relics';
import { showRelicList } from '../../gfx/relicUi';
import { bossName, bossRuleText, formationName, formationText, nodeDesc, nodeName, rivalLines } from '../../gfx/campaignText';
import { clearRun, saveRun } from '../../platform/save';
import { maxSquads } from '../../core/run';
import type { MapScene } from '../MapScene';
import { MAP_BOTTOM, skulls, armyHint } from './shared';

/** Grauer Text in Fenstern auf der Karte: heller als COLOR.dim, damit er auf dem Braun lesbar bleibt. */
export const POP_DIM = '#bcae94';

/** Zeile eines Kartenfensters; `locked` zeigt ein verschlossenes Kästchen. */
export interface PopLine {
  t: string;
  size?: number;
  color?: string;
  title?: boolean;
  locked?: boolean;
}

// ---------- Leiste unten: Gold, Ruhm, Heer, Knöpfe ----------
export function buildBar(scene: MapScene) {
  const run = scene.run;
  const c = run.campaign!;
  const T = MAP_BOTTOM + 8;
  const bh = H - T - 6;
  barPanel(scene, 6, T, W - 12, bh);
  const M = MOBILE;
  icon(scene, 'gold', 28, T + 19, M ? 22 : 19);
  const gold = title(scene, 42, T + 8, t('map.gold', { n: run.gold }), M ? 20 : 17, '#e0c27a');
  // Die Zeilen links enden vor der ersten Figur (dem Helden)
  const x0 = 276;
  const fit = (o: Phaser.GameObjects.Text) => o.setScale(Math.min(1, (x0 - o.x) / o.width));
  fit(text(scene, 42 + gold.displayWidth + 10, T + 11, t(`difficulty.${difficultyOf(c).id}.name`), 14, COLOR.dim));
  icon(scene, 'fame', 27, T + 43, 17);
  const status = text(
    scene,
    40,
    T + 34,
    t('map.status', {
      fame: c.fame,
      battles: c.battleNo,
      n: run.squads.length,
      max: maxSquads(run),
    }) + (c.discount ? t('map.discount') : ''),
    14,
    COLOR.dim,
  );
  fit(status);
  button(scene, 122, T + 76, 216, M ? 30 : 26, t('map.heroRival'), () => heroInfo(scene), { size: M ? 15 : 13, font: 'body' });
  // Heer: Figuren mit Rang, Banner und Lebensbalken
  const n = run.squads.length;
  // Feste Plätze für das ganze Heer: freie Plätze als blasse Ringe, damit die Leiste nicht leer wirkt
  const slots = Math.max(n, maxSquads(run));
  const step = Math.min(64, (W - x0 - 480) / Math.max(1, slots));
  const bar = scene.add.graphics().setDepth(DEPTH_UI + 2);
  for (let i = n; i < slots; i++) {
    const x = x0 + i * step + 26;
    bar.fillStyle(0x000000, 0.25).fillEllipse(x, T + bh - 16, 36, 9);
    bar.lineStyle(1, 0x5a4630, 0.45).strokeEllipse(x, T + bh - 16, 36, 9);
  }
  run.squads.forEach((q, i) => {
    const x = x0 + i * step + 26;
    bar.fillStyle(0x000000, 0.4).fillEllipse(x, T + bh - 16, 40, 10);
    bar.lineStyle(1, q.leader ? 0xe0c27a : 0x5a4630, 0.9).strokeEllipse(x, T + bh - 16, 40, 10);
    const img = scene.add
      .image(x, T + bh - 15, ensureUnitTexture(scene, run.faction, q.unit))
      .setOrigin(0.5, 1)
      .setDepth(DEPTH_UI + 3);
    img.setScale(Math.min(66 / img.height, (step + 6) / img.width));
    if (q.banner) drawFlag(bar, x + 14, T + bh - 22, BANNERS[q.banner].color, 30);
    const hp = Math.max(0, Math.min(1, (1000 - (q.hp ? missingPermille(q) : 0)) / 1000));
    bar.fillStyle(0x000000, 0.8).fillRect(x - 18, T + bh - 8, 36, 5);
    bar.fillStyle(hp > 0.6 ? 0x7fb04a : hp > 0.3 ? 0xd0a040 : 0xc0392b, 1).fillRect(x - 17, T + bh - 7, 34 * hp, 3);
    squadMarks(scene, x, T + 12, { leader: q.leader, rank: rankOf(q), spec: !!q.spec }).forEach((o) =>
      (o as Phaser.GameObjects.Graphics).setDepth(DEPTH_UI + 4),
    );
  });
  const owned = c.banners ?? [];
  // Banner und Relikte: zwei halbe Knöpfe übereinander
  const hx = W - 2 * (M ? 130 : 120) - (M ? 250 : 236);
  const hh = M ? 28 : 22;
  const bb = button(scene, hx, T + bh / 2 - hh / 2 - 2, M ? 120 : 104, hh, t('map.banners', { n: owned.length }), () => bannerList(scene), {
    size: M ? 15 : 13,
  });
  bb.setEnabled(owned.length > 0);
  button(
    scene,
    hx,
    T + bh / 2 + hh / 2 + 2,
    M ? 120 : 104,
    hh,
    t('relic.menu', { n: run.relics?.length ?? 0 }),
    () => showRelicList(scene, run),
    {
      size: M ? 15 : 13,
    },
  );
  // Knöpfe
  const yc = T + bh / 2;
  const bw = M ? 130 : 120;
  const bhh = M ? 60 : 48;
  menuButton(scene, W - 2 * bw - 44, yc, M ? 42 : 34);
  button(scene, W - 1.5 * bw - 20, yc, bw, bhh, t('map.mainMenu'), () => fadeTo(scene, 'Menu'), { size: M ? 17 : 15 });
  const quit = button(
    scene,
    W - 0.5 * bw - 14,
    yc,
    bw,
    bhh,
    t('map.giveUp'),
    askTwice(
      scene,
      t('map.giveUp'),
      t('map.really'),
      (label) => quit.setLabel(label),
      () => {
        // Ein laufender Marsch endet hier, sonst speichert die Ankunft den beendeten Feldzug wieder
        scene.gaveUp = true;
        bankFame(scene.run);
        clearRun();
        fadeTo(scene, 'End', {
          wave: 0,
          faction: scene.run.faction,
          campaign: {
            won: false,
            gaveUp: true,
            fame: c.fame,
            battles: c.battleNo,
            region: c.region,
            regionId: scene.regions[c.region]?.id,
          },
        });
      },
    ),
    { size: M ? 17 : 15 },
  );
}

/** Eigener Held und was man über den Rivalen weiß. */
export function heroInfo(scene: MapScene) {
  const c = scene.run.campaign!;
  const own = archetypeById(c.leader.arch);
  const foe = archetypeById(c.rival.arch);
  const relics = relicDefs(scene.run.relics);
  const lines: PopLine[] = [
    { t: c.leader.name, title: true },
    { t: t('map.heroLeads', { arch: own ? archName(own.id, scene.run.faction) : t('map.aSquad') }), size: 15, color: POP_DIM },
    ...heroBonuses(c.leader.bonuses).map((b) => ({ t: bonusText(b.id), size: 15, color: '#9fd27a' })),
    // Viele Relikte: nur die Namen, sonst passt das Fenster nicht ins Bild (Wirkungen stehen unter „Relikte“)
    ...(relics.length > 3
      ? [{ t: relics.map((r) => `${r.glyph} ${relicName(r.id)}`).join('  '), size: 14, color: '#e0c27a' }]
      : relics.map((r) => ({ t: `${r.glyph} ${relicName(r.id)}: ${relicText(r.id)}`, size: 14, color: '#e0c27a' }))),
    { t: t('map.rival', { name: c.rival.name }), title: true, color: '#e0a090' },
    { t: t('map.rivalLeads', { arch: foe ? archName(foe.id, scene.run.enemyFaction) : t('map.aSquad') }), size: 15, color: POP_DIM },
    // Noch Unbekanntes als verschlossenes Kästchen statt „?“
    ...rivalLines(c).map((line) =>
      line.endsWith('?') ? { t: line.replace(/[:：]?\s*\?$/, ''), size: 14, locked: true } : { t: line, size: 15, color: '#e0a090' },
    ),
    {
      t: t('map.rivalHint'),
      size: 13,
      color: POP_DIM,
    },
  ];
  scene.popup(lines, []);
}

// ---------- Ort anzeigen ----------
export function closePop(scene: MapScene) {
  scene.popObjs.forEach((o) => o.destroy());
  scene.popObjs = [];
  scene.popBlocking = false;
}

export function showNode(scene: MapScene, stage: number, node: number, open: boolean) {
  const c = scene.run.campaign!;
  const r = scene.view;
  if (r !== c.region) {
    const nd = c.map[r][stage][node];
    scene.popup(
      [
        { t: nodeName(nd.t), title: true },
        {
          t: t(r > c.region ? 'map.nodeFog' : 'map.nodeVisited'),
          color: POP_DIM,
        },
      ],
      [],
    );
    return;
  }
  const nd = nodeAt(c, stage, node);
  const lines: { t: string; size?: number; color?: string; title?: boolean }[] = [
    { t: nd.t === 'boss' ? bossName(scene.run, r) : nodeName(nd.t), title: true, color: isBattle(nd.t) ? '#e0a090' : COLOR.gold },
  ];
  lines.push({ t: nodeDesc(nd.t) });
  if (nd.cond)
    lines.push({
      t: t('map.condBoth', { icon: CONDITIONS[nd.cond].icon, name: condName(nd.cond), text: condText(nd.cond) }),
      color: '#a8d8f0',
      size: 15,
    });
  if (nd.t === 'boss') lines.push({ t: bossRuleText(scene.regions[r].boss), color: '#e0c27a', size: 15 });
  if (isBattle(nd.t)) {
    const prev = c.target;
    const prevWorth = c.targetWorth;
    const worth = playerWorth(scene.run);
    c.target = [stage, node];
    c.targetWorth = worth;
    const w = campaignWave(scene.run);
    c.target = prev;
    c.targetWorth = prevWorth;
    lines.push({
      t: t('map.strength', {
        skulls: '☠'.repeat(skulls(nd.str ?? 100)),
        gold: enemyGold(c, nd, worth, scene.run.nextEnemyPct ?? 0),
        n: w.squads.length,
      }),
      color: '#e0705f',
    });
    const task = taskOf(nd);
    if (task) lines.push({ t: `${task.icon} ${taskName(task.id)}: ${taskText(task.id)}`, color: '#f0b0a0', size: 15 });
    lines.push({ t: armyHint(w.squads.map((q) => q.unit)), color: POP_DIM });
    if (w.formation)
      lines.push({
        t: t('map.formation', { name: formationName(w.formation), text: formationText(w.formation) }),
        color: POP_DIM,
        size: 14,
      });
    const eb = w.squads.find((q) => q.banner && q.id !== 999);
    if (eb?.banner)
      lines.push({ t: t('map.enemyBanner', { name: bannerName(eb.banner), text: bannerText(eb.banner) }), size: 14, color: '#e0a090' });
    if (nd.t === 'relikt' || (nd.t === 'boss' && r < 2 && relicPool(scene.run).length)) {
      const pool = relicPool(scene.run);
      lines.push({
        t: pool.length ? t('map.lootRelics', { list: pool.map(relicName).join(', ') }) : t('map.lootNoRelic', { gold: BAL.goldHard }),
        size: 14,
        color: '#e0c27a',
      });
    }
    if (nd.t === 'schwer' || (nd.t === 'boss' && r < 2)) {
      const pool = bannerPool(scene.run);
      // Ersatzgold gibt es nur in schweren Schlachten, nicht in Festungen
      const loot = pool.length
        ? t('map.lootBanners', { list: pool.map(bannerName).join(', ') })
        : nd.t === 'schwer'
          ? t('map.lootNoBanner')
          : '';
      if (loot) lines.push({ t: loot, size: 14, color: '#e0c27a' });
    }
    if (nd.t === 'boss')
      lines.push({
        t: t(r < 2 ? 'map.bossFlees' : 'map.bossToDeath', {
          name: c.rival.name,
          bonuses: heroBonuses(c.rival.bonuses)
            .map((b) => bonusText(b.id))
            .join(', '),
          banner: bannerName(c.rival.banner),
        }),
        size: 14,
      });
  }
  const btns = open ? [{ label: t(isBattle(nd.t) ? 'map.march' : 'map.moveHere'), primary: true, on: () => scene.go(stage, node) }] : [];
  if (!open) lines.push({ t: t('map.unreachable'), color: POP_DIM, size: 14 });
  scene.popup(lines, btns);
}

/** Fenster als Schriftrolle: Pergament mit zwei Holzstäben und Siegel. */
export function scroll(scene: MapScene, x: number, y: number, w: number, h: number) {
  const g = scene.add.graphics().setDepth(DEPTH_UI + 10);
  g.fillStyle(0x000000, 0.45).fillRect(x + 8, y + 12, w, h - 4);
  g.fillStyle(0x2e2419, 0.98).fillRect(x, y + 8, w, h - 16);
  g.fillStyle(0x3a2e20, 0.55).fillRect(x + 10, y + 18, w - 20, h - 36);
  g.lineStyle(1, 0x7a6040, 0.7).strokeRect(x + 7, y + 15, w - 14, h - 30);
  for (const ry of [y + 7, y + h - 7]) {
    g.fillStyle(0x3a2410, 1).fillRoundedRect(x - 16, ry - 9, w + 32, 18, 9);
    g.fillStyle(0x7a5232, 1).fillRoundedRect(x - 14, ry - 7, w + 28, 5, 2);
    for (const ex of [x - 20, x + w + 20]) {
      g.fillStyle(0x1a1008, 1).fillCircle(ex, ry, 10);
      g.fillStyle(0xc9a45c, 1).fillCircle(ex, ry, 8);
      g.fillStyle(0x7a5a22, 1).fillCircle(ex, ry, 3.5);
    }
  }
  g.fillStyle(0x5a0e0a, 1).fillCircle(x + 30, y + 34, 13);
  g.fillStyle(0x8a1a12, 1).fillCircle(x + 30, y + 34, 10);
  g.lineStyle(1.5, 0xc04a3a, 0.8).strokeCircle(x + 30, y + 34, 6);
  return g;
}

/** Leiste unten im Stil eines Kartentischs. */
export function barPanel(scene: MapScene, x: number, y: number, w: number, h: number) {
  return panel(scene, x, y, w, h, 0.97);
}

/** Karte eines Banners: Bannerbild, Name, Wirkung und eine Zeile darunter. */
function bannerCard(
  scene: MapScene,
  x: number,
  y: number,
  w: number,
  h: number,
  id: BannerId,
  note: string,
  dim: boolean,
  big = false,
  sell = false,
) {
  const D = DEPTH_UI + 11;
  const g = scene.add.graphics().setDepth(D);
  g.fillStyle(0x000000, dim ? 0.22 : 0.32).fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(1.5, BANNERS[id].color, dim ? 0.45 : 0.9).strokeRoundedRect(x, y, w, h, 6);
  const sc = big ? 1.2 : 0.78;
  scene.add
    .image(x + 12 + 30 * sc, y + h / 2, ensureHallBanner(scene, id, BANNERS[id].color, false))
    .setScale(sc)
    .setAlpha(dim ? 0.75 : 1)
    .setDepth(D);
  const tx = x + 24 + 60 * sc;
  const tw = w - (tx - x) - 10;
  const nm = title(scene, tx, y + 8, bannerName(id), big ? 20 : 16, dim ? '#c8b080' : COLOR.gold).setDepth(D);
  nm.setScale(Math.min(1, tw / nm.width));
  // Die Notiz sitzt am unteren Rand (mit `sell` links neben dem Knopf „Verkaufen“), der Text füllt den Platz dazwischen
  const nt = note
    ? text(scene, tx, y + h - 6, note, 13, POP_DIM)
        .setOrigin(0, 1)
        .setDepth(D)
    : null;
  nt?.setScale(Math.min(1, (sell ? tw - 130 : tw) / nt.width));
  const ty = y + 8 + nm.displayHeight - (big ? 0 : 3);
  const room = (nt ? nt.y - nt.displayHeight : y + h - 6) - ty;
  const body = text(scene, tx, ty, bannerText(id), big ? 15 : 13, COLOR.text, { wordWrap: { width: tw }, lineSpacing: -2 }).setDepth(D);
  fitBox(body, tw, room, 0.55);
  return { tx, tw };
}

/** Nach dem Boss: eines von zwei Bannern wählen. */
export function bannerChoice(scene: MapScene) {
  const run = scene.run;
  const ch = run.campaign!.bannerChoice!;
  closePop(scene);
  scene.popBlocking = true;
  const fresh = markObjects(scene);
  const PW = 960;
  const PH = 330;
  const px = W / 2 - PW / 2;
  const py = Math.max(8, H / 2 - PH / 2 - 40);
  scene.add
    .rectangle(0, 0, W, H, 0x000000, 0.55)
    .setOrigin(0)
    .setDepth(DEPTH_UI + 9)
    .setInteractive();
  scroll(scene, px, py, PW, PH);
  title(scene, W / 2, py + 22, t('map.fortressLoot'), 24, COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_UI + 11);
  text(scene, W / 2, py + 56, t('map.chooseBanner'), 14, POP_DIM, { wordWrap: { width: PW - 120 }, align: 'center' })
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_UI + 11);
  const cw = (PW - 100) / 2;
  ch.forEach((id, i) => {
    const x = px + 40 + i * (cw + 20);
    bannerCard(scene, x, py + 96, cw, 136, id, '', false, true);
    button(
      scene,
      x + cw / 2,
      py + 262,
      220,
      42,
      t('map.takeBanner', { name: bannerName(id) }),
      () => {
        chooseBanner(run, id);
        saveRun(run);
        sfx.play('pick');
        scene.scene.restart();
      },
      { size: 15, primary: true },
    ).container.setDepth(DEPTH_UI + 12);
  });
  scene.popObjs = fresh();
}

/** Banner im Besitz (wer trägt sie, verkaufen) und Banner, die man noch erbeuten kann; je Seite 10 Karten. */
export function bannerList(scene: MapScene, page = 0) {
  const run = scene.run;
  const owned = run.campaign!.banners ?? [];
  const loot = bannerPool(run);
  const items = [...owned.map((id) => ({ id, own: true })), ...loot.map((id) => ({ id, own: false }))];
  closePop(scene);
  scene.popBlocking = true;
  const fresh = markObjects(scene);
  const PW = 1100;
  const PH = 610;
  const px = W / 2 - PW / 2;
  const py = Math.max(8, H / 2 - PH / 2 - 30);
  const PER = 10;
  const pages = Math.max(1, Math.ceil(items.length / PER));
  page = Math.min(page, pages - 1);
  scene.add
    .rectangle(0, 0, W, H, 0x000000, 0.5)
    .setOrigin(0)
    .setDepth(DEPTH_UI + 9)
    .setInteractive();
  scroll(scene, px, py, PW, PH);
  title(scene, W / 2, py + 22, t('map.yourBanners'), 22, COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_UI + 11);
  text(scene, W / 2, py + 52, t('map.bannerRules', { max: MAX_CARRIED, gold: Math.floor(BANNER_VALUE / 2) }), 14, POP_DIM)
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_UI + 11);
  if (!items.length)
    text(scene, W / 2, py + 200, t('map.bannersNone'), 16, COLOR.text, { wordWrap: { width: PW - 200 }, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 11);
  const cw = (PW - 100) / 2;
  const ch = 86;
  items.slice(page * PER, (page + 1) * PER).forEach(({ id, own }, k) => {
    const x = px + 40 + (k % 2) * (cw + 20);
    const y = py + 84 + Math.floor(k / 2) * (ch + 8);
    const holder = own ? run.squads.find((q) => q.banner === id) : undefined;
    const note = own
      ? holder
        ? t('map.carriedBy', { arch: archName(archetypeOf(holder.unit)?.id ?? '', run.faction) })
        : t('map.notCarried')
      : t('map.bannerLoot');
    bannerCard(scene, x, y, cw, ch, id, note, !own, false, own);
    if (own)
      button(
        scene,
        x + cw - 70,
        y + ch - 20,
        124,
        28,
        t('map.sell', { gold: Math.floor(BANNER_VALUE / 2) }),
        () => {
          sellBanner(run, id);
          saveRun(run);
          sfx.play('pick');
          scene.scene.restart();
        },
        { size: 13 },
      ).container.setDepth(DEPTH_UI + 12);
  });
  if (pages > 1) {
    text(scene, W / 2 + 300, py + PH - 40, t('fame.page', { n: page + 1, m: pages }), 14, POP_DIM)
      .setOrigin(0.5)
      .setDepth(DEPTH_UI + 11);
    const pb = (dx: number, label: string, to: number) => {
      const b = button(scene, W / 2 + 300 + dx, py + PH - 40, 40, 34, label, () => bannerList(scene, to), { size: 16 });
      b.setEnabled(to >= 0 && to < pages);
      b.container.setDepth(DEPTH_UI + 12);
    };
    pb(-90, '◂', page - 1);
    pb(90, '▸', page + 1);
  }
  button(scene, W / 2, py + PH - 40, 200, 40, t('map.close'), () => closePop(scene), { size: 16 }).container.setDepth(DEPTH_UI + 12);
  scene.popObjs = fresh();
}
