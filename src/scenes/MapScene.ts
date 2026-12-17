// Kampagne: Weltkarte mit drei Regionen. Ort wählen, Rast, Schmiede, Aufgeben.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawFlag, squadMarks } from '../gfx/campaignMarks';
import { DEPTH_UI } from '../gfx/field';
import { helpButton } from '../gfx/help';
import { H, W } from '../gfx/iso';
import { MOBILE } from '../gfx/mobile';
import { button, COLOR, fadeTo, markObjects, panel, soundButton, text, title } from '../gfx/ui';
import { ensureUnitTexture } from '../gfx/unitArt';
import { hashInts, Rng } from '../sim/rng';
import { TERRAIN } from '../sim/terrain';
import { archetypeOf } from '../game/archetypes';
import {
  BOSS_STAGE, campaignWave, canPromote, enemyGold, enterNode, isBattle, missingPermille, NODE_INFO, nodeAt, promote,
  rankOf, RANK_NAMES, reachable, regionsOf, RIVALS, bankFame, LEADERS, BOSS_RULES, BOSS_RULE_TEXT, BANNER_VALUE,
  chooseBanner, sellBanner, MAX_CARRIED, type RegionDef,
} from '../game/campaign';
import { BANNERS, CONDITIONS } from '../sim/effects';
import { clearRun, loadRun, saveRun, type RunState } from '../game/run';

const REGION_TINT = [0x1d2416, 0x142220, 0x2a1a16];
/** Landschaftsstil: 0 Grenzmark (Wald), 1 Schwarzmoor (Sumpf), 2 Aschberge (Berge). */
const styleOf = (R: RegionDef) => (R.name === 'Die Grenzmark' ? 0 : R.name === 'Das Schwarzmoor' ? 1 : 2);
const MAP_TOP = 64;
const MAP_BOTTOM = 600;

export class MapScene extends Phaser.Scene {
  private run!: RunState;
  private view = 0;
  private mapObjs: Phaser.GameObjects.GameObject[] = [];
  private popObjs: Phaser.GameObjects.GameObject[] = [];
  private confirmQuit = false;

  constructor() { super('Map'); }

  create() {
    const run = loadRun();
    if (!run?.campaign) { this.scene.start('Menu'); return; }
    if (run.campaign.target) { this.scene.start('Deploy'); return; }
    this.run = run;
    this.view = run.campaign.region;
    this.mapObjs = [];
    this.popObjs = [];
    this.confirmQuit = false;
    sfx.music('menu');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.rectangle(0, 0, W, H, 0x070505).setOrigin(0);
    this.buildBar();
    this.drawRegion();
    if (run.campaign.bannerChoice?.length) this.bannerChoice();
  }

  private get regions(): RegionDef[] { return regionsOf(this.run); }

  private pos(stage: number, i: number, n: number): { x: number; y: number } {
    const x = stage < 0 ? 90 : stage >= BOSS_STAGE ? 1170 : 230 + stage * 148;
    const mid = (MAP_TOP + 52 + MAP_BOTTOM) / 2;
    const gap = n >= 4 ? 112 : 128;
    return { x, y: mid + (i - (n - 1) / 2) * gap };
  }

  private clearMap() {
    this.mapObjs.forEach((o) => o.destroy());
    this.mapObjs = [];
  }

