// Feldlager: Trupps anwerben, ausrüsten, aufstellen. Danach in die Schlacht.
import Phaser from 'phaser';
import { addWeather } from '../gfx/atmosphere';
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
  battleWave, campaignShort, healAll, healCost, heal, missingPermille, rankOf, RANK_NAMES, RIVAL_ID, carryBanner, MAX_CARRIED,
  BOSS_RULES, BOSS_RULE_TEXT, nodeAt,
} from '../game/campaign';
import { BANNERS, CONDITIONS, type BannerId } from '../sim/effects';
import { ensureUnitTexture } from '../gfx/unitArt';
import { terrainInfo } from '../gfx/terrainView';
import { dashLine, drawGuardLink, GROUP_COLORS, groupBanner, orderBadge } from '../gfx/orderIcons';
import {
  DEFAULT_ORDERS, ENEMY_ROWS, FIELD, PATH_MAX_POINTS, GROUP_FLAGS, GRID, PLAYER_ROWS, TARGET_ORDERS, type Orders, type SquadPlacement,
} from '../sim/types';
import { TERRAIN, type TerrainId } from '../sim/terrain';
import {
  BASE_ORDER, BASES, OFFHAND_PCT, RANGED_ORDER, SHIELD_RANGED_PCT, WEAPON_ORDER, WEAPONS, armorLabel, armorsFor, canShield, fmtFields,
  loadoutCost, loadoutLongName, loadoutName, meleeName, offhandsFor, unitDef, type BaseType, type Faction, type Loadout, type UnitDef, type WeaponId,
} from '../sim/units';
import { archetypeOf, ARCHETYPES } from '../game/archetypes';
import { autoPlace } from '../game/autoplace';
import {
  baseCost, changeCost, changeLoadout, disbandGroup, dismiss, dismissAll, dismissValue, duplicate, formGroup,
  groupMembers, groupOrders, isPlayerCell, leaveGroup, loadRun, maxSquads, recruit, recruitArchetype, recruitPrice, duplicatePrice, squadValue, nextLoadout, saveRun, sameLoadout, setGroupOrders, setGuard,
  setOrders, squadOrders, type RunState, type Squad,
} from '../game/run';
import { currentWave, type Wave } from '../game/waves';
import { PATH_TEXT, GROUP_LABEL, groupShort, GROUP_TRIGGER_TEXT, GUARD_TEXT, MOVE_CHOICE_LABEL, MOVE_CHOICES, moveChoice, MOVE_LABEL, ordersShort, ordersText, PREFER_TEXT, STRICT_TEXT, TARGET_LABEL, type MoveChoice } from '../game/orderText';

const BASE_LABEL: Record<BaseType, string> = { fuss: 'Fußtruppen', reiter: 'Reiter', geraet: 'Kriegsgerät' };


/** Eine Zeile der Waffentabelle im Truppprofil. */
interface ProfRow { label: string; name: string; dps: number; reach: number; range: string }
/** Werte eines Trupps für das Profil (Leben und Schaden mit Veteranenbonus). */
export interface Profile { n: number; hp: number; armor: number; speed: number; rows: ProfRow[]; extras: string[] }

const num = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });

function profRow(label: string, name: string, w: { damage: number; cooldown: number; range: number; minRange: number }, k: number): ProfRow {
  const range = w.minRange > 0 ? `${fmtFields(w.minRange)}–${fmtFields(w.range)} Felder` : `${fmtFields(w.range)} Felder`;
  return { label, name, dps: (w.damage * k * 20) / 100 / w.cooldown, reach: w.range, range };
}

export function profileOf(d: UnitDef, l: Loadout, vet = 0): Profile {
  const k = 100 + vet;
  const rows: ProfRow[] = [];
  if (l.base === 'geraet') {
    rows.push(profRow('Maschine', WEAPONS[l.weapon].name, WEAPONS[l.weapon], k));
    if (d.melee) rows.push(profRow('Nahkampf', 'Mannschaft', d.melee, k));
  } else {
    rows.push(profRow('Nahkampf', meleeName(l), l.ranged && d.melee ? d.melee : d, k));
    rows.push(l.ranged ? profRow('Fernkampf', WEAPONS[l.ranged].name, WEAPONS[l.ranged], k) : { label: 'Fernkampf', name: 'keine', dps: 0, reach: 0, range: '' });
  }
  // Nur Boni gegen Grundtypen, je Waffe
  const extras: string[] = [];
  const bonusText = (bv: Partial<Record<BaseType, number>>) => BASE_ORDER.filter((b) => (bv[b] ?? 100) !== 100)
    .map((b) => `${bv[b]! > 100 ? '+' : ''}${bv[b]! - 100} % gegen ${BASE_LABEL[b]}`);
  const meleeAtk = l.ranged && d.melee ? d.melee : l.base === 'geraet' ? null : d;
  const parts: [string, Partial<Record<BaseType, number>>, number][] = l.base === 'geraet'
    ? [['Maschine', WEAPONS[l.weapon].bonusVs, WEAPONS[l.weapon].splash]]
    : [['Nahkampf', meleeAtk!.bonusVs, meleeAtk!.splash], ...(l.ranged ? [['Fernkampf', WEAPONS[l.ranged].bonusVs, WEAPONS[l.ranged].splash] as [string, Partial<Record<BaseType, number>>, number]] : [])];
  for (const [label, bv, splash] of parts) {
    const t = [...(splash ? ['Flächenschaden'] : []), ...bonusText(bv)];
    if (t.length) extras.push(`${label}: ${t.join(', ')}`);
  }
  if (l.ranged && WEAPONS[l.ranged].move) extras.push(`Bewegung: ${WEAPONS[l.ranged].move}`);
  if (l.offhand) extras.push(`Zweitwaffe: +${Math.trunc((WEAPONS[l.offhand].damage * OFFHAND_PCT) / 100)} Schaden je Hieb`);
  if (l.shield) extras.push(`Schild: −${100 - SHIELD_RANGED_PCT} % Schaden durch Fernkampf`);
  if (vet) extras.push(`Veteranen: +${vet} % Leben und Schaden`);
  return { n: d.squadSize, hp: Math.trunc((d.hp * k) / 100), armor: d.armor, speed: d.speed * 20, rows, extras };
}

interface Sel {
  side: 0 | 1;
  squad?: Squad;
  enemy?: SquadPlacement;
}

