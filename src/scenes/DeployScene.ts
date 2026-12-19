// Feldlager: Trupps anwerben, ausrüsten, aufstellen. Danach in die Schlacht.
import Phaser from 'phaser';
import { addWeather } from '../gfx/atmosphere';
import { openSettings } from '../gfx/settings';
import { openHelp } from '../gfx/help';
import { sfx } from '../audio/sfx';
import { groundStyleFor } from '../gfx/groundArt';
import { drawField, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { cellCenter, cellCorners, FIELD_BOTTOM, H, PANEL_TOP, RX, RY, screenToCell, toScreen, toWorld, W } from '../gfx/iso';
import { icon as uiIcon, button, COLOR, fadeTo, panel, text, title, wrapAdd, wrapScaled, type Button, type Wrap } from '../gfx/ui';
import { MOBILE, MOBILE_PANEL_SCALE } from '../gfx/mobile';
import { setupZoom, type ZoomCam } from '../gfx/zoomCam';
import { squadImages } from '../gfx/units';
import { drawFlag, squadMarks } from '../gfx/campaignMarks';
import {
  battleWave,
  healAll,
  healCost,
  heal,
  missingPermille,
  rankOf,
  RIVAL_ID,
  carryBanner,
  MAX_CARRIED,
  BOSS_RULES,
  nodeAt,
  commanderBonus,
  BAL,
} from '../core/campaign';
import { BANNERS, CONDITIONS, type BannerId } from '../content/effects';
import { ensureUnitTexture } from '../gfx/unitArt';
import { terrainInfo } from '../gfx/terrainView';
import { dashLine, orderBadge } from '../gfx/orderIcons';
import {
  CELL,
  DEFAULT_ORDERS,
  ENEMY_ROWS,
  FIELD,
  PATH_MAX_POINTS,
  GRID,
  PLAYER_ROWS,
  type Orders,
  type SquadPlacement,
} from '../core/types';
import { TERRAIN, type TerrainId } from '../core/terrain';
import {
  BASE_ORDER,
  WEAPONS,
  loadoutCost,
  unitDef,
  type BaseType,
  type Faction,
  type Loadout,
  type UnitDef,
  type WeaponId,
} from '../core/units';
import { archetypeOf, ARCHETYPES } from '../core/archetypes';
import { autoPlace } from '../core/autoplace';
import {
  dismiss,
  dismissAll,
  dismissValue,
  duplicate,
  isPlayerCell,
  maxSquads,
  recruitArchetype,
  recruitPrice,
  duplicatePrice,
  squadValue,
  sameLoadout,
  setOrders,
  squadOrders,
  type RunState,
  type Squad,
} from '../core/run';
import { loadRun, saveRun } from '../platform/save';
import { currentWave, type Wave } from '../core/waves';
import { MOVE_CHOICES, moveName, moveText, ordersShort, ordersText, pathAttackText, pathHoldText, pathText } from '../gfx/orderText';
import { num, t } from '../i18n';
import { sceneActions } from '../gfx/focus';
import {
  archDesc,
  archName,
  archStrong,
  archWeak,
  armorLabel,
  bannerName,
  bannerText,
  baseName,
  condName,
  condText,
  fmtFields,
  loadoutLongName,
  loadoutName,
  meleeName,
  rankName,
  weaponMove,
  weaponName,
} from '../gfx/names';
import { bossRuleText, campaignShort, terrainLines, terrainName } from '../gfx/campaignText';

const baseLabel = (b: BaseType) => t(`deploy.basePlural.${b}`);

/** Eine Zeile des ausführlichen Profils. */
export interface DetailLine {
  t: string;
  head?: boolean;
  color?: string;
}
type StatMods = Pick<SquadPlacement, 'armorAdd' | 'dmgPct' | 'hpPct' | 'speedPct' | 'chargePct' | 'splashPct' | 'cdPct' | 'rangeAdd'>;
const secs = (ticks: number) => t('deploy.seconds', { n: num(ticks / 20) });

/** Ausführliches Profil: alle Werte je Waffe, Rüstungswirkung und alle Boni. Leben und Schaden mit Veteranenbonus. */
export function profileDetail(l: Loadout, vet: number, mods: StatMods, extra: DetailLine[]): DetailLine[] {
  const d = unitDef(l);
  const k = 100 + vet;
  const out: DetailLine[] = [];
  const hp = Math.trunc((d.hp * k) / 100);
  const armor = d.armor + (mods.armorAdd ?? 0);
  out.push({ t: t('profile.base'), head: true });
  out.push({ t: t('profile.figures', { n: d.squadSize, hp, total: hp * d.squadSize }) });
  out.push({
    t: armor ? t('profile.armor', { n: armor, foot: armor * 2, ride: armor * 3 }) : t('profile.noArmor'),
  });
  out.push({ t: t('profile.speed', { n: num((d.speed * 20) / 1000) }) });
  if (d.rangedTakenPct < 100) out.push({ t: t('profile.shield', { pct: 100 - d.rangedTakenPct }) });
  out.push({ t: t('profile.value', { n: loadoutCost(l) }), color: COLOR.dim });
  const vsText = (bv: Partial<Record<BaseType, number>>) =>
    BASE_ORDER.filter((b) => (bv[b] ?? 100) !== 100).map((b) =>
      t('profile.vs', { pct: `${bv[b]! > 100 ? '+' : ''}${bv[b]! - 100}`, base: baseLabel(b) }),
    );
  const weapon = (
    label: string,
    name: string,
    a: {
      damage: number;
      cooldown: number;
      range: number;
      minRange: number;
      splash: number;
      charge: number;
      bonusVs: Partial<Record<BaseType, number>>;
    },
    wid?: WeaponId,
  ) => {
    const w = wid ? WEAPONS[wid] : undefined;
    const dmg = (a.damage * k) / 100;
    out.push({ t: `${label}: ${name}`, head: true });
    out.push({ t: t('profile.damage', { dmg: num(dmg), cd: secs(a.cooldown), dps: num((dmg * 20) / a.cooldown) }) });
    out.push({
      t:
        a.minRange > 0
          ? t('profile.rangeMin', { min: fmtFields(a.minRange), max: fmtFields(a.range) })
          : t('profile.range', { n: fmtFields(a.range) }),
    });
    if (a.charge) out.push({ t: t('profile.charge', { n: num(a.charge / 100) }) });
    if (w?.breakthrough) out.push({ t: t('profile.breakthrough', { n: fmtFields(w.breakthrough) }) });
    if (a.splash) out.push({ t: t('profile.splash', { n: fmtFields(a.splash) }) });
    if (w?.pierce) out.push({ t: t('profile.pierce', { n: fmtFields(w.pierce) }) });
    const b = vsText(a.bonusVs);
    out.push(
      b.length ? { t: t('profile.bonus', { list: b.join(', ') }), color: '#9fd27a' } : { t: t('profile.noBonus'), color: COLOR.dim },
    );
    if (w?.move && wid) out.push({ t: t('profile.move', { text: weaponMove(wid) }) });
  };
  if (l.base === 'geraet') {
    weapon(t('profile.machine'), weaponName(l.weapon), d, l.weapon);
    if (d.melee) weapon(t('profile.melee'), t('profile.crew'), d.melee);
  } else {
    const m = l.ranged && d.melee ? d.melee : d;
    weapon(t('profile.melee'), meleeName(l), m, l.weapon);
    if (l.ranged) weapon(t('profile.ranged'), weaponName(l.ranged), d, l.ranged);
    if (l.ranged) out.push({ t: t('profile.switch'), color: COLOR.dim });
  }
  const bon: string[] = [];
  if (vet) bon.push(t('profile.mod.vet', { n: vet }));
  if (mods.armorAdd) bon.push(t('profile.mod.armor', { n: mods.armorAdd }));
  if (mods.dmgPct) bon.push(t('profile.mod.dmg', { n: mods.dmgPct }));
  if (mods.hpPct) bon.push(t('profile.mod.hp', { n: mods.hpPct }));
  if (mods.speedPct) bon.push(t('profile.mod.speed', { n: mods.speedPct }));
  if (mods.chargePct) bon.push(t('profile.mod.charge', { n: mods.chargePct }));
  if (mods.splashPct) bon.push(t('profile.mod.splash', { n: mods.splashPct }));
  if (mods.cdPct) bon.push(t('profile.mod.cd', { n: mods.cdPct }));
  if (mods.rangeAdd) bon.push(t('profile.mod.range', { n: fmtFields(mods.rangeAdd) }));
  if (bon.length || extra.length) {
    out.push({ t: t('profile.bonuses'), head: true });
    for (const b of bon) out.push({ t: b, color: '#9fd27a' });
    out.push(...extra);
  }
  return out;
}

interface Sel {
  side: 0 | 1;
  squad?: Squad;
  enemy?: SquadPlacement;
}

/** Fenster liegen genau über der Aufstellungszone des Gegners (rechter Rand) und nicht darüber hinaus. */
const ZONE_X0 = Math.round(toScreen(0, (ENEMY_ROWS[ENEMY_ROWS.length - 1] + 1) * CELL).x);
const ZONE_X1 = Math.round(toScreen(0, 0).x);
/** Breite aller Feldlager-Fenster: so breit wie die feindliche Zone. */
const PW = ZONE_X1 - ZONE_X0;
/** Innenrand und nutzbare Breite. */
const M = 12;
const IW = PW - 2 * M;
/** Oben und unten der feindlichen Zone: jedes Fenster deckt genau die Zone ab. */
const ZONE_Y0 = Math.round(toScreen(0, 0).y);
const ZONE_Y1 = Math.round(toScreen(FIELD, 0).y);
const PANEL_Y = ZONE_Y0;
function sidePanelX(_right: boolean, w: number): number {
  return ZONE_X1 - w;
}
/** Text höchstens `w` breit: schrumpft lange Zeilen statt sie überlaufen zu lassen. */
function fitW<T extends Phaser.GameObjects.Text>(t: T, w: number): T {
  if (t.width > w) t.setScale(w / t.width);
  return t;
}

export class DeployScene extends Phaser.Scene {
  private run!: RunState;
  private wave!: Wave;
  private squadGfx = new Map<number, Phaser.GameObjects.GameObject[]>();
  private hoverG!: Phaser.GameObjects.Graphics;
  private selG!: Phaser.GameObjects.Graphics;
  private pending: { squad: Squad; x: number; y: number } | null = null;
  private drag: { squad: Squad; ghost: Phaser.GameObjects.Image } | null = null;
  private sel: Sel | null = null;
  private panelObjs: Phaser.GameObjects.GameObject[] = [];
  private goldText!: Phaser.GameObjects.Text;
  private armyText!: Phaser.GameObjects.Text;
  private archBtn: Button | null = null;
  private fight!: Button;
  private info!: ReturnType<typeof terrainInfo>;
  private confirmDismiss = false;
  private confirmAll = false;
  /** Mehrfachauswahl (mindestens zwei Trupps). */
  private multi: Squad[] = [];
  /** Rahmen aufziehen. */
  private box: { x: number; y: number; active: boolean } | null = null;
  private boxG!: Phaser.GameObjects.Graphics;
  /** Rückgängig: frühere Zustände (Gold, Trupps). */
  private undoStack: string[] = [];
  private lastState = '';
  private undoBtn!: Button;
  private zc!: ZoomCam;
  /** Feindpläne: Absichten aller Gegner gleichzeitig auf dem Feld */
  private showPlans = false;
  private planG!: Phaser.GameObjects.Graphics;
  private planObjs: Phaser.GameObjects.GameObject[] = [];
  private plansBtn!: Button;
  private planHint: Phaser.GameObjects.Text | null = null;
  private panelWrap: Wrap | null = null;
  /** Erklärtext der Befehlsseite (für Darüberfahren an anderen Knöpfen). */
  private ordersBase = '';
  private panelRect: { px: number; py: number; PW: number; PH: number; right: boolean } | null = null;
  private dismissAllBtn!: Button;
  private healAllBtn: Button | null = null;
  private moreObjs: (Phaser.GameObjects.Container | Phaser.GameObjects.Graphics)[] = [];
  private tab: 'orders' | 'profile' = 'orders';
  /** Flankenweg zeichnen: Trupps, die den Weg bekommen, und die Punkte (Weltfelder) beim Ziehen. */
  private pathDraw: { members: Squad[]; pts: { x: number; y: number }[] | null } | null = null;
  private ordersNote = '';
  private noteFor: Squad | null = null;

  constructor() {
    super('Deploy');
  }

  create() {
    sfx.music('menu');
    const run = loadRun();
    if (!run) {
      this.scene.start('Menu');
      return;
    }
    if (run.campaign && !run.campaign.target) {
      this.scene.start(run.campaign.won ? 'Menu' : 'Map');
      return;
    }
    this.run = run;
    this.squadGfx.clear();
    this.pending = null;
    this.drag = null;
    this.sel = null;
    this.panelObjs = [];
    this.archBtn = null;
    this.healAllBtn = null;
    this.confirmDismiss = false;
    this.confirmAll = false;
    this.multi = [];
    this.box = null;
    this.undoStack = [];
    this.lastState = '';
    this.pathDraw = null;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.input.mouse?.disableContextMenu();

    this.wave = battleWave(run, currentWave);
    // Trupps ohne Platz (z. B. aus altem Spielstand) aufstellen
    if (run.squads.some((s) => s.cx === null)) {
      autoPlace(run);
      saveRun(run);
    }
    drawField(this, { style: groundStyleFor(this.run), terrain: this.wave.terrain });
    if (this.wave.condition) addWeather(this, this.wave.condition, 0.5);

    // Raster der eigenen Hälfte
    const grid = this.add.graphics().setDepth(-19000);
    const zone = (rows: readonly number[], col: number, fill: number, edge: number) => {
      const r0 = Math.min(...rows);
      const r1 = Math.max(...rows);
      const pts = [cellCorners(0, r0)[0], cellCorners(GRID - 1, r0)[1], cellCorners(GRID - 1, r1)[2], cellCorners(0, r1)[3]];
      grid.fillStyle(col, fill).fillPoints(pts, true);
      grid.lineStyle(2, col, edge).strokePoints(pts, true);
    };
    zone(PLAYER_ROWS, COLOR.goldHex, 0.08, 0.6);
    zone(ENEMY_ROWS, 0xc0392b, 0.06, 0.45);
    for (const cy of PLAYER_ROWS) {
      for (let cx = 0; cx < GRID; cx++) {
        grid.lineStyle(1, COLOR.goldHex, 0.22);
        grid.strokePoints(cellCorners(cx, cy), true);
      }
    }
    this.selG = this.add.graphics().setDepth(-18950);
    this.hoverG = this.add.graphics().setDepth(-18900);
    this.planG = this.add.graphics().setDepth(-18780);
    this.planObjs = [];

    // Gegner
    for (const sq of this.wave.squads) {
      const eimgs = squadImages(this, run.enemyFaction, sq.unit, sq.cx, sq.cy, 1);
      const c = cellCenter(sq.cx, sq.cy);
      if (sq.arrive) {
        (eimgs as Phaser.GameObjects.Image[]).forEach((i) => i.setAlpha(0.35));
        text(this, c.x, c.y - 44, `+${Math.round(sq.arrive / 20)} s`, 13, '#e0705f')
          .setOrigin(0.5)
          .setDepth(9000 + c.y / 10);
      }
      if (sq.banner) drawFlag(this.add.graphics().setDepth(9000 + c.y / 10), c.x + 8, c.y - 20, BANNERS[sq.banner].color, 30, true);
      if (sq.id === RIVAL_ID) squadMarks(this, c.x - 22, c.y - 34, { rival: true });
      orderBadge(this, c.x, c.y - 30, sq.orders);
    }

    // Bedingung und Sonderregel der Bossschlacht oben anzeigen
    const notes: string[] = [];
    if (this.wave.condition) {
      const cd = CONDITIONS[this.wave.condition];
      notes.push(`${cd.icon} ${condName(cd.id)}: ${condText(cd.id)}`);
    }
    const cc = run.campaign;
    if (cc?.target && nodeAt(cc, cc.target[0], cc.target[1]).t === 'boss') notes.push(bossRuleText(BOSS_RULES[cc.region]));
    if (notes.length)
      text(this, W / 2, 8, notes.join('   ·   '), MOBILE ? 17 : 14, '#a8d8f0', { backgroundColor: '#0a0c10cc', padding: { x: 10, y: 4 } })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH_FX + 12);
    this.info = terrainInfo(this, this.wave.terrain, DEPTH_UI + 18);
    this.info.outline.setDepth(-18850); // Umriss liegt auf dem Feld (zoomt mit)
    this.zc = setupZoom(this, { uiDepth: DEPTH_FX + 10, dragPan: false, onGesture: () => this.cancelPointer() });
    this.buildCamp();
    this.renderSquads();
    this.setupInput();
    this.renderPlans();
  }

  private terrainAt(cx: number, cy: number): TerrainId {
    return this.wave.terrain[cy * GRID + cx];
  }

  // ---------------- Lager (eine schmale Leiste unten) ----------------
  private buildCamp() {
    const run = this.run;
    const M = MOBILE;
    const T = PANEL_TOP;
    const bh = H - T - 6; // Höhe der Leiste
    const yc = T + bh / 2;
    const h = bh - 10; // Knopfhöhe
    panel(this, 6, T, W - 12, bh);
    // Platzhalter von links nach rechts
    let x = 18;
    const next = (w: number) => {
      const cx = x + w / 2;
      x += w + 8;
      return cx;
    };
    // Welle, Gold, Heer
    const infoW = M ? 128 : 132;
    if (run.campaign) title(this, x, T + 4, campaignShort(run), M ? 17 : 15);
    else title(this, x, T + 4, t('wave.label', { n: run.wave }), M ? 19 : 17);
    uiIcon(this, 'gold', x + 8, T + (M ? 38 : 33), M ? 20 : 17);
    this.goldText = title(this, x + (M ? 21 : 19), T + (M ? 27 : 24), '', M ? 18 : 15, '#e0c27a');
    this.armyText = text(this, x, T + (M ? 50 : 43), '', M ? 13 : 11, COLOR.dim);
    next(infoW);
    // Anwerben: ein Knopf öffnet die Liste der Archetypen
    const bw = 3 * (M ? 96 : 86) + 16;
    this.archBtn = button(this, next(bw), yc, bw, h, '', () => this.showArchetypePicker(), { size: 14 });
    const a1 = this.add
      .text(0, -h / 4 + 1, t('deploy.recruitBtn'), {
        fontFamily: '"Cinzel", serif',
        fontSize: M ? '19px' : '16px',
        fontStyle: '700',
        color: COLOR.gold,
        stroke: '#000',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    const a2 = this.add
      .text(0, h / 4, t('deploy.unitTypes', { n: ARCHETYPES.length }), {
        fontFamily: '"EB Garamond", serif',
        fontSize: M ? '15px' : '12px',
        fontStyle: '600',
        color: COLOR.text,
      })
      .setOrigin(0.5);
    this.archBtn.container.addAt([a1, a2], 2);
    const fs = M ? 17 : 14;
    const aw = M ? 122 : 110;
    button(
      this,
      next(aw),
      yc,
      aw,
      h,
      t('deploy.autoplace'),
      () => {
        autoPlace(this.run, true);
        this.changed();
      },
      { size: fs },
    );
    const uw = M ? 96 : 86;
    this.undoBtn = button(this, next(uw), yc, uw, h, t('deploy.undo'), () => this.undo(), { size: fs });
    const pw = M ? 132 : 116;
    this.plansBtn = button(
      this,
      next(pw),
      yc,
      pw,
      h,
      t('deploy.enemyPlans'),
      () => {
        this.showPlans = !this.showPlans;
        this.renderPlans();
      },
      {
        size: fs,
        onHover: (on) => {
          this.planHint?.setVisible(on);
        },
      },
    );
    this.planHint = text(this, W / 2, FIELD_BOTTOM - (M ? 70 : 50), t('deploy.enemyPlansHint'), M ? 18 : 14, COLOR.text, {
      align: 'center',
      backgroundColor: '#0d0a0acc',
      padding: { x: 10, y: 6 },
    })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH_UI + 20)
      .setVisible(false);
    // Gegner: Knopf mit Gold und Trupps, öffnet die Liste mit Befehlen
    const ew = M ? 150 : 150;
    const w = this.wave;
    const vet = w.squads[0]?.vet ?? 0;
    const eb = button(this, next(ew), yc, ew, h, '', () => this.showEnemyList(), { size: 14 });
    const t1 = this.add
      .text(0, -h / 4 + 1, t('deploy.enemyBtn'), {
        fontFamily: '"Cinzel", serif',
        fontSize: M ? '17px' : '14px',
        fontStyle: '700',
        color: '#e0a090',
        stroke: '#000',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    const t2 = this.add
      .text(0, h / 4, t('deploy.enemySummary', { gold: w.budget, n: w.squads.length }) + (vet ? ` · +${vet} %` : ''), {
        fontFamily: '"EB Garamond", serif',
        fontSize: M ? '14px' : '12px',
        fontStyle: '600',
        color: vet ? COLOR.bad : COLOR.text,
      })
      .setOrigin(0.5);
    eb.container.addAt([t1, t2], 2);
    // Kampagne: alle Trupps auffüllen und heilen (kostet Gold)
    if (run.campaign) {
      const hw = M ? 140 : 124;
      this.healAllBtn = button(
        this,
        next(hw),
        yc,
        hw,
        h,
        t('deploy.healAll'),
        () => {
          const cost = this.healAllCost();
          if (cost <= 0 || this.run.gold < cost) return;
          this.run.gold -= cost;
          healAll(this.run);
          sfx.play('pick');
          this.changed();
        },
        { size: fs },
      );
    }
    // Mehr: Alle entlassen, Hilfe, Ton, Hauptmenü
    const mw = M ? 64 : 52;
    const mx = next(mw);
    button(this, mx, yc, mw, h, '☰', () => this.toggleMore(), { size: M ? 24 : 20, font: 'body' });
    this.buildMore(mx, T);
    this.fight = button(
      this,
      (x + W - 12) / 2,
      yc,
      W - 12 - x,
      h,
      t('deploy.toBattle'),
      () => {
        if (!this.run.squads.length) return;
        saveRun(this.run);
        fadeTo(this, 'Battle');
      },
      { primary: true, size: M ? 22 : 18 },
    );
    sceneActions(this, {
      undo: () => {
        this.undo();
        return true;
      },
      // Zurück: offenes Fenster oder Auswahl schließen; ohne beides bleibt es beim Fokus (Schließen-Knöpfe)
      back: () => {
        const open = this.pathDraw || this.multi.length || this.sel || this.moreObjs.some((o) => o.visible);
        if (!open) return false;
        this.pathDraw = null;
        this.multi = [];
        this.sel = null;
        this.moreObjs.forEach((o) => o.setVisible(false));
        this.renderSelection();
        return true;
      },
      tabNext: () => this.switchTab(),
      tabPrev: () => this.switchTab(),
    });
    this.lastState = this.snapshot();
    this.refreshCamp();
  }

  /** Kleines Menü über dem ☰-Knopf: selten gebrauchte Befehle. */
  private buildMore(mx: number, T: number) {
    const M = MOBILE;
    const bw = M ? 230 : 190;
    const bh = M ? 52 : 36;
    const n = 5;
    const PH = n * (bh + 8) + 8;
    const px = Math.min(W - 8 - bw - 16, mx - (bw + 16) / 2);
    const py = T - PH - 6;
    const bg = panel(this, px, py, bw + 16, PH, 0.97).setDepth(DEPTH_UI + 30);
    const cx = px + 8 + bw / 2;
    const at = (i: number) => py + 8 + bh / 2 + i * (bh + 8);
    const fs = M ? 18 : 15;
    const close = () => this.moreObjs.forEach((o) => o.setVisible(false));
    this.dismissAllBtn = button(
      this,
      cx,
      at(0),
      bw,
      bh,
      t('deploy.dismissAll'),
      () => {
        if (!this.run.squads.length) return;
        if (!this.confirmAll) {
          this.confirmAll = true;
          this.refreshCamp();
          return;
        }
        this.confirmAll = false;
        dismissAll(this.run);
        sfx.play('pick');
        this.sel = null;
        close();
        this.changed();
      },
      { size: fs },
    );
    const help = button(
      this,
      cx,
      at(1),
      bw,
      bh,
      t('deploy.help'),
      () => {
        close();
        openHelp(this);
      },
      { size: fs },
    );
    const soundLabel = () => t(sfx.muted ? 'deploy.soundOn' : 'deploy.soundOff');
    const snd = button(
      this,
      cx,
      at(2),
      bw,
      bh,
      soundLabel(),
      () => {
        sfx.toggleMute();
        sfx.play('click');
      },
      { size: fs },
    );
    const off = sfx.onMuteChange(() => snd.setLabel(soundLabel()));
    this.events.once('shutdown', off);
    const settings = button(
      this,
      cx,
      at(3),
      bw,
      bh,
      t('settings.button'),
      () => {
        close();
        openSettings(this);
      },
      { size: fs },
    );
    const menu = button(this, cx, at(4), bw, bh, t('map.mainMenu'), () => fadeTo(this, 'Menu'), { size: fs });
    this.moreObjs = [bg, this.dismissAllBtn.container, help.container, snd.container, settings.container, menu.container];
    for (const o of this.moreObjs) o.setDepth(DEPTH_UI + 30);
    close();
  }

  private healAllCost(): number {
    return this.run.squads.reduce((sum, q) => sum + healCost(q), 0);
  }

  private toggleMore() {
    const open = !this.moreObjs[0].visible;
    this.confirmAll = false;
    this.refreshCamp();
    this.moreObjs.forEach((o) => o.setVisible(open));
  }

  // ---------------- Rückgängig ----------------
  private snapshot(): string {
    const r = this.run;
    return JSON.stringify({ gold: r.gold, nextId: r.nextId, squads: r.squads });
  }

  /** Merkt sich den Zustand vor der letzten Änderung. */
  private record() {
    const cur = this.snapshot();
    if (cur === this.lastState) return;
    this.undoStack.push(this.lastState);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.lastState = cur;
  }

  /** Reiter im Trupp-Fenster wechseln (Schultertasten / Q, E). */
  private switchTab(): boolean {
    if (!this.sel?.squad) return false;
    this.tab = this.tab === 'orders' ? 'profile' : 'orders';
    this.ordersNote = '';
    sfx.play('pick');
    this.renderSelection();
    return true;
  }

  private undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    const st = JSON.parse(prev) as { gold: number; nextId: number; squads: Squad[] };
    this.run.gold = st.gold;
    this.run.nextId = st.nextId;
    this.run.squads = st.squads;
    this.lastState = prev;
    this.sel = null;
    this.multi = [];
    this.confirmDismiss = false;
    this.confirmAll = false;
    sfx.play('click');
    saveRun(this.run);
    this.renderSquads();
    this.refreshCamp();
    this.renderSelection();
  }

  private refreshCamp() {
    const run = this.run;
    this.goldText.setText(t('map.gold', { n: run.gold }));
    const value = run.squads.reduce((s, q) => s + squadValue(q), 0);
    this.armyText.setText(t('deploy.army', { n: run.squads.length, max: maxSquads(this.run), value }));
    this.archBtn?.setEnabled(run.squads.length < maxSquads(this.run) && ARCHETYPES.some((a) => recruitPrice(run, a) <= run.gold));
    this.fight.setEnabled(run.squads.length > 0);
    this.undoBtn.setEnabled(this.undoStack.length > 0);
    const back = run.squads.reduce((sum, q) => sum + dismissValue(q, run), 0);
    this.dismissAllBtn.setLabel(this.confirmAll ? t('deploy.reallyGold', { gold: back }) : t('deploy.dismissAll'));
    this.dismissAllBtn.setEnabled(run.squads.some((q) => !q.leader));
    if (this.healAllBtn) {
      const hc = this.healAllCost();
      this.healAllBtn.setLabel(hc > 0 ? t('deploy.healAllCost', { gold: hc }) : t('deploy.allHealthy'));
      this.healAllBtn.setEnabled(hc > 0 && run.gold >= hc);
    }
  }

  /** Handy: Übersicht über das gegnerische Heer als Fenster. */
  private showEnemyList() {
    this.clearPanel();
    this.selG.clear();
    this.sel = null;
    this.multi = [];
    // nach Truppart und Befehl zusammengefasst, damit man gezielt kontern kann
    const byKey = new Map<string, { l: Loadout; n: number; ord: string }>();
    for (const e of this.wave.squads) {
      const ord = ordersShort(e.orders ?? DEFAULT_ORDERS);
      const k = `${loadoutLongName(e.unit)}|${ord}`;
      const g = byKey.get(k);
      if (g) g.n++;
      else byKey.set(k, { l: e.unit, n: 1, ord });
    }
    const all = [...byKey.values()].sort((a, b) => b.n * loadoutCost(b.l) - a.n * loadoutCost(a.l));
    const px = sidePanelX(true, PW);
    const py = PANEL_Y;
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const w = this.wave;
    add(title(this, px + M, py + 10, t('deploy.enemies'), 18, '#e0a090').setDepth(D + 1));
    add(button(this, px + PW - 18, py + 20, 24, 24, '×', () => this.renderSelection(), { size: 16 }).container).setDepth(D + 3);
    const vet = w.squads[0]?.vet ?? 0;
    const head = add(
      text(
        this,
        px + M,
        py + 36,
        t('deploy.enemySummary', { gold: w.budget, n: w.squads.length }) +
          (vet ? t('deploy.veterans', { pct: vet }) : '') +
          '\n' +
          t('deploy.tapEnemy'),
        13,
        vet ? COLOR.bad : COLOR.dim,
        { wordWrap: { width: IW }, lineSpacing: -3 },
      ).setDepth(D + 1),
    );
    let y = head.y + head.height + 8;
    const maxY = ZONE_Y1 - 26;
    let shown = 0;
    for (const e of all) {
      if (shown && y + 40 > maxY) break;
      const img = add(
        this.add
          .image(px + M + 14, y + 32, ensureUnitTexture(this, this.run.enemyFaction, e.l))
          .setOrigin(0.5, 1)
          .setFlipX(true)
          .setDepth(D + 1),
      );
      img.setScale(Math.min(0.6, 28 / img.height, 28 / img.width));
      const t1 = add(
        text(this, px + M + 34, y, `${e.n}×  ${this.unitName(e.l, this.run.enemyFaction)}`, 14, COLOR.text, {
          wordWrap: { width: IW - 34 },
          lineSpacing: -4,
        }).setDepth(D + 1),
      );
      const t2 = add(
        text(this, px + M + 34, t1.y + t1.height, e.ord, 12, '#e0a090', {
          fontStyle: 'italic',
          wordWrap: { width: IW - 34 },
          lineSpacing: -3,
        }).setDepth(D + 1),
      );
      y = Math.max(y + 38, t2.y + t2.height + 6);
      shown++;
    }
    if (all.length > shown) {
      add(
        text(this, px + PW - M, y, t('deploy.more', { n: all.length - shown }), 13, COLOR.dim)
          .setOrigin(1, 0)
          .setDepth(D + 1),
      );
      y += 20;
    }
    this.frame(px, py, y - py + 4, COLOR.bloodHex, false);
    this.finishPanel();
  }

  /** Rahmen eines Feldlager-Fensters, nach dem Inhalt gezeichnet (Höhe aus dem Inhalt). */
  private frame(px: number, py: number, _PH: number, color: number, right: boolean) {
    const D = DEPTH_UI + 6;
    // Immer genau so groß wie die Aufstellungszone des Gegners.
    const PH = ZONE_Y1 - py;
    const g = this.padd(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, color, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    this.padd(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    this.panelRect = { px, py, PW, PH, right };
  }

  /** Name eines Trupps: im Archetypen-Modus der Name des Archetyps. */
  private unitName(l: Loadout, f: Faction): string {
    const a = archetypeOf(l);
    return a ? archName(a.id, f) : loadoutLongName(l);
  }

  /** Archetypen-Modus: Liste der festen Trupps zum Anwerben. */
  private showArchetypePicker() {
    this.clearPanel();
    this.selG.clear();
    this.sel = null;
    this.multi = [];
    const f = this.run.faction;
    const ROW = 46;
    const px = sidePanelX(true, PW);
    const py = PANEL_Y;
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    add(title(this, px + M, py + 10, t('deploy.recruit'), 18, COLOR.gold).setDepth(D + 1));
    add(button(this, px + PW - 18, py + 20, 24, 24, '×', () => this.renderSelection(), { size: 16 }).container).setDepth(D + 3);
    add(
      text(
        this,
        px + M,
        py + 36,
        t('deploy.goldSquads', { gold: this.run.gold, n: this.run.squads.length, max: maxSquads(this.run) }),
        13,
        COLOR.dim,
      ).setDepth(D + 1),
    );
    let y = py + 58;
    const NOTE = t('deploy.recruitNote');
    let note: Phaser.GameObjects.Text | null = null;
    ARCHETYPES.forEach((a) => {
      const cost = recruitPrice(this.run, a);
      const ok = this.run.gold >= cost && this.run.squads.length < maxSquads(this.run);
      const b = button(
        this,
        px + PW / 2,
        y + ROW / 2 - 2,
        IW,
        ROW - 4,
        '',
        () => {
          if (!ok || !recruitArchetype(this.run, a)) return;
          autoPlace(this.run);
          sfx.play('pick');
          this.changed();
          this.showArchetypePicker();
        },
        {
          size: 13,
          onHover: (on) => note?.setText(on ? `${archName(a.id, f)}: ${archDesc(a.id)}` : NOTE).setColor(on ? COLOR.text : COLOR.dim),
        },
      );
      b.setEnabled(ok);
      const L = -IW / 2;
      const img = this.add.image(L + 20, ROW / 2 - 6, ensureUnitTexture(this, f, a.unit)).setOrigin(0.5, 1);
      img.setScale(Math.min(0.6, 32 / img.height, 32 / img.width));
      const t3 = this.add
        .text(IW / 2 - 8, -ROW / 2 + 6, t('map.gold', { n: cost }), {
          fontFamily: '"Cinzel", serif',
          fontSize: '13px',
          fontStyle: '700',
          color: ok ? '#e0c27a' : COLOR.bad,
        })
        .setOrigin(1, 0);
      const t1 = fitW(
        this.add.text(L + 42, -ROW / 2 + 5, archName(a.id, f), {
          fontFamily: '"Cinzel", serif',
          fontSize: '14px',
          fontStyle: '700',
          color: ok ? COLOR.gold : COLOR.dim,
        }),
        IW / 2 - 8 - t3.width - 6 - (L + 42),
      );
      const t2 = fitW(
        this.add.text(L + 42, 2, `▲ ${archStrong(a.id)}  ▼ ${archWeak(a.id)}`, {
          fontFamily: '"EB Garamond", serif',
          fontSize: '12px',
          color: COLOR.text,
        }),
        IW - 50,
      );
      b.container.addAt([img, t1, t2, t3], 2);
      add(b.container).setDepth(D + 2);
      y += ROW;
    });
    note = add(text(this, px + M, y + 4, NOTE, 13, COLOR.dim, { wordWrap: { width: IW }, lineSpacing: -3 }).setDepth(D + 1));
    y += 4 + 56;
    this.frame(px, py, y - py, COLOR.goldHex, true);
    this.finishPanel();
  }

  // ---------------- Auswahl ----------------
  private clearPanel() {
    this.panelObjs.forEach((o) => o.destroy());
    this.panelObjs = [];
    this.panelWrap = null;
    this.panelRect = null;
  }

  /** Fügt ein Objekt dem Auswahlfenster hinzu (auf dem Handy in den vergrößerten Container). */
  private padd<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.panelObjs.push(o);
    if (this.panelWrap && (o as unknown as { depth: number }).depth >= DEPTH_UI) wrapAdd(this.panelWrap, o);
    return o;
  }

  /** Handy: Auswahlfenster vergrößert an den Rand gegenüber dem Trupp legen. */
  private finishPanel() {
    const r = this.panelRect;
    if (!MOBILE || !r || this.panelWrap) return;
    // Der Bedienblock unten (Gold, Knöpfe) bleibt sichtbar.
    const top = 6;
    const k = Math.min(MOBILE_PANEL_SCALE, (PANEL_TOP - top - 4) / r.PH, PW / r.PW);
    const tx = sidePanelX(r.right, r.PW * k);
    const ty = r.py;
    this.panelWrap = wrapScaled(this, this.panelObjs, r.px, r.py, k, tx, ty);
    this.panelObjs.push(this.panelWrap.box);
  }

  private renderSelection() {
    this.renderSelectionInner();
    this.finishPanel();
  }

  private renderSelectionInner() {
    this.clearPanel();
    this.selG.clear();
    if (this.multi.length >= 2) {
      this.renderGroup();
      return;
    }
    const sel = this.sel;
    if (!sel) return;
    const l = sel.squad ? sel.squad.unit : sel.enemy!.unit;
    const cx = sel.squad ? sel.squad.cx! : sel.enemy!.cx;
    const cy = sel.squad ? sel.squad.cy! : sel.enemy!.cy;
    const vet = sel.enemy?.vet ?? (sel.squad && this.run.campaign ? [0, 10, 20][rankOf(sel.squad)] : 0);
    const d = unitDef(l);
    const tId = this.terrainAt(cx, cy);
    this.drawRange(d, cx, cy, sel.side, TERRAIN[tId].rangePct);

    const right = cy >= GRID / 2;
    const px = sidePanelX(right, PW);
    const py = PANEL_Y;
    const enemy = sel.side === 1;
    const ordersTab = !enemy && this.tab === 'orders';
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const frame = (bottom: number) => this.frame(px, py, bottom - py + 10, enemy ? COLOR.bloodHex : COLOR.goldHex, right);
    const faction = enemy ? this.run.enemyFaction : this.run.faction;
    const icon = add(
      this.add
        .image(px + M + 16, py + 52, ensureUnitTexture(this, faction, l))
        .setOrigin(0.5, 1)
        .setDepth(D + 1)
        .setFlipX(enemy),
    );
    icon.setScale(Math.min(0.9, 44 / icon.height, 36 / icon.width));
    const arch0 = archetypeOf(l);
    const name = arch0 ? archName(arch0.id, faction) : l.base === 'geraet' ? weaponName(l.weapon) : baseName(l.base);
    add(fitW(title(this, px + 48, py + 8, name, 17, enemy ? '#d0483a' : COLOR.gold), PW - 48 - 36).setDepth(D + 1));
    add(
      button(
        this,
        px + PW - 18,
        py + 20,
        24,
        24,
        '×',
        () => {
          this.sel = null;
          this.renderSelection();
        },
        { size: 16 },
      ).container,
    ).setDepth(D + 3);
    const sub = l.base === 'geraet' ? `${baseName('geraet')} · ${armorLabel(l.base, l.armor)}` : loadoutName(l);
    const csq = !enemy && this.run.campaign ? sel.squad! : null;
    let subText: string;
    let subColor: string;
    if (csq) {
      const size = d.squadSize;
      const alive = csq.hp ? csq.hp.length : size;
      const pct = Math.round((1000 - missingPermille(csq)) / 10);
      subText =
        (csq.leader ? t('deploy.leaderPrefix') : '') +
        rankName(rankOf(csq)) +
        (vet ? ` (+${vet} %)` : '') +
        '\n' +
        t('deploy.strength', { alive, size, pct });
      subColor = pct < 100 ? '#e0a060' : COLOR.dim;
    } else if (sel.enemy?.id === RIVAL_ID) {
      subText =
        t(sel.enemy.leader === 'flee' ? 'deploy.rivalFlees' : 'deploy.rivalToDeath') +
        (sel.enemy.banner ? ` · ⚑ ${bannerName(sel.enemy.banner)}` : '');
      subColor = '#e0a090';
    } else {
      subText = enemy
        ? t('deploy.enemyPrefix', { sub }) +
          (sel.enemy?.banner ? ` · ⚑ ${bannerName(sel.enemy.banner)}` : '') +
          (sel.enemy?.arrive ? t('deploy.reinforcement') : '')
        : t('deploy.ownSub', { sub, gold: loadoutCost(l) });
      subColor = sel.enemy?.banner ? '#e0a090' : COLOR.dim;
    }
    const subT = add(
      text(this, px + 48, py + 31, subText, 13, subColor, { wordWrap: { width: PW - 48 - M }, lineSpacing: -4 }).setDepth(D + 1),
    );
    let y = Math.max(py + 58, subT.y + subT.height + 4);
    if (tId !== 0) {
      add(text(this, px + M, y, t('deploy.standsIn', { name: terrainName(tId) }), 13, '#9fbf7a').setDepth(D + 1));
      y += 18;
    }
    const hw = (IW - 6) / 2;
    const half = (i: number) => px + M + hw / 2 + i * (hw + 6);
    // Erklärung beim Darüberfahren: auf der Befehlsseite im Erklärtext unten
    let stats: Phaser.GameObjects.Text | null = null;
    const hover = (msg: string) => (on: boolean) => {
      if (ordersTab) stats?.setText(on ? msg : this.ordersBase);
    };
    if (csq) {
      const cost = healCost(csq);
      // Banner tragen: durchschalten (keins → eigene Banner), höchstens drei werden getragen.
      const owned = this.run.campaign!.banners ?? [];
      if (owned.length) {
        const cur = csq.banner ?? null;
        const bb = button(
          this,
          half(0),
          y + 12,
          hw,
          24,
          cur ? `⚑ ${bannerName(cur)}` : t('deploy.noBanner'),
          () => {
            const list: (BannerId | null)[] = [null, ...owned];
            let k = list.indexOf(cur);
            for (let tries = 0; tries < list.length; tries++) {
              k = (k + 1) % list.length;
              if (carryBanner(this.run, csq, list[k])) break;
            }
            sfx.play('pick');
            this.changed();
          },
          {
            size: 12,
            font: 'body',
            onHover: hover(
              cur
                ? t('deploy.bannerNext', { name: bannerName(cur), text: bannerText(cur), max: MAX_CARRIED })
                : t('deploy.bannerGive', { max: MAX_CARRIED }),
            ),
          },
        );
        add(bb.container).setDepth(D + 3);
      }
      if (cost > 0) {
        const hb = button(
          this,
          half(1),
          y + 12,
          hw,
          24,
          t('deploy.heal', { gold: cost }),
          () => {
            if (this.run.gold < cost) return;
            this.run.gold -= cost;
            heal(csq);
            sfx.play('pick');
            this.changed();
          },
          { size: 13, font: 'body' },
        );
        hb.setEnabled(this.run.gold >= cost);
        add(hb.container).setDepth(D + 3);
      }
      if (owned.length || cost > 0) y += 30;
    }

    stats = add(text(this, px + M, y, '', 13, COLOR.text, { wordWrap: { width: IW }, lineSpacing: -2 }).setDepth(D + 1));
    // Ausführliches Profil (Reiter „Profil“ bzw. beim Feind)
    const detail = (yy: number): number => {
      const mods: StatMods = enemy ? sel.enemy! : this.run.campaign ? commanderBonus(this.run.campaign.leader) : {};
      const extra: DetailLine[] = [];
      if (csq?.leader) extra.push({ t: t('deploy.leaderNote', { pct: BAL.leaderHp }), color: '#9fd27a' });
      if (sel.enemy?.leader)
        extra.push({
          t: t(sel.enemy.leader === 'flee' ? 'deploy.rivalNoteFlee' : 'deploy.rivalNoteDeath'),
          color: '#e0a090',
        });
      const banner = enemy ? sel.enemy!.banner : csq?.banner;
      if (banner) extra.push({ t: t('deploy.bannerNote', { name: bannerName(banner), text: bannerText(banner) }), color: '#e0c27a' });
      if (tId !== 0)
        extra.push({ t: t('deploy.terrainNote', { name: terrainName(tId), lines: terrainLines(tId).join(', ') }), color: '#9fbf7a' });
      const arch = archetypeOf(l);
      if (arch)
        extra.push({
          t: t('deploy.archNote', { desc: archDesc(arch.id), strong: archStrong(arch.id), weak: archWeak(arch.id) }),
          color: COLOR.dim,
        });
      for (const ln of profileDetail(l, vet, mods, extra)) {
        const tx = add(
          text(this, px + M, yy, ln.t, ln.head ? 14 : 12, ln.head ? COLOR.gold : (ln.color ?? COLOR.text), {
            wordWrap: { width: IW },
            lineSpacing: -3,
            ...(ln.head ? { fontFamily: 'Cinzel, serif' } : {}),
          }).setDepth(D + 1),
        );
        yy = tx.y + tx.height + (ln.head ? 1 : 2);
        if (ln.head) tx.setY(tx.y + 3);
      }
      return yy;
    };
    if (enemy) {
      const e = sel.enemy!;
      const tx = add(
        text(this, px + M, y, t('battle.order', { order: ordersShort(e.orders ?? DEFAULT_ORDERS) }), 14, '#e0a090', {
          wordWrap: { width: IW },
        }).setDepth(D + 1),
      );
      frame(detail(tx.y + tx.height + 4));
      this.drawIntent(e, 1);
      return;
    }
    const sq = sel.squad!;
    if (this.noteFor !== sq) {
      this.ordersNote = '';
      this.noteFor = sq;
    }
    this.drawIntent(sq, 0);

    // Reiter: Profil / Befehle, dazu Nochmal und Entlassen
    const tabs = ['profile', 'orders'] as const;
    const tw = (IW - 6 * (tabs.length - 1)) / tabs.length;
    tabs.forEach((tb, i) => {
      const b = button(
        this,
        px + M + tw / 2 + i * (tw + 6),
        y + 12,
        tw,
        24,
        t(tb === 'orders' ? 'deploy.tabOrders' : 'deploy.tabProfile'),
        () => {
          if (this.tab === tb) return;
          this.tab = tb;
          this.ordersNote = '';
          sfx.play('pick');
          this.renderSelection();
        },
        { size: 14 },
      );
      b.setActive(this.tab === tb);
      if (tb === 'orders') b.container.add(uiIcon(this, 'orders', -tw / 2 + 14, 0, 16).setDepth(0));
      add(b.container).setDepth(D + 2);
    });
    y += 30;
    // Nochmal kaufen: gleiche Truppart, gleiche Befehle
    const price = duplicatePrice(this.run, sq);
    const again = button(
      this,
      half(0),
      y + 12,
      hw,
      24,
      t('deploy.again', { gold: price }),
      () => {
        if (this.run.squads.length >= maxSquads(this.run) || !duplicate(this.run, sq)) return;
        autoPlace(this.run);
        sfx.play('pick');
        this.changed();
      },
      { size: 13, font: 'body', onHover: hover(t('deploy.againHint')) },
    );
    if (this.run.gold < price || this.run.squads.length >= maxSquads(this.run)) again.setEnabled(false);
    add(again.container).setDepth(D + 2);
    const disHint = this.run.campaign
      ? t('deploy.dismissHalf', { gold: dismissValue(sq, this.run) })
      : t('deploy.dismissFull', { gold: dismissValue(sq) });
    const dis = button(
      this,
      half(1),
      y + 12,
      hw,
      24,
      t(this.confirmDismiss ? 'deploy.sure' : 'deploy.dismiss'),
      () => {
        if (!this.confirmDismiss) {
          this.confirmDismiss = true;
          this.renderSelection();
          return;
        }
        this.confirmDismiss = false;
        dismiss(this.run, sq);
        this.sel = null;
        this.changed();
      },
      { size: 13, font: 'body', onHover: hover(disHint) },
    );
    if (sq.leader) dis.setEnabled(false);
    add(dis.container).setDepth(D + 2);
    y += 34;
    if (ordersTab) {
      y = this.renderOrders(sq, px, y, D, add, stats);
      stats.setPosition(px + M, y);
      frame(y + 108);
      return;
    }
    frame(detail(y));
  }

  /** Panel für mehrere gewählte Trupps: gemeinsame Befehle, gemeinsam entlassen. */
  private renderGroup() {
    const group = this.multi;
    for (const q of group) {
      if (q.cx === null || q.cy === null) continue;
      this.selG.fillStyle(0xe0c27a, 0.18).fillPoints(cellCorners(q.cx, q.cy), true);
      this.selG.lineStyle(2, 0xe0c27a, 0.95).strokePoints(cellCorners(q.cx, q.cy), true);
    }
    const right = (group[0].cy ?? 0) >= GRID / 2;
    const px = sidePanelX(right, PW);
    const py = PANEL_Y;
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const value = group.reduce((sum, q) => sum + squadValue(q), 0);
    add(fitW(title(this, px + M, py + 8, t('deploy.groupSelected', { n: group.length }), 17, COLOR.gold), IW - 30).setDepth(D + 1));
    add(
      button(
        this,
        px + PW - 18,
        py + 20,
        24,
        24,
        '×',
        () => {
          this.multi = [];
          this.renderSelection();
        },
        { size: 16 },
      ).container,
    ).setDepth(D + 3);
    const sub = add(
      text(this, px + M, py + 32, t('deploy.groupValue', { gold: value }), 13, COLOR.dim, {
        wordWrap: { width: IW },
        lineSpacing: -3,
      }).setDepth(D + 1),
    );
    let y = sub.y + sub.height + 8;
    const stats = add(text(this, px + M, y, '', 13, COLOR.text, { wordWrap: { width: IW }, lineSpacing: -2 }).setDepth(D + 1));
    for (const q of group) this.drawIntent(q, 0);
    y = this.renderOrders(group[0], px, y, D, add, stats, group);
    const back = group.reduce((sum, q) => sum + dismissValue(q, this.run), 0);
    const dis = button(
      this,
      px + PW / 2,
      y + 12,
      IW,
      24,
      this.confirmDismiss ? t('deploy.reallyAll') : t('deploy.dismissGroup', { gold: back }),
      () => {
        if (!this.confirmDismiss) {
          this.confirmDismiss = true;
          this.renderSelection();
          return;
        }
        this.confirmDismiss = false;
        for (const q of group) dismiss(this.run, q);
        this.multi = [];
        this.changed();
      },
      { size: 13, font: 'body' },
    );
    add(dis.container).setDepth(D + 2);
    y += 32;
    stats.setPosition(px + M, y);
    this.frame(px, py, y + 108 - py, COLOR.goldHex, right);
  }

  /** Mehrere Trupps gemeinsam um (dx, dy) Felder verschieben; belegte Ziele tauschen in die frei werdenden Felder. */
  private moveGroup(group: Squad[], dx: number, dy: number): boolean {
    if (dx === 0 && dy === 0) return false;
    const targets = group.map((q) => ({ q, cx: q.cx! + dx, cy: q.cy! + dy }));
    if (targets.some((t) => !isPlayerCell(t.cx, t.cy))) return false;
    const key = (cx: number, cy: number) => cy * GRID + cx;
    const to = new Set(targets.map((t) => key(t.cx, t.cy)));
    const freed = group.filter((q) => !to.has(key(q.cx!, q.cy!))).map((q) => ({ cx: q.cx!, cy: q.cy! }));
    const displaced = this.run.squads.filter((q) => !group.includes(q) && q.cx !== null && to.has(key(q.cx, q.cy!)));
    displaced.forEach((q, i) => {
      q.cx = freed[i].cx;
      q.cy = freed[i].cy;
    });
    for (const t of targets) {
      t.q.cx = t.cx;
      t.q.cy = t.cy;
    }
    return true;
  }

  /** Befehlsseite: Bewegung (mit Unterwahl). Mit `group` für mehrere Trupps. Gibt die Unterkante zurück. */
  private renderOrders(
    sq: Squad,
    px: number,
    y0: number,
    D: number,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    stats: Phaser.GameObjects.Text,
    group?: Squad[],
  ): number {
    const members = group ?? [sq];
    const o = squadOrders(sq);
    const base = ordersText(o) + (this.ordersNote ? `\n${this.ordersNote}` : '');
    this.ordersBase = base;
    const explain = (txt?: string) => stats.setText(txt ?? base).setColor(txt ? COLOR.text : '#d8cdb8');
    explain();
    const done = () => {
      sfx.play('pick');
      this.record();
      this.refreshCamp();
      saveRun(this.run);
      this.renderSquads();
      this.renderSelection();
    };
    const apply = (next: Orders) => {
      for (const q of members) setOrders(this.run, q, next, 'one');
      this.ordersNote = '';
      done();
    };
    const heading = (label: string, yy: number) =>
      add(text(this, px + M, yy, label, 15, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setDepth(D + 1));
    const ROWH = 24;
    const BH = 20;
    const cw = (IW - 6) / 2;
    const cell = (i: number, yy: number) => ({ x: px + M + cw / 2 + (i % 2) * (cw + 6), y: yy + Math.floor(i / 2) * ROWH + BH / 2 });
    let y = y0;

    // Bewegung (Ziel ist immer der nächste Feind)
    heading(t('deploy.movement'), y);
    y += 22;
    const ranged = members.some((q) => unitDef(q.unit).projectile !== 'none');
    const choices = MOVE_CHOICES.filter((m) => m !== 'abstand' || ranged || o.move === 'abstand');
    choices.forEach((m, i) => {
      const c = cell(i, y);
      const b = button(
        this,
        c.x,
        c.y,
        cw,
        BH,
        moveName(m),
        () => {
          if (o.move !== m) apply({ ...o, move: m });
        },
        {
          size: 13,
          font: 'body',
          onHover: (on) => explain(on ? moveText(m) : undefined),
        },
      );
      b.setActive(o.move === m);
      add(b.container).setDepth(D + 2);
    });
    y += Math.ceil(choices.length / 2) * ROWH + 2;
    // Unterwahl nur, wo sie gilt
    const opt = (label: string, x: number, w: number, active: boolean, hint: string, f: () => void) => {
      const b = button(this, x + w / 2, y + BH / 2, w, BH, label, f, {
        size: 12,
        font: 'body',
        onHover: (on) => explain(on ? hint : undefined),
      });
      b.setActive(active);
      add(b.container).setDepth(D + 2);
    };
    const LW = 58;
    const ox = px + M + LW;
    const ow = IW - LW;
    const w2 = (ow - 6) / 2;
    const rowLabel = (s: string) =>
      add(
        text(this, px + M, y + BH / 2, s, 13, COLOR.dim)
          .setOrigin(0, 0.5)
          .setDepth(D + 1),
      );
    if (o.move === 'warten') {
      rowLabel(t('deploy.duration'));
      const w3 = (ow - 12) / 3;
      ([5, 10, 15] as const).forEach((sec, i) => {
        opt(t('deploy.seconds', { n: sec }), ox + i * (w3 + 6), w3, o.wait === sec, moveText('warten', sec), () =>
          apply({ ...o, wait: sec }),
        );
      });
      y += ROWH + 4;
    } else if (o.move === 'flanke') {
      const drawing = this.pathDraw !== null && this.pathDraw.members[0] === members[0];
      const has = !!o.path?.length;
      rowLabel(t('deploy.path'));
      if (drawing) {
        add(fitW(text(this, ox, y + BH / 2, t('deploy.dragOnField'), 12, '#9fbf7a').setOrigin(0, 0.5), w2).setDepth(D + 1));
        opt(t('deploy.cancel'), ox + w2 + 6, w2, false, pathText(), () => {
          this.pathDraw = null;
          this.renderSelection();
        });
      } else {
        opt(t('deploy.auto'), ox, w2, !has, moveText('flanke'), () => {
          if (has) {
            const { path: _p, pathHold: _h, ...rest } = o;
            void _p;
            void _h;
            apply(rest);
          }
        });
        opt(t(has ? 'deploy.redraw' : 'deploy.draw'), ox + w2 + 6, w2, has, pathText(), () => {
          this.pathDraw = { members, pts: null };
          sfx.play('click');
          this.renderSelection();
        });
      }
      y += ROWH + 4;
      if (has && !drawing) {
        rowLabel(t('deploy.atEnd'));
        opt(t('deploy.attack'), ox, w2, !o.pathHold, pathAttackText(), () => {
          if (o.pathHold) {
            const { pathHold: _h, ...rest } = o;
            void _h;
            apply(rest);
          }
        });
        opt(t('deploy.hold'), ox + w2 + 6, w2, !!o.pathHold, pathHoldText(), () => {
          if (!o.pathHold) apply({ ...o, pathHold: true });
        });
        y += ROWH + 4;
      }
    }
    y += 4;
    if (group) return y;
    // Befehle übernehmen
    const sameGear = this.run.squads.filter((s) => sameLoadout(s.unit, sq.unit)).length;
    const sameBase = this.run.squads.filter((s) => s.unit.base === sq.unit.base).length;
    const share = (scope: 'loadout' | 'base', label: string, count: number, hint: string) => {
      const b = button(
        this,
        px + PW / 2,
        y + 11,
        IW,
        22,
        `${label} (${count})`,
        () => {
          const nr = setOrders(this.run, sq, o, scope);
          this.ordersNote = t('deploy.ordersShared', { n: nr });
          done();
        },
        { size: 12, font: 'body', onHover: (on) => explain(on ? hint : undefined) },
      );
      if (count < 2) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
      y += 26;
    };
    share('loadout', t('deploy.shareType'), sameGear, t('deploy.shareTypeHint', { name: this.unitName(sq.unit, this.run.faction) }));
    share(
      'base',
      t('deploy.shareBase', { base: baseLabel(sq.unit.base) }),
      sameBase,
      t('deploy.shareBaseHint', { base: baseLabel(sq.unit.base) }),
    );
    return y + 4;
  }

  /** Zeichnet die Absichten aller Gegner (Bewegung) aufs Feld, solange „Feindpläne“ an ist. */
  private renderPlans() {
    this.planG.clear();
    this.planObjs.forEach((o) => o.destroy());
    this.planObjs = [];
    this.plansBtn.setActive(this.showPlans);
    if (!this.showPlans) return;
    for (const e of this.wave.squads) {
      // Einfaches Vorrücken zeigt schon das Abzeichen; Pfeile nur für besondere Bewegungen.
      if ((e.orders?.move ?? 'vorruecken') !== 'vorruecken') this.drawIntent(e, 1, this.planG, null);
    }
    // Zusammenfassung, damit der Knopf auch ohne besondere Pläne etwas zeigt
    const count = new Map<string, number>();
    const inc = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
    for (const e of this.wave.squads) {
      inc(moveName(e.orders?.move ?? 'vorruecken'));
    }
    const parts = [...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}× ${k}`);
    const plain = count.size === 1 && count.has(moveName('vorruecken'));
    const msg = plain ? t('deploy.plansPlain') : t('deploy.plans', { list: parts.join(' · ') });
    const by = FIELD_BOTTOM + 3;
    this.planObjs.push(
      text(this, W / 2, by, msg, MOBILE ? 19 : 14, '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 4 })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH_UI + 2),
    );
  }

  /** Vorschau auf dem Feld: was der Trupp mit seinem Bewegungsbefehl vorhat. */
  private drawIntent(
    q: { cx: number | null; cy: number | null; unit: Loadout; orders?: Orders },
    side: 0 | 1,
    g: Phaser.GameObjects.Graphics = this.selG,
    labels: Phaser.GameObjects.GameObject[] | null = this.panelObjs,
  ) {
    if (q.cx === null || q.cy === null) return;
    if (this.pathDraw?.members.some((m) => m === q)) return; // wird gerade neu gezeichnet
    const o = q.orders ?? DEFAULT_ORDERS;
    const col = side === 0 ? 0xe0c27a : 0xe0705f;
    const dir = side === 0 ? -1 : 1;
    const wx = q.cx * 2 + 1;
    const wy = q.cy * 2 + 1;
    const front = side === 0 ? 6.4 : 17.6; // vorderste Reihe des Feindes
    const P = (x: number, yy: number) => toScreen(x, yy);
    const arrow = (pts: { x: number; y: number }[], dashed = false) => {
      g.lineStyle(2.5, col, 0.85);
      for (let i = 1; i < pts.length; i++) {
        if (dashed) dashLine(g, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, 7);
        else g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      }
      const a = pts[pts.length - 2];
      const b = pts[pts.length - 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      g.fillStyle(col, 0.9).fillTriangle(
        b.x + Math.cos(ang) * 6,
        b.y + Math.sin(ang) * 6,
        b.x + Math.cos(ang + 2.4) * 8,
        b.y + Math.sin(ang + 2.4) * 8,
        b.x + Math.cos(ang - 2.4) * 8,
        b.y + Math.sin(ang - 2.4) * 8,
      );
    };
    const bar = (x: number, yy: number, half = 1.2) => {
      const a = P(x - half, yy);
      const b = P(x + half, yy);
      g.lineStyle(3, col, 0.9).lineBetween(a.x, a.y, b.x, b.y);
    };
    const label = (s: string, x: number, yy: number, center = false) => {
      if (!labels) return;
      const p = P(x, yy);
      labels.push(
        text(this, center ? p.x : p.x + 10, p.y, s, 13, side === 0 ? '#e0c27a' : '#e0a090', {
          fontStyle: 'italic',
          stroke: '#140e0c',
          strokeThickness: 3,
        })
          .setOrigin(center ? 0.5 : 0, 0.5)
          .setDepth(8990),
      );
    };
    const start = wy + dir * 1.3;
    switch (o.move) {
      case 'halten':
        bar(wx, start);
        break;
      case 'warten':
        arrow([P(wx, start), P(wx, front)], true);
        label(t('deploy.after', { n: o.wait }), wx, start + dir * 1.2);
        break;
      case 'abstand': {
        const d = unitDef(q.unit);
        if (d.projectile === 'none') {
          arrow([P(wx, start), P(wx, front)]);
          break;
        }
        const stop = front - dir * (d.range / 1000 + 1);
        if ((stop - start) * dir > 0.5) arrow([P(wx, start), P(wx, stop)]);
        bar(wx, (stop - start) * dir > 0.5 ? stop + dir * 0.6 : start);
        label(t('deploy.keepsRange'), wx + 1.2, (stop - start) * dir > 0.5 ? stop : start);
        break;
      }
      case 'flanke': {
        if (o.path && o.path.length >= 2) {
          const pts = [P(wx, wy)];
          for (let k = 0; k + 1 < o.path.length; k += 2) pts.push(P(wx + o.path[k] / 1000, wy + o.path[k + 1] / 1000));
          arrow(pts);
          if (o.pathHold) {
            // Haltebalken am Endpunkt
            const ex = wx + o.path[o.path.length - 2] / 1000;
            const ey = wy + o.path[o.path.length - 1] / 1000;
            bar(ex, ey);
            label(t('deploy.holdsHere'), ex + 1.3, ey);
          }
          break;
        }
        const edge = wx < 12 ? 1.2 : 22.8;
        const inward = wx < 12 ? 4 : -4;
        const mid = (front + wy) / 2;
        arrow([P(wx, start), P(edge, wy + dir * 2.5), P(edge, mid), P(edge + inward, front)]);
        break;
      }
      default:
        arrow([P(wx, start), P(wx, front)]);
    }
  }

  private drawRange(d: UnitDef, cx: number, cy: number, side: 0 | 1, rangePct: number) {
    const g = this.selG;
    const c = cellCenter(cx, cy);
    const col = side === 0 ? 0xe0c27a : 0xd0483a;
    g.fillStyle(col, 0.22).fillPoints(cellCorners(cx, cy), true);
    g.lineStyle(2, col, 0.95).strokePoints(cellCorners(cx, cy), true);
    const ring = (rMilli: number, color: number, alpha: number, fill = 0) => {
      const r = rMilli / 1000;
      const hw = r * RX;
      const hh = r * RY;
      if (fill) g.fillStyle(color, fill).fillEllipse(c.x, c.y, hw * 2, hh * 2);
      g.lineStyle(2, color, alpha).strokeEllipse(c.x, c.y, hw * 2, hh * 2);
    };
    // Reichweite ab dem Rand des Trupps (Formation ≈ 1 Feld Radius)
    const reach = Math.trunc((d.range * (d.projectile === 'none' ? 100 : rangePct)) / 100) + d.radius;
    ring(reach + 1000, col, 0.9, 0.07);
    if (d.minRange) ring(d.minRange, 0xd0483a, 0.7);
  }

  // ---------------- Trupps ----------------
  private changed() {
    this.confirmAll = false;
    this.record();
    saveRun(this.run);
    this.renderSquads();
    this.refreshCamp();
    if (this.sel?.squad && !this.run.squads.includes(this.sel.squad)) this.sel = null;
    this.multi = this.multi.filter((q) => this.run.squads.includes(q));
    this.renderSelection();
  }

  private renderSquads() {
    for (const imgs of this.squadGfx.values()) imgs.forEach((i) => i.destroy());
    this.squadGfx.clear();
    for (const s of this.run.squads) {
      if (s.cx === null || s.cy === null) continue;
      const imgs: Phaser.GameObjects.GameObject[] = squadImages(this, this.run.faction, s.unit, s.cx, s.cy, 0, s.hp?.length);
      const d = this.drag?.squad;
      const moving = d === s || (d !== undefined && this.multi.length >= 2 && this.multi.includes(d) && this.multi.includes(s));
      if (moving) (imgs as Phaser.GameObjects.Image[]).forEach((i) => i.setAlpha(0.35));
      const c = cellCenter(s.cx, s.cy);
      const badge = orderBadge(this, c.x, c.y - 30, s.orders);
      if (badge) imgs.push(badge);
      if (this.run.campaign)
        imgs.push(
          ...squadMarks(this, c.x - 22, c.y - 34, {
            leader: s.leader,
            rank: rankOf(s),
            strength: s.hp ? 1000 - missingPermille(s) : undefined,
          }),
        );
      if (s.banner) {
        const fg = this.add.graphics().setDepth(9000 + c.y / 10);
        drawFlag(fg, c.x + 8, c.y - 20, BANNERS[s.banner].color, 30);
        imgs.push(fg);
      }
      this.squadGfx.set(s.id, imgs);
    }
  }

  private squadAt(cx: number, cy: number): Squad | undefined {
    return this.run.squads.find((s) => s.cx === cx && s.cy === cy);
  }

  // ---------------- Eingabe ----------------
  /** Bricht ein angefangenes Ziehen oder einen Rahmen ab (z. B. wenn ein zweiter Finger zoomt). */
  private cancelPointer() {
    this.pending = null;
    this.box = null;
    this.boxG.clear();
    this.hoverG.clear();
    if (this.drag) {
      this.drag.ghost.destroy();
      this.drag = null;
      this.renderSquads();
    }
  }

  /** Punkt des gezeichneten Flankenwegs hinzufügen (Bildschirm → Weltfelder) und die Linie zeigen. */
  private addPathPoint(sx: number, sy: number) {
    const pd = this.pathDraw;
    if (!pd?.pts) return;
    const wpt = toWorld(sx, sy);
    const pt = { x: Math.max(0.3, Math.min(FIELD - 0.3, wpt.x)), y: Math.max(0.3, Math.min(FIELD - 0.3, wpt.y)) };
    const last = pd.pts[pd.pts.length - 1];
    if (pd.pts.length > 1 && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.4) return;
    pd.pts.push(pt);
    const g = this.boxG;
    g.clear();
    g.lineStyle(3, 0xe0c27a, 0.9);
    for (let k = 1; k < pd.pts.length; k++) {
      const a = toScreen(pd.pts[k - 1].x, pd.pts[k - 1].y);
      const b = toScreen(pd.pts[k].x, pd.pts[k].y);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /** Gezeichneten Weg auf höchstens PATH_MAX_POINTS Wegpunkte ausdünnen und als Befehl übernehmen. */
  private finishPath() {
    const pd = this.pathDraw!;
    const pts = pd.pts!;
    this.pathDraw = null;
    this.boxG.clear();
    const seg: number[] = [0];
    for (let k = 1; k < pts.length; k++) seg.push(seg[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
    const len = seg[seg.length - 1];
    if (len < 1.5) {
      this.ordersNote = t('deploy.pathShort');
      this.renderSelection();
      return;
    }
    // Gleichmäßig verteilte Wegpunkte, etwa alle 3 Felder, Ende immer dabei.
    const count = Math.max(1, Math.min(PATH_MAX_POINTS, Math.round(len / 3)));
    const out: { x: number; y: number }[] = [];
    let k = 1;
    for (let i = 1; i <= count; i++) {
      const at = (len * i) / count;
      while (k < seg.length - 1 && seg[k] < at) k++;
      const t = seg[k] === seg[k - 1] ? 1 : (at - seg[k - 1]) / (seg[k] - seg[k - 1]);
      out.push({ x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t });
    }
    const o0 = pts[0];
    const path: number[] = [];
    for (const q of out) path.push(Math.round((q.x - o0.x) * 1000), Math.round((q.y - o0.y) * 1000));
    for (const q of pd.members) setOrders(this.run, q, { ...squadOrders(q), move: 'flanke', path }, 'one');
    this.ordersNote = t('deploy.pathDone');
    sfx.play('pick');
    this.record();
    this.refreshCamp();
    saveRun(this.run);
    this.renderSquads();
    this.renderSelection();
  }

  private setupInput() {
    this.boxG = this.add.graphics().setDepth(DEPTH_FX + 6);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || p.rightButtonDown() || p.middleButtonDown() || this.zc.busy()) return;
      const w = this.zc.world(p);
      if (this.pathDraw) {
        const lead = this.pathDraw.members[0];
        if (lead.cx === null || lead.cy === null || !this.run.squads.includes(lead)) {
          this.pathDraw = null;
          this.renderSelection();
        } else {
          this.pathDraw.pts = [{ x: lead.cx * 2 + 1, y: lead.cy * 2 + 1 }];
          this.addPathPoint(w.x, w.y);
          return;
        }
      }
      const cell = screenToCell(w.x, w.y);
      const s = cell ? this.squadAt(cell.cx, cell.cy) : undefined;
      if (s) this.pending = { squad: s, x: p.x, y: p.y };
      else this.box = { x: w.x, y: w.y, active: false };
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.zc.busy()) return;
      const w = this.zc.world(p);
      if (this.pathDraw?.pts) {
        this.addPathPoint(w.x, w.y);
        return;
      }
      // Rahmen aufziehen (in Weltkoordinaten)
      if (this.box) {
        if (!this.box.active && Math.hypot(w.x - this.box.x, w.y - this.box.y) * this.zc.zoom > 10) {
          this.box.active = true;
          this.info.hide();
        }
        if (this.box.active) {
          const g = this.boxG;
          g.clear();
          g.fillStyle(0xe0c27a, 0.08).fillRect(
            Math.min(w.x, this.box.x),
            Math.min(w.y, this.box.y),
            Math.abs(w.x - this.box.x),
            Math.abs(w.y - this.box.y),
          );
          g.lineStyle(1.5, 0xe0c27a, 0.8).strokeRect(
            Math.min(w.x, this.box.x),
            Math.min(w.y, this.box.y),
            Math.abs(w.x - this.box.x),
            Math.abs(w.y - this.box.y),
          );
        }
        return;
      }
      if (this.pending && !this.drag && Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > 8) {
        const squad = this.pending.squad;
        if (!this.multi.includes(squad)) this.multi = [];
        const ghost = this.add
          .image(w.x, w.y + 10, ensureUnitTexture(this, this.run.faction, squad.unit))
          .setOrigin(0.5, 1)
          .setAlpha(0.85)
          .setDepth(DEPTH_FX + 5);
        ghost.setScale(Math.min(0.9, 50 / ghost.height));
        this.drag = { squad, ghost };
        this.info.hide();
        this.renderSquads();
      }
      const cell = screenToCell(w.x, w.y);
      this.hoverG.clear();
      if (this.drag) {
        this.drag.ghost.setPosition(w.x, w.y + 10);
        if (cell) {
          const d = this.drag.squad;
          const group = this.multi.length >= 2 ? this.multi : [d];
          const dx = cell.cx - d.cx!;
          const dy = cell.cy - d.cy!;
          const ok = group.every((q) => isPlayerCell(q.cx! + dx, q.cy! + dy));
          for (const q of group) {
            const tc = cellCorners(q.cx! + dx, q.cy! + dy);
            this.hoverG.fillStyle(ok ? 0x7fbf5a : 0xd0483a, 0.25).fillPoints(tc, true);
            this.hoverG.lineStyle(2, ok ? 0x9fdf7a : 0xd0483a, 0.8).strokePoints(tc, true);
          }
        }
        return;
      }
      if (!cell) return;
      const own = this.squadAt(cell.cx, cell.cy);
      const foe = this.wave.squads.some((s) => s.cx === cell.cx && s.cy === cell.cy);
      this.hoverG.lineStyle(2, foe ? 0xd0483a : COLOR.goldHex, own || foe ? 0.9 : 0.35).strokePoints(cellCorners(cell.cx, cell.cy), true);
    });

    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.zc.busy()) {
        this.cancelPointer();
        return;
      }
      const w = this.zc.world(p);
      if (this.pathDraw?.pts) {
        this.addPathPoint(w.x, w.y);
        this.finishPath();
        return;
      }
      const pend = this.pending;
      this.pending = null;
      const box = this.box;
      this.box = null;
      this.boxG.clear();
      if (box?.active) {
        // Alle eigenen Trupps im Rahmen wählen
        const x0 = Math.min(box.x, w.x),
          x1 = Math.max(box.x, w.x);
        const y0 = Math.min(box.y, w.y),
          y1 = Math.max(box.y, w.y);
        const inside = this.run.squads.filter((q) => {
          if (q.cx === null || q.cy === null) return false;
          const c = cellCenter(q.cx, q.cy);
          return c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1;
        });
        this.confirmDismiss = false;
        this.multi = inside.length >= 2 ? inside : [];
        this.sel = inside.length === 1 ? { side: 0, squad: inside[0] } : null;
        if (inside.length) sfx.play('click');
        this.renderSelection();
        return;
      }
      if (this.drag) {
        const { squad, ghost } = this.drag;
        ghost.destroy();
        this.drag = null;
        this.hoverG.clear();
        const cell = screenToCell(w.x, w.y);
        if (this.multi.length >= 2 && this.multi.includes(squad)) {
          if (cell && this.moveGroup(this.multi, cell.cx - squad.cx!, cell.cy - squad.cy!)) sfx.play('pick');
          this.changed();
          return;
        }
        if (cell && isPlayerCell(cell.cx, cell.cy)) {
          const other = this.squadAt(cell.cx, cell.cy);
          if (other && other !== squad) {
            other.cx = squad.cx;
            other.cy = squad.cy;
          }
          squad.cx = cell.cx;
          squad.cy = cell.cy;
          sfx.play('pick');
        }
        this.confirmDismiss = false;
        this.sel = { side: 0, squad };
        this.changed();
        return;
      }
      if (over.length > 0) return;
      const cell = screenToCell(w.x, w.y);
      this.confirmDismiss = false;
      const shift = (p.event as MouseEvent | undefined)?.shiftKey === true;
      if (!cell) {
        this.sel = null;
        this.multi = [];
        this.info.hide();
        this.renderSelection();
        return;
      }
      const own = pend?.squad ?? this.squadAt(cell.cx, cell.cy);
      const foe = this.wave.squads.find((s) => s.cx === cell.cx && s.cy === cell.cy);
      if (own && shift) {
        // Umschalt+Klick: zur Auswahl hinzufügen oder entfernen
        const cur = this.multi.length ? [...this.multi] : this.sel?.squad ? [this.sel.squad] : [];
        const next = cur.includes(own) ? cur.filter((q) => q !== own) : [...cur, own];
        this.info.hide();
        this.multi = next.length >= 2 ? next : [];
        this.sel = next.length === 1 ? { side: 0, squad: next[0] } : null;
        sfx.play('click');
      } else if (own) {
        this.info.hide();
        this.multi = [];
        this.sel = { side: 0, squad: own };
        sfx.play('click');
      } else if (foe) {
        this.info.hide();
        this.multi = [];
        this.sel = { side: 1, enemy: foe };
        sfx.play('click');
      } else {
        this.sel = null;
        this.multi = [];
        this.info.show(cell.cx, cell.cy, p.x, p.y);
      }
      this.renderSelection();
    });
  }
}
