// Kampagne: Weltkarte mit drei Regionen. Gemalte Landschaft, geschwungene Wege, gezeichnete Orte,
// Heerfigur, Nebel, Kapitelbeginn mit Kameraflug. Ort wählen, Rast, Schmiede, Aufgeben.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawCrown, drawFlag, squadMarks } from '../gfx/campaignMarks';
import { DEPTH_UI } from '../gfx/field';
import { helpButton } from '../gfx/help';
import { openSettings } from '../gfx/settings';
import { H, W } from '../gfx/iso';
import { drawRegionIcon, ensureNodeTextures, paintLand } from '../gfx/mapArt';
import { MOBILE } from '../gfx/mobile';
import { button, COLOR, fadeTo, icon, markObjects, panel, soundButton, text, title } from '../gfx/ui';
import { ensureUnitTexture } from '../gfx/unitArt';
import { hashInts } from '../core/rng';
import { archetypeOf } from '../core/archetypes';
import {
  BOSS_STAGE,
  campaignWave,
  canPromote,
  enemyGold,
  enterNode,
  isBattle,
  missingPermille,
  nodeAt,
  promote,
  rankOf,
  reachable,
  regionsOf,
  bankFame,
  heroBonuses,
  archetypeById,
  BOSS_RULES,
  BANNER_VALUE,
  chooseBanner,
  sellBanner,
  MAX_CARRIED,
  taskOf,
  type RegionDef,
} from '../core/campaign';
import { BANNERS, CONDITIONS } from '../content/effects';
import { CAMPAIGN_DISCOUNT_PCT, type RunState } from '../core/run';
import { t } from '../i18n';
import { registerFocus } from '../gfx/focus';
import { archName, bannerName, bannerText, bonusText, condName, condText, rankName, taskName, taskText } from '../gfx/names';
import {
  bossName,
  bossRuleText,
  formationName,
  formationText,
  nodeDesc,
  nodeName,
  regionLand,
  regionName,
  rivalLines,
  terrainName,
} from '../gfx/campaignText';
import { clearRun, getSettings, loadRun, saveRun, updateSettings } from '../platform/save';

/** Landschaftsstil: 0 Grenzmark (Wald), 1 Schwarzmoor (Sumpf), 2 Aschberge (Berge). */
const styleOf = (R: RegionDef) => (R.id === 'grenzmark' ? 0 : R.id === 'schwarzmoor' ? 1 : 2);
const STYLE_COLOR = [0x2c3a22, 0x1c2c2a, 0x3a2620];
const MAP_TOP = 64;
/** Flaggenfarbe des eigenen Helden. */
const HERO_FLAG = 0xc8a040;
const MAP_BOTTOM = 600;
const MX = 30;
const MW = W - 60;
const MH = MAP_BOTTOM - MAP_TOP;
const ROMAN = ['I', 'II', 'III'];
/** Heerfigur steht neben dem Ort, nicht darauf. */
const TOK = { x: -30, y: 18 };

type Pt = { x: number; y: number };
type Curve = (t: number) => Pt;
interface Link {
  pts: Pt[];
  walked: boolean;
  opt: boolean;
}

/** Erzähltext zum Kapitelbeginn. */
function story(run: RunState, r: number): string {
  const c = run.campaign!;
  const L = c.leader.name;
  const R = c.rival.name;
  return t(`map.story.${run.faction}.${r}`, { leader: L, rival: R });
}

/** Gestrichelte Linie entlang einer Punktfolge. */
function dashed(g: Phaser.GameObjects.Graphics, pts: Pt[], on: number, gap: number, phase: number) {
  const per = on + gap;
  let acc = ((phase % per) + per) % per;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1],
      b = pts[k];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    let s = 0;
    while (s < L - 0.01) {
      const inOn = acc < on;
      const step = Math.min(inOn ? on - acc : per - acc, L - s);
      if (inOn)
        g.lineBetween(
          a.x + ((b.x - a.x) * s) / L,
          a.y + ((b.y - a.y) * s) / L,
          a.x + ((b.x - a.x) * (s + step)) / L,
          a.y + ((b.y - a.y) * (s + step)) / L,
        );
      s += step;
      acc = (acc + step) % per;
    }
  }
}