/** Fenster liegen immer über der Aufstellungszone des Gegners (rechts), damit das eigene Heer frei bleibt. */
function sidePanelX(_right: boolean, w: number): number {
  const zoneRight = toScreen(0, 0).x; // rechte Kante der feindlichen Zone
  return Math.max(6, Math.min(W - 6, zoneRight + 8) - w);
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
  private recruitBtns: [BaseType, Button][] = [];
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
  private panelRect: { px: number; py: number; PW: number; PH: number; right: boolean } | null = null;
  private dismissAllBtn!: Button;
  private healAllBtn: Button | null = null;
  private moreObjs: (Phaser.GameObjects.Container | Phaser.GameObjects.Graphics)[] = [];
  private tab: 'equip' | 'orders' = 'equip';
  /** Leibwache wählen: der nächste Klick auf einen eigenen Trupp macht ihn zum Schützling. */
  private pickGuard: Squad | null = null;
  /** Flankenweg zeichnen: Trupps, die den Weg bekommen, und die Punkte (Weltfelder) beim Ziehen. */
  private pathDraw: { members: Squad[]; pts: { x: number; y: number }[] | null } | null = null;
  private linkG!: Phaser.GameObjects.Graphics;
  private ordersNote = '';
  private noteFor: Squad | null = null;

  constructor() { super('Deploy'); }

  create() {
    sfx.music('menu');
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    if (run.campaign && !run.campaign.target) { this.scene.start(run.campaign.won ? 'Menu' : 'Map'); return; }
    this.run = run;
    this.squadGfx.clear();
    this.pending = null;
    this.drag = null;
    this.sel = null;
    this.panelObjs = [];
    this.recruitBtns = [];
    this.archBtn = null;
    this.healAllBtn = null;
    this.confirmDismiss = false;
    this.confirmAll = false;
    this.multi = [];
    this.box = null;
    this.undoStack = [];
    this.lastState = '';
    this.pickGuard = null;
    this.pathDraw = null;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.input.mouse?.disableContextMenu();

    this.wave = battleWave(run, currentWave);
    // Trupps ohne Platz (z. B. aus altem Spielstand) aufstellen
    if (run.squads.some((s) => s.cx === null)) { autoPlace(run); saveRun(run); }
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
    this.linkG = this.add.graphics().setDepth(-18800);
    this.hoverG = this.add.graphics().setDepth(-18900);
    this.planG = this.add.graphics().setDepth(-18780);
    this.planObjs = [];

    // Gegner
    for (const sq of this.wave.squads) {
      const eimgs = squadImages(this, run.enemyFaction, sq.unit, sq.cx, sq.cy, 1);
      const c = cellCenter(sq.cx, sq.cy);
      if (sq.arrive) {
        (eimgs as Phaser.GameObjects.Image[]).forEach((i) => i.setAlpha(0.35));
        text(this, c.x, c.y - 44, `+${Math.round(sq.arrive / 20)} s`, 13, '#e0705f').setOrigin(0.5).setDepth(9000 + c.y / 10);
      }
      if (sq.banner) drawFlag(this.add.graphics().setDepth(9000 + c.y / 10), c.x + 8, c.y - 20, BANNERS[sq.banner].color, 30, true);
      if (sq.id === RIVAL_ID) squadMarks(this, c.x - 22, c.y - 34, { rival: true });
      orderBadge(this, c.x, c.y - 30, sq.orders);
      if (sq.group) groupBanner(this, c.x + 22, c.y - 34, sq.group);
      const ward = sq.guard !== undefined ? this.wave.squads.find((w) => w.id === sq.guard) : undefined;
      if (ward) {
        const w = cellCenter(ward.cx, ward.cy);
        drawGuardLink(this.add.graphics().setDepth(-18800), c.x, c.y, w.x, w.y, 0xd0483a);
      }
    }

    // Bedingung und Sonderregel der Bossschlacht oben anzeigen
    const notes: string[] = [];
    if (this.wave.condition) { const cd = CONDITIONS[this.wave.condition]; notes.push(`${cd.icon} ${cd.name}: ${cd.text}`); }
    const cc = run.campaign;
    if (cc?.target && nodeAt(cc, cc.target[0], cc.target[1]).t === 'boss') notes.push(BOSS_RULE_TEXT[BOSS_RULES[cc.region]]);
    if (notes.length) text(this, W / 2, 8, notes.join('   ·   '), MOBILE ? 17 : 14, '#a8d8f0', { backgroundColor: '#0a0c10cc', padding: { x: 10, y: 4 } }).setOrigin(0.5, 0).setDepth(DEPTH_FX + 12);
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
    const next = (w: number) => { const cx = x + w / 2; x += w + 8; return cx; };
    // Welle, Gold, Heer
    const infoW = M ? 128 : 132;
    if (run.campaign) title(this, x, T + 4, campaignShort(run), M ? 17 : 15);
    else title(this, x, T + 4, `Welle ${run.wave}`, M ? 19 : 17);
    uiIcon(this, 'gold', x + 8, T + (M ? 38 : 33), M ? 20 : 17);
    this.goldText = title(this, x + (M ? 21 : 19), T + (M ? 27 : 24), '', M ? 18 : 15, '#e0c27a');
    this.armyText = text(this, x, T + (M ? 50 : 43), '', M ? 13 : 11, COLOR.dim);
    next(infoW);
    if (run.archetypes) {
      // Archetypen-Modus: ein Knopf öffnet die Liste der festen Trupps
      const bw = 3 * (M ? 96 : 86) + 16;
      this.archBtn = button(this, next(bw), yc, bw, h, '', () => this.showArchetypePicker(), { size: 14 });
      const t1 = this.add.text(0, -h / 4 + 1, 'Anwerben ▸', { fontFamily: '"Cinzel", serif', fontSize: M ? '19px' : '16px', fontStyle: '700', color: COLOR.gold, stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
      const t2 = this.add.text(0, h / 4, `${ARCHETYPES.length} Archetypen`, { fontFamily: '"EB Garamond", serif', fontSize: M ? '15px' : '12px', fontStyle: '600', color: COLOR.text }).setOrigin(0.5);
      this.archBtn.container.addAt([t1, t2], 2);
    }
    if (!run.archetypes) BASE_ORDER.forEach((b) => {
      const bw = M ? 96 : 86;
      const btn = button(this, next(bw), yc, bw, h, '', () => this.recruit(b), { size: 13 });
      const icon = this.add.image(-bw / 2 + 4, h / 2 - 3, ensureUnitTexture(this, run.faction, { base: b, weapon: BASES[b].defaultWeapon, armor: 'leicht' }))
        .setOrigin(0, 1);
      icon.setScale(Math.min(0.6, (h - 10) / icon.height, 22 / icon.width));
      const label = this.add.text(12, 0, `${BASES[b].name}\n${baseCost(b)} Gold`, {
        fontFamily: '"EB Garamond", serif', fontSize: M ? '15px' : '12px', color: COLOR.text, align: 'center', lineSpacing: -4,
        fontStyle: M ? '600' : 'normal',
      }).setOrigin(0.5);
      btn.container.addAt([icon, label], 2);
      this.recruitBtns.push([b, btn]);
    });
    const fs = M ? 17 : 14;
    const aw = M ? 122 : 110;
    button(this, next(aw), yc, aw, h, 'Aufstellen', () => { autoPlace(this.run, true); this.changed(); }, { size: fs });
    const uw = M ? 96 : 86;
    this.undoBtn = button(this, next(uw), yc, uw, h, 'Zurück', () => this.undo(), { size: fs });
    const pw = M ? 132 : 116;
    this.plansBtn = button(this, next(pw), yc, pw, h, 'Feindpläne', () => {
      this.showPlans = !this.showPlans;
      this.renderPlans();
    }, { size: fs, onHover: (on) => { this.planHint?.setVisible(on); } });
    this.planHint = text(this, W / 2, FIELD_BOTTOM - (M ? 70 : 50), 'Zeigt besondere Gegnerpläne: Pfeil = Umgehung oder Abstand, Balken = hält die Stellung, Kreis = lauert oder verfolgt, Rahmen = Verband.\nBefehlsabzeichen über den Trupps: Bewegung und bevorzugtes Ziel.',
      M ? 18 : 14, COLOR.text, { align: 'center', backgroundColor: '#0d0a0acc', padding: { x: 10, y: 6 } }).setOrigin(0.5, 1).setDepth(DEPTH_UI + 20).setVisible(false);
    // Gegner: Knopf mit Gold und Trupps, öffnet die Liste mit Befehlen
    const ew = M ? 150 : 150;
    const w = this.wave;
    const vet = w.squads[0]?.vet ?? 0;
    const eb = button(this, next(ew), yc, ew, h, '', () => this.showEnemyList(), { size: 14 });
    const t1 = this.add.text(0, -h / 4 + 1, 'Gegner ▸', { fontFamily: '"Cinzel", serif', fontSize: M ? '17px' : '14px', fontStyle: '700', color: '#e0a090', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    const t2 = this.add.text(0, h / 4, `${w.budget} Gold · ${w.squads.length} Trupps${vet ? ` · +${vet} %` : ''}`, {
      fontFamily: '"EB Garamond", serif', fontSize: M ? '14px' : '12px', fontStyle: '600', color: vet ? COLOR.bad : COLOR.text,
    }).setOrigin(0.5);
    eb.container.addAt([t1, t2], 2);
    // Kampagne: alle Trupps auffüllen und heilen (kostet Gold)
    if (run.campaign) {
      const hw = M ? 140 : 124;
      this.healAllBtn = button(this, next(hw), yc, hw, h, 'Alle heilen', () => {
        const cost = this.healAllCost();
        if (cost <= 0 || this.run.gold < cost) return;
        this.run.gold -= cost;
        healAll(this.run);
        sfx.play('pick');
        this.changed();
      }, { size: fs });
    }
    // Mehr: Alle entlassen, Hilfe, Ton, Hauptmenü
    const mw = M ? 64 : 52;
    const mx = next(mw);
    button(this, mx, yc, mw, h, '☰', () => this.toggleMore(), { size: M ? 24 : 20, font: 'body' });
    this.buildMore(mx, T);
    this.fight = button(this, (x + W - 12) / 2, yc, W - 12 - x, h, 'Zum Kampf!', () => {
      if (!this.run.squads.length) return;
      saveRun(this.run);
      fadeTo(this, 'Battle');
    }, { primary: true, size: M ? 22 : 18 });
    this.input.keyboard?.on('keydown-Z', (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey) this.undo(); });
    this.input.keyboard?.on('keydown-ESC', () => { this.pathDraw = null; this.multi = []; this.sel = null; this.moreObjs.forEach((o) => o.setVisible(false)); this.renderSelection(); });
    this.lastState = this.snapshot();
    this.refreshCamp();
  }

  /** Kleines Menü über dem ☰-Knopf: selten gebrauchte Befehle. */
  private buildMore(mx: number, T: number) {
    const M = MOBILE;
    const bw = M ? 230 : 190;
    const bh = M ? 52 : 36;
    const n = 4;
    const PH = n * (bh + 8) + 8;
    const px = Math.min(W - 8 - bw - 16, mx - (bw + 16) / 2);
    const py = T - PH - 6;
    const bg = panel(this, px, py, bw + 16, PH, 0.97).setDepth(DEPTH_UI + 30);
    const cx = px + 8 + bw / 2;
    const at = (i: number) => py + 8 + bh / 2 + i * (bh + 8);
    const fs = M ? 18 : 15;
    const close = () => this.moreObjs.forEach((o) => o.setVisible(false));
    this.dismissAllBtn = button(this, cx, at(0), bw, bh, 'Alle entlassen', () => {
      if (!this.run.squads.length) return;
      if (!this.confirmAll) { this.confirmAll = true; this.refreshCamp(); return; }
      this.confirmAll = false;
      dismissAll(this.run);
      sfx.play('pick');
      this.sel = null;
      close();
      this.changed();
    }, { size: fs });
    const help = button(this, cx, at(1), bw, bh, 'Hilfe', () => { close(); openHelp(this); }, { size: fs });
    const soundLabel = () => (sfx.muted ? 'Ton an' : 'Ton aus');
    const snd = button(this, cx, at(2), bw, bh, soundLabel(), () => { sfx.toggleMute(); sfx.play('click'); }, { size: fs });
    const off = sfx.onMuteChange(() => snd.setLabel(soundLabel()));
    this.events.once('shutdown', off);
    const menu = button(this, cx, at(3), bw, bh, 'Hauptmenü', () => fadeTo(this, 'Menu'), { size: fs });
    this.moreObjs = [bg, this.dismissAllBtn.container, help.container, snd.container, menu.container];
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
    return JSON.stringify({ gold: r.gold, nextId: r.nextId, squads: r.squads, groups: r.groups ?? {} });
  }

  /** Merkt sich den Zustand vor der letzten Änderung. */
  private record() {
    const cur = this.snapshot();
    if (cur === this.lastState) return;
    this.undoStack.push(this.lastState);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.lastState = cur;
  }

  private undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    const st = JSON.parse(prev) as { gold: number; nextId: number; squads: Squad[]; groups?: RunState['groups'] };
    this.run.groups = st.groups ?? {};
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
    this.goldText.setText(`${run.gold} Gold`);
    const value = run.squads.reduce((s, q) => s + squadValue(q), 0);
    this.armyText.setText(`${run.squads.length}/${maxSquads(this.run)} Trupps · Wert ${value}`);
    for (const [b, btn] of this.recruitBtns) btn.setEnabled(run.gold >= baseCost(b) && run.squads.length < maxSquads(this.run));
    this.archBtn?.setEnabled(run.squads.length < maxSquads(this.run) && ARCHETYPES.some((a) => recruitPrice(run, a) <= run.gold));
    this.fight.setEnabled(run.squads.length > 0);
    this.undoBtn.setEnabled(this.undoStack.length > 0);
    const back = run.squads.reduce((sum, q) => sum + dismissValue(q, run), 0);
    this.dismissAllBtn.setLabel(this.confirmAll ? `Wirklich? +${back}g` : 'Alle entlassen');
    this.dismissAllBtn.setEnabled(run.squads.some((q) => !q.leader));
    if (this.healAllBtn) {
      const hc = this.healAllCost();
      this.healAllBtn.setLabel(hc > 0 ? `Alle heilen ${hc}g` : 'Alle gesund');
      this.healAllBtn.setEnabled(hc > 0 && run.gold >= hc);
    }
  }

  private recruit(b: BaseType) {
    if (this.run.squads.length >= maxSquads(this.run)) return;
    const sq = recruit(this.run, b);
    if (!sq) return;
    autoPlace(this.run);
    sfx.play('pick');
    this.confirmDismiss = false;
    this.sel = { side: 0, squad: sq };
    this.info.hide();
    this.changed();
  }

  /** Handy: Übersicht über das gegnerische Heer als Fenster. */
  private showEnemyList() {
    this.clearPanel();
    this.selG.clear();
    this.sel = null;
    this.multi = [];
    // nach Ausrüstung und Befehl zusammengefasst, damit man gezielt kontern kann
    const byKey = new Map<string, { l: Loadout; n: number; ord: string }>();
    for (const e of this.wave.squads) {
      const ord = `${e.orders ? ordersShort(e.orders) : 'Nächster · Vorrücken'}${e.group ? ` · Verband ${e.group}` : ''}${e.guard !== undefined ? ' · Leibwache' : ''}`;
      const k = `${loadoutLongName(e.unit)}|${ord}`;
      const g = byKey.get(k);
      if (g) g.n++; else byKey.set(k, { l: e.unit, n: 1, ord });
    }
    const all = [...byKey.values()].sort((a, b) => b.n * loadoutCost(b.l) - a.n * loadoutCost(a.l));
    const list = all.slice(0, 11);
    const PW = 560;
    const ROW = 46;
    const PH = 92 + list.length * ROW;
    const px = sidePanelX(true, PW);
    const py = Math.max(8, (PANEL_TOP - PH) / 2);
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, COLOR.bloodHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    const w = this.wave;
    add(title(this, px + 16, py + 10, 'Gegner', 18, '#e0a090').setDepth(D + 1));
    const vet = w.squads[0]?.vet ?? 0;
    add(text(this, px + 16, py + 36, `${w.budget} Gold · ${w.squads.length} Trupps${vet ? ` · Veteranen +${vet} %` : ''} · Feind antippen: Werte und Plan`, 13, vet ? COLOR.bad : COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => this.renderSelection(), { size: 16 }).container).setDepth(D + 3);
    list.forEach((e, i) => {
      const y = py + 62 + i * ROW;
      const img = add(this.add.image(px + 34, y + 36, ensureUnitTexture(this, this.run.enemyFaction, e.l)).setOrigin(0.5, 1).setFlipX(true).setDepth(D + 1));
      img.setScale(Math.min(0.6, 28 / img.height, 34 / img.width));
      add(text(this, px + 62, y + 2, `${e.n}×  ${this.unitName(e.l, this.run.enemyFaction)}`, 15, COLOR.text).setDepth(D + 1));
      add(text(this, px + 62, y + 22, e.ord, 13, '#e0a090', { fontStyle: 'italic' }).setDepth(D + 1));
    });
    if (all.length > list.length) add(text(this, px + PW - 16, py + PH - 22, `+${all.length - list.length} weitere`, 13, COLOR.dim).setOrigin(1, 0).setDepth(D + 1));
    this.panelRect = { px, py, PW, PH, right: false };
    this.finishPanel();
  }

  /** Name eines Trupps: im Archetypen-Modus der Name des Archetyps. */
  private unitName(l: Loadout, f: Faction): string {
    const a = this.run.archetypes ? archetypeOf(l) : undefined;
    return a ? a.name[f] : loadoutLongName(l);
  }

  /** Archetypen-Modus: Liste der festen Trupps zum Anwerben. */
  private showArchetypePicker() {
    this.clearPanel();
    this.selG.clear();
    this.sel = null;
    this.multi = [];
    const f = this.run.faction;
    const PW = 520;
    const ROW = 50;
    const PH = 70 + ARCHETYPES.length * ROW;
    const px = sidePanelX(true, PW);
    const py = Math.max(8, (PANEL_TOP - PH) / 2);
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, COLOR.goldHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    add(title(this, px + 16, py + 10, 'Anwerben', 18, COLOR.gold).setDepth(D + 1));
    add(text(this, px + 16, py + 36, `${this.run.gold} Gold · ${this.run.squads.length}/${maxSquads(this.run)} Trupps · Antippen wirbt einen Trupp an`, 13, COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => this.renderSelection(), { size: 16 }).container).setDepth(D + 3);
    ARCHETYPES.forEach((a, i) => {
      const y = py + 62 + i * ROW;
      const cost = recruitPrice(this.run, a);
      const ok = this.run.gold >= cost && this.run.squads.length < maxSquads(this.run);
      const b = button(this, px + PW / 2, y + ROW / 2 - 2, PW - 20, ROW - 6, '', () => {
        if (!ok || !recruitArchetype(this.run, a)) return;
        autoPlace(this.run);
        sfx.play('pick');
        this.changed();
        this.showArchetypePicker();
      }, { size: 13 });
      b.setEnabled(ok);
      const img = this.add.image(-PW / 2 + 34, ROW / 2 - 6, ensureUnitTexture(this, f, a.unit)).setOrigin(0.5, 1);
      img.setScale(Math.min(0.6, 34 / img.height, 40 / img.width));
      const t1 = this.add.text(-PW / 2 + 62, -ROW / 2 + 5, `${a.name[f]}  `, { fontFamily: '"Cinzel", serif', fontSize: '15px', fontStyle: '700', color: ok ? COLOR.gold : COLOR.dim });
      const t2 = this.add.text(-PW / 2 + 62, 1, `Stark: ${a.strong} · Schwach: ${a.weak}`, { fontFamily: '"EB Garamond", serif', fontSize: '13px', color: COLOR.text });
      const t3 = this.add.text(PW / 2 - 24, 0, `${cost} Gold`, { fontFamily: '"Cinzel", serif', fontSize: '14px', fontStyle: '700', color: ok ? '#e0c27a' : COLOR.bad }).setOrigin(1, 0.5);
      const t4 = this.add.text(t1.x + t1.width, -ROW / 2 + 8, a.desc, { fontFamily: '"EB Garamond", serif', fontSize: '12px', fontStyle: 'italic', color: COLOR.dim });
      b.container.addAt([img, t1, t4, t2, t3], 2);
      add(b.container).setDepth(D + 2);
    });
    this.panelRect = { px, py, PW, PH, right: true };
    this.finishPanel();
  }

  // ---------------- Auswahl und Ausrüstung ----------------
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
    const k = Math.min(MOBILE_PANEL_SCALE, (PANEL_TOP - top - 4) / r.PH, (W * 0.62) / r.PW);
    const tx = sidePanelX(r.right, r.PW * k);
    const ty = top;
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
    if (this.multi.length >= 2) { this.renderGroup(); return; }
    const sel = this.sel;
    if (!sel) return;
    if (this.run.archetypes) this.tab = 'orders'; // Archetypen: kein freies Ausrüsten
    const l = sel.squad ? sel.squad.unit : sel.enemy!.unit;
    const cx = sel.squad ? sel.squad.cx! : sel.enemy!.cx;
    const cy = sel.squad ? sel.squad.cy! : sel.enemy!.cy;
    const vet = sel.enemy?.vet ?? (sel.squad && this.run.campaign ? [0, 10, 20][rankOf(sel.squad)] : 0);
    const d = unitDef(l);
    const tId = this.terrainAt(cx, cy);
    this.drawRange(d, cx, cy, sel.side, TERRAIN[tId].rangePct);

    // Panel auf die Seite, die dem Trupp gegenüberliegt
    const PW = 460;
    const right = cy >= GRID / 2;
    const px = sidePanelX(right, PW);
    const enemy = sel.side === 1;
    const weapons = enemy ? [] : WEAPON_ORDER[l.base];
    const rangedList: (WeaponId | null)[] = enemy || !RANGED_ORDER[l.base].length ? [] : [null, ...RANGED_ORDER[l.base]];
    const COLS = 3;
    const rows = (k: number) => Math.ceil(k / COLS);
    const ROW = 24;
    const section = (k: number) => (k ? 16 + rows(k) * ROW + 3 : 0);
    const ordersTab = !enemy && this.tab === 'orders';
    const enemyExtra = enemy ? (sel.enemy!.group ? 20 : 0) + (sel.enemy!.guard !== undefined ? 20 : 0) : 0;
    const offList: (WeaponId | null)[] = enemy ? [] : offhandsFor(l.base, l.weapon);
    if (offList.length) offList.unshift(null);
    const PH = enemy ? 212 + enemyExtra : ordersTab ? 434
      : 198 + section(weapons.length) + section(rangedList.length) + section(offList.length) + 16 + 22 + 12;
    const py = Math.max(8, Math.min(40, PANEL_TOP - 4 - PH));
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, enemy ? COLOR.bloodHex : COLOR.goldHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    this.panelRect = { px, py, PW, PH, right };
    const blocker = add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    void blocker;
    const faction = enemy ? this.run.enemyFaction : this.run.faction;
    const icon = add(this.add.image(px + 36, py + 60, ensureUnitTexture(this, faction, l)).setOrigin(0.5, 1).setDepth(D + 1).setFlipX(enemy));
    icon.setScale(Math.min(0.9, 50 / icon.height, 54 / icon.width));
    add(title(this, px + 70, py + 10, (this.run.archetypes && archetypeOf(l)?.name[enemy ? this.run.enemyFaction : this.run.faction]) || (l.base === 'geraet' ? WEAPONS[l.weapon].name : BASES[l.base].name), 19, enemy ? '#d0483a' : COLOR.gold).setDepth(D + 1));
    const sub = l.base === 'geraet' ? `Kriegsgerät · ${armorLabel(l.base, l.armor)}` : loadoutName(l);
    const csq = !enemy && this.run.campaign ? sel.squad! : null;
    if (csq) {
      const size = d.squadSize;
      const alive = csq.hp ? csq.hp.length : size;
      const pct = Math.round((1000 - missingPermille(csq)) / 10);
      add(text(this, px + 70, py + 38, `${csq.leader ? 'Anführer · ' : ''}${RANK_NAMES[rankOf(csq)]}${vet ? ` (+${vet} %)` : ''} · ${alive}/${size} Figuren · Kraft ${pct} %`, 14, pct < 100 ? '#e0a060' : COLOR.dim).setDepth(D + 1));
      const cost = healCost(csq);
      // Banner tragen: durchschalten (keins → eigene Banner), höchstens drei werden getragen.
      const owned = this.run.campaign!.banners ?? [];
      if (owned.length) {
        const cur = csq.banner ?? null;
        const bb = button(this, px + PW - 52 - 110 - 72, py + 22, 136, 24, cur ? `⚑ ${BANNERS[cur].name}` : '⚑ kein Banner', () => {
          const list: (BannerId | null)[] = [null, ...owned];
          let k = list.indexOf(cur);
          for (let tries = 0; tries < list.length; tries++) {
            k = (k + 1) % list.length;
            if (carryBanner(this.run, csq, list[k])) break;
          }
          sfx.play('pick');
          this.changed();
        }, { size: 12, font: 'body', onHover: (on) => setStats(l, on ? (cur ? `${BANNERS[cur].name}: ${BANNERS[cur].text} Klick: nächstes Banner (höchstens ${MAX_CARRIED} getragen).` : `Klick: diesem Trupp ein Banner geben (höchstens ${MAX_CARRIED} getragen). Es wirkt im Umkreis von 2 Feldern.`) : undefined) });
        add(bb.container).setDepth(D + 3);
      }
      if (cost > 0) {
        const hb = button(this, px + PW - 22 - 30 - 58, py + 22, 110, 24, `Heilen ${cost}g`, () => {
          if (this.run.gold < cost) return;
          this.run.gold -= cost;
          heal(csq);
          sfx.play('pick');
          this.changed();
        }, { size: 13, font: 'body' });
        hb.setEnabled(this.run.gold >= cost);
        add(hb.container).setDepth(D + 3);
      }
    } else if (sel.enemy?.id === RIVAL_ID) {
      add(text(this, px + 70, py + 38, `Rivale · Elite · ${sel.enemy.leader === 'flee' ? 'flieht bei halbem Leben' : 'kämpft bis zum Tod'}${sel.enemy.banner ? ` · ⚑ ${BANNERS[sel.enemy.banner].name}` : ''}`, 14, '#e0a090').setDepth(D + 1));
    } else add(text(this, px + 70, py + 38, enemy ? `Feind · ${sub}${sel.enemy?.banner ? ` · ⚑ ${BANNERS[sel.enemy.banner].name}` : ''}${sel.enemy?.arrive ? ' · Verstärkung' : ''}` : `${sub} · Wert ${loadoutCost(l)} Gold`, 14, sel.enemy?.banner ? '#e0a090' : COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => { this.sel = null; this.renderSelection(); }, { size: 16 }).container).setDepth(D + 3);

    const stats = add(text(this, px + 16, py + 60, '', 13, COLOR.text, { wordWrap: { width: PW - 32 }, lineSpacing: -2 }).setDepth(D + 1));
    // Truppprofil: Grundwerte und Waffentabelle. Beim Darüberfahren über Ausrüstung: Vorschau mit farbigen Änderungen.
    const prof = add(this.add.container(px + 16, py + 61).setDepth(D + 1));
    const baseProf = profileOf(d, l, vet);
    const setStats = (lo: Loadout, note?: string) => {
      if (ordersTab) return;
      prof.removeAll(true);
      const cur = lo === l ? baseProf : profileOf(unitDef(lo), lo, vet);
      const cmp = lo === l ? null : baseProf;
      const col = (v: number, old: number | undefined) => (old === undefined || v === old ? COLOR.text : v > old ? '#9fd27a' : '#e0705f');
      const put = (x: number, y: number, s: string, size: number, color: string, bold = false) => {
        const t = text(this, x, y, s, size, color, bold ? { fontStyle: '700' } : {});
        prof.add(t);
        return t;
      };
      // Grundwerte
      const stat = (x: number, label: string, value: string, c: string) => {
        const t = put(x, 0, label, 12, COLOR.dim);
        put(x + t.width + 5, -1, value, 14, c, true);
      };
      stat(0, 'Leben', `${cur.hp}`, col(cur.hp, cmp?.hp));
      stat(106, 'Rüstung', `${cur.armor}`, col(cur.armor, cmp?.armor));
      stat(206, 'Tempo', `${num(cur.speed / 1000)} Felder/s`, col(cur.speed, cmp?.speed));
      stat(350, 'Figuren', `${cur.n}`, COLOR.text);
      // Waffentabelle
      const C1 = 76, C2 = 236, C3 = 330;
      put(C1, 20, 'Waffe', 11, COLOR.dim);
      put(C2, 20, 'Schaden/s', 11, COLOR.dim);
      put(C3, 20, 'Reichweite', 11, COLOR.dim);
      cur.rows.forEach((r, i) => {
        const y = 34 + i * 17;
        const old = cmp?.rows.find((o) => o.label === r.label);
        put(0, y, r.label, 13, COLOR.dim);
        put(C1, y, r.name, 13, old && old.name !== r.name ? COLOR.gold : COLOR.text, true);
        if (r.dps > 0) {
          put(C2, y, num(r.dps), 13, col(r.dps, old?.dps), true);
          put(C3, y, r.range, 13, col(r.reach, old?.reach), true);
        }
      });
      // Besonderheiten bzw. Beschreibung der gezeigten Waffe
      const y = 34 + cur.rows.length * 17 + 4;
      const extra = note ?? cur.extras.join(' · ');
      // zwei Zeilen Platz, gut lesbar (nicht kursiv, hell)
      if (extra) prof.add(text(this, 0, y, extra, 13, '#d8cdb8', { wordWrap: { width: PW - 32 }, lineSpacing: -1 }));
    };
    setStats(l);
    if (tId !== 0) {
      add(text(this, px + PW - 44, py + 12, `Steht in: ${TERRAIN[tId].name}`, 13, '#9fbf7a').setOrigin(1, 0).setDepth(D + 1));
    }
    if (enemy) {
      const e = sel.enemy!;
      const lines = [`Befehl: ${e.orders ? ordersShort(e.orders) : 'Nächster · Vorrücken'}`];
      if (e.group) lines.push(`Verband ${e.group}: ${groupShort(e.groupOrders)}`);
      const ward = e.guard !== undefined ? this.wave.squads.find((w) => w.id === e.guard) : undefined;
      if (ward) lines.push(`Leibwache für ${loadoutName(ward.unit)}`);
      add(text(this, px + 16, py + PH - 10 - lines.length * 20, lines.join('\n'), 14, '#e0a090', { lineSpacing: 2 }).setDepth(D + 1));
      // Verband und Schützling auf dem Feld markieren
      for (const w of this.wave.squads) {
        if ((e.group && w.group === e.group && w !== e) || w === ward) this.selG.lineStyle(2, 0xd0483a, 0.8).strokePoints(cellCorners(w.cx, w.cy), true);
      }
      this.drawIntent(e, 1);
      return;
    }
    const sq = sel.squad!;
    if (this.noteFor !== sq) { this.ordersNote = ''; this.noteFor = sq; }
    let y = py + (ordersTab ? 134 : 166);
    this.drawIntent(sq, 0);

    // Reiter: Ausrüstung / Befehle, dazu Nochmal und Entlassen
    (this.run.archetypes ? ['orders'] as const : ['equip', 'orders'] as const).forEach((tb, i) => {
      const b = button(this, px + 16 + 55 + i * 116, y + 12, 110, 24, tb === 'equip' ? 'Ausrüstung' : 'Befehle', () => {
        if (this.tab === tb) return;
        this.tab = tb;
        this.ordersNote = '';
        sfx.play('pick');
        this.renderSelection();
      }, { size: 14 });
      b.setActive(this.tab === tb);
      if (tb === 'orders') b.container.add(uiIcon(this, 'orders', -44, 0, 16).setDepth(0));
      add(b.container).setDepth(D + 2);
    });
    // Nochmal kaufen: gleiche Ausrüstung, gleiche Befehle
    const price = duplicatePrice(this.run, sq);
    const again = button(this, px + PW - 16 - 96 - 6 - 50, y + 12, 100, 24, `Nochmal ${price}g`, () => {
      if (this.run.squads.length >= maxSquads(this.run) || !duplicate(this.run, sq)) return;
      autoPlace(this.run);
      sfx.play('pick');
      this.changed();
    }, { size: 13, font: 'body', onHover: (on) => setStats(l, on ? 'Wirbt einen weiteren Trupp mit gleicher Ausrüstung und gleichen Befehlen an.' : undefined) });
    if (this.run.gold < price || this.run.squads.length >= maxSquads(this.run)) again.setEnabled(false);
    add(again.container).setDepth(D + 2);
    const dis = button(this, px + PW - 16 - 48, y + 12, 96, 24, this.confirmDismiss ? 'Sicher?' : 'Entlassen', () => {
      if (!this.confirmDismiss) { this.confirmDismiss = true; this.renderSelection(); return; }
      this.confirmDismiss = false;
      dismiss(this.run, sq);
      this.sel = null;
      this.changed();
    }, { size: 13, font: 'body', onHover: (on) => setStats(l, on ? (this.run.campaign ? `Entlassen bringt die Hälfte der lebenden Kraft: +${dismissValue(sq, this.run)} Gold.` : `Entlassen erstattet den vollen Wert: +${dismissValue(sq)} Gold. Umrüsten erstattet ebenfalls alles.`) : undefined) });
    if (sq.leader) dis.setEnabled(false);
    add(dis.container).setDepth(D + 2);
    y += 32;
    // Verband des Trupps auf dem Feld zeigen
    if (sq.group) this.markGroup(sq.group, sq);
    if (ordersTab) { this.renderOrders(sq, px, y, PW, D, add, stats); return; }

    const cw = (PW - 32 - (COLS - 1) * 6) / COLS;
    const heading = (label: string, note?: string) => {
      add(text(this, px + 16, y, label, 14, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setDepth(D + 1));
      if (note) add(text(this, px + PW - 16, y + 2, note, 12, COLOR.dim, { fontStyle: 'italic' }).setOrigin(1, 0).setDepth(D + 1));
      y += 16;
    };
    const grid = <T,>(items: T[], f: (it: T, x: number, yy: number) => void) => {
      items.forEach((it, i) => f(it, px + 16 + cw / 2 + (i % COLS) * (cw + 6), y + Math.floor(i / COLS) * ROW + 10));
      y += rows(items.length) * ROW + 3;
    };
    const gold = (cost: number) => (cost >= 0 ? `${cost}g` : `+${-cost}g`);
    const label = (name: string, cur: boolean, cost: number) => (cur ? `${name} ✓` : `${name} ${gold(cost)}`);

    // Nahkampfwaffe (immer vorhanden) bzw. Maschine
    heading(l.base === 'geraet' ? 'Maschine' : 'Nahkampfwaffe', 'Werte oben im Profil');
    grid(weapons, (wid, bx, by) => {
      const cur = wid === l.weapon;
      const cost = changeCost(sq, { weapon: wid });
      const b = button(this, bx, by, cw, 21, label(WEAPONS[wid].name, cur, cost), () => {
        if (changeLoadout(this.run, sq, { weapon: wid })) { sfx.play('pick'); this.changed(); }
      }, { size: 12, font: 'body', onHover: (on) => (on ? setStats(nextLoadout(sq, { weapon: wid })) : setStats(l)) });
      b.setActive(cur);
      if (!cur && cost > this.run.gold) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    });

    // Fernkampfwaffe (optional)
    if (rangedList.length) {
      heading('Fernkampfwaffe', 'im Nahkampf wechselt der Trupp zur Nahkampfwaffe');
      grid(rangedList, (rid, bx, by) => {
        const cur = (rid ?? undefined) === l.ranged;
        const change = { ranged: rid ?? undefined };
        const cost = changeCost(sq, change);
        const preview = nextLoadout(sq, change);
        const b = button(this, bx, by, cw, 21, label(rid ? WEAPONS[rid].name : 'Keine', cur, cost), () => {
          if (changeLoadout(this.run, sq, change)) { sfx.play('pick'); this.changed(); }
        }, { size: 12, font: 'body', onHover: (on) => (on ? setStats(preview) : setStats(l)) });
        b.setActive(cur);
        if (!cur && cost > this.run.gold) b.setEnabled(false);
        add(b.container).setDepth(D + 2);
      });
    }

    // Zweitwaffe (nur bei einhändiger Nahkampfwaffe; schließt den Schild aus)
    if (offList.length) {
      heading('Zweitwaffe', `+${OFFHAND_PCT} % ihres Schadens, ihr Bonus zählt dazu · statt Schild`);
      grid(offList, (oid, bx, by) => {
        const cur = (oid ?? undefined) === l.offhand;
        const change = { offhand: oid ?? undefined };
        const cost = changeCost(sq, change);
        const b = button(this, bx, by, cw, 21, label(oid ? WEAPONS[oid].name : 'Keine', cur, cost), () => {
          if (changeLoadout(this.run, sq, change)) { sfx.play('pick'); this.changed(); }
        }, { size: 12, font: 'body', onHover: (on) => (on ? setStats(nextLoadout(sq, change)) : setStats(l)) });
        b.setActive(cur);
        if (!cur && cost > this.run.gold) b.setEnabled(false);
        add(b.container).setDepth(D + 2);
      });
    }

    // Rüstung, dazu der Schild als Zusatzteil
    const withShield = l.base !== 'geraet';
    const shieldOk = canShield(l.base, l.weapon, l.ranged);
    heading('Rüstung', !withShield ? undefined : shieldOk
      ? `Schild: +1 Rüstung, −${100 - SHIELD_RANGED_PCT} % Fernkampfschaden`
      : 'Schild nur mit einhändiger Waffe, ohne Bogen/Armbrust');
    const armors = armorsFor(l.base);
    const nb = armors.length + (withShield ? 1 : 0);
    const aw = (PW - 32 - (nb - 1) * 6) / nb;
    armors.forEach((a, i) => {
      const cur = a === l.armor;
      const cost = changeCost(sq, { armor: a });
      const b = button(this, px + 16 + aw / 2 + i * (aw + 6), y + 11, aw, 22, label(armorLabel(l.base, a), cur, cost), () => {
        if (changeLoadout(this.run, sq, { armor: a })) { sfx.play('pick'); this.changed(); }
      }, { size: 13, font: 'body', onHover: (on) => setStats(on ? { ...l, armor: a } : l) });
      b.setActive(cur);
      if (!cur && cost > this.run.gold) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    });
    if (withShield) {
      const cur = !!l.shield;
      const change = { shield: !cur };
      const cost = changeCost(sq, change);
      const b = button(this, px + 16 + aw / 2 + armors.length * (aw + 6), y + 11, aw, 22, shieldOk ? label('Schild', cur, cost) : 'Schild', () => {
        if (changeLoadout(this.run, sq, change)) { sfx.play('pick'); this.changed(); }
      }, { size: 13, font: 'body', onHover: (on) => setStats(on ? nextLoadout(sq, change) : l) });
      b.setActive(cur);
      if (!shieldOk || (!cur && cost > this.run.gold)) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    }
  }

  /** Panel für mehrere gewählte Trupps: gemeinsame Befehle, gemeinsam entlassen. */
  private renderGroup() {
    const group = this.multi;
    for (const q of group) {
      if (q.cx === null || q.cy === null) continue;
      this.selG.fillStyle(0xe0c27a, 0.18).fillPoints(cellCorners(q.cx, q.cy), true);
      this.selG.lineStyle(2, 0xe0c27a, 0.95).strokePoints(cellCorners(q.cx, q.cy), true);
    }
    const PW = 420;
    const PH = 384;
    const right = (group[0].cy ?? 0) >= GRID / 2;
    const px = sidePanelX(right, PW);
    const py = Math.max(8, Math.min(40, PANEL_TOP - 4 - PH));
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.padd(o);
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, COLOR.goldHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    this.panelRect = { px, py, PW, PH, right };
    add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    const value = group.reduce((sum, q) => sum + squadValue(q), 0);
    add(title(this, px + 16, py + 10, `${group.length} Trupps gewählt`, 19, COLOR.gold).setDepth(D + 1));
    add(text(this, px + 16, py + 38, `Wert ${value} Gold · Ziehen verschiebt alle gemeinsam`, 13, COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => { this.multi = []; this.renderSelection(); }, { size: 16 }).container).setDepth(D + 3);
    const stats = add(text(this, px + 16, py + 60, '', 13, COLOR.text, { wordWrap: { width: PW - 32 }, lineSpacing: -2 }).setDepth(D + 1));
    for (const q of group) this.drawIntent(q, 0);
    this.renderOrders(group[0], px, py + 124, PW, D, add, stats, group);
    const back = group.reduce((sum, q) => sum + dismissValue(q, this.run), 0);
    const dis = button(this, px + PW / 2, py + PH - 22, 260, 24, this.confirmDismiss ? 'Wirklich alle gewählten entlassen?' : `Auswahl entlassen (+${back} Gold)`, () => {
      if (!this.confirmDismiss) { this.confirmDismiss = true; this.renderSelection(); return; }
      this.confirmDismiss = false;
      for (const q of group) dismiss(this.run, q);
      this.multi = [];
      this.changed();
    }, { size: 13 });
    add(dis.container).setDepth(D + 2);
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
    displaced.forEach((q, i) => { q.cx = freed[i].cx; q.cy = freed[i].cy; });
    for (const t of targets) { t.q.cx = t.cx; t.q.cy = t.cy; }
    return true;
  }

  /** Befehlsseite: Ziel, Bewegung (mit Unterwahl), Verband und Leibwache. Mit `group` für mehrere Trupps. */
  private renderOrders(
    sq: Squad, px: number, y0: number, PW: number, D: number,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T, stats: Phaser.GameObjects.Text, group?: Squad[],
  ) {
    const members = group ?? [sq];
    const o = squadOrders(sq);
    const base = ordersText(o) + (this.ordersNote ? `\n${this.ordersNote}` : '');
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
      add(text(this, px + 16, yy, label, 15, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setDepth(D + 1));
    const ROWH = 24;
    const BH = 20;
    const cw = (PW - 32 - 12) / 3;
    const cell = (i: number, yy: number) => ({ x: px + 16 + cw / 2 + (i % 3) * (cw + 6), y: yy + Math.floor(i / 3) * ROWH + BH / 2 });
    let y = y0;

    // Ziel
    heading('Ziel', y);
    if (o.target !== 'naechster') {
      const b = button(this, px + PW - 16 - 70, y + 9, 140, 20, o.strict ? 'Nur dieses Ziel ✓' : 'Nur dieses Ziel', () => {
        apply({ ...o, strict: !o.strict });
      }, { size: 12, font: 'body', onHover: (on) => explain(on ? (o.strict ? STRICT_TEXT : `${STRICT_TEXT}\n${PREFER_TEXT}`) : undefined) });
      b.setActive(o.strict);
      add(b.container).setDepth(D + 2);
    }
    y += 22;
    TARGET_ORDERS.forEach((tg, i) => {
      const c = cell(i, y);
      const b = button(this, c.x, c.y, cw, BH, TARGET_LABEL[tg][0], () => {
        if (o.target !== tg) apply({ ...o, target: tg });
      }, { size: 13, font: 'body', onHover: (on) => explain(on ? TARGET_LABEL[tg][1] : undefined) });
      b.setActive(o.target === tg);
      add(b.container).setDepth(D + 2);
    });
    y += 2 * ROWH + 4;

    // Bewegung: Hauptwahl
    heading('Bewegung', y);
    y += 22;
    const ranged = members.some((q) => unitDef(q.unit).projectile !== 'none');
    const choice = moveChoice(o.move);
    const choices = MOVE_CHOICES.filter((m) => m !== 'abstand' || ranged || choice === 'abstand');
    const pickMove = (m: MoveChoice) => {
      if (m === choice) return;
      apply({ ...o, move: m === 'abwarten' ? 'warten' : m });
    };
    choices.forEach((m, i) => {
      const c = cell(i, y);
      const b = button(this, c.x, c.y, cw, BH, MOVE_CHOICE_LABEL[m][0], () => pickMove(m), {
        size: 13, font: 'body', onHover: (on) => explain(on ? MOVE_CHOICE_LABEL[m][1] : undefined),
      });
      b.setActive(choice === m);
      add(b.container).setDepth(D + 2);
    });
    y += 2 * ROWH;
    // Unterwahl nur, wo sie gilt
    const opt = (label: string, x: number, w: number, active: boolean, hint: string, f: () => void) => {
      const b = button(this, x + w / 2, y + BH / 2, w, BH, label, f, { size: 12, font: 'body', onHover: (on) => explain(on ? hint : undefined) });
      b.setActive(active);
      add(b.container).setDepth(D + 2);
    };
    const ox = px + 16 + 70;
    const ow = PW - 32 - 70;
    if (choice === 'halten') {
      add(text(this, px + 16, y + BH / 2, 'Feinde:', 13, COLOR.dim).setOrigin(0, 0.5).setDepth(D + 1));
      const w2 = (ow - 6) / 2;
      opt('Nicht verfolgen', ox, w2, o.move === 'halten', MOVE_LABEL.halten[1], () => { if (o.move !== 'halten') apply({ ...o, move: 'halten' }); });
      opt('Verfolgen, zurückkehren', ox + w2 + 6, w2, o.move === 'stellung', MOVE_LABEL.stellung[1], () => { if (o.move !== 'stellung') apply({ ...o, move: 'stellung' }); });
    } else if (choice === 'abwarten') {
      add(text(this, px + 16, y + BH / 2, 'Bis:', 13, COLOR.dim).setOrigin(0, 0.5).setDepth(D + 1));
      const w4 = (ow - 18) / 4;
      ([5, 10, 15] as const).forEach((sec, i) => {
        opt(`${sec} s`, ox + i * (w4 + 6), w4, o.move === 'warten' && o.wait === sec,
          `Abwarten, dann vorrücken: bleibt ${sec} Sekunden stehen und rückt danach vor.`,
          () => apply({ ...o, move: 'warten', wait: sec }));
      });
      opt('Feind nah', ox + 3 * (w4 + 6), w4, o.move === 'hinterhalt', MOVE_LABEL.hinterhalt[1], () => { if (o.move !== 'hinterhalt') apply({ ...o, move: 'hinterhalt' }); });
    } else if (choice === 'flanke') {
      const drawing = this.pathDraw !== null && this.pathDraw.members[0] === members[0];
      add(text(this, px + 16, y + BH / 2, 'Weg:', 13, COLOR.dim).setOrigin(0, 0.5).setDepth(D + 1));
      const w2 = (ow - 6) / 2;
      if (drawing) {
        add(text(this, ox, y + BH / 2, 'Ziehe den Weg auf dem Feld.', 13, '#9fbf7a').setOrigin(0, 0.5).setDepth(D + 1));
        opt('Abbrechen', ox + w2 + 6, w2, false, PATH_TEXT, () => { this.pathDraw = null; this.renderSelection(); });
      } else {
        const has = !!o.path?.length;
        opt('Automatisch', ox, w2, !has, MOVE_LABEL.flanke[1], () => { if (has) { const { path: _p, ...rest } = o; void _p; apply(rest); } });
        opt(has ? 'Neu zeichnen' : 'Selbst zeichnen', ox + w2 + 6, w2, has, PATH_TEXT, () => {
          this.pathDraw = { members, pts: null };
          sfx.play('click');
          this.renderSelection();
        });
      }
    }
    y += ROWH + 4;

    // Verband
    const common = members.every((q) => q.group !== undefined && q.group === members[0].group) ? members[0].group : undefined;
    heading(group ? 'Verband' : 'Verband und Leibwache', y);
    if (common !== undefined) {
      const b = button(this, px + PW - 16 - 50, y + 9, 100, 18, group && groupMembers(this.run, common).length === members.length ? 'Auflösen' : 'Verlassen', () => {
        if (!group) leaveGroup(this.run, sq);
        else if (groupMembers(this.run, common).length === members.length) disbandGroup(this.run, common);
        else for (const q of members) leaveGroup(this.run, q);
        this.ordersNote = '';
        done();
      }, { size: 12, font: 'body', onHover: (on) => explain(on ? (group ? 'Die gewählten Trupps verlassen den Verband.' : 'Dieser Trupp verlässt den Verband.') : undefined) });
      add(b.container).setDepth(D + 2);
    }
    y += 22;
    if (common !== undefined) {
      const g = common;
      const go = groupOrders(this.run, g);
      const flag = add(this.add.graphics().setDepth(D + 1));
      flag.fillStyle(GROUP_COLORS[g % GROUP_COLORS.length], 1).fillRect(px + 16, y + 4, 12, 10);
      flag.lineStyle(1.5, 0x1a1412, 1).lineBetween(px + 16, y + 2, px + 16, y + 18);
      add(text(this, px + 32, y + BH / 2, `${g} (${groupMembers(this.run, g).length})`, 13, COLOR.text).setOrigin(0, 0.5).setDepth(D + 1));
      const fw = (PW - 32 - 70 - 12) / 3;
      GROUP_FLAGS.forEach((k, i) => {
        opt(GROUP_LABEL[k][0], ox + i * (fw + 6), fw, go[k], `${GROUP_LABEL[k][1]}\n${GROUP_TRIGGER_TEXT}`, () => {
          setGroupOrders(this.run, g, { ...go, [k]: !go[k] });
          done();
        });
      });
    } else if (group) {
      const b = button(this, px + 16 + 110, y + BH / 2, 220, BH + 2, 'Verband bilden', () => {
        if (formGroup(this.run, members) === null) { explain('Alle 6 Verbände sind belegt. Löse zuerst einen auf.'); return; }
        done();
      }, { size: 14, primary: true, onHover: (on) => explain(on ? `Fasst die gewählten Trupps zu einem Verband zusammen. Danach stellst du ein, wie sie sich gegenseitig helfen.\n${GROUP_TRIGGER_TEXT}` : undefined) });
      add(b.container).setDepth(D + 2);
      if (members.some((q) => q.group !== undefined)) add(text(this, px + 16 + 228, y + BH / 2, 'Trupps aus anderen\nVerbänden wechseln.', 11, COLOR.dim, { fontStyle: 'italic', lineSpacing: -3 }).setOrigin(0, 0.5).setDepth(D + 1));
    } else {
      add(text(this, px + 16, y + BH / 2, 'Kein Verband: mehrere Trupps wählen, dann „Verband bilden“.', 12, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0, 0.5).setDepth(D + 1));
    }
    y += ROWH + 2;
    if (group) return;
    this.markGuard(sq);

    // Leibwache
    const ward = sq.guard !== undefined ? this.run.squads.find((q) => q.id === sq.guard) : undefined;
    const sw = 96;
    if (this.pickGuard === sq) {
      add(text(this, px + 16, y + BH / 2, 'Klicke den Trupp an, den er schützen soll.', 13, '#9fbf7a').setOrigin(0, 0.5).setDepth(D + 1));
      opt('Abbrechen', px + PW - 16 - sw, sw, false, GUARD_TEXT, () => { this.pickGuard = null; this.renderSelection(); });
    } else {
      add(text(this, px + 16, y + BH / 2, ward ? `Leibwache für: ${BASES[ward.unit.base].name}` : 'Leibwache: keine', 13, ward ? COLOR.text : COLOR.dim).setOrigin(0, 0.5).setDepth(D + 1));
      opt(ward ? 'Anderen wählen' : 'Schützling wählen', px + PW - 16 - 2 * sw - 6, sw, false, GUARD_TEXT, () => {
        this.pickGuard = sq;
        sfx.play('click');
        this.renderSelection();
      });
      const off = button(this, px + PW - 16 - sw / 2, y + BH / 2, sw, BH, 'Aufheben', () => { setGuard(sq, null); done(); }, { size: 12, font: 'body' });
      if (!ward) off.setEnabled(false);
      add(off.container).setDepth(D + 2);
    }
    y += ROWH + 4;

    // Befehle übernehmen
    const sameGear = this.run.squads.filter((s) => sameLoadout(s.unit, sq.unit)).length;
    const sameBase = this.run.squads.filter((s) => s.unit.base === sq.unit.base).length;
    const hw = (PW - 32 - 6) / 2;
    const share = (scope: 'loadout' | 'base', label: string, count: number, col: number, hint: string) => {
      const b = button(this, px + 16 + hw / 2 + col * (hw + 6), y + 11, hw, 22, `${label} (${count})`, () => {
        const nr = setOrders(this.run, sq, o, scope);
        this.ordersNote = `Befehle an ${nr} Trupps übernommen.`;
        done();
      }, { size: 12, font: 'body', onHover: (on) => explain(on ? hint : undefined) });
      if (count < 2) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    };
    share('loadout', 'Befehle an gleiche Ausrüstung', sameGear, 0,
      `Gibt allen Trupps mit genau dieser Ausrüstung (${loadoutLongName(sq.unit)}) dieselben Ziel- und Bewegungsbefehle.`);
    share('base', `Befehle an alle ${BASE_LABEL[sq.unit.base]}`, sameBase, 1,
      `Gibt allen ${BASE_LABEL[sq.unit.base]} dieselben Ziel- und Bewegungsbefehle, egal wie sie ausgerüstet sind.`);
  }

  /** Zellen eines Verbands auf dem Feld umranden. */
  private markGroup(g: number, except?: Squad) {
    const col = GROUP_COLORS[g % GROUP_COLORS.length];
    for (const q of groupMembers(this.run, g)) {
      if (q === except || q.cx === null || q.cy === null) continue;
      this.selG.lineStyle(2, col, 0.85).strokePoints(cellCorners(q.cx, q.cy), true);
    }
  }

  /** Schützling einer Leibwache grün umranden. */
  private markGuard(sq: Squad) {
    const ward = sq.guard !== undefined ? this.run.squads.find((q) => q.id === sq.guard) : undefined;
    if (ward && ward.cx !== null && ward.cy !== null) this.selG.lineStyle(2, 0x9fbf7a, 0.9).strokePoints(cellCorners(ward.cx, ward.cy), true);
  }

  /** Zeichnet die Absichten aller Gegner (Bewegung, Verbände) aufs Feld, solange „Feindpläne“ an ist. */
  private renderPlans() {
    this.planG.clear();
    this.planObjs.forEach((o) => o.destroy());
    this.planObjs = [];
    this.plansBtn.setActive(this.showPlans);
    if (!this.showPlans) return;
    const groups = new Map<number, SquadPlacement[]>();
    for (const e of this.wave.squads) {
      // Einfaches Vorrücken zeigt schon das Abzeichen; Pfeile nur für besondere Bewegungen.
      if ((e.orders?.move ?? 'vorruecken') !== 'vorruecken') this.drawIntent(e, 1, this.planG, null);
      if (e.group) groups.set(e.group, [...(groups.get(e.group) ?? []), e]);
    }
    // Verbände: gestrichelter Rahmen um die Mitglieder mit Nummer
    for (const [n, members] of groups) {
      const xs = members.map((m) => m.cx);
      const ys = members.map((m) => m.cy);
      const a = cellCorners(Math.min(...xs), Math.max(...ys))[0];
      const b = cellCorners(Math.max(...xs), Math.min(...ys))[2];
      const x0 = Math.min(a.x, b.x) - 4, x1 = Math.max(a.x, b.x) + 4;
      const y0 = Math.min(a.y, b.y) - 4, y1 = Math.max(a.y, b.y) + 4;
      this.planG.lineStyle(1.5, 0xe0705f, 0.7);
      dashLine(this.planG, x0, y0, x1, y0, 6); dashLine(this.planG, x1, y0, x1, y1, 6);
      dashLine(this.planG, x1, y1, x0, y1, 6); dashLine(this.planG, x0, y1, x0, y0, 6);
      this.planObjs.push(text(this, x1 - 4, y0 + 2, `Verband ${n}`, 12, '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 3 })
        .setOrigin(1, 0).setDepth(8990));
    }
    // Zusammenfassung, damit der Knopf auch ohne besondere Pläne etwas zeigt
    const count = new Map<string, number>();
    const inc = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
    let guards = 0;
    for (const e of this.wave.squads) {
      if (e.guard !== undefined) { guards++; continue; }
      inc(MOVE_CHOICE_LABEL[moveChoice(e.orders?.move ?? 'vorruecken')][0]);
    }
    const parts = [...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}× ${k}`);
    if (guards) parts.push(`${guards}× Leibwache`);
    if (groups.size) parts.push(groups.size === 1 ? '1 Verband' : `${groups.size} Verbände`);
    const hunters = this.wave.squads.filter((e) => (e.orders?.target ?? 'naechster') !== 'naechster').length;
    if (hunters) parts.push(`${hunters}× mit Lieblingsziel`);
    const plain = count.size === 1 && count.has(MOVE_CHOICE_LABEL.vorruecken[0]) && !guards && !groups.size && !hunters;
    const msg = plain ? 'Feindpläne: alle rücken auf den nächsten Feind vor (Befehle gibt es ab Welle 2)' : `Feindpläne: ${parts.join(' · ')}`;
    const by = FIELD_BOTTOM + 3;
    this.planObjs.push(text(this, W / 2, by, msg, MOBILE ? 19 : 14, '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 4 })
      .setOrigin(0.5, 0).setDepth(DEPTH_UI + 2));
  }

  /** Vorschau auf dem Feld: was der Trupp mit seinem Bewegungsbefehl vorhat. */
  private drawIntent(
    q: { cx: number | null; cy: number | null; unit: Loadout; orders?: Orders; guard?: number }, side: 0 | 1,
    g: Phaser.GameObjects.Graphics = this.selG, labels: Phaser.GameObjects.GameObject[] | null = this.panelObjs,
  ) {
    if (q.cx === null || q.cy === null || q.guard !== undefined) return;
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
        b.x + Math.cos(ang) * 6, b.y + Math.sin(ang) * 6,
        b.x + Math.cos(ang + 2.4) * 8, b.y + Math.sin(ang + 2.4) * 8,
        b.x + Math.cos(ang - 2.4) * 8, b.y + Math.sin(ang - 2.4) * 8,
      );
    };
    const bar = (x: number, yy: number, half = 1.2) => {
      const a = P(x - half, yy);
      const b = P(x + half, yy);
      g.lineStyle(3, col, 0.9).lineBetween(a.x, a.y, b.x, b.y);
    };
    const circle = (rTiles: number, alpha: number) => {
      const c = P(wx, wy);
      const hw = rTiles * RX;
      const hh = rTiles * RY;
      const pts: { x: number; y: number }[] = [];
      for (let k = 0; k <= 48; k++) pts.push({ x: c.x + Math.cos((k / 48) * Math.PI * 2) * hw, y: c.y + Math.sin((k / 48) * Math.PI * 2) * hh });
      g.lineStyle(1.5, col, alpha);
      for (let k = 0; k < 48; k += 2) g.lineBetween(pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y);
    };
    const label = (s: string, x: number, yy: number, center = false) => {
      if (!labels) return;
      const p = P(x, yy);
      labels.push(text(this, center ? p.x : p.x + 10, p.y, s, 13, side === 0 ? '#e0c27a' : '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 3 }).setOrigin(center ? 0.5 : 0, 0.5).setDepth(8990));
    };
    const start = wy + dir * 1.3;
    switch (o.move) {
      case 'halten':
        bar(wx, start);
        break;
      case 'stellung':
        bar(wx, start);
        { const r = unitDef(q.unit).range / 1000 + 1 + 2.5; circle(r, 0.75); label('verfolgt bis hier', wx, wy + dir * (r + 0.4), true); }
        break;
      case 'warten':
        arrow([P(wx, start), P(wx, front)], true);
        label(`nach ${o.wait} s`, wx, start + dir * 1.2);
        break;
      case 'hinterhalt':
        circle(8, 0.75);
        arrow([P(wx, start), P(wx, front)], true);
        label('wartet, bis ein Feind hier ist', wx, wy + dir * 8.4, true);
        break;
      case 'abstand': {
        const d = unitDef(q.unit);
        if (d.projectile === 'none') { arrow([P(wx, start), P(wx, front)]); break; }
        const stop = front - dir * (d.range / 1000 + 1);
        if ((stop - start) * dir > 0.5) arrow([P(wx, start), P(wx, stop)]);
        bar(wx, (stop - start) * dir > 0.5 ? stop + dir * 0.6 : start);
        label('bleibt auf Reichweite', wx + 1.2, (stop - start) * dir > 0.5 ? stop : start);
        break;
      }
      case 'flanke': {
        if (o.path && o.path.length >= 2) {
          const pts = [P(wx, wy)];
          for (let k = 0; k + 1 < o.path.length; k += 2) pts.push(P(wx + o.path[k] / 1000, wy + o.path[k + 1] / 1000));
          arrow(pts);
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
      if (s.group) imgs.push(groupBanner(this, c.x + 22, c.y - 34, s.group));
      if (this.run.campaign) imgs.push(...squadMarks(this, c.x - 22, c.y - 34, { leader: s.leader, rank: rankOf(s), strength: s.hp ? 1000 - missingPermille(s) : undefined }));
      if (s.banner) { const fg = this.add.graphics().setDepth(9000 + c.y / 10); drawFlag(fg, c.x + 8, c.y - 20, BANNERS[s.banner].color, 30); imgs.push(fg); }
      this.squadGfx.set(s.id, imgs);
    }
    this.linkG.clear();
    for (const s of this.run.squads) {
      const w = s.guard !== undefined ? this.run.squads.find((q) => q.id === s.guard) : undefined;
      if (!w || s.cx === null || s.cy === null || w.cx === null || w.cy === null) continue;
      const a = cellCenter(s.cx, s.cy);
      const b = cellCenter(w.cx, w.cy);
      drawGuardLink(this.linkG, a.x, a.y, b.x, b.y);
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
    if (this.drag) { this.drag.ghost.destroy(); this.drag = null; this.renderSquads(); }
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
    if (len < 1.5) { this.ordersNote = 'Der Weg war zu kurz. Ziehe ihn vom Trupp aus über das Feld.'; this.renderSelection(); return; }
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
    this.ordersNote = 'Weg gezeichnet. Der Trupp folgt ihm, bis ein Feind nah ist.';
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
        if (lead.cx === null || lead.cy === null || !this.run.squads.includes(lead)) { this.pathDraw = null; this.renderSelection(); }
        else {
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
      if (this.pathDraw?.pts) { this.addPathPoint(w.x, w.y); return; }
      // Rahmen aufziehen (in Weltkoordinaten)
      if (this.box) {
        if (!this.box.active && Math.hypot(w.x - this.box.x, w.y - this.box.y) * this.zc.zoom > 10) { this.box.active = true; this.info.hide(); }
        if (this.box.active) {
          const g = this.boxG;
          g.clear();
          g.fillStyle(0xe0c27a, 0.08).fillRect(Math.min(w.x, this.box.x), Math.min(w.y, this.box.y), Math.abs(w.x - this.box.x), Math.abs(w.y - this.box.y));
          g.lineStyle(1.5, 0xe0c27a, 0.8).strokeRect(Math.min(w.x, this.box.x), Math.min(w.y, this.box.y), Math.abs(w.x - this.box.x), Math.abs(w.y - this.box.y));
        }
        return;
      }
      if (this.pending && !this.drag && Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > 8) {
        const squad = this.pending.squad;
        if (!this.multi.includes(squad)) this.multi = [];
        const ghost = this.add.image(w.x, w.y + 10, ensureUnitTexture(this, this.run.faction, squad.unit))
          .setOrigin(0.5, 1).setAlpha(0.85).setDepth(DEPTH_FX + 5);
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
      if (this.zc.busy()) { this.cancelPointer(); return; }
      const w = this.zc.world(p);
      if (this.pathDraw?.pts) { this.addPathPoint(w.x, w.y); this.finishPath(); return; }
      const pend = this.pending;
      this.pending = null;
      const box = this.box;
      this.box = null;
      this.boxG.clear();
      if (box?.active) {
        // Alle eigenen Trupps im Rahmen wählen
        const x0 = Math.min(box.x, w.x), x1 = Math.max(box.x, w.x);
        const y0 = Math.min(box.y, w.y), y1 = Math.max(box.y, w.y);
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
          if (other && other !== squad) { other.cx = squad.cx; other.cy = squad.cy; }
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
      if (!cell) { this.sel = null; this.multi = []; this.info.hide(); this.renderSelection(); return; }
      const own = pend?.squad ?? this.squadAt(cell.cx, cell.cy);
      const foe = this.wave.squads.find((s) => s.cx === cell.cx && s.cy === cell.cy);
      if (!own && this.pickGuard) this.pickGuard = null;
      if (own && this.pickGuard) {
        const g = this.pickGuard;
        this.pickGuard = null;
        if (own !== g) { setGuard(g, own); sfx.play('pick'); this.record(); saveRun(this.run); this.renderSquads(); }
        this.sel = { side: 0, squad: g };
        this.renderSelection();
        return;
      }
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
