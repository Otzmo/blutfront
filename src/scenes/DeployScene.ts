import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawField, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { cellCorners, H, screenToCell, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title } from '../gfx/ui';
import { squadImages } from '../gfx/units';
import { GRID, PLAYER_ROWS, type UnitMods } from '../sim/types';
import { FACTION_NAMES, UNITS, type UnitKind } from '../sim/units';
import { autoPlace } from '../game/autoplace';
import { isBoss, isPlayerCell, loadRun, modsFor, saveRun, TOTAL_WAVES, type RunState, type Squad } from '../game/run';
import { currentWave, type Wave } from '../game/waves';
import { RELICS } from '../game/relics';
import { DIFFICULTY_NAMES } from './MenuScene';

const TRAY = { x: 16, y: 556, w: 410, h: 148 };
const CARD = 58;

export function statLine(kind: UnitKind, mods: UnitMods): string {
  const d = UNITS[kind];
  const hp = Math.trunc((d.hp * mods.hpPct) / 100);
  const dmg = Math.trunc((d.damage * mods.dmgPct) / 100);
  const range = d.projectile === 'none' ? 'Nahkampf' : `Reichweite ${(d.range / 1000).toFixed(0)}`;
  return `${d.squadSize + mods.extra}× · LP ${hp} · Schaden ${dmg} · Rüstung ${d.armor + mods.armor} · ${range}`;
}

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function modsLine(mods: UnitMods): string {
  const parts: string[] = [];
  if (mods.hpPct !== 100) parts.push(`${sign(mods.hpPct - 100)}% LP`);
  if (mods.dmgPct !== 100) parts.push(`${sign(mods.dmgPct - 100)}% Schaden`);
  if (mods.armor) parts.push(`${sign(mods.armor)} Rüstung`);
  if (mods.speedPct !== 100) parts.push(`${sign(mods.speedPct - 100)}% Tempo`);
  if (mods.extra) parts.push(`${sign(mods.extra)} Krieger`);
  if ((mods.rangePct ?? 100) !== 100) parts.push(`${sign((mods.rangePct ?? 100) - 100)}% Reichweite`);
  if (mods.chargePct) parts.push(`${sign(mods.chargePct)}% Ansturm`);
  return parts.join(', ');
}

export class DeployScene extends Phaser.Scene {
  private run!: RunState;
  private wave!: Wave;
  private squadGfx = new Map<number, Phaser.GameObjects.Image[]>();
  private trayObjs: Phaser.GameObjects.GameObject[] = [];
  private hoverG!: Phaser.GameObjects.Graphics;
  private drag: { squad: Squad; ghost: Phaser.GameObjects.Image } | null = null;
  private tip!: Phaser.GameObjects.Container;
  private tipBg!: Phaser.GameObjects.Graphics;
  private tipText!: Phaser.GameObjects.Text;
  private reserveInfo!: Phaser.GameObjects.Text;

  constructor() { super('Deploy'); }

  create() {
    sfx.music('menu');
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    this.run = run;
    this.squadGfx.clear();
    this.trayObjs = [];
    this.drag = null;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.input.mouse?.disableContextMenu();

    drawField(this);
    this.wave = currentWave(run);

    // Raster der eigenen Hälfte
    const grid = this.add.graphics().setDepth(-19000);
    for (const cy of PLAYER_ROWS) {
      for (let cx = 0; cx < GRID; cx++) {
        grid.lineStyle(1, COLOR.goldHex, 0.16);
        grid.strokePoints(cellCorners(cx, cy), true);
      }
    }
    this.hoverG = this.add.graphics().setDepth(-18900);

    // Gegner
    for (const sq of this.wave.squads) squadImages(this, sq.kind, sq.cx, sq.cy, sq.mods.extra, 1);

    this.buildPanels();
    this.renderSquads();
    this.buildTooltip();
    this.setupInput();
  }

