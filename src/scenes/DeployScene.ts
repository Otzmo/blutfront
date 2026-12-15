// Feldlager: Trupps anwerben, ausrüsten, aufstellen. Danach in die Schlacht.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawField, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { cellCenter, cellCorners, H, screenToCell, TILE_H, TILE_W, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title, type Button } from '../gfx/ui';
import { squadImages } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { terrainInfo } from '../gfx/terrainView';
import { GRID, MAX_SQUADS, PLAYER_ROWS, type SquadPlacement } from '../sim/types';
import { TERRAIN, type TerrainId } from '../sim/terrain';
import {
  ARMORS, BASE_ORDER, BASES, WEAPON_ORDER, WEAPONS, armorLabel, armorsFor, fmtFields, hasPavise, loadoutCost,
  loadoutLongName, rangeText, unitDef, type BaseType, type Loadout, type UnitDef,
} from '../sim/units';
import { autoPlace } from '../game/autoplace';
import {
  armorChangeCost, baseCost, changeArmor, changeWeapon, dismiss, dismissValue, isPlayerCell, loadRun, recruit,
  saveRun, weaponChangeCost, type RunState, type Squad,
} from '../game/run';
import { currentWave, type Wave } from '../game/waves';

const BASE_LABEL: Record<BaseType, string> = { fuss: 'Fußtruppen', reiter: 'Reiter', geraet: 'Kriegsgerät' };

const fmtSec = (ticks: number) => (ticks / 20).toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Stichpunkte zu den Werten eines Trupps. */
export function statLines(d: UnitDef, l: Loadout, vet = 0): string[] {
  const k = 100 + vet;
  const hp = Math.trunc((d.hp * k) / 100);
  const dmg = Math.trunc((d.damage * k) / 100);
  const lines = [
    `${d.squadSize}× · Leben ${hp} · Rüstung ${d.armor} · Tempo ${fmtFields(d.speed * 20)}`,
    `Schaden ${dmg} alle ${fmtSec(d.cooldown)} s · ${d.projectile === 'none' ? 'Nahkampf' : `Reichweite ${rangeText(d)}`}`,
  ];
  const extra: string[] = [];
  for (const b of BASE_ORDER) {
    const v = d.bonusVs[b];
    if (v && v !== 100) extra.push(`${v > 100 ? '+' : ''}${v - 100} % gegen ${BASE_LABEL[b]}`);
  }
  if (d.charge) extra.push(`Ansturm ${d.charge} %`);
  if (d.weapon.breakthrough) extra.push('Ansturm trifft alle im Umkreis');
  if (d.splash) extra.push('Flächenschaden');
  if (d.weapon.pierce) extra.push('Durchschlag');
  if (d.weapon.antiCharge) extra.push('Stoppt Ansturm');
  if (d.weapon.kite) extra.push('Weicht Nahkämpfern aus');
  if (d.weapon.hunter) extra.push('Jagt Schützen und Gerät');
  if (d.minRange) extra.push(`Trifft nichts näher als ${fmtFields(d.minRange)} Felder`);
  if (hasPavise(l)) extra.push('Pavese: −45 % Fernkampfschaden');
  if (vet) extra.push(`Veteranen: +${vet} % Leben und Schaden`);
  if (extra.length) lines.push(extra.join(' · '));
  return lines;
}

interface Sel {
  side: 0 | 1;
  squad?: Squad;
  enemy?: SquadPlacement;
}

export class DeployScene extends Phaser.Scene {
  private run!: RunState;
  private wave!: Wave;
  private squadGfx = new Map<number, Phaser.GameObjects.Image[]>();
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
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.input.mouse?.disableContextMenu();

    this.wave = currentWave(run);
    // Trupps ohne Platz (z. B. aus altem Spielstand) aufstellen
    if (run.squads.some((s) => s.cx === null)) { autoPlace(run); saveRun(run); }
    drawField(this, { terrain: this.wave.terrain });

    // Raster der eigenen Hälfte
    const grid = this.add.graphics().setDepth(-19000);
    for (const cy of PLAYER_ROWS) {
      for (let cx = 0; cx < GRID; cx++) {
        grid.lineStyle(1, COLOR.goldHex, 0.14);
        grid.strokePoints(cellCorners(cx, cy), true);
      }
    }
    this.selG = this.add.graphics().setDepth(-18950);
    this.hoverG = this.add.graphics().setDepth(-18900);

