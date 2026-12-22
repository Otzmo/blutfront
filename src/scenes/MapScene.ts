// Kampagne: Weltkarte mit drei Regionen. Gemalte Landschaft, geschwungene Wege, gezeichnete Orte,
// Heerfigur, Nebel, Kapitelbeginn mit Kameraflug. Ort wählen, Rast, Schmiede, Aufgeben.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { ensureNodeTextures } from '../gfx/mapArt';
import { button, COLOR, fadeTo, markObjects, text, title } from '../gfx/ui';
import { archetypeOf } from '../core/archetypes';
import { canPromote, enterNode, isBattle, nodeAt, rankOf, regionsOf, useForge, type RegionDef } from '../core/campaign';
import { CAMPAIGN_DISCOUNT_PCT, type RunState } from '../core/run';
import { t } from '../i18n';
import { archName, rankName } from '../gfx/names';
import { nodeName } from '../gfx/campaignText';
import { loadRun, saveRun } from '../platform/save';
import { MAP_TOP, MAP_BOTTOM, MX, MW, MH, TOK, Link } from './map/shared';
import { drawRegion, curve, pos } from './map/region';
import { showRelicChoice } from '../gfx/relicUi';
import { showEvent } from '../gfx/eventUi';
import { closePop, scroll, bannerChoice, buildBar, POP_DIM, type PopLine } from './map/panels';
import { intro, needsIntro } from './map/intro';

export class MapScene extends Phaser.Scene {
  run!: RunState;
  view = 0;
  mapObjs: Phaser.GameObjects.GameObject[] = [];
  popObjs: Phaser.GameObjects.GameObject[] = [];
  /** Feldzug aufgegeben: nichts mehr speichern. */
  gaveUp = false;
  layer!: Phaser.GameObjects.Container;
  ticks: ((time: number) => void)[] = [];
  token: Phaser.GameObjects.Container | null = null;
  busy = false;
  popBlocking = false;
  roads: Link[] = [];
  roadG: Phaser.GameObjects.Graphics | null = null;
  roadLimit = Infinity;
  roadFog = false;

  constructor() {
    super('Map');
  }

  create() {
    const run = loadRun();
    if (!run?.campaign) {
      this.scene.start('Menu');
      return;
    }
    if (run.campaign.target) {
      this.scene.start('Deploy');
      return;
    }
    this.run = run;
    this.view = run.campaign.region;
    this.mapObjs = [];
    this.popObjs = [];
    this.ticks = [];
    this.token = null;
    this.busy = false;
    this.roadLimit = Infinity;
    this.gaveUp = false;
    ensureNodeTextures(this);
    sfx.music('main');
    this.events.once('shutdown', () => sfx.ambience(null));
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.rectangle(0, 0, W, H, 0x070505).setOrigin(0);
    this.layer = this.add.container(0, 0).setDepth(1);
    const mg = this.make.graphics({}, false);
    mg.fillStyle(0xffffff).fillRect(MX, MAP_TOP, MW, MH);
    this.layer.setMask(mg.createGeometryMask());
    buildBar(this);
    drawRegion(this);
    if (run.relicChoice?.length) {
      this.popBlocking = true;
      showRelicChoice(this, run, saveRun, () => this.scene.restart());
    } else if (run.event) {
      this.popBlocking = true;
      showEvent(this, run, saveRun, () => this.scene.restart());
    } else if (run.campaign.forge) this.forge();
    else if (run.campaign.bannerChoice?.length) bannerChoice(this);
    else if (needsIntro(this)) intro(this);
  }

  update(time: number) {
    for (const f of this.ticks) f(time);
  }

  get regions(): RegionDef[] {
    return regionsOf(this.run);
  }

  clearMap() {
    this.tweens.killTweensOf(this.layer.list);
    this.layer.removeAll(true);
    this.layer.setScale(1).setPosition(0, 0);
    this.mapObjs.forEach((o) => {
      this.tweens.killTweensOf(o);
      o.destroy();
    });
    this.mapObjs = [];
    this.ticks = [];
    this.token = null;
    this.roadG = null;
  }