  // ---------------- Panels ----------------
  private buildPanels() {
    const run = this.run;
    const boss = isBoss(run.wave);

    // Eigenes Heer (oben links)
    const relics = run.relics ?? [];
    const counts = new Map<UnitKind, number>();
    for (const s of run.squads) counts.set(s.kind, (counts.get(s.kind) ?? 0) + 1);
    const panelH = 104 + counts.size * 26 + (relics.length ? 44 : 0);
    panel(this, 16, 16, 370, panelH);
    title(this, 32, 26, `Welle ${run.wave} / ${TOTAL_WAVES}`, 26);
    text(this, 32, 62, `${FACTION_NAMES[run.faction]} · ${DIFFICULTY_NAMES[run.difficulty]}`, 15, COLOR.dim);
    let y = 90;
    text(this, 32, y, 'Dein Heer', 17, COLOR.gold, { fontFamily: 'Cinzel, serif' });
    text(this, 372, y + 3, 'Maus drüber: Werte', 12, COLOR.dim, { fontStyle: 'italic' }).setOrigin(1, 0);
    y += 26;
    for (const [kind, n] of counts) {
      const img = this.add.image(46, y + 22, kind).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
      img.setScale(Math.min(0.5, 24 / img.height));
      const mods = modsFor(run, kind);
      const ml = modsLine(mods);
      text(this, 66, y + 2, `${n}× ${UNITS[kind].name}`, 16, ml ? COLOR.good : COLOR.text);
      if (ml) text(this, 372, y + 4, '▲', 13, COLOR.good).setOrigin(1, 0);
      const rowY = y;
      const zone = this.add.zone(24, y, 354, 24).setOrigin(0).setInteractive().setDepth(DEPTH_UI + 3);
      zone.on('pointerover', () => this.showTip(kind, mods, 394, rowY - 10, false, ml));
      zone.on('pointerout', () => this.tip.setVisible(false));
      y += 26;
    }
    if (relics.length) {
      y += 6;
      text(this, 32, y + 8, 'Relikte', 14, COLOR.gold, { fontFamily: 'Cinzel, serif' });
      relics.forEach((id, i) => {
        const ix = 112 + i * 32;
        const icon = this.add.image(ix, y + 16, `relic_${id}`).setScale(0.7).setDepth(DEPTH_UI + 2).setInteractive();
        icon.on('pointerover', () => this.showTextTip(`${RELICS[id].name}\n${RELICS[id].desc}`, ix + 20, y + 20));
        icon.on('pointerout', () => this.tip.setVisible(false));
      });
    }
    button(this, 320, 40, 90, 28, 'Menü', () => fadeTo(this, 'Menu'), { size: 13 });
    soundButton(this, 252, 40, 28);

    // Gegner (oben rechts)
    panel(this, 880, 16, 384, 182);
    title(this, 896, 26, this.wave.name, 22, boss ? COLOR.blood : '#d8cdb8');
    if (boss) text(this, 1250, 32, 'BOSS', 16, COLOR.bad, { fontFamily: 'Cinzel, serif', fontStyle: '700' }).setOrigin(1, 0);
    const ec = new Map<UnitKind, number>();
    for (const s of this.wave.squads) ec.set(s.kind, (ec.get(s.kind) ?? 0) + 1);
    let ex = 900;
    for (const [kind, n] of ec) {
      const img = this.add.image(ex + 22, 122, kind).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2).setFlipX(true);
      img.setScale(Math.min(0.75, 48 / img.height, 52 / img.width));
      text(this, ex + 22, 126, `${n}×`, 16).setOrigin(0.5, 0);
      ex += 60;
    }
    const em = this.wave.squads[0]?.mods;
    if (em) {
      const ml = modsLine(em);
      text(this, 896, 156, ml ? `Feindliche Verstärkung: ${ml}` : 'Feinde ohne Verstärkung', 14, ml ? COLOR.bad : COLOR.dim);
    }

    // Reserve (unten links)
    panel(this, TRAY.x, TRAY.y, TRAY.w, TRAY.h);
    text(this, TRAY.x + 14, TRAY.y + 8, 'Reserve', 16, COLOR.gold, { fontFamily: 'Cinzel, serif' });
    this.reserveInfo = text(this, TRAY.x + TRAY.w - 14, TRAY.y + 10, '', 13, COLOR.dim).setOrigin(1, 0);