  private m<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.mapObjs.push(o);
    return o;
  }

  private drawRegion() {
    this.clearMap();
    const c = this.run.campaign!;
    const r = this.view;
    const reg = c.map[r];
    // Reiter für die drei Regionen
    this.regions.forEach((R, k) => {
      const bw = 300;
      const x = W / 2 + (k - 1) * (bw + 12);
      const state = k < c.region ? ' ✓' : k > c.region ? ' (Nebel)' : '';
      const b = this.m(button(this, x, 30, bw, 40, `${k + 1}. ${R.name}${state}`, () => { this.view = k; this.closePop(); this.drawRegion(); }, { size: 15 }).container);
      void b;
    });
    // Land
    const g = this.m(this.add.graphics().setDepth(1));
    const RR = this.regions[r];
    g.fillStyle(REGION_TINT[styleOf(RR)], 1).fillRoundedRect(30, MAP_TOP, W - 60, MAP_BOTTOM - MAP_TOP, 10);
    g.lineStyle(2, COLOR.panelEdge, 1).strokeRoundedRect(30, MAP_TOP, W - 60, MAP_BOTTOM - MAP_TOP, 10);
    this.decorate(g, r, styleOf(RR));
    this.m(title(this, 50, MAP_TOP + 10, RR.name, 22, COLOR.gold).setDepth(3));
    this.m(text(this, 52, MAP_TOP + 40, `${RR.land} · Gelände: ${[...new Set(RR.terrain)].map((t) => TERRAIN[t].name).join(', ')} · Wetter: ${RR.conds.map((k) => CONDITIONS[k].name).join(', ')}`, 14, COLOR.dim).setDepth(3));

    const fog = r > c.region;
    const visited = new Set(c.path.filter((p) => p[0] === r).map((p) => `${p[1]}:${p[2]}`));
    const here = r === c.region ? `${c.stage}:${c.node}` : '';
    const options = r === c.region ? new Set(reachable(c).map(([s, i]) => `${s}:${i}`)) : new Set<string>();

    // Wege
    const lg = this.m(this.add.graphics().setDepth(2));
    const start = this.pos(-1, 0, 1);
    reg[0].forEach((_, i) => {
      const p = this.pos(0, i, reg[0].length);
      const on = r === c.region && c.stage < 0 || visited.has(`0:${i}`);
      lg.lineStyle(on ? 3 : 2, on ? COLOR.goldHex : 0x5a4630, fog ? 0.15 : on ? 0.9 : 0.6).lineBetween(start.x, start.y, p.x, p.y);
    });
    reg.forEach((nodes, s) => nodes.forEach((nd, i) => {
      const a = this.pos(s, i, nodes.length);
      const targets = s === STAGES_LAST ? [0] : nd.links;
      for (const j of targets) {
        const ns = s + 1;
        if (ns > BOSS_STAGE) continue;
        const b = this.pos(ns, j, reg[ns].length);
        const walked = visited.has(`${s}:${i}`) && (visited.has(`${ns}:${j}`) || (here === `${s}:${i}` && options.has(`${ns}:${j}`)));
        lg.lineStyle(walked ? 3 : 2, walked ? COLOR.goldHex : 0x5a4630, fog ? 0.15 : walked ? 0.9 : 0.6).lineBetween(a.x, a.y, b.x, b.y);
      }
    }));
    // Eingang
    const eg = this.m(this.add.graphics().setDepth(3));
    eg.fillStyle(0x2a2018, 1).fillCircle(start.x, start.y, 16).lineStyle(2, COLOR.goldHex, 0.8).strokeCircle(start.x, start.y, 16);
    this.m(text(this, start.x, start.y + 22, r === 0 ? 'Aufbruch' : 'Eingang', 13, COLOR.dim).setOrigin(0.5, 0).setDepth(3));

    // Orte
    reg.forEach((nodes, s) => nodes.forEach((nd, i) => {
      const p = this.pos(s, i, nodes.length);
      const key = `${s}:${i}`;
      const isHere = here === key;
      const isOpt = options.has(key);
      const was = visited.has(key);
      const boss = nd.t === 'boss';
      const rad = boss ? 34 : 25;
      const ng = this.m(this.add.graphics().setDepth(4));
      if (fog && !boss) {
        ng.fillStyle(0x000000, 0.5).fillCircle(p.x, p.y, rad);
        ng.lineStyle(1, 0x5a4630, 0.4).strokeCircle(p.x, p.y, rad);
        this.m(text(this, p.x, p.y, '?', 20, '#5a4630').setOrigin(0.5).setDepth(5));
        return;
      }
      const fill = was ? 0x3a2c1a : boss ? 0x3a1210 : isBattle(nd.t) ? 0x2a1614 : 0x16221a;
      ng.fillStyle(fill, 1).fillCircle(p.x, p.y, rad);
      ng.lineStyle(isOpt || isHere ? 3 : 2, isOpt ? 0xffe08a : isHere ? COLOR.goldHex : was ? 0x8a6a3a : boss ? 0xd0483a : 0x6a5640, 1).strokeCircle(p.x, p.y, rad);
      const info = NODE_INFO[nd.t];
      this.m(text(this, p.x, p.y + 1, info.icon, boss ? 30 : 22, was ? COLOR.dim : nd.t === 'schwer' || boss ? '#e0705f' : isBattle(nd.t) ? '#e0c27a' : '#9fd27a').setOrigin(0.5).setDepth(5));
      if (isOpt) {
        const glow = this.m(this.add.circle(p.x, p.y, rad + 6).setStrokeStyle(3, 0xffe08a, 0.8).setDepth(4));
        this.tweens.add({ targets: glow, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
      }
      if (isHere) this.m(squadMarks(this, p.x, p.y - rad - 10, { leader: true })[0]);
      if (nd.cond && !fog && !was) {
        this.m(this.add.circle(p.x + rad * 0.8, p.y + rad * 0.7, 11, 0x0c1418, 1).setStrokeStyle(1.5, 0x7ab0c8, 1).setDepth(5));
        this.m(text(this, p.x + rad * 0.8, p.y + rad * 0.7, CONDITIONS[nd.cond].icon, 13, '#a8d8f0').setOrigin(0.5).setDepth(5));
      }
      if (boss) this.m(text(this, p.x, p.y + rad + 4, fog ? 'Festung' : RR.boss, 13, '#e0a090', { align: 'center', wordWrap: { width: 140 } }).setOrigin(0.5, 0).setDepth(5));
      if (nd.str && isBattle(nd.t) && !fog && !was) this.m(text(this, p.x, p.y - rad - 2, '☠'.repeat(skulls(nd.str)), 12, '#c0392b').setOrigin(0.5, 1).setDepth(5));
      const zone = this.m(this.add.zone(p.x, p.y, rad * 2 + 10, rad * 2 + 10).setInteractive({ useHandCursor: true }).setDepth(6));
      zone.on('pointerup', () => { if (!this.popObjs.length || !this.popBlocking) this.showNode(s, i, isOpt); });
    }));
    if (fog) this.m(text(this, W / 2, (MAP_TOP + MAP_BOTTOM) / 2 + 160, 'Diese Region liegt noch im Nebel.', 20, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5).setDepth(5));
    else if (r === c.region && options.size) {
      this.m(text(this, W / 2, MAP_BOTTOM - 26, 'Wähle den nächsten Ort: leuchtend umrandet.', 15, COLOR.text, { fontStyle: 'italic' }).setOrigin(0.5).setDepth(5));
    }
  }

  private popBlocking = false;

  /** Hügel, Bäume oder Schilf als Hintergrund, je Region. */
  private decorate(g: Phaser.GameObjects.Graphics, r: number, st: number) {
    const rng = new Rng(hashInts(this.run.seed, r, 0xdec0));
    for (let k = 0; k < 90; k++) {
      const x = 50 + rng.int(W - 100);
      const y = MAP_TOP + 70 + rng.int(MAP_BOTTOM - MAP_TOP - 90);
      const s = 6 + rng.int(8);
      if (st === 0) { g.fillStyle(0x2c3a20, 0.8).fillTriangle(x, y - s * 1.6, x - s, y, x + s, y); }
      else if (st === 1) { g.lineStyle(1, 0x2f4a44, 0.8); g.lineBetween(x, y, x - 2, y - s); g.lineBetween(x + 3, y, x + 4, y - s * 0.8); g.fillStyle(0x0f1a18, 0.7).fillEllipse(x + 20, y + 4, s * 4, s); }
      else { g.fillStyle(0x3a2622, 0.85).fillTriangle(x, y - s * 2, x - s * 1.6, y, x + s * 1.6, y); g.fillStyle(0x6a5a52, 0.5).fillTriangle(x, y - s * 2, x - s * 0.4, y - s * 1.4, x + s * 0.4, y - s * 1.4); }
    }
  }

  // ---------- Leiste unten: Gold, Ruhm, Heer, Knöpfe ----------
  private buildBar() {
    const run = this.run;
    const c = run.campaign!;
    const T = MAP_BOTTOM + 8;
    const bh = H - T - 6;
    panel(this, 6, T, W - 12, bh);
    const M = MOBILE;
    title(this, 18, T + 8, `${run.gold} Gold`, M ? 20 : 17, '#e0c27a');
    text(this, 18, T + 34, `Ruhm ${c.fame} · Schlachten ${c.battleNo}${c.discount ? ' · Dorf-Rabatt' : ''}`, 14, COLOR.dim);
    text(this, 18, T + 54, `${LEADERS[c.leader].name.split(',')[0]} gegen ${RIVALS[c.rival].name.split(' ')[0]}`, 13, COLOR.dim);
    // Heer
    const x0 = 240;
    const n = run.squads.length;
    const step = Math.min(56, (W - x0 - 470) / Math.max(1, n));
    run.squads.forEach((q, i) => {
      const x = x0 + i * step + 22;
      const img = this.add.image(x, T + bh - 22, ensureUnitTexture(this, run.faction, q.unit)).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
      img.setScale(Math.min(0.55, 44 / img.height, 40 / img.width));
      squadMarks(this, x, T + 12, { leader: q.leader, rank: rankOf(q), strength: q.hp ? 1000 - missingPermille(q) : undefined }).forEach((o) => (o as Phaser.GameObjects.Graphics).setDepth(DEPTH_UI + 3));
    });
    run.squads.forEach((q, i) => {
      if (!q.banner) return;
      const fg = this.add.graphics().setDepth(DEPTH_UI + 4);
      drawFlag(fg, x0 + i * step + 34, T + bh - 30, BANNERS[q.banner].color, 22);
    });
    const owned = c.banners ?? [];
    const bb = button(this, W - 2 * (M ? 130 : 120) - 190, T + bh / 2, M ? 120 : 104, M ? 60 : 48, `Banner ${owned.length}`, () => this.bannerList(), { size: M ? 17 : 15 });
    bb.setEnabled(owned.length > 0);
    text(this, x0, T + bh - 14, `${n}/12 Trupps`, 12, COLOR.dim).setOrigin(0, 0).setDepth(DEPTH_UI + 3).setX(x0 + Math.max(0, n) * step + 30).setY(T + bh / 2 - 8);
    // Knöpfe
    const yc = T + bh / 2;
    const bw = M ? 130 : 120;
    const bhh = M ? 60 : 48;
    soundButton(this, W - 2 * bw - 90, yc, M ? 42 : 34);
    helpButton(this, W - 2 * bw - 44, yc, M ? 42 : 34);
    button(this, W - 1.5 * bw - 20, yc, bw, bhh, 'Hauptmenü', () => fadeTo(this, 'Menu'), { size: M ? 17 : 15 });
    const quit = button(this, W - 0.5 * bw - 14, yc, bw, bhh, 'Aufgeben', () => {
      if (!this.confirmQuit) { this.confirmQuit = true; quit.setLabel('Wirklich?'); return; }
      bankFame(this.run);
      clearRun();
      fadeTo(this, 'End', { wave: 0, faction: this.run.faction, campaign: { won: false, gaveUp: true, fame: c.fame, battles: c.battleNo, region: c.region } });
    }, { size: M ? 17 : 15 });
    void quit;
  }

  // ---------- Ort anzeigen ----------
  private closePop() {
    this.popObjs.forEach((o) => o.destroy());
    this.popObjs = [];
    this.popBlocking = false;
  }

  private popup(lines: { t: string; size?: number; color?: string; title?: boolean }[], buttons: { label: string; primary?: boolean; on: () => void }[], blocking = false) {
    this.closePop();
    this.popBlocking = blocking;
    const fresh = markObjects(this);
    const PW = 520;
    const lh = lines.reduce((s, l) => s + (l.title ? 34 : (l.size ?? 16) + 10) * Math.max(1, Math.ceil(l.t.length / 60)), 0);
    const PH = 30 + lh + (buttons.length ? 64 : 10);
    const px = W / 2 - PW / 2;
    const py = Math.max(MAP_TOP + 60, (MAP_TOP + MAP_BOTTOM) / 2 - PH / 2);
    if (blocking) this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setOrigin(0).setDepth(DEPTH_UI + 9).setInteractive();
    panel(this, px, py, PW, PH, 0.97).setDepth(DEPTH_UI + 10);
    let y = py + 18;
    for (const l of lines) {
      const o = l.title ? title(this, W / 2, y, l.t, 22, l.color ?? COLOR.gold) : text(this, W / 2, y, l.t, l.size ?? 16, l.color ?? COLOR.text, { align: 'center', wordWrap: { width: PW - 40 } });
      o.setOrigin(0.5, 0).setDepth(DEPTH_UI + 11);
      y += o.height + 8;
    }
    if (!blocking) button(this, px + PW - 22, py + 22, 26, 26, '×', () => this.closePop(), { size: 16 }).container.setDepth(DEPTH_UI + 12);
    const bw = buttons.length > 1 ? 220 : 260;
    buttons.forEach((b, k) => {
      const x = W / 2 + (k - (buttons.length - 1) / 2) * (bw + 16);
      button(this, x, py + PH - 36, bw, 44, b.label, b.on, { primary: b.primary, size: 17 }).container.setDepth(DEPTH_UI + 12);
    });
    this.popObjs = fresh();
  }

  private showNode(stage: number, node: number, open: boolean) {
    const c = this.run.campaign!;
    const r = this.view;
    if (r !== c.region) {
      const nd = c.map[r][stage][node];
      this.popup([{ t: NODE_INFO[nd.t].name, title: true }, { t: r > c.region ? 'Noch im Nebel: erst nach der Festung der aktuellen Region erreichbar.' : 'Hier bist du schon gewesen.', color: COLOR.dim }], []);
      return;
    }
    const nd = nodeAt(c, stage, node);
    const info = NODE_INFO[nd.t];
    const lines: { t: string; size?: number; color?: string; title?: boolean }[] = [{ t: nd.t === 'boss' ? this.regions[r].boss : info.name, title: true, color: isBattle(nd.t) ? '#e0a090' : COLOR.gold }];
    lines.push({ t: info.desc });
    if (nd.cond) lines.push({ t: `${CONDITIONS[nd.cond].icon} ${CONDITIONS[nd.cond].name}: ${CONDITIONS[nd.cond].text} (gilt für beide Seiten)`, color: '#a8d8f0', size: 15 });
    if (nd.t === 'boss') lines.push({ t: BOSS_RULE_TEXT[BOSS_RULES[r]], color: '#e0c27a', size: 15 });
    if (isBattle(nd.t)) {
      const prev = c.target;
      c.target = [stage, node];
      const w = campaignWave(this.run);
      c.target = prev;
      lines.push({ t: `Stärke ${'☠'.repeat(skulls(nd.str ?? 100))} · Gegnergold etwa ${enemyGold(c, nd)} · ${w.squads.length} Trupps`, color: '#e0705f' });
      lines.push({ t: armyHint(w.squads.map((q) => q.unit)), color: COLOR.dim });
      const eb = w.squads.find((q) => q.banner && q.id !== 999);
      if (eb?.banner) lines.push({ t: `Der Feind trägt das ${BANNERS[eb.banner].name}: ${BANNERS[eb.banner].text}`, size: 14, color: '#e0a090' });
      if (nd.t === 'boss') lines.push({ t: `${RIVALS[c.rival].name} führt selbst, mit Elite-Leibwache. ${r < 2 ? 'Bei halbem Leben flieht er – dann ist die Schlacht gewonnen.' : 'Er kämpft bis zum Tod.'} Seine Boni gelten hier: ${RIVALS[c.rival].bonuses.map((b) => b.text).join(', ')}. Er trägt das ${BANNERS[RIVALS[c.rival].banner].name}.`, size: 14 });
    }
    const btns = open ? [{ label: isBattle(nd.t) ? 'Aufbrechen ⚔' : 'Hierhin ziehen', primary: true, on: () => this.go(stage, node) }] : [];
    if (!open) lines.push({ t: 'Von hier aus nicht erreichbar.', color: COLOR.dim, size: 14 });
    this.popup(lines, btns);
  }

  private go(stage: number, node: number) {
    const run = this.run;
    const c = run.campaign!;
    const nd = nodeAt(c, stage, node);
    sfx.play('pick');
    const msg = enterNode(run, stage, node);
    saveRun(run);
    if (isBattle(nd.t)) { fadeTo(this, 'Deploy'); return; }
    if (nd.t === 'schmiede') { this.forge(); return; }
    this.popup([{ t: NODE_INFO[nd.t].name, title: true }, { t: msg }], [{ label: 'Weiter', primary: true, on: () => this.scene.restart() }], true);
  }

  /** Nach dem Boss: eines von zwei Bannern wählen. */
  private bannerChoice() {
    const run = this.run;
    const ch = run.campaign!.bannerChoice!;
    this.popup([
      { t: 'Beute der Festung', title: true },
      { t: 'Wähle ein Banner. Ein Trupp trägt es in der Schlacht (im Feldlager zuweisen); es wirkt im Umkreis von 2 Feldern.' },
      ...ch.map((id) => ({ t: `${BANNERS[id].name}: ${BANNERS[id].text}`, size: 15, color: COLOR.gold })),
    ], ch.map((id) => ({ label: BANNERS[id].name, primary: true, on: () => { chooseBanner(run, id); saveRun(run); sfx.play('pick'); this.scene.restart(); } })), true);
  }

  /** Banner im Besitz: wer trägt sie, verkaufen. */
  private bannerList() {
    const run = this.run;
    const owned = run.campaign!.banners ?? [];
    this.closePop();
    this.popBlocking = true;
    const fresh = markObjects(this);
    const PW = 760;
    const ROW = 58;
    const PH = 120 + owned.length * ROW;
    const px = W / 2 - PW / 2;
    const py = Math.max(8, H / 2 - PH / 2 - 40);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setOrigin(0).setDepth(DEPTH_UI + 9).setInteractive();
    panel(this, px, py, PW, PH, 0.97).setDepth(DEPTH_UI + 10);
    title(this, W / 2, py + 14, 'Deine Banner', 22, COLOR.gold).setOrigin(0.5, 0).setDepth(DEPTH_UI + 11);
    text(this, W / 2, py + 44, `Höchstens ${MAX_CARRIED} werden getragen (im Feldlager einem Trupp geben). Verkauf bringt die Hälfte: ${Math.floor(BANNER_VALUE / 2)} Gold.`, 14, COLOR.dim).setOrigin(0.5, 0).setDepth(DEPTH_UI + 11);
    owned.forEach((id, i) => {
      const y = py + 74 + i * ROW;
      const b = BANNERS[id];
      const g = this.add.graphics().setDepth(DEPTH_UI + 11);
      drawFlag(g, px + 28, y + ROW - 12, b.color, 40);
      const holder = run.squads.find((q) => q.banner === id);
      title(this, px + 64, y + 4, b.name, 17, COLOR.gold).setDepth(DEPTH_UI + 11);
      text(this, px + 64, y + 28, `${b.text}${holder ? ` · getragen von ${archetypeOf(holder.unit)?.name[run.faction] ?? 'Trupp'}` : ' · nicht getragen'}`, 14, COLOR.text, { wordWrap: { width: PW - 260 } }).setDepth(DEPTH_UI + 11);
      button(this, px + PW - 90, y + ROW / 2, 150, 40, `Verkaufen +${Math.floor(BANNER_VALUE / 2)}`, () => {
        sellBanner(run, id);
        saveRun(run);
        sfx.play('pick');
        this.scene.restart();
      }, { size: 14 }).container.setDepth(DEPTH_UI + 12);
    });
    button(this, W / 2, py + PH - 30, 200, 40, 'Schließen', () => this.closePop(), { size: 16 }).container.setDepth(DEPTH_UI + 12);
    this.popObjs = fresh();
  }

  /** Schmiede: einen Trupp wählen, der aufsteigt. */
  private forge() {
    const run = this.run;
    if (!canPromote(run)) {
      this.popup([{ t: 'Schmiede', title: true }, { t: 'Keiner deiner Trupps kann noch aufsteigen. Der Schmied schärft trotzdem eure Klingen.' }], [{ label: 'Weiter', primary: true, on: () => this.scene.restart() }], true);
      return;
    }
    this.closePop();
    this.popBlocking = true;
    const fresh = markObjects(this);
    const list = run.squads.filter((q) => !q.leader && rankOf(q) < 2);
    const PW = 560;
    const ROW = 46;
    const PH = 90 + list.length * ROW;
    const px = W / 2 - PW / 2;
    const py = Math.max(8, H / 2 - PH / 2 - 40);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setOrigin(0).setDepth(DEPTH_UI + 9).setInteractive();
    panel(this, px, py, PW, PH, 0.97).setDepth(DEPTH_UI + 10);
    title(this, W / 2, py + 14, 'Schmiede: wer steigt auf?', 22, COLOR.gold).setOrigin(0.5, 0).setDepth(DEPTH_UI + 11);
    list.forEach((q, i) => {
      const y = py + 62 + i * ROW;
      const a = archetypeOf(q.unit);
      const r = rankOf(q);
      const b = button(this, W / 2, y + ROW / 2 - 2, PW - 30, ROW - 6, `${a?.name[run.faction] ?? 'Trupp'} · ${RANK_NAMES[r]} → ${RANK_NAMES[r + 1]}`, () => {
        promote(q);
        saveRun(run);
        sfx.play('pick');
        this.scene.restart();
      }, { size: 15, font: 'body' });
      b.container.setDepth(DEPTH_UI + 12);
    });
    this.popObjs = fresh();
  }
}

const STAGES_LAST = BOSS_STAGE - 1;

function skulls(str: number): number {
  return str >= 130 ? 3 : str > 100 ? 2 : 1;
}

/** Grober Hinweis auf das Gegnerheer. */
function armyHint(units: { base: string; ranged?: string }[]): string {
  let foot = 0, shoot = 0, ride = 0, mach = 0;
  for (const u of units) {
    if (u.base === 'reiter') ride++;
    else if (u.base === 'geraet') mach++;
    else if (u.ranged) shoot++;
    else foot++;
  }
  const n = Math.max(1, units.length);
  const parts: string[] = [];
  if (foot * 2 >= n) parts.push('viele Fußtruppen');
  if (shoot * 3 >= n) parts.push('viele Schützen');
  if (ride * 4 >= n) parts.push('Reiter');
  if (mach) parts.push('Kriegsgerät');
  return `Kundschafter melden: ${parts.length ? parts.join(', ') : 'ein gemischter Haufen'}.`;
}
