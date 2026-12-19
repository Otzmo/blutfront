// Weltkarte: Leiste, Ortsfenster, Held und Rivale, Banner.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { drawFlag, squadMarks } from '../../gfx/campaignMarks';
import { DEPTH_UI } from '../../gfx/field';
import { helpButton } from '../../gfx/help';
import { openSettings } from '../../gfx/settings';
import { H, W } from '../../gfx/iso';
import { MOBILE } from '../../gfx/mobile';
import { button, COLOR, fadeTo, icon, markObjects, panel, soundButton, text, title } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { archetypeOf } from '../../core/archetypes';
import {
  campaignWave,
  enemyGold,
  isBattle,
  missingPermille,
  nodeAt,
  rankOf,
  bankFame,
  heroBonuses,
  archetypeById,
  BOSS_RULES,
  BANNER_VALUE,
  chooseBanner,
  sellBanner,
  MAX_CARRIED,
  taskOf,
} from '../../core/campaign';
import { BANNERS, CONDITIONS } from '../../content/effects';
import { t } from '../../i18n';
import { archName, bannerName, bannerText, bonusText, condName, condText, taskName, taskText } from '../../gfx/names';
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
  title(scene, 42, T + 8, t('map.gold', { n: run.gold }), M ? 20 : 17, '#e0c27a');
  icon(scene, 'fame', 27, T + 43, 17);
  text(
    scene,
    40,
    T + 34,
    t('map.status', { fame: c.fame, battles: c.battleNo, n: run.squads.length }) + (c.discount ? t('map.discount') : ''),
    14,
    COLOR.dim,
  );
  button(scene, 122, T + 76, 216, M ? 30 : 26, t('map.heroRival'), () => heroInfo(scene), { size: M ? 15 : 13, font: 'body' });
  // Heer: Figuren mit Rang, Banner und Lebensbalken
  const x0 = 236;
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
    squadMarks(scene, x, T + 12, { leader: q.leader, rank: rankOf(q) }).forEach((o) =>
      (o as Phaser.GameObjects.Graphics).setDepth(DEPTH_UI + 4),
    );
  });
  const owned = c.banners ?? [];
  const bb = button(
    scene,
    W - 2 * (M ? 130 : 120) - (M ? 250 : 236),
    T + bh / 2,
    M ? 120 : 104,
    M ? 60 : 48,
    t('map.banners', { n: owned.length }),
    () => bannerList(scene),
    { size: M ? 17 : 15 },
  );
  bb.setEnabled(owned.length > 0);
  // Knöpfe
  const yc = T + bh / 2;
  const bw = M ? 130 : 120;
  const bhh = M ? 60 : 48;
  button(
    scene,
    W - 2 * bw - 136,
    yc,
    M ? 42 : 34,
    M ? 42 : 34,
    '⚙',
    () => openSettings(scene, { onRebuild: () => scene.scene.restart() }),
    {
      size: M ? 22 : 18,
      font: 'body',
    },
  );
  soundButton(scene, W - 2 * bw - 90, yc, M ? 42 : 34);
  helpButton(scene, W - 2 * bw - 44, yc, M ? 42 : 34);
  button(scene, W - 1.5 * bw - 20, yc, bw, bhh, t('map.mainMenu'), () => fadeTo(scene, 'Menu'), { size: M ? 17 : 15 });
  const quit = button(
    scene,
    W - 0.5 * bw - 14,
    yc,
    bw,
    bhh,
    t('map.giveUp'),
    () => {
      if (!scene.confirmQuit) {
        scene.confirmQuit = true;
        quit.setLabel(t('map.really'));
        return;
      }
      bankFame(scene.run);
      clearRun();
      fadeTo(scene, 'End', {
        wave: 0,
        faction: scene.run.faction,
        campaign: { won: false, gaveUp: true, fame: c.fame, battles: c.battleNo, region: c.region },
      });
    },
    { size: M ? 17 : 15 },
  );
  void quit;
}