export class MapScene extends Phaser.Scene {
  private run!: RunState;
  private view = 0;
  private mapObjs: Phaser.GameObjects.GameObject[] = [];
  private popObjs: Phaser.GameObjects.GameObject[] = [];
  private confirmQuit = false;
  private layer!: Phaser.GameObjects.Container;
  private ticks: ((time: number) => void)[] = [];
  private token: Phaser.GameObjects.Container | null = null;
  private busy = false;
  private popBlocking = false;
  private roads: Link[] = [];
  private roadG: Phaser.GameObjects.Graphics | null = null;
  private roadLimit = Infinity;
  private roadFog = false;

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
    this.confirmQuit = false;
    ensureNodeTextures(this);
    sfx.music('menu');
    this.events.once('shutdown', () => sfx.ambience(null));
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.rectangle(0, 0, W, H, 0x070505).setOrigin(0);
    this.layer = this.add.container(0, 0).setDepth(1);
    const mg = this.make.graphics({}, false);
    mg.fillStyle(0xffffff).fillRect(MX, MAP_TOP, MW, MH);
    this.layer.setMask(mg.createGeometryMask());
    this.buildBar();
    this.drawRegion();
    if (run.campaign.bannerChoice?.length) this.bannerChoice();
    else if (this.needsIntro()) this.intro();
  }

  update(time: number) {
    for (const f of this.ticks) f(time);
  }

  private get regions(): RegionDef[] {
    return regionsOf(this.run);
  }

  private pos(r: number, stage: number, i: number, n: number): Pt {
    const x = stage < 0 ? 96 : stage >= BOSS_STAGE ? 1160 : 230 + stage * 148;
    const mid = (MAP_TOP + 40 + MAP_BOTTOM) / 2;
    const gap = n >= 4 ? 112 : 128;
    const y = mid + (i - (n - 1) / 2) * gap;
    if (stage < 0 || stage >= BOSS_STAGE) return { x, y: mid };
    const h = hashInts(this.run.seed, r, stage * 16 + i, 0x9e3);
    return { x: x + (((h & 0xff) / 255) * 2 - 1) * 20, y: y + ((((h >>> 8) & 0xff) / 255) * 2 - 1) * 18 };
  }

  private curve(a: Pt, b: Pt, salt: number): Curve {
    const h = hashInts(this.run.seed, salt, 0xc0e);
    const off = (((h & 0xff) / 255) * 2 - 1) * 0.18;
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * off;
    const my = (a.y + b.y) / 2 + (b.x - a.x) * off;
    return (t) => {
      const u = 1 - t;
      return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
    };
  }

  private sample(cv: Curve, n = 26): Pt[] {
    const out: Pt[] = [];
    for (let k = 0; k <= n; k++) out.push(cv(k / n));
    return out;
  }

  private clearMap() {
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
  private m<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.mapObjs.push(o);
    return o;
  }

  /** Objekt auf der Karte (zoomt im Kameraflug mit). */
  private L<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.add(o);
    return o;
  }

  private drawRegion() {
    this.clearMap();
    const c = this.run.campaign!;
    const r = this.view;
    const reg = c.map[r];
    const RR = this.regions[r];
    const st = styleOf(RR);
    const fog = r > c.region;
    const cur = r === c.region;
    const visited = new Set(c.path.filter((p) => p[0] === r).map((p) => `${p[1]}:${p[2]}`));
    const here = cur ? (c.stage < 0 ? 'start' : `${c.stage}:${c.node}`) : '';
    const options = cur ? new Set(reachable(c).map(([s, i]) => `${s}:${i}`)) : new Set<string>();
    this.drawOverview();

    const start = this.pos(r, -1, 0, 1);
    const P = reg.map((nodes, s) => nodes.map((_, i) => this.pos(r, s, i, nodes.length)));
    this.roads = [];
    reg[0].forEach((_, i) => {
      const cv = this.curve(start, P[0][i], r * 10000 + 9000 + i);
      this.roads.push({ pts: this.sample(cv), walked: visited.has(`0:${i}`), opt: here === 'start' && options.has(`0:${i}`) });
    });
    reg.forEach((nodes, s) =>
      nodes.forEach((nd, i) => {
        const targets = s === STAGES_LAST ? [0] : nd.links;
        for (const j of targets) {
          const ns = s + 1;
          if (ns > BOSS_STAGE) continue;
          const cv = this.curve(P[s][i], P[ns][j], r * 10000 + s * 100 + i * 10 + j);
          this.roads.push({
            pts: this.sample(cv),
            walked: visited.has(`${s}:${i}`) && visited.has(`${ns}:${j}`),
            opt: here === `${s}:${i}` && options.has(`${ns}:${j}`),
          });
        }
      }),
    );

    // Landschaft (einmal gemalt, danach aus dem Speicher)
    const avoid: { x: number; y: number; r: number }[] = [
      { x: start.x - MX, y: start.y - MAP_TOP, r: 34 },
      { x: MW - 64, y: 78, r: 46 },
    ];
    P.forEach((row, s) => row.forEach((p) => avoid.push({ x: p.x - MX, y: p.y - MAP_TOP, r: s === BOSS_STAGE ? 76 : 42 })));
    for (const l of this.roads) for (let k = 0; k < l.pts.length; k += 2) avoid.push({ x: l.pts[k].x - MX, y: l.pts[k].y - MAP_TOP, r: 9 });
    const landKey = `mapland_${this.run.seed}_${this.run.faction}_${r}`;
    const land = paintLand(this, landKey, st, hashInts(this.run.seed, r, 0x1a4d), MW, MH, avoid);
    this.L(this.add.image(MX, MAP_TOP, landKey).setOrigin(0));

    // Wolkenschatten ziehen über das Land
    for (let k = 0; k < 4; k++) {
      const cl = this.L(
        this.add
          .image(0, 0, 'map_cloud')
          .setScale(2 + (k % 3) * 0.6)
          .setAlpha(0.55),
      );
      const speed = 0.006 + k * 0.002;
      const off = k * 420;
      const y = MAP_TOP + 60 + ((k * 151) % (MH - 80));
      this.ticks.push((t) => cl.setPosition(MX - 400 + ((t * speed + off) % (MW + 800)), y + Math.sin(t / 9000 + k) * 20));
    }
    // Moornebel
    if (st === 1) {
      land.mists.slice(0, 10).forEach((p, k) => {
        const f = this.L(
          this.add
            .image(MX + p.x, MAP_TOP + p.y, 'map_fog')
            .setScale(0.7)
            .setAlpha(0.3),
        );
        this.ticks.push((t) => f.setX(MX + p.x + Math.sin(t / 4000 + k) * 30).setAlpha(0.22 + 0.1 * Math.sin(t / 3000 + k * 2)));
      });
    }

    // Wege
    this.roadG = this.L(this.add.graphics());
    this.roadFog = fog;
    this.drawRoads();
    const og = this.L(this.add.graphics());
    const optLinks = this.roads.filter((l) => l.opt);
    if (optLinks.length) {
      this.ticks.push((t) => {
        og.clear();
        if (this.roadLimit < Infinity) return;
        og.lineStyle(3.5, 0xffe08a, 0.6 + 0.35 * Math.sin(t / 280));
        for (const l of optLinks) dashed(og, l.pts, 10, 8, -t / 45);
      });
    }

    // Aufbruch bzw. Eingang
    this.L(
      this.add
        .image(start.x, start.y + 22, 'mn_start')
        .setOrigin(0.5, 80 / 96)
        .setScale(0.75)
        .setAlpha(fog ? 0.5 : 1),
    );
    this.L(this.label(start.x, start.y + 26, t(r === 0 ? 'map.start' : 'map.entry'), COLOR.dim));

    // Orte
    const hover = this.L(this.label(0, 0, '', COLOR.gold)).setVisible(false);
    reg.forEach((nodes, s) =>
      nodes.forEach((nd, i) => {
        const p = P[s][i];
        const key = `${s}:${i}`;
        const isOpt = options.has(key);
        const was = visited.has(key);
        const boss = nd.t === 'boss';
        if (fog && !boss) {
          const g = this.L(this.add.graphics());
          g.fillStyle(0x000000, 0.45).fillEllipse(p.x, p.y + 14, 44, 16);
          this.L(text(this, p.x, p.y, '?', 24, '#8a7a60').setOrigin(0.5));
          return;
        }
        const sc = boss ? 0.95 : 0.8;
        if (isOpt) {
          const ring = this.L(this.add.ellipse(p.x, p.y + 22, boss ? 150 : 76, boss ? 36 : 24).setStrokeStyle(3, 0xffe08a, 0.9));
          this.tweens.add({ targets: ring, alpha: 0.3, scaleX: 1.12, scaleY: 1.12, duration: 800, yoyo: true, repeat: -1 });
        }
        const img = this.L(
          this.add
            .image(p.x, p.y + 22, boss ? `mn_boss${r}` : `mn_${nd.t}`)
            .setOrigin(0.5, boss ? 112 / 130 : 80 / 96)
            .setScale(sc),
        );
        if (was) img.setTint(0x8a8274).setAlpha(0.8);
        if (isOpt) this.tweens.add({ targets: img, y: img.y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        if (!was && !fog) this.nodeLife(nd.t, p, sc, st);
        if (boss) {
          const fg = this.L(this.add.graphics());
          const col = BANNERS[c.rival.banner].color;
          drawFlag(fg, p.x - 6, p.y - 62, col, 34, true);
          drawCrown(fg, p.x + 4, p.y - 104, 0xd0483a);
          this.L(this.label(p.x, p.y + 30, bossName(this.run.faction, r), '#e0a090'));
        }
        if (nd.cond && !was) {
          const bx = p.x + (boss ? 50 : 28),
            by = p.y + (boss ? 6 : 14);
          this.L(this.add.circle(bx, by, 11, 0x0c1418, 0.95).setStrokeStyle(1.5, 0x7ab0c8, 1));
          this.L(text(this, bx, by, CONDITIONS[nd.cond].icon, 13, '#a8d8f0').setOrigin(0.5));
        }
        const task = taskOf(nd);
        if (task && !was) {
          // Auftrag des Feindheers als Abzeichen links am Ort.
          const bx = p.x - 30,
            by = p.y + 14;
          this.L(this.add.circle(bx, by, 11, 0x1a0c0a, 0.95).setStrokeStyle(1.5, 0xc86a50, 1));
          this.L(text(this, bx, by, task.icon, 12, '#f0b0a0').setOrigin(0.5));
        }
        if (nd.str && isBattle(nd.t) && !was) {
          this.L(
            text(this, boss ? p.x : p.x - 16, p.y - (boss ? 108 : 24), '☠'.repeat(skulls(nd.str)), 13, '#e0503b', {
              stroke: '#000',
              strokeThickness: 3,
            }).setOrigin(boss ? 0.5 : 1, 1),
          );
        }
        const zone = this.L(
          this.add.zone(p.x, p.y - (boss ? 20 : 8), boss ? 130 : 74, boss ? 120 : 84).setInteractive({ useHandCursor: true }),
        );
        zone.on('pointerover', () => {
          if (this.busy) return;
          img.setScale(sc * 1.1);
          if (!boss)
            hover
              .setText(task && !was ? `${nodeName(nd.t)} · ${taskName(task.id)}` : nodeName(nd.t))
              .setPosition(p.x, p.y + 28)
              .setVisible(true);
        });
        zone.on('pointerout', () => {
          img.setScale(sc);
          hover.setVisible(false);
        });
        const pick = () => {
          if (this.busy) return;
          hover.setVisible(false);
          if (!this.popObjs.length || !this.popBlocking) this.showNode(s, i, isOpt);
        };
        zone.on('pointerup', pick);
        registerFocus(this, {
          view: zone,
          hit: zone,
          primary: isOpt,
          enabled: () => !this.busy,
          activate: pick,
          onFocus: (on) => zone.emit(on ? 'pointerover' : 'pointerout'),
        });
      }),
    );

    // Nebel des Unbekannten
    if (fog) {
      for (let k = 0; k < 22; k++) {
        const f = this.L(
          this.add
            .image(MX + (k % 6) * 230 + 40, MAP_TOP + Math.floor(k / 6) * 150 + 60, 'map_fog')
            .setScale(1.9)
            .setAlpha(0.75),
        );
        this.ticks.push((t) => f.setX(MX + (k % 6) * 230 + 40 + Math.sin(t / 5000 + k) * 40));
      }
    } else if (cur) {
      const reach = c.stage + 2;
      for (let s = Math.max(1, reach + 1); s <= BOSS_STAGE; s++) {
        const d = s - reach;
        const x = this.pos(r, s, 0, 1).x;
        for (let k = 0; k < 4; k++) {
          const f = this.L(
            this.add
              .image(x, MAP_TOP + 70 + k * 140, 'map_fog')
              .setScale(1.5)
              .setAlpha(Math.min(0.6, 0.18 + 0.1 * d)),
          );
          const base = f.alpha;
          this.ticks.push((t) =>
            f
              .setPosition(x + Math.sin(t / 4500 + s + k) * 26, MAP_TOP + 70 + k * 140 + Math.cos(t / 6000 + k) * 12)
              .setAlpha(base + 0.06 * Math.sin(t / 2500 + s * 3 + k)),
          );
        }
      }
    }

    // Krähen
    for (let k = 0; k < (st === 1 ? 3 : 4); k++) {
      const crow = this.L(this.add.image(0, 0, 'map_crow').setScale(1.1).setAlpha(0.9));
      const cx = MX + 160 + ((k * 337 + this.run.seed) % (MW - 320));
      const cy = MAP_TOP + 120 + ((k * 211) % (MH - 220));
      const rr = 40 + k * 14;
      const sp = (k % 2 ? 1 : -1) * (0.0006 + k * 0.0001);
      this.ticks.push((t) => {
        const a = t * sp + k * 2;
        crow.setPosition(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.5);
        crow.setScale(1.1, 0.5 + 0.6 * Math.abs(Math.sin(t / 110 + k)));
      });
    }

    // Heerfigur
    if (cur) {
      const at = c.stage < 0 ? start : P[c.stage][c.node];
      this.token = this.makeToken(at.x + TOK.x, at.y + TOK.y);
    }

    // Glut der Aschberge
    if (st === 2 && land.embers.length) {
      const pts = land.embers;
      let n = 0;
      this.L(
        this.add.particles(0, 0, 'ember', {
          emitZone: {
            type: 'random',
            source: {
              getRandomPoint: (pt: Phaser.Types.Math.Vector2Like) => {
                const e = pts[n++ % pts.length];
                pt.x = MX + e.x + (Math.random() - 0.5) * 20;
                pt.y = MAP_TOP + e.y;
                return pt;
              },
            },
          } as Phaser.Types.GameObjects.Particles.EmitZoneData,
          speedY: { min: -40, max: -15 },
          speedX: { min: -6, max: 6 },
          lifespan: 2600,
          alpha: { start: 1, end: 0 },
          scale: { start: 1.2, end: 0.4 },
          frequency: 140,
          blendMode: 'ADD',
        }),
      );
    }

    // Rahmen, Titel, Hinweis (außerhalb der Karte, zoomen nicht mit)
    const fr = this.m(this.add.graphics().setDepth(5));
    fr.lineStyle(6, 0x1a120a, 1).strokeRect(MX - 3, MAP_TOP - 3, MW + 6, MH + 6);
    fr.lineStyle(2, 0xc9a45c, 0.75).strokeRect(MX - 1, MAP_TOP - 1, MW + 2, MH + 2);
    fr.lineStyle(1, 0xc9a45c, 0.35).strokeRect(MX + 5, MAP_TOP + 5, MW - 10, MH - 10);
    for (const [x, y] of [
      [MX, MAP_TOP],
      [MX + MW, MAP_TOP],
      [MX, MAP_BOTTOM],
      [MX + MW, MAP_BOTTOM],
    ]) {
      fr.fillStyle(0x1a120a, 1).fillCircle(x, y, 9);
      fr.fillStyle(0xc9a45c, 1).fillPoints(
        [
          new Phaser.Math.Vector2(x, y - 7),
          new Phaser.Math.Vector2(x + 7, y),
          new Phaser.Math.Vector2(x, y + 7),
          new Phaser.Math.Vector2(x - 7, y),
        ],
        true,
      );
    }
    const info = t('map.regionInfo', {
      land: regionLand(this.run, r),
      terrain: [...new Set(RR.terrain)].map((id) => terrainName(id)).join(', '),
      weather: RR.conds.map((k) => condName(k)).join(', '),
    });
    const tt = this.m(title(this, MX + 34, MAP_TOP + 14, `${ROMAN[r]} · ${regionName(this.run, r)}`, 22, COLOR.gold).setDepth(7));
    const ti = this.m(text(this, MX + 36, MAP_TOP + 44, info, 13, '#b8a888').setDepth(7));
    const cw = Math.max(tt.width, ti.width) + 44;
    const cg = this.m(this.add.graphics().setDepth(6));
    const cy0 = MAP_TOP + 10,
      ch = 56;
    cg.fillStyle(0x000000, 0.4).fillRect(MX + 18, cy0 + 4, cw, ch);
    cg.fillStyle(0x1c140d, 0.92).fillPoints(
      [
        new Phaser.Math.Vector2(MX + 14, cy0),
        new Phaser.Math.Vector2(MX + 14 + cw, cy0),
        new Phaser.Math.Vector2(MX + 4 + cw, cy0 + ch / 2),
        new Phaser.Math.Vector2(MX + 14 + cw, cy0 + ch),
        new Phaser.Math.Vector2(MX + 14, cy0 + ch),
        new Phaser.Math.Vector2(MX + 24, cy0 + ch / 2),
      ],
      true,
    );
    cg.lineStyle(1.5, 0xc9a45c, 0.8).strokePoints(
      [
        new Phaser.Math.Vector2(MX + 14, cy0),
        new Phaser.Math.Vector2(MX + 14 + cw, cy0),
        new Phaser.Math.Vector2(MX + 4 + cw, cy0 + ch / 2),
        new Phaser.Math.Vector2(MX + 14 + cw, cy0 + ch),
        new Phaser.Math.Vector2(MX + 14, cy0 + ch),
        new Phaser.Math.Vector2(MX + 24, cy0 + ch / 2),
      ],
      true,
    );
    const msg = fog ? t('map.fogRegion') : cur && options.size ? t('map.chooseNext') : r < c.region ? t('map.passed') : '';
    if (msg) {
      const ht = this.m(
        text(this, W / 2, MAP_BOTTOM - 22, msg, 15, COLOR.text, { fontStyle: 'italic' })
          .setOrigin(0.5)
          .setDepth(7),
      );
      const hg = this.m(this.add.graphics().setDepth(6));
      hg.fillStyle(0x0c0806, 0.75).fillRoundedRect(W / 2 - ht.width / 2 - 18, MAP_BOTTOM - 36, ht.width + 36, 28, 14);
      hg.lineStyle(1, 0xc9a45c, 0.5).strokeRoundedRect(W / 2 - ht.width / 2 - 18, MAP_BOTTOM - 36, ht.width + 36, 28, 14);
    }
    sfx.ambience(st === 0 ? 'wind' : st === 1 ? 'moor' : 'ash');
  }

  /** Beschriftung mit dunklem Schatten, gut lesbar auf der Landschaft. */
  private label(x: number, y: number, s: string, color: string) {
    return text(this, x, y, s, 13, color, { align: 'center', wordWrap: { width: 150 }, stroke: '#0a0604', strokeThickness: 4 }).setOrigin(
      0.5,
      0,
    );
  }

  /** Wege zeichnen; im Kameraflug nur bis roadLimit (Wege rollen sich aus). */
  private drawRoads() {
    const g = this.roadG;
    if (!g) return;
    g.clear();
    const lim = this.roadLimit;
    const cut = (pts: Pt[]) => (lim === Infinity ? pts : pts.filter((p) => p.x <= lim));
    const fog = this.roadFog;
    for (const l of this.roads) {
      const pts = cut(l.pts);
      if (pts.length < 2) continue;
      g.lineStyle(7, 0x0e0904, fog ? 0.15 : 0.45).strokePoints(pts);
    }
    for (const l of this.roads) {
      const pts = cut(l.pts);
      if (pts.length < 2) continue;
      if (l.walked) {
        g.lineStyle(4.5, 0xa8281c, 0.95).strokePoints(pts);
        g.lineStyle(1.2, 0xe8805a, 0.6).strokePoints(pts);
      } else {
        g.lineStyle(2.5, 0xd8c090, fog ? 0.2 : 0.75);
        dashed(g, pts, 8, 7, 0);
      }
    }
  }

  /** Rauch, Feuer und Funken an den Orten. */
  private nodeLife(t: string, p: Pt, sc: number, st: number) {
    const gy = p.y + 22;
    if (t === 'dorf') {
      this.L(
        this.add.particles(p.x + 6.5 * sc, gy - 46 * sc, 'smoke', {
          speedY: { min: -16, max: -8 },
          speedX: { min: 2, max: 9 },
          scale: { start: 0.2, end: 0.7 },
          alpha: { start: 0.55, end: 0 },
          lifespan: 3200,
          frequency: 420,
        }),
      );
    } else if (t === 'lager' || t === 'schmiede') {
      const fx = t === 'lager' ? p.x : p.x + 18 * sc;
      const fy = t === 'lager' ? gy - 5 * sc : gy - 12 * sc;
      const glow = this.L(this.add.image(fx, fy, 'map_glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.9));
      this.ticks.push((time) => glow.setAlpha(0.55 + 0.3 * Math.sin(time / 90 + p.x) * Math.sin(time / 37 + p.y)));
      this.L(
        this.add.particles(fx, fy, t === 'lager' ? 'ember' : 'spark', {
          speedY: { min: -30, max: -10 },
          speedX: { min: -8, max: 8 },
          lifespan: t === 'lager' ? 1400 : 500,
          alpha: { start: 1, end: 0 },
          scale: t === 'lager' ? { start: 1, end: 0.3 } : { start: 0.35, end: 0 },
          frequency: t === 'lager' ? 260 : 900,
          quantity: t === 'lager' ? 1 : 4,
          blendMode: 'ADD',
        }),
      );
      if (t === 'lager') {
        this.L(
          this.add.particles(fx, fy - 6, 'smoke', {
            speedY: { min: -14, max: -8 },
            speedX: { min: 1, max: 6 },
            scale: { start: 0.15, end: 0.5 },
            alpha: { start: 0.4, end: 0 },
            lifespan: 2600,
            frequency: 600,
          }),
        );
      }
    } else if (t === 'boss' && st === 2) {
      const glow = this.L(
        this.add
          .image(p.x, gy - 30, 'map_glow')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(1.8)
          .setAlpha(0.25),
      );
      this.ticks.push((time) => glow.setAlpha(0.2 + 0.08 * Math.sin(time / 400)));
    }
  }

  /** Spielfigur des eigenen Heeres: Anführer mit Banner auf einem Sockel. */
  private makeToken(x: number, y: number) {
    const lead = this.run.squads.find((q) => q.leader) ?? this.run.squads[0];
    const box = this.L(this.add.container(x, y));
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.45).fillEllipse(3, 3, 40, 14);
    g.fillStyle(0x2a1a0e, 1).fillEllipse(0, 0, 36, 13);
    g.lineStyle(2, 0xe0c27a, 1).strokeEllipse(0, 0, 36, 13);
    drawFlag(g, 12, -4, HERO_FLAG, 40);
    box.add(g);
    if (lead) {
      const img = this.add.image(-2, 2, ensureUnitTexture(this, this.run.faction, lead.unit)).setOrigin(0.5, 1);
      img.setScale(Math.min(0.75, 46 / img.height, 40 / img.width));
      box.add(img);
      this.ticks.push((t) => img.setY(2 - Math.abs(Math.sin(t / 420)) * 2));
    }
    const cg = this.add.graphics();
    drawCrown(cg, -2, -52, 0xe0c27a);
    box.add(cg);
    return box;
  }

  /** Kleine Übersicht der drei Regionen oben mit der Reiseroute. */
  private drawOverview() {
    const c = this.run.campaign!;
    const g = this.m(this.add.graphics().setDepth(3));
    const xs = [0, 1, 2].map((k) => W / 2 + (k - 1) * 380 - 90);
    const lbls = this.regions.map((_R, k) =>
      this.m(
        title(
          this,
          xs[k] + 30,
          30,
          `${ROMAN[k]}. ${regionName(this.run, k)}`,
          15,
          k === this.view ? COLOR.gold : k > c.region ? '#6a6050' : '#a89878',
        )
          .setOrigin(0, 0.5)
          .setDepth(4),
      ),
    );
    for (let k = 0; k < 2; k++) {
      const x0 = xs[k] + 30 + lbls[k].width + 10,
        x1 = xs[k + 1] - 26;
      g.lineStyle(4, 0x0e0904, 1).lineBetween(x0, 30, x1, 30);
      g.lineStyle(2, k < c.region ? 0xa8281c : 0x8a7050, k < c.region ? 1 : 0.6);
      if (k < c.region) g.lineBetween(x0, 30, x1, 30);
      else
        dashed(
          g,
          [
            { x: x0, y: 30 },
            { x: x1, y: 30 },
          ],
          6,
          6,
          0,
        );
    }
    this.regions.forEach((R, k) => {
      const x = xs[k];
      const done = k < c.region,
        now = k === c.region,
        later = k > c.region;
      g.fillStyle(0x000000, 0.5).fillCircle(x + 2, 32, 21);
      g.fillStyle(STYLE_COLOR[styleOf(R)], 1).fillCircle(x, 30, 20);
      drawRegionIcon(g, x, 31, styleOf(R), later ? 0.4 : 1);
      if (later) g.fillStyle(0x9a9aa0, 0.35).fillCircle(x, 30, 20);
      g.lineStyle(now ? 3 : 2, now ? 0xffe08a : done ? 0xa8281c : 0x5a4630, 1).strokeCircle(x, 30, 20);
      if (done) {
        g.fillStyle(0xa8281c, 1).fillCircle(x + 15, 16, 7);
      }
      if (done)
        this.m(
          text(this, x + 15, 16, '✓', 11, '#fff')
            .setOrigin(0.5)
            .setDepth(4),
        );
      if (now) drawFlag(g, x + 12, 22, HERO_FLAG, 22);
      const lbl = lbls[k];
      if (k === this.view) g.lineStyle(2, 0xc9a45c, 0.9).lineBetween(x + 30, 44, x + 30 + lbl.width, 44);
      const z = this.m(
        this.add
          .zone(x + 100, 30, 250, 50)
          .setInteractive({ useHandCursor: true })
          .setDepth(4),
      );
      const pickRegion = () => {
        if (this.busy || this.view === k) return;
        this.view = k;
        this.closePop();
        sfx.play('click');
        this.drawRegion();
      };
      z.on('pointerup', pickRegion);
      registerFocus(this, { view: z, hit: z, enabled: () => !this.busy && this.view !== k, activate: pickRegion });
    });
  }

  // ---------- Kapitelbeginn ----------
  private needsIntro(): boolean {
    const c = this.run.campaign!;
    if (c.stage >= 0 || this.view !== c.region) return false;
    return getSettings().chapterSeen !== `${this.run.seed}:${c.region}`;
  }

  private intro() {
    const c = this.run.campaign!;
    const r = c.region;
    const RR = this.regions[r];
    updateSettings({ chapterSeen: `${this.run.seed}:${r}` });
    this.busy = true;
    this.roadLimit = this.pos(r, -1, 0, 1).x + 10;
    this.drawRoads();
    const D = DEPTH_UI + 30;
    const objs: Phaser.GameObjects.GameObject[] = [];
    const bg = this.add.rectangle(0, 0, W, H, 0x050303, 1).setOrigin(0).setDepth(D).setInteractive();
    objs.push(bg);
    const lines: Phaser.GameObjects.Text[] = [
      title(this, W / 2, 160, t('map.chapter', { n: ROMAN[r] }), 22, '#8a7050').setOrigin(0.5),
      title(this, W / 2, 222, regionName(this.run, r), 54, COLOR.gold).setOrigin(0.5),
      text(this, W / 2, 278, regionLand(this.run, r), 20, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5),
      text(this, W / 2, 330, story(this.run, r), 22, COLOR.text, { align: 'center', wordWrap: { width: 780 } }).setOrigin(0.5, 0),
      text(
        this,
        W / 2,
        452,
        t('map.areaWeather', { list: RR.conds.map((k) => `${CONDITIONS[k].icon} ${condName(k)}`).join('   ') }),
        17,
        '#a8d8f0',
      ).setOrigin(0.5),
      text(this, W / 2, 488, t('map.bossAwaits', { name: bossName(this.run.faction, r) }), 17, '#e0a090').setOrigin(0.5),
      text(this, W / 2, 590, t(MOBILE ? 'map.tapContinue' : 'map.clickContinue'), 14, COLOR.dim, {
        fontStyle: 'italic',
      }).setOrigin(0.5),
    ];
    const deco = this.add
      .graphics()
      .setDepth(D + 1)
      .setAlpha(0);
    deco
      .lineStyle(1.5, 0xc9a45c, 0.7)
      .lineBetween(W / 2 - 300, 258, W / 2 - 40, 258)
      .lineBetween(W / 2 + 40, 258, W / 2 + 300, 258);
    deco
      .fillStyle(0xc9a45c, 1)
      .fillPoints(
        [
          new Phaser.Math.Vector2(W / 2, 252),
          new Phaser.Math.Vector2(W / 2 + 7, 258),
          new Phaser.Math.Vector2(W / 2, 264),
          new Phaser.Math.Vector2(W / 2 - 7, 258),
        ],
        true,
      );
    objs.push(deco);
    lines.forEach((o, k) => {
      o.setDepth(D + 1).setAlpha(0);
      objs.push(o);
      this.tweens.add({ targets: o, alpha: 1, duration: 900, delay: 300 + k * 320 });
    });
    this.tweens.add({ targets: deco, alpha: 1, duration: 900, delay: 700 });
    sfx.play('horn');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      this.tweens.add({ targets: objs, alpha: 0, duration: 900, onComplete: () => objs.forEach((o) => o.destroy()) });
      this.flyover();
    };
    bg.on('pointerup', finish);
    registerFocus(this, { view: bg, hit: bg, close: true, enabled: () => !done, activate: finish });
    this.time.delayedCall(7500, finish);
  }

  /** Kameraflug vom Aufbruch zur Festung, die Wege rollen sich dabei aus; dann zurück zur ganzen Karte. */
  private flyover() {
    const r = this.run.campaign!.region;
    const a = this.pos(r, -1, 0, 1);
    const b = this.pos(r, BOSS_STAGE, 0, 1);
    const cx = W / 2,
      cy = (MAP_TOP + MAP_BOTTOM) / 2;
    const Z = 1.7;
    const set = (px: number, py: number, s: number) => this.layer.setScale(s).setPosition(cx - px * s, cy - py * s);
    set(a.x, a.y, Z);
    const f = { t: 0 };
    this.tweens.add({
      targets: f,
      t: 1,
      duration: 3400,
      ease: 'Sine.InOut',
      delay: 300,
      onUpdate: () => {
        const x = a.x + (b.x - a.x) * f.t;
        set(x, a.y + (b.y - a.y) * f.t, Z);
        this.roadLimit = x + 260;
        this.drawRoads();
      },
      onComplete: () => {
        this.roadLimit = Infinity;
        this.drawRoads();
        const z = { t: 0 };
        this.tweens.add({
          targets: z,
          t: 1,
          duration: 1300,
          ease: 'Sine.InOut',
          delay: 250,
          onUpdate: () => set(b.x + (cx - b.x) * z.t, b.y + (cy - b.y) * z.t, Z + (1 - Z) * z.t),
          onComplete: () => {
            set(cx, cy, 1);
            this.busy = false;
          },
        });
      },
    });
  }

  // ---------- Leiste unten: Gold, Ruhm, Heer, Knöpfe ----------
  private buildBar() {
    const run = this.run;
    const c = run.campaign!;
    const T = MAP_BOTTOM + 8;
    const bh = H - T - 6;
    this.barPanel(6, T, W - 12, bh);
    const M = MOBILE;
    icon(this, 'gold', 28, T + 19, M ? 22 : 19);
    title(this, 42, T + 8, t('map.gold', { n: run.gold }), M ? 20 : 17, '#e0c27a');
    icon(this, 'fame', 27, T + 43, 17);
    text(
      this,
      40,
      T + 34,
      t('map.status', { fame: c.fame, battles: c.battleNo, n: run.squads.length }) + (c.discount ? t('map.discount') : ''),
      14,
      COLOR.dim,
    );
    button(this, 122, T + 76, 216, M ? 30 : 26, t('map.heroRival'), () => this.heroInfo(), { size: M ? 15 : 13, font: 'body' });
    // Heer: Figuren mit Rang, Banner und Lebensbalken
    const x0 = 236;
    const n = run.squads.length;
    const step = Math.min(64, (W - x0 - 480) / Math.max(1, n));
    const bar = this.add.graphics().setDepth(DEPTH_UI + 2);
    run.squads.forEach((q, i) => {
      const x = x0 + i * step + 26;
      bar.fillStyle(0x000000, 0.4).fillEllipse(x, T + bh - 16, 40, 10);
      bar.lineStyle(1, q.leader ? 0xe0c27a : 0x5a4630, 0.9).strokeEllipse(x, T + bh - 16, 40, 10);
      const img = this.add
        .image(x, T + bh - 15, ensureUnitTexture(this, run.faction, q.unit))
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_UI + 3);
      img.setScale(Math.min(0.7, 60 / img.height, 52 / img.width));
      if (q.banner) drawFlag(bar, x + 14, T + bh - 22, BANNERS[q.banner].color, 30);
      const hp = Math.max(0, Math.min(1, (1000 - (q.hp ? missingPermille(q) : 0)) / 1000));
      bar.fillStyle(0x000000, 0.8).fillRect(x - 18, T + bh - 8, 36, 5);
      bar.fillStyle(hp > 0.6 ? 0x7fb04a : hp > 0.3 ? 0xd0a040 : 0xc0392b, 1).fillRect(x - 17, T + bh - 7, 34 * hp, 3);
      squadMarks(this, x, T + 12, { leader: q.leader, rank: rankOf(q) }).forEach((o) =>
        (o as Phaser.GameObjects.Graphics).setDepth(DEPTH_UI + 4),
      );
    });
    const owned = c.banners ?? [];
    const bb = button(
      this,
      W - 2 * (M ? 130 : 120) - (M ? 250 : 236),
      T + bh / 2,
      M ? 120 : 104,
      M ? 60 : 48,
      t('map.banners', { n: owned.length }),
      () => this.bannerList(),
      { size: M ? 17 : 15 },
    );
    bb.setEnabled(owned.length > 0);
    // Knöpfe
    const yc = T + bh / 2;
    const bw = M ? 130 : 120;
    const bhh = M ? 60 : 48;
    button(this, W - 2 * bw - 136, yc, M ? 42 : 34, M ? 42 : 34, '⚙', () => openSettings(this), {
      size: M ? 22 : 18,
      font: 'body',
    });
    soundButton(this, W - 2 * bw - 90, yc, M ? 42 : 34);
    helpButton(this, W - 2 * bw - 44, yc, M ? 42 : 34);
    button(this, W - 1.5 * bw - 20, yc, bw, bhh, t('map.mainMenu'), () => fadeTo(this, 'Menu'), { size: M ? 17 : 15 });
    const quit = button(
      this,
      W - 0.5 * bw - 14,
      yc,
      bw,
      bhh,
      t('map.giveUp'),
      () => {
        if (!this.confirmQuit) {
          this.confirmQuit = true;
          quit.setLabel(t('map.really'));
          return;
        }
        bankFame(this.run);
        clearRun();
        fadeTo(this, 'End', {
          wave: 0,
          faction: this.run.faction,
          campaign: { won: false, gaveUp: true, fame: c.fame, battles: c.battleNo, region: c.region },
        });
      },
      { size: M ? 17 : 15 },
    );
    void quit;
  }

  /** Eigener Held und was man über den Rivalen weiß. */
  private heroInfo() {
    const c = this.run.campaign!;
    const own = archetypeById(c.leader.arch);
    const foe = archetypeById(c.rival.arch);
    const lines: { t: string; size?: number; color?: string; title?: boolean }[] = [
      { t: c.leader.name, title: true },
      { t: t('map.heroLeads', { arch: own ? archName(own.id, this.run.faction) : t('map.aSquad') }), size: 15, color: COLOR.dim },
      ...heroBonuses(c.leader.bonuses).map((b) => ({ t: bonusText(b.id), size: 15, color: '#9fd27a' })),
      { t: t('map.rival', { name: c.rival.name }), title: true, color: '#e0a090' },
      { t: t('map.rivalLeads', { arch: foe ? archName(foe.id, this.run.enemyFaction) : t('map.aSquad') }), size: 15, color: COLOR.dim },
      ...rivalLines(c).map((line) => ({ t: line, size: 15, color: line.endsWith('?') ? COLOR.dim : '#e0a090' })),
      {
        t: t('map.rivalHint'),
        size: 13,
        color: COLOR.dim,
      },
    ];
    this.popup(lines, []);
  }

  // ---------- Ort anzeigen ----------
  private closePop() {
    this.popObjs.forEach((o) => o.destroy());
    this.popObjs = [];
    this.popBlocking = false;
  }

  private popup(
    lines: { t: string; size?: number; color?: string; title?: boolean }[],
    buttons: { label: string; primary?: boolean; on: () => void }[],
    blocking = false,
  ) {
    this.closePop();
    this.popBlocking = blocking;
    const fresh = markObjects(this);
    const PW = 520;
    const lh = lines.reduce((s, l) => s + (l.title ? 34 : (l.size ?? 16) + 10) * Math.max(1, Math.ceil(l.t.length / 60)), 0);
    const PH = 50 + lh + (buttons.length ? 64 : 10);
    const px = W / 2 - PW / 2;
    const py = Math.max(MAP_TOP + 60, (MAP_TOP + MAP_BOTTOM) / 2 - PH / 2);
    if (blocking)
      this.add
        .rectangle(0, 0, W, H, 0x000000, 0.5)
        .setOrigin(0)
        .setDepth(DEPTH_UI + 9)
        .setInteractive();
    this.scroll(px, py, PW, PH);
    let y = py + 30;
    for (const l of lines) {
      const o = l.title
        ? title(this, W / 2, y, l.t, 22, l.color ?? COLOR.gold)
        : text(this, W / 2, y, l.t, l.size ?? 16, l.color ?? COLOR.text, { align: 'center', wordWrap: { width: PW - 40 } });
      o.setOrigin(0.5, 0).setDepth(DEPTH_UI + 11);
      y += o.height + 8;
    }
    if (!blocking) button(this, px + PW - 24, py + 34, 26, 26, '×', () => this.closePop(), { size: 16 }).container.setDepth(DEPTH_UI + 12);
    const bw = buttons.length > 1 ? 220 : 260;
    buttons.forEach((b, k) => {
      const x = W / 2 + (k - (buttons.length - 1) / 2) * (bw + 16);
      button(this, x, py + PH - 46, bw, 44, b.label, b.on, { primary: b.primary, size: 17 }).container.setDepth(DEPTH_UI + 12);
    });
    this.popObjs = fresh();
  }

  private showNode(stage: number, node: number, open: boolean) {
    const c = this.run.campaign!;
    const r = this.view;
    if (r !== c.region) {
      const nd = c.map[r][stage][node];
      this.popup(
        [
          { t: nodeName(nd.t), title: true },
          {
            t: t(r > c.region ? 'map.nodeFog' : 'map.nodeVisited'),
            color: COLOR.dim,
          },
        ],
        [],
      );
      return;
    }
    const nd = nodeAt(c, stage, node);
    const lines: { t: string; size?: number; color?: string; title?: boolean }[] = [
      { t: nd.t === 'boss' ? bossName(this.run.faction, r) : nodeName(nd.t), title: true, color: isBattle(nd.t) ? '#e0a090' : COLOR.gold },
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
      const w = campaignWave(this.run);
      c.target = prev;
      lines.push({
        t: t('map.strength', { skulls: '☠'.repeat(skulls(nd.str ?? 100)), gold: enemyGold(c, nd), n: w.squads.length }),
        color: '#e0705f',
      });
      const task = taskOf(nd);
      if (task) lines.push({ t: `${task.icon} ${taskName(task.id)}: ${taskText(task.id)}`, color: '#f0b0a0', size: 15 });
      lines.push({ t: armyHint(w.squads.map((q) => q.unit)), color: COLOR.dim });
      if (w.formation)
        lines.push({
          t: t('map.formation', { name: formationName(w.formation), text: formationText(w.formation) }),
          color: COLOR.dim,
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
    const btns = open ? [{ label: t(isBattle(nd.t) ? 'map.march' : 'map.moveHere'), primary: true, on: () => this.go(stage, node) }] : [];
    if (!open) lines.push({ t: t('map.unreachable'), color: COLOR.dim, size: 14 });
    this.popup(lines, btns);
  }

  /** Das Heer marschiert den Weg entlang, dann geht es weiter (Schlacht, Dorf, Lager, Schmiede). */
  private go(stage: number, node: number) {
    if (this.busy) return;
    const c = this.run.campaign!;
    const r = c.region;
    const reg = c.map[r];
    this.busy = true;
    this.closePop();
    sfx.play('pick');
    const from = c.stage < 0 ? this.pos(r, -1, 0, 1) : this.pos(r, c.stage, c.node, reg[c.stage].length);
    const to = this.pos(r, stage, node, reg[stage].length);
    const salt = c.stage < 0 ? r * 10000 + 9000 + node : r * 10000 + c.stage * 100 + c.node * 10 + node;
    const cv = this.curve(from, to, salt);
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

  private arrive(stage: number, node: number) {
    const run = this.run;
    const c = run.campaign!;
    const nd = nodeAt(c, stage, node);
    const msg = enterNode(run, stage, node);
    saveRun(run);
    this.busy = false;
    if (isBattle(nd.t)) {
      sfx.play('horn');
      fadeTo(this, 'Deploy');
      return;
    }
    if (nd.t === 'schmiede') {
      this.forge();
      return;
    }
    this.popup(
      [{ t: nodeName(nd.t), title: true }, { t: msg ? t(`node.${msg}.enter`, { pct: CAMPAIGN_DISCOUNT_PCT }) : '' }],
      [{ label: t('map.next'), primary: true, on: () => this.scene.restart() }],
      true,
    );
  }

  /** Fenster als Schriftrolle: Pergament mit zwei Holzstäben und Siegel. */
  private scroll(x: number, y: number, w: number, h: number) {
    const g = this.add.graphics().setDepth(DEPTH_UI + 10);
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
  private barPanel(x: number, y: number, w: number, h: number) {
    return panel(this, x, y, w, h, 0.97);
  }

  /** Nach dem Boss: eines von zwei Bannern wählen. */
  private bannerChoice() {
    const run = this.run;
    const ch = run.campaign!.bannerChoice!;
    this.popup(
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
          this.scene.restart();
        },
      })),
      true,
    );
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
    const PH = 140 + owned.length * ROW;
    const px = W / 2 - PW / 2;
    const py = Math.max(8, H / 2 - PH / 2 - 40);
    this.add
      .rectangle(0, 0, W, H, 0x000000, 0.5)
      .setOrigin(0)
      .setDepth(DEPTH_UI + 9)
      .setInteractive();
    this.scroll(px, py, PW, PH);
    title(this, W / 2, py + 22, t('map.yourBanners'), 22, COLOR.gold)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 11);
    text(this, W / 2, py + 52, t('map.bannerRules', { max: MAX_CARRIED, gold: Math.floor(BANNER_VALUE / 2) }), 14, COLOR.dim)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 11);
    owned.forEach((id, i) => {
      const y = py + 82 + i * ROW;
      const b = BANNERS[id];
      const g = this.add.graphics().setDepth(DEPTH_UI + 11);
      drawFlag(g, px + 28, y + ROW - 12, b.color, 40);
      const holder = run.squads.find((q) => q.banner === id);
      title(this, px + 64, y + 4, bannerName(id), 17, COLOR.gold).setDepth(DEPTH_UI + 11);
      text(
        this,
        px + 64,
        y + 28,
        bannerText(id) +
          (holder ? t('map.carriedBy', { arch: archName(archetypeOf(holder.unit)?.id ?? '', run.faction) }) : t('map.notCarried')),
        14,
        COLOR.text,
        { wordWrap: { width: PW - 260 } },
      ).setDepth(DEPTH_UI + 11);
      button(
        this,
        px + PW - 90,
        y + ROW / 2,
        150,
        40,
        t('map.sell', { gold: Math.floor(BANNER_VALUE / 2) }),
        () => {
          sellBanner(run, id);
          saveRun(run);
          sfx.play('pick');
          this.scene.restart();
        },
        { size: 14 },
      ).container.setDepth(DEPTH_UI + 12);
    });
    button(this, W / 2, py + PH - 40, 200, 40, t('map.close'), () => this.closePop(), { size: 16 }).container.setDepth(DEPTH_UI + 12);
    this.popObjs = fresh();
  }

  /** Schmiede: einen Trupp wählen, der aufsteigt. */
  private forge() {
    const run = this.run;
    if (!canPromote(run)) {
      this.popup(
        [{ t: nodeName('schmiede'), title: true }, { t: t('map.forgeNone') }],
        [{ label: t('map.next'), primary: true, on: () => this.scene.restart() }],
        true,
      );
      return;
    }
    this.closePop();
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
    this.scroll(px, py, PW, PH);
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
          promote(q);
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

const STAGES_LAST = BOSS_STAGE - 1;

function skulls(str: number): number {
  return str >= 130 ? 3 : str > 100 ? 2 : 1;
}

/** Grober Hinweis auf das Gegnerheer. */
function armyHint(units: { base: string; ranged?: string }[]): string {
  let foot = 0,
    shoot = 0,
    ride = 0,
    mach = 0;
  for (const u of units) {
    if (u.base === 'reiter') ride++;
    else if (u.base === 'geraet') mach++;
    else if (u.ranged) shoot++;
    else foot++;
  }
  const n = Math.max(1, units.length);
  const parts: string[] = [];
  if (foot * 2 >= n) parts.push(t('map.scout.foot'));
  if (shoot * 3 >= n) parts.push(t('map.scout.shoot'));
  if (ride * 4 >= n) parts.push(t('map.scout.ride'));
  if (mach) parts.push(t('map.scout.mach'));
  return t('map.scout.report', { list: parts.length ? parts.join(', ') : t('map.scout.mixed') });
}
