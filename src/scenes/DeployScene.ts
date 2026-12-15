// Feldlager: Trupps anwerben, ausrüsten, aufstellen. Danach in die Schlacht.
import Phaser from 'phaser';
import { helpButton } from '../gfx/help';
import { sfx } from '../audio/sfx';
import { drawField, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { cellCenter, cellCorners, H, screenToCell, TILE_H, TILE_W, toScreen, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title, type Button } from '../gfx/ui';
import { squadImages } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { terrainInfo } from '../gfx/terrainView';
import { dashLine, drawGuardLink, GROUP_COLORS, groupBanner, orderBadge } from '../gfx/orderIcons';
import {
  DEFAULT_ORDERS, ENEMY_ROWS, GROUP_FLAGS, GRID, MAX_SQUADS, PLAYER_ROWS, TARGET_ORDERS, type Orders, type SquadPlacement,
} from '../sim/types';
import { TERRAIN, type TerrainId } from '../sim/terrain';
import {
  BASE_ORDER, BASES, OFFHAND_PCT, RANGED_ORDER, SHIELD_RANGED_PCT, WEAPON_ORDER, WEAPONS, armorLabel, armorsFor, canShield, fmtFields,
  loadoutCost, loadoutLongName, loadoutName, meleeName, offhandsFor, unitDef, type BaseType, type Loadout, type UnitDef, type WeaponId,
} from '../sim/units';
import { autoPlace } from '../game/autoplace';
import {
  baseCost, changeCost, changeLoadout, disbandGroup, dismiss, dismissAll, dismissValue, duplicate, formGroup,
  groupMembers, groupOrders, isPlayerCell, leaveGroup, loadRun, recruit, nextLoadout, saveRun, sameLoadout, setGroupOrders, setGuard,
  setOrders, squadOrders, type RunState, type Squad,
} from '../game/run';
import { currentWave, type Wave } from '../game/waves';
import { GROUP_LABEL, groupShort, GROUP_TRIGGER_TEXT, GUARD_TEXT, MOVE_CHOICE_LABEL, MOVE_CHOICES, moveChoice, MOVE_LABEL, ordersShort, ordersText, PREFER_TEXT, STRICT_TEXT, TARGET_LABEL, type MoveChoice } from '../game/orderText';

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
  private dismissAllBtn!: Button;
  private tab: 'equip' | 'orders' = 'equip';
  /** Leibwache wählen: der nächste Klick auf einen eigenen Trupp macht ihn zum Schützling. */
  private pickGuard: Squad | null = null;
  private linkG!: Phaser.GameObjects.Graphics;
  private ordersNote = '';
  private noteFor: Squad | null = null;

  constructor() { super('Deploy'); }

  create() {
    sfx.music('menu');
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    this.run = run;
    this.squadGfx.clear();
    this.pending = null;
    this.drag = null;
    this.sel = null;
    this.panelObjs = [];
    this.recruitBtns = [];
    this.confirmDismiss = false;
    this.confirmAll = false;
    this.multi = [];
    this.box = null;
    this.undoStack = [];
    this.lastState = '';
    this.pickGuard = null;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.input.mouse?.disableContextMenu();

    this.wave = currentWave(run);
    // Trupps ohne Platz (z. B. aus altem Spielstand) aufstellen
    if (run.squads.some((s) => s.cx === null)) { autoPlace(run); saveRun(run); }
    drawField(this, { terrain: this.wave.terrain });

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

    // Gegner
    for (const sq of this.wave.squads) {
      squadImages(this, run.enemyFaction, sq.unit, sq.cx, sq.cy, 1);
      const c = cellCenter(sq.cx, sq.cy);
      orderBadge(this, c.x, c.y - 30, sq.orders);
      if (sq.group) groupBanner(this, c.x + 22, c.y - 34, sq.group);
      const ward = sq.guard !== undefined ? this.wave.squads.find((w) => w.id === sq.guard) : undefined;
      if (ward) {
        const w = cellCenter(ward.cx, ward.cy);
        drawGuardLink(this.add.graphics().setDepth(-18800), c.x, c.y, w.x, w.y, 0xd0483a);
      }
    }

    this.info = terrainInfo(this, this.wave.terrain, DEPTH_UI + 18);
    this.buildCamp();
    this.buildEnemyPanel();
    this.renderSquads();
    this.setupInput();
  }

  private terrainAt(cx: number, cy: number): TerrainId {
    return this.wave.terrain[cy * GRID + cx];
  }

  // ---------------- Lager (oben links) ----------------
  private buildCamp() {
    const run = this.run;
    panel(this, 16, 16, 372, 262);
    title(this, 32, 24, `Welle ${run.wave}`, 28);
    button(this, 330, 40, 80, 28, 'Menü', () => fadeTo(this, 'Menu'), { size: 13 });
    soundButton(this, 268, 40, 28);
    helpButton(this, 230, 40, 28);
    this.goldText = title(this, 32, 66, '', 22, '#e0c27a');
    this.armyText = text(this, 32, 98, '', 15, COLOR.dim);
    text(this, 32, 124, 'Anwerben', 17, COLOR.gold, { fontFamily: 'Cinzel, serif' });
    BASE_ORDER.forEach((b, i) => {
      const x = 32 + i * 116 + 54;
      const btn = button(this, x, 190, 108, 76, '', () => this.recruit(b), { size: 13 });
      const icon = this.add.image(0, 6, ensureUnitTexture(this, run.faction, { base: b, weapon: BASES[b].defaultWeapon, armor: 'leicht' }))
        .setOrigin(0.5, 1);
      icon.setScale(Math.min(0.7, 40 / icon.height, 54 / icon.width));
      const label = this.add.text(0, 9, `${BASES[b].name}\n${baseCost(b)} Gold`, {
        fontFamily: '"EB Garamond", serif', fontSize: '13px', color: COLOR.text, align: 'center', lineSpacing: -2,
      }).setOrigin(0.5, 0);
      btn.container.addAt([icon, label], 2);
      this.recruitBtns.push([b, btn]);
    });
    button(this, 116, 252, 168, 26, 'Auto-Aufstellung', () => { autoPlace(this.run, true); this.changed(); }, { size: 13 });
    this.dismissAllBtn = button(this, 292, 252, 168, 26, 'Alle entlassen', () => {
      if (!this.run.squads.length) return;
      if (!this.confirmAll) { this.confirmAll = true; this.refreshCamp(); return; }
      this.confirmAll = false;
      dismissAll(this.run);
      sfx.play('pick');
      this.sel = null;
      this.changed();
    }, { size: 13 });
    this.undoBtn = button(this, 968, 670, 160, 40, 'Rückgängig', () => this.undo(), { size: 15 });
    this.input.keyboard?.on('keydown-Z', (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey) this.undo(); });
    this.input.keyboard?.on('keydown-ESC', () => { this.multi = []; this.sel = null; this.renderSelection(); });
    this.fight = button(this, 1160, 670, 200, 54, 'Zum Kampf!', () => {
      if (!this.run.squads.length) return;
      saveRun(this.run);
      fadeTo(this, 'Battle');
    }, { primary: true, size: 21 });

    text(this, W / 2 - 80, H - 20, 'Klick: Trupp wählen  ·  Ziehen: umstellen  ·  Umschalt+Klick oder Rahmen: mehrere  ·  ?: Hilfe', 14, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
    this.lastState = this.snapshot();
    this.refreshCamp();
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
    const value = run.squads.reduce((s, q) => s + loadoutCost(q.unit), 0);
    this.armyText.setText(`${run.squads.length} / ${MAX_SQUADS} Trupps · Heereswert ${value}`);
    for (const [b, btn] of this.recruitBtns) btn.setEnabled(run.gold >= baseCost(b) && run.squads.length < MAX_SQUADS);
    this.fight.setEnabled(run.squads.length > 0);
    this.undoBtn.setEnabled(this.undoStack.length > 0);
    const back = run.squads.reduce((sum, q) => sum + dismissValue(q), 0);
    this.dismissAllBtn.setLabel(this.confirmAll ? `Wirklich? +${back}g` : 'Alle entlassen');
    this.dismissAllBtn.setEnabled(run.squads.length > 0);
  }

  private recruit(b: BaseType) {
    if (this.run.squads.length >= MAX_SQUADS) return;
    const sq = recruit(this.run, b);
    if (!sq) return;
    autoPlace(this.run);
    sfx.play('pick');
    this.confirmDismiss = false;
    this.sel = { side: 0, squad: sq };
    this.info.hide();
    this.changed();
  }

  // ---------------- Gegner (oben rechts) ----------------
  private buildEnemyPanel() {
    const w = this.wave;
    const groups = new Map<string, { l: Loadout; n: number }>();
    for (const s of w.squads) {
      const k = loadoutLongName(s.unit);
      const g = groups.get(k);
      if (g) g.n++;
      else groups.set(k, { l: s.unit, n: 1 });
    }
    const list = [...groups.values()].sort((a, b) => b.n * loadoutCost(b.l) - a.n * loadoutCost(a.l));
    const perRow = 8;
    const rows = Math.max(1, Math.min(2, Math.ceil(list.length / perRow)));
    const ph = 104 + rows * 58;
    panel(this, 892, 16, 372, ph);
    title(this, 908, 24, w.name.replace(/ \(.*\)$/, ''), 21, '#d8cdb8');
    const vet = w.squads[0]?.vet ?? 0;
    text(this, 908, 56, `Gegner-Gold ${w.budget} · ${w.squads.length} Trupps${vet ? ` · Veteranen +${vet} %` : ''}`, 14, vet ? COLOR.bad : COLOR.dim);
    const HINT = 'Feind anklicken: Werte und Reichweite';
    const hint = text(this, 908, ph + 8, HINT, 13, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0, 1);
    list.slice(0, perRow * 2).forEach((g, i) => {
      const x = 930 + (i % perRow) * 42;
      const y = 124 + Math.floor(i / perRow) * 58;
      const img = this.add.image(x, y, ensureUnitTexture(this, this.run.enemyFaction, g.l)).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2).setFlipX(true);
      img.setScale(Math.min(0.75, 40 / img.height, 40 / img.width));
      text(this, x, y + 1, `${g.n}×`, 13).setOrigin(0.5, 0);
      img.setInteractive();
      img.on('pointerover', () => hint.setText(loadoutLongName(g.l)).setColor(COLOR.text));
      img.on('pointerout', () => hint.setText(HINT).setColor(COLOR.dim));
    });
    if (list.length > perRow * 2) text(this, 1250, ph + 8, `+${list.length - perRow * 2} weitere`, 13, COLOR.dim).setOrigin(1, 1);
  }

  // ---------------- Auswahl und Ausrüstung ----------------
  private clearPanel() {
    this.panelObjs.forEach((o) => o.destroy());
    this.panelObjs = [];
  }

  private renderSelection() {
    this.clearPanel();
    this.selG.clear();
    if (this.multi.length >= 2) { this.renderGroup(); return; }
    const sel = this.sel;
    if (!sel) return;
    const l = sel.squad ? sel.squad.unit : sel.enemy!.unit;
    const cx = sel.squad ? sel.squad.cx! : sel.enemy!.cx;
    const cy = sel.squad ? sel.squad.cy! : sel.enemy!.cy;
    const vet = sel.enemy?.vet ?? 0;
    const d = unitDef(l);
    const tId = this.terrainAt(cx, cy);
    this.drawRange(d, cx, cy, sel.side, TERRAIN[tId].rangePct);

    // Panel auf die Seite, die dem Trupp gegenüberliegt
    const PW = 460;
    const right = cx < GRID / 2;
    const px = right ? W - PW - 16 : 16;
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
    const py = right ? Math.max(186, 632 - PH) : Math.max(280, Math.min(330, H - 4 - PH));
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.panelObjs.push(o); return o; };
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, enemy ? COLOR.bloodHex : COLOR.goldHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    const blocker = add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    void blocker;
    const faction = enemy ? this.run.enemyFaction : this.run.faction;
    const icon = add(this.add.image(px + 36, py + 60, ensureUnitTexture(this, faction, l)).setOrigin(0.5, 1).setDepth(D + 1).setFlipX(enemy));
    icon.setScale(Math.min(0.9, 50 / icon.height, 54 / icon.width));
    add(title(this, px + 70, py + 10, l.base === 'geraet' ? WEAPONS[l.weapon].name : BASES[l.base].name, 19, enemy ? '#d0483a' : COLOR.gold).setDepth(D + 1));
    const sub = l.base === 'geraet' ? `Kriegsgerät · ${armorLabel(l.base, l.armor)}` : loadoutName(l);
    add(text(this, px + 70, py + 38, enemy ? `Feind · ${sub}` : `${sub} · Wert ${loadoutCost(l)} Gold`, 14, COLOR.dim).setDepth(D + 1));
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
    (['equip', 'orders'] as const).forEach((tb, i) => {
      const b = button(this, px + 16 + 55 + i * 116, y + 12, 110, 24, tb === 'equip' ? 'Ausrüstung' : 'Befehle', () => {
        if (this.tab === tb) return;
        this.tab = tb;
        this.ordersNote = '';
        sfx.play('pick');
        this.renderSelection();
      }, { size: 14 });
      b.setActive(this.tab === tb);
      add(b.container).setDepth(D + 2);
    });
    // Nochmal kaufen: gleiche Ausrüstung, gleiche Befehle
    const price = loadoutCost(sq.unit);
    const again = button(this, px + PW - 16 - 96 - 6 - 50, y + 12, 100, 24, `Nochmal ${price}g`, () => {
      if (this.run.squads.length >= MAX_SQUADS || !duplicate(this.run, sq)) return;
      autoPlace(this.run);
      sfx.play('pick');
      this.changed();
    }, { size: 13, font: 'body', onHover: (on) => setStats(l, on ? 'Wirbt einen weiteren Trupp mit gleicher Ausrüstung und gleichen Befehlen an.' : undefined) });
    if (this.run.gold < price || this.run.squads.length >= MAX_SQUADS) again.setEnabled(false);
    add(again.container).setDepth(D + 2);
    const dis = button(this, px + PW - 16 - 48, y + 12, 96, 24, this.confirmDismiss ? 'Sicher?' : 'Entlassen', () => {
      if (!this.confirmDismiss) { this.confirmDismiss = true; this.renderSelection(); return; }
      this.confirmDismiss = false;
      dismiss(this.run, sq);
      this.sel = null;
      this.changed();
    }, { size: 13, font: 'body', onHover: (on) => setStats(l, on ? `Entlassen erstattet den vollen Wert: +${dismissValue(sq)} Gold. Umrüsten erstattet ebenfalls alles.` : undefined) });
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
    const right = (group[0].cx ?? 0) < GRID / 2;
    const px = right ? W - PW - 16 : 16;
    const py = right ? 200 : 300;
    const D = DEPTH_UI + 6;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.panelObjs.push(o); return o; };
    const g = add(panel(this, px, py, PW, PH, 0.97));
    g.setDepth(D);
    g.lineStyle(2, COLOR.goldHex, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
    add(this.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
    const value = group.reduce((sum, q) => sum + loadoutCost(q.unit), 0);
    add(title(this, px + 16, py + 10, `${group.length} Trupps gewählt`, 19, COLOR.gold).setDepth(D + 1));
    add(text(this, px + 16, py + 38, `Wert ${value} Gold · Ziehen verschiebt alle gemeinsam`, 13, COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => { this.multi = []; this.renderSelection(); }, { size: 16 }).container).setDepth(D + 3);
    const stats = add(text(this, px + 16, py + 60, '', 13, COLOR.text, { wordWrap: { width: PW - 32 }, lineSpacing: -2 }).setDepth(D + 1));
    for (const q of group) this.drawIntent(q, 0);
    this.renderOrders(group[0], px, py + 124, PW, D, add, stats, group);
    const back = group.reduce((sum, q) => sum + dismissValue(q), 0);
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

  /** Vorschau auf dem Feld: was der Trupp mit seinem Bewegungsbefehl vorhat. */
  private drawIntent(q: { cx: number | null; cy: number | null; unit: Loadout; orders?: Orders; guard?: number }, side: 0 | 1) {
    if (q.cx === null || q.cy === null || q.guard !== undefined) return;
    const o = q.orders ?? DEFAULT_ORDERS;
    const g = this.selG;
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
      const hw = (rTiles * TILE_W) / Math.SQRT2;
      const hh = (rTiles * TILE_H) / Math.SQRT2;
      const pts: { x: number; y: number }[] = [];
      for (let k = 0; k <= 48; k++) pts.push({ x: c.x + Math.cos((k / 48) * Math.PI * 2) * hw, y: c.y + Math.sin((k / 48) * Math.PI * 2) * hh });
      g.lineStyle(1.5, col, alpha);
      for (let k = 0; k < 48; k += 2) g.lineBetween(pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y);
    };
    const label = (s: string, x: number, yy: number, center = false) => {
      const p = P(x, yy);
      this.panelObjs.push(text(this, center ? p.x : p.x + 10, p.y, s, 13, side === 0 ? '#e0c27a' : '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 3 }).setOrigin(center ? 0.5 : 0, 0.5).setDepth(8990));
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
      const hw = (r * TILE_W) / Math.SQRT2;
      const hh = (r * TILE_H) / Math.SQRT2;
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
      const imgs: Phaser.GameObjects.GameObject[] = squadImages(this, this.run.faction, s.unit, s.cx, s.cy, 0);
      const d = this.drag?.squad;
      const moving = d === s || (d !== undefined && this.multi.length >= 2 && this.multi.includes(d) && this.multi.includes(s));
      if (moving) (imgs as Phaser.GameObjects.Image[]).forEach((i) => i.setAlpha(0.35));
      const c = cellCenter(s.cx, s.cy);
      const badge = orderBadge(this, c.x, c.y - 30, s.orders);
      if (badge) imgs.push(badge);
      if (s.group) imgs.push(groupBanner(this, c.x + 22, c.y - 34, s.group));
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
  private setupInput() {
    this.boxG = this.add.graphics().setDepth(DEPTH_UI - 1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || p.rightButtonDown()) return;
      const cell = screenToCell(p.x, p.y);
      const s = cell ? this.squadAt(cell.cx, cell.cy) : undefined;
      if (s) this.pending = { squad: s, x: p.x, y: p.y };
      else this.box = { x: p.x, y: p.y, active: false };
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      // Rahmen aufziehen
      if (this.box) {
        if (!this.box.active && Math.hypot(p.x - this.box.x, p.y - this.box.y) > 10) { this.box.active = true; this.info.hide(); }
        if (this.box.active) {
          const g = this.boxG;
          g.clear();
          g.fillStyle(0xe0c27a, 0.08).fillRect(Math.min(p.x, this.box.x), Math.min(p.y, this.box.y), Math.abs(p.x - this.box.x), Math.abs(p.y - this.box.y));
          g.lineStyle(1.5, 0xe0c27a, 0.8).strokeRect(Math.min(p.x, this.box.x), Math.min(p.y, this.box.y), Math.abs(p.x - this.box.x), Math.abs(p.y - this.box.y));
        }
        return;
      }
      if (this.pending && !this.drag && Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > 8) {
        const squad = this.pending.squad;
        if (!this.multi.includes(squad)) this.multi = [];
        const ghost = this.add.image(p.x, p.y + 10, ensureUnitTexture(this, this.run.faction, squad.unit))
          .setOrigin(0.5, 1).setAlpha(0.85).setDepth(DEPTH_FX + 30);
        ghost.setScale(Math.min(0.9, 50 / ghost.height));
        this.drag = { squad, ghost };
        this.info.hide();
        this.renderSquads();
      }
      const cell = screenToCell(p.x, p.y);
      this.hoverG.clear();
      if (this.drag) {
        this.drag.ghost.setPosition(p.x, p.y + 10);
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
      const pend = this.pending;
      this.pending = null;
      const box = this.box;
      this.box = null;
      this.boxG.clear();
      if (box?.active) {
        // Alle eigenen Trupps im Rahmen wählen
        const x0 = Math.min(box.x, p.x), x1 = Math.max(box.x, p.x);
        const y0 = Math.min(box.y, p.y), y1 = Math.max(box.y, p.y);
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
        const cell = screenToCell(p.x, p.y);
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
      const cell = screenToCell(p.x, p.y);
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