/** Eigener Held und was man über den Rivalen weiß. */
export function heroInfo(scene: MapScene) {
  const c = scene.run.campaign!;
  const own = archetypeById(c.leader.arch);
  const foe = archetypeById(c.rival.arch);
  const lines: PopLine[] = [
    { t: c.leader.name, title: true },
    { t: t('map.heroLeads', { arch: own ? archName(own.id, scene.run.faction) : t('map.aSquad') }), size: 15, color: POP_DIM },
    ...heroBonuses(c.leader.bonuses).map((b) => ({ t: bonusText(b.id), size: 15, color: '#9fd27a' })),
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
    { t: nd.t === 'boss' ? bossName(scene.run.faction, r) : nodeName(nd.t), title: true, color: isBattle(nd.t) ? '#e0a090' : COLOR.gold },
  ];
  lines.push({ t: nodeDesc(nd.t) });
  if (nd.cond)
    lines.push({
      t: t('map.condBoth', { icon: CONDITIONS[nd.cond].icon, name: condName(nd.cond), text: condText(nd.cond) }),
      color: '#a8d8f0',
      size: 15,
    });
  if (nd.t === 'boss') lines.push({ t: bossRuleText(BOSS_RULES[r]), color: '#e0c27a', size: 15 });
  if (isBattle(nd.t)) {
    const prev = c.target;
    c.target = [stage, node];
    const w = campaignWave(scene.run);
    c.target = prev;
    lines.push({
      t: t('map.strength', { skulls: '☠'.repeat(skulls(nd.str ?? 100)), gold: enemyGold(c, nd), n: w.squads.length }),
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

/** Nach dem Boss: eines von zwei Bannern wählen. */
export function bannerChoice(scene: MapScene) {
  const run = scene.run;
  const ch = run.campaign!.bannerChoice!;
  scene.popup(
    [
      { t: t('map.fortressLoot'), title: true },
      { t: t('map.chooseBanner') },
      ...ch.map((id) => ({ t: `${bannerName(id)}: ${bannerText(id)}`, size: 15, color: COLOR.gold })),
    ],
    ch.map((id) => ({
      label: bannerName(id),
      primary: true,
      on: () => {
        chooseBanner(run, id);
        saveRun(run);
        sfx.play('pick');
        scene.scene.restart();
      },
    })),
    true,
  );
}

/** Banner im Besitz: wer trägt sie, verkaufen. */
export function bannerList(scene: MapScene) {
  const run = scene.run;
  const owned = run.campaign!.banners ?? [];
  closePop(scene);
  scene.popBlocking = true;
  const fresh = markObjects(scene);
  const PW = 760;
  const ROW = 58;
  const PH = 140 + owned.length * ROW;
  const px = W / 2 - PW / 2;
  const py = Math.max(8, H / 2 - PH / 2 - 40);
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
  owned.forEach((id, i) => {
    const y = py + 82 + i * ROW;
    const b = BANNERS[id];
    const g = scene.add.graphics().setDepth(DEPTH_UI + 11);
    drawFlag(g, px + 28, y + ROW - 12, b.color, 40);
    const holder = run.squads.find((q) => q.banner === id);
    title(scene, px + 64, y + 4, bannerName(id), 17, COLOR.gold).setDepth(DEPTH_UI + 11);
    text(
      scene,
      px + 64,
      y + 28,
      bannerText(id) +
        (holder ? t('map.carriedBy', { arch: archName(archetypeOf(holder.unit)?.id ?? '', run.faction) }) : t('map.notCarried')),
      14,
      COLOR.text,
      { wordWrap: { width: PW - 260 } },
    ).setDepth(DEPTH_UI + 11);
    button(
      scene,
      px + PW - 90,
      y + ROW / 2,
      150,
      40,
      t('map.sell', { gold: Math.floor(BANNER_VALUE / 2) }),
      () => {
        sellBanner(run, id);
        saveRun(run);
        sfx.play('pick');
        scene.scene.restart();
      },
      { size: 14 },
    ).container.setDepth(DEPTH_UI + 12);
  });
  button(scene, W / 2, py + PH - 40, 200, 40, t('map.close'), () => closePop(scene), { size: 16 }).container.setDepth(DEPTH_UI + 12);
  scene.popObjs = fresh();
}