    // Aktionen (unten rechts)
    button(this, 1160, 560, 200, 40, 'Alle zurück', () => {
      for (const s of this.run.squads) { s.cx = null; s.cy = null; }
      this.changed();
    }, { size: 15 });
    button(this, 1160, 610, 200, 40, 'Auto-Aufstellung', () => { autoPlace(this.run, true); this.changed(); }, { size: 15 });
    const fight = button(this, 1160, 670, 200, 54, 'Zum Kampf!', () => {
      if (!this.run.squads.some((s) => s.cx !== null)) return;
      saveRun(this.run);
      fadeTo(this, 'Battle');
    }, { primary: true, size: 21 });
    const onChange = () => fight.setEnabled(this.run.squads.some((s) => s.cx !== null));
    this.events.on('squads-changed', onChange);
    this.events.once('shutdown', () => this.events.off('squads-changed', onChange));

    text(this, W / 2 + 60, H - 22, 'Ziehe Trupps auf deine Hälfte  ·  Rechtsklick: zurück in die Reserve', 14, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
  }

  private changed() {
    saveRun(this.run);
    this.renderSquads();
  }

  // ---------------- Trupps ----------------
  private renderSquads() {
    for (const imgs of this.squadGfx.values()) imgs.forEach((i) => i.destroy());
    this.squadGfx.clear();
    for (const s of this.run.squads) {
      if (s.cx === null || s.cy === null) continue;
      const imgs = squadImages(this, s.kind, s.cx, s.cy, modsFor(this.run, s.kind).extra, 0);
      if (this.drag?.squad === s) imgs.forEach((i) => i.setAlpha(0.35));
      this.squadGfx.set(s.id, imgs);
    }
    this.renderTray();
    this.events.emit('squads-changed');
  }