  /** Objekt außerhalb der Karte (Übersicht, Rahmen, Titel). */
  m<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.mapObjs.push(o);
    return o;
  }

  /** Objekt auf der Karte (zoomt im Kameraflug mit). */
  L<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.add(o);
    return o;
  }

  popup(lines: PopLine[], buttons: { label: string; primary?: boolean; on: () => void }[], blocking = false) {
    closePop(this);
    this.popBlocking = blocking;
    const fresh = markObjects(this);
    const PW = 520;
    // Erst die Texte (ihre Höhe hängt von Umbruch, Sprache und Schriftgröße ab), dann das passende Fenster darum
    const texts = lines.map((l) =>
      l.locked
        ? null
        : (l.title
            ? title(this, W / 2, 0, l.t, 22, l.color ?? COLOR.gold)
            : text(this, W / 2, 0, l.t, l.size ?? 16, l.color ?? COLOR.text, { align: 'center', wordWrap: { width: PW - 40 } })
          )
            .setOrigin(0.5, 0)
            .setDepth(DEPTH_UI + 11),
    );
    // Titel (lange Namen, große Schrift) enden vor dem Schließen-Knopf
    for (const o of texts) if (o && o.width > PW - 100 && !o.style.wordWrapWidth) o.setScale((PW - 100) / o.width);
    const lh = texts.reduce((s, o) => s + (o ? o.height + 8 : 32), 0);
    const PH = 46 + lh + (buttons.length ? 64 : 10);
    const px = W / 2 - PW / 2;
    const py = Math.max(12, Math.min(H - 12 - PH, Math.max(MAP_TOP + 60, (MAP_TOP + MAP_BOTTOM) / 2 - PH / 2)));
    if (blocking)
      this.add
        .rectangle(0, 0, W, H, 0x000000, 0.5)
        .setOrigin(0)
        .setDepth(DEPTH_UI + 9)
        .setInteractive();
    scroll(this, px, py, PW, PH);
    let y = py + 30;
    for (const [k, l] of lines.entries()) {
      const o = texts[k];
      if (!o) {
        // verschlossenes Kästchen: Angabe noch unbekannt
        const bw = 300;
        const g = this.add.graphics().setDepth(DEPTH_UI + 11);
        g.fillStyle(0x000000, 0.3).fillRoundedRect(W / 2 - bw / 2, y - 2, bw, 26, 6);
        g.lineStyle(1, 0x8a7246, 0.6).strokeRoundedRect(W / 2 - bw / 2, y - 2, bw, 26, 6);
        text(this, W / 2, y + 11, `🔒  ${l.t}`, l.size ?? 14, POP_DIM)
          .setOrigin(0.5)
          .setDepth(DEPTH_UI + 12);
        y += 32;
        continue;
      }
      o.setY(y);
      y += o.height + 8;
    }
    if (!blocking) button(this, px + PW - 24, py + 34, 26, 26, '×', () => closePop(this), { size: 16 }).container.setDepth(DEPTH_UI + 12);
    const bw = buttons.length > 1 ? 220 : 260;
    buttons.forEach((b, k) => {
      const x = W / 2 + (k - (buttons.length - 1) / 2) * (bw + 16);
      button(this, x, py + PH - 46, bw, 44, b.label, b.on, { primary: b.primary, size: 17 }).container.setDepth(DEPTH_UI + 12);
    });
    this.popObjs = fresh();
  }

  /** Das Heer marschiert den Weg entlang, dann geht es weiter (Schlacht, Dorf, Lager, Schmiede). */
  go(stage: number, node: number) {
    if (this.busy) return;
    const c = this.run.campaign!;
    const r = c.region;
    const reg = c.map[r];
    this.busy = true;
    closePop(this);
    sfx.play('pick');
    const from = c.stage < 0 ? pos(this, r, -1, 0, 1) : pos(this, r, c.stage, c.node, reg[c.stage].length);
    const to = pos(this, r, stage, node, reg[stage].length);
    const salt = c.stage < 0 ? r * 10000 + 9000 + node : r * 10000 + c.stage * 100 + c.node * 10 + node;
    const cv = curve(this, from, to, salt);
    const f = { t: 0 };
    let last = -1;
    this.tweens.add({
      targets: f,
      t: 1,
      duration: 1600,
      ease: 'Sine.InOut',
      onUpdate: () => {
        const p = cv(f.t);
        this.token?.setPosition(p.x + TOK.x, p.y + TOK.y);
        const k = Math.floor(f.t * 7);
        if (k !== last) {
          last = k;
          sfx.play('step', (p.x / W) * 2 - 1, 0.8);
        }
      },
      onComplete: () => this.arrive(stage, node),
    });
  }

  arrive(stage: number, node: number) {
    if (this.gaveUp) return;
    const run = this.run;
    const c = run.campaign!;
    const nd = nodeAt(c, stage, node);
    const msg = enterNode(run, stage, node);
    saveRun(run);
    this.busy = false;
    if (isBattle(nd.t)) {
      fadeTo(this, 'Deploy');
      return;
    }
    if (nd.t === 'schmiede') {
      this.forge();
      return;
    }
    if (msg === 'ereignis') {
      closePop(this);
      this.popBlocking = true;
      showEvent(this, run, saveRun, () => this.scene.restart());
      return;
    }
    this.popup(
      [{ t: nodeName(nd.t), title: true }, { t: msg ? t(`node.${msg}.enter`, { pct: CAMPAIGN_DISCOUNT_PCT }) : '' }],
      [{ label: t('map.next'), primary: true, on: () => this.scene.restart() }],
      true,
    );
  }

  /** Schmiede: einen Trupp wählen, der aufsteigt. */
  forge() {
    const run = this.run;
    if (!canPromote(run)) {
      this.popup(
        [{ t: nodeName('schmiede'), title: true }, { t: t('map.forgeNone') }],
        [{ label: t('map.next'), primary: true, on: () => this.scene.restart() }],
        true,
      );
      return;
    }
    closePop(this);
    this.popBlocking = true;
    const fresh = markObjects(this);
    const list = run.squads.filter((q) => !q.leader && rankOf(q) < 2);
    const PW = 560;
    const ROW = 46;
    const PH = 110 + list.length * ROW;
    const px = W / 2 - PW / 2;
    const py = Math.max(8, H / 2 - PH / 2 - 40);
    this.add
      .rectangle(0, 0, W, H, 0x000000, 0.5)
      .setOrigin(0)
      .setDepth(DEPTH_UI + 9)
      .setInteractive();
    scroll(this, px, py, PW, PH);
    title(this, W / 2, py + 22, t('map.forgeTitle'), 22, COLOR.gold)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 11);
    list.forEach((q, i) => {
      const y = py + 70 + i * ROW;
      const a = archetypeOf(q.unit);
      const r = rankOf(q);
      const b = button(
        this,
        W / 2,
        y + ROW / 2 - 2,
        PW - 30,
        ROW - 6,
        `${a ? archName(a.id, run.faction) : t('map.aSquad')} · ${rankName(r)} → ${rankName(r + 1)}`,
        () => {
          useForge(run, q);
          saveRun(run);
          sfx.play('pick');
          this.scene.restart();
        },
        { size: 15, font: 'body' },
      );
      b.container.setDepth(DEPTH_UI + 12);
    });
    this.popObjs = fresh();
  }
}