    // Gegner
    for (const sq of this.wave.squads) squadImages(this, run.enemyFaction, sq.unit, sq.cx, sq.cy, 1);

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
    button(this, 204, 252, 200, 26, 'Auto-Aufstellung', () => { autoPlace(this.run, true); this.changed(); }, { size: 13 });
    this.fight = button(this, 1160, 670, 200, 54, 'Zum Kampf!', () => {
      if (!this.run.squads.length) return;
      saveRun(this.run);
      fadeTo(this, 'Battle');
    }, { primary: true, size: 21 });

    text(this, W / 2 - 40, H - 20, 'Klick: Trupp wählen und ausrüsten  ·  Ziehen: umstellen  ·  Klick aufs Gelände: Wirkung', 14, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
    this.refreshCamp();
  }

  private refreshCamp() {
    const run = this.run;
    this.goldText.setText(`${run.gold} Gold`);
    const value = run.squads.reduce((s, q) => s + loadoutCost(q.unit), 0);
    this.armyText.setText(`${run.squads.length} / ${MAX_SQUADS} Trupps · Heereswert ${value}`);
    for (const [b, btn] of this.recruitBtns) btn.setEnabled(run.gold >= baseCost(b) && run.squads.length < MAX_SQUADS);
    this.fight.setEnabled(run.squads.length > 0);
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
    const PW = 380;
    const right = cx < GRID / 2;
    const px = right ? W - PW - 16 : 16;
    const enemy = sel.side === 1;
    const weapons = enemy ? [] : WEAPON_ORDER[l.base];
    const wRows = Math.ceil(weapons.length / 2);
    const PH = enemy ? 156 : 250 + wRows * 25;
    const py = right ? Math.max(186, 632 - PH) : Math.max(284, Math.min(330, H - 10 - PH));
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
    const sub = l.base === 'geraet' ? `Kriegsgerät · ${armorLabel(l.base, l.armor)}` : `${WEAPONS[l.weapon].name} · ${armorLabel(l.base, l.armor)}`;
    add(text(this, px + 70, py + 38, enemy ? `Feind · ${sub}` : `${sub} · Wert ${loadoutCost(l)} Gold`, 14, COLOR.dim).setDepth(D + 1));
    add(button(this, px + PW - 22, py + 22, 26, 26, '×', () => { this.sel = null; this.renderSelection(); }, { size: 16 }).container).setDepth(D + 3);

    const stats = add(text(this, px + 16, py + 62, '', 14, COLOR.text, { wordWrap: { width: PW - 32 }, lineSpacing: -1 }).setDepth(D + 1));
    const setStats = (lo: Loadout) => {
      stats.setText([...statLines(unitDef(lo), lo, vet), WEAPONS[lo.weapon].desc].join('\n'));
    };
    setStats(l);
    if (tId !== 0) {
      add(text(this, px + PW - 44, py + 12, `Steht in: ${TERRAIN[tId].name}`, 13, '#9fbf7a').setOrigin(1, 0).setDepth(D + 1));
    }
    if (enemy) return;
    const sq = sel.squad!;
    let y = py + 150;

    // Waffen
    add(text(this, px + 16, y, l.base === 'geraet' ? 'Maschine' : 'Waffe', 15, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setDepth(D + 1));
    add(text(this, px + PW - 16, y + 2, 'Umrüsten und Entlassen erstatten alles', 12, COLOR.dim, { fontStyle: 'italic' }).setOrigin(1, 0).setDepth(D + 1));
    y += 20;
    weapons.forEach((wid, i) => {
      const bx = px + 16 + (i % 2) * 176 + 85;
      const by = y + Math.floor(i / 2) * 25 + 11;
      const cur = wid === l.weapon;
      const cost = weaponChangeCost(sq, wid);
      const label = cur ? `${WEAPONS[wid].name} ✓` : `${WEAPONS[wid].name}  ${cost >= 0 ? `${cost}g` : `+${-cost}g zurück`}`;
      const b = button(this, bx, by, 170, 22, label, () => {
        if (changeWeapon(this.run, sq, wid)) { sfx.play('pick'); this.changed(); }
      }, { size: 14, font: 'body', onHover: (on) => setStats(on ? { ...l, weapon: wid } : l) });
      b.setActive(cur);
      if (!cur && cost > this.run.gold) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    });
    y += wRows * 25 + 4;

    // Rüstung
    add(text(this, px + 16, y, 'Rüstung', 15, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setDepth(D + 1));
    y += 20;
    const armors = armorsFor(l.base);
    const aw = (PW - 32 - (armors.length - 1) * 6) / armors.length;
    armors.forEach((a, i) => {
      const cur = a === l.armor;
      const cost = armorChangeCost(sq, a);
      const val = l.base === 'geraet' ? (a === 'schwer' ? 3 : 0) : ARMORS[a].armor;
      const label = cur ? `${armorLabel(l.base, a)} +${val} ✓` : `${armorLabel(l.base, a)} +${val}  ${cost >= 0 ? `${cost}g` : `+${-cost}g`}`;
      const b = button(this, px + 16 + aw / 2 + i * (aw + 6), y + 11, aw, 22, label, () => {
        if (changeArmor(this.run, sq, a)) { sfx.play('pick'); this.changed(); }
      }, { size: 13, font: 'body', onHover: (on) => setStats(on ? { ...l, armor: a } : l) });
      b.setActive(cur);
      if (!cur && cost > this.run.gold) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
    });
    y += 30;

    // Entlassen
    const dis = button(this, px + PW / 2, y + 12, 230, 24, this.confirmDismiss ? 'Wirklich entlassen?' : `Entlassen (+${dismissValue(sq)} Gold)`, () => {
      if (!this.confirmDismiss) { this.confirmDismiss = true; this.renderSelection(); return; }
      this.confirmDismiss = false;
      dismiss(this.run, sq);
      this.sel = null;
      this.changed();
    }, { size: 13 });
    add(dis.container).setDepth(D + 2);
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
    saveRun(this.run);
    this.renderSquads();
    this.refreshCamp();
    if (this.sel?.squad && !this.run.squads.includes(this.sel.squad)) this.sel = null;
    this.renderSelection();
  }

  private renderSquads() {
    for (const imgs of this.squadGfx.values()) imgs.forEach((i) => i.destroy());
    this.squadGfx.clear();
    for (const s of this.run.squads) {
      if (s.cx === null || s.cy === null) continue;
      const imgs = squadImages(this, this.run.faction, s.unit, s.cx, s.cy, 0);
      if (this.drag?.squad === s) imgs.forEach((i) => i.setAlpha(0.35));
      this.squadGfx.set(s.id, imgs);
    }
  }

  private squadAt(cx: number, cy: number): Squad | undefined {
    return this.run.squads.find((s) => s.cx === cx && s.cy === cy);
  }

  // ---------------- Eingabe ----------------
  private setupInput() {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return;
      const cell = screenToCell(p.x, p.y);
      if (!cell) return;
      const s = this.squadAt(cell.cx, cell.cy);
      if (s && p.leftButtonDown()) this.pending = { squad: s, x: p.x, y: p.y };
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.pending && !this.drag && Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > 8) {
        const squad = this.pending.squad;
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
          const ok = isPlayerCell(cell.cx, cell.cy);
          this.hoverG.fillStyle(ok ? 0x7fbf5a : 0xd0483a, 0.25).fillPoints(cellCorners(cell.cx, cell.cy), true);
          this.hoverG.lineStyle(2, ok ? 0x9fdf7a : 0xd0483a, 0.8).strokePoints(cellCorners(cell.cx, cell.cy), true);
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
      if (this.drag) {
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
      if (!cell) { this.sel = null; this.info.hide(); this.renderSelection(); return; }
      const own = pend?.squad ?? this.squadAt(cell.cx, cell.cy);
      const foe = this.wave.squads.find((s) => s.cx === cell.cx && s.cy === cell.cy);
      if (own) {
        this.info.hide();
        this.sel = { side: 0, squad: own };
        sfx.play('click');
      } else if (foe) {
        this.info.hide();
        this.sel = { side: 1, enemy: foe };
        sfx.play('click');
      } else {
        this.sel = null;
        this.info.show(cell.cx, cell.cy, p.x, p.y);
      }
      this.renderSelection();
    });
  }
}