  private renderTray() {
    this.trayObjs.forEach((o) => o.destroy());
    this.trayObjs = [];
    const reserve = this.run.squads.filter((s) => s.cx === null);
    const perRow = 6;
    const shown = reserve.slice(0, 12);
    shown.forEach((s, i) => {
      const x = TRAY.x + 16 + (i % perRow) * (CARD + 6);
      const y = TRAY.y + 34 + Math.floor(i / perRow) * (CARD + 4);
      const g = this.add.graphics().setDepth(DEPTH_UI + 1);
      g.fillStyle(0x1e1816, 1).fillRoundedRect(x, y, CARD, CARD, 4);
      g.lineStyle(1, COLOR.panelEdge, 1).strokeRoundedRect(x, y, CARD, CARD, 4);
      const img = this.add.image(x + CARD / 2, y + CARD - 4, s.kind).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
      img.setScale(Math.min(0.75, (CARD - 8) / img.height, (CARD - 6) / img.width));
      if (this.drag?.squad === s) img.setAlpha(0.35);
      const zone = this.add.zone(x, y, CARD, CARD).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.leftButtonDown()) this.startDrag(s, p); });
      zone.on('pointerover', () => this.showTip(s.kind, modsFor(this.run, s.kind), x + CARD + 6, y - 40));
      zone.on('pointerout', () => this.tip.setVisible(false));
      this.trayObjs.push(g, img, zone);
    });
    const placed = this.run.squads.length - reserve.length;
    this.reserveInfo.setText(reserve.length > 12 ? `+${reserve.length - 12} weitere · ${placed} im Feld` : `${placed} im Feld`);
    if (reserve.length === 0) {
      this.trayObjs.push(text(this, TRAY.x + TRAY.w / 2, TRAY.y + 84, 'Alle Trupps stehen im Feld.', 15, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5));
    }
  }

  private squadAt(cx: number, cy: number): Squad | undefined {
    return this.run.squads.find((s) => s.cx === cx && s.cy === cy);
  }

  // ---------------- Tooltip ----------------
  private buildTooltip() {
    this.tipBg = this.add.graphics();
    this.tipText = this.add.text(10, 8, '', { fontFamily: '"EB Garamond", Georgia, serif', fontSize: '15px', color: COLOR.text, wordWrap: { width: 300 } });
    this.tip = this.add.container(0, 0, [this.tipBg, this.tipText]).setDepth(DEPTH_UI + 20).setVisible(false);
  }

  private showTip(kind: UnitKind, mods: UnitMods, x: number, y: number, enemy = false, extra = '') {
    const d = UNITS[kind];
    this.showTextTip(`${d.name}${enemy ? ' (Feind)' : ''}\n${statLine(kind, mods)}\n${d.desc}${extra ? `\nVerbessert: ${extra}` : ''}`, x, y, enemy);
  }

  private showTextTip(str: string, x: number, y: number, enemy = false) {
    this.tipText.setText(str);
    const w = this.tipText.width + 20;
    const h = this.tipText.height + 16;
    this.tipBg.clear().fillStyle(0x0c0909, 0.95).fillRoundedRect(0, 0, w, h, 4)
      .lineStyle(1, enemy ? COLOR.bloodHex : COLOR.goldHex, 1).strokeRoundedRect(0, 0, w, h, 4);
    this.tip.setPosition(Phaser.Math.Clamp(x, 4, W - w - 4), Phaser.Math.Clamp(y, 4, H - h - 4)).setVisible(true);
  }

  // ---------------- Eingabe ----------------
  private setupInput() {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return; // Buttons oder Reserve
      const cell = screenToCell(p.x, p.y);
      if (!cell) return;
      const s = this.squadAt(cell.cx, cell.cy);
      if (!s) return;
      if (p.rightButtonDown()) {
        s.cx = null; s.cy = null;
        this.tip.setVisible(false);
        this.changed();
        return;
      }
      this.startDrag(s, p);
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const cell = screenToCell(p.x, p.y);
      this.hoverG.clear();
      if (this.drag) {
        this.drag.ghost.setPosition(p.x, p.y + 10).setDepth(DEPTH_FX + 30);
        this.tip.setVisible(false);
        if (cell) {
          const ok = isPlayerCell(cell.cx, cell.cy);
          this.hoverG.fillStyle(ok ? 0x7fbf5a : 0xd0483a, 0.25).fillPoints(cellCorners(cell.cx, cell.cy), true);
          this.hoverG.lineStyle(2, ok ? 0x9fdf7a : 0xd0483a, 0.8).strokePoints(cellCorners(cell.cx, cell.cy), true);
        }
        return;
      }
      if (!cell) { if (!this.overTray(p)) this.tip.setVisible(false); return; }
      const own = this.squadAt(cell.cx, cell.cy);
      const enemy = this.wave.squads.find((s) => s.cx === cell.cx && s.cy === cell.cy);
      if (own || isPlayerCell(cell.cx, cell.cy)) {
        this.hoverG.lineStyle(2, COLOR.goldHex, own ? 0.9 : 0.4).strokePoints(cellCorners(cell.cx, cell.cy), true);
      }
      if (own) this.showTip(own.kind, modsFor(this.run, own.kind), p.x + 18, p.y + 18);
      else if (enemy) this.showTip(enemy.kind, enemy.mods, p.x + 18, p.y + 18, true);
      else this.tip.setVisible(false);
    });

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.drag) return;
      const { squad, ghost } = this.drag;
      ghost.destroy();
      this.drag = null;
      this.hoverG.clear();
      const cell = screenToCell(p.x, p.y);
      if (cell && isPlayerCell(cell.cx, cell.cy)) {
        const other = this.squadAt(cell.cx, cell.cy);
        if (other && other !== squad) { other.cx = squad.cx; other.cy = squad.cy; }
        squad.cx = cell.cx;
        squad.cy = cell.cy;
      } else if (this.overTray(p)) {
        squad.cx = null;
        squad.cy = null;
      }
      this.changed();
    });
  }

  private overTray(p: Phaser.Input.Pointer) {
    return p.x >= TRAY.x && p.x <= TRAY.x + TRAY.w && p.y >= TRAY.y && p.y <= TRAY.y + TRAY.h;
  }

  private startDrag(squad: Squad, p: Phaser.Input.Pointer) {
    const ghost = this.add.image(p.x, p.y + 10, squad.kind).setOrigin(0.5, 1).setAlpha(0.85).setDepth(DEPTH_FX + 30);
    ghost.setScale(Math.min(0.9, 60 / ghost.height));
    this.drag = { squad, ghost };
    this.tip.setVisible(false);
    this.renderSquads();
  }
}
