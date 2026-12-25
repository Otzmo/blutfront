// Feldlager: Trupps anwerben, ausrüsten, aufstellen. Danach in die Schlacht.
import Phaser from 'phaser';
import { addWeather } from '../gfx/atmosphere';
import { sfx } from '../audio/sfx';
import { groundStyleFor } from '../gfx/groundArt';
import { drawField, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { cellCenter, cellCorners, RX, RY, screenToCell, toScreen, W } from '../gfx/iso';
import { button, COLOR, text, wrapAdd, type Button, type Wrap } from '../gfx/ui';
import { MOBILE } from '../gfx/mobile';
import { setupZoom, type ZoomCam } from '../gfx/zoomCam';
import { setupDeployZoom } from './deploy/zoom';
import { squadImages } from '../gfx/units';
import { drawFlag, squadMarks } from '../gfx/campaignMarks';
import { battleWave, RIVAL_ID, nodeAt, regionsOf } from '../core/campaign';
import { BANNERS, CONDITIONS } from '../content/effects';
import { ensureUnitTexture } from '../gfx/unitArt';
import { terrainInfo } from '../gfx/terrainView';
import { dashLine, moveIcon, orderBadge } from '../gfx/orderIcons';
import { DEFAULT_ORDERS, ENEMY_ROWS, GRID, NEAR_START, PLAYER_ROWS, startOf, type OrderStart, type Orders } from '../core/types';
import { unitDef, type Loadout } from '../core/units';
import { autoPlace } from '../core/autoplace';
import { isPlayerCell, sameLoadout, setOrders, squadOrders, type RunState, type Squad } from '../core/run';
import { loadRun, saveRun } from '../platform/save';
import { currentWave, type Wave } from '../core/waves';
import {
  MOVE_CHOICES,
  moveName,
  moveText,
  ordersText,
  pathAttackText,
  pathHoldText,
  pathText,
  startName,
  startText,
} from '../gfx/orderText';
import { t } from '../i18n';
import { condName, condText } from '../gfx/names';
import { bossRuleText, waveRegionName } from '../gfx/campaignText';
import { T_RIVER } from '../core/terrain';
import { baseLabel, Sel, PW, M, IW, fitW, setExplain } from './deploy/shared';
import { renderSelection, unitName } from './deploy/selection';
import { buildCamp, refreshCamp } from './deploy/camp';
import { dropSquad, renderPlans, renderSquads, squadAt, addPathPoint, finishPath } from './deploy/placement';
import { setupPadField } from './deploy/padField';

export class DeployScene extends Phaser.Scene {
  run!: RunState;
  wave!: Wave;
  squadGfx = new Map<number, Phaser.GameObjects.GameObject[]>();
  hoverG!: Phaser.GameObjects.Graphics;
  selG!: Phaser.GameObjects.Graphics;
  /** Leuchten unter Trupps, die ein eigenes Banner stärkt (`drawBannerGlow`). */
  bannerG?: Phaser.GameObjects.Graphics;
  pending: { squad: Squad; x: number; y: number } | null = null;
  drag: { squad: Squad; ghost: Phaser.GameObjects.Image } | null = null;
  sel: Sel | null = null;
  panelObjs: Phaser.GameObjects.GameObject[] = [];
  goldText!: Phaser.GameObjects.Text;
  armyText!: Phaser.GameObjects.Text;
  archBtn: Button | null = null;
  fight!: Button;
  info!: ReturnType<typeof terrainInfo>;
  confirmDismiss = false;
  confirmAll = false;
  /** Mehrfachauswahl (mindestens zwei Trupps). */
  multi: Squad[] = [];
  /** Rahmen aufziehen. */
  box: { x: number; y: number; active: boolean } | null = null;
  boxG!: Phaser.GameObjects.Graphics;
  /** Rückgängig: frühere Zustände (Gold, Trupps). */
  undoStack: string[] = [];
  lastState = '';
  undoBtn!: Button;
  zc!: ZoomCam;
  /** Feindpläne: Absichten aller Gegner gleichzeitig auf dem Feld */
  showPlans = false;
  planG!: Phaser.GameObjects.Graphics;
  planObjs: Phaser.GameObjects.GameObject[] = [];
  plansBtn!: Button;
  planHint: Phaser.GameObjects.Text | null = null;
  panelWrap: Wrap | null = null;
  /** Erklärtext der Befehlsseite (für Darüberfahren an anderen Knöpfen). */
  ordersBase = '';
  panelRect: { px: number; py: number; PW: number; PH: number; right: boolean } | null = null;
  dismissAllBtn!: Button;
  healAllBtn: Button | null = null;
  moreObjs: (Phaser.GameObjects.Container | Phaser.GameObjects.Graphics)[] = [];
  tab: 'orders' | 'profile' = 'orders';
  /** Flankenweg zeichnen: Trupps, die den Weg bekommen, und die Punkte (Weltfelder) beim Ziehen. */
  pathDraw: { members: Squad[]; pts: { x: number; y: number }[] | null } | null = null;
  ordersNote = '';
  noteFor: Squad | null = null;
  /** Feldzeiger für Steuerkreuz/Pfeiltasten (`deploy/padField.ts`): Feld, getragener Trupp, Grafik. */
  padCur: { cx: number; cy: number } | null = null;
  padCarry: Squad | null = null;
  padG: Phaser.GameObjects.Graphics | null = null;
  padHint: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('Deploy');
  }

  create() {
    this.bannerG = undefined; // alte Szene ist abgeräumt
    sfx.music('main');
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

    // Bedingung, Sonderregel der Bossschlacht oder Region der Welle oben anzeigen
    const notes: string[] = [];
    if (this.wave.condition) {
      const cd = CONDITIONS[this.wave.condition];
      notes.push(`${cd.icon} ${condName(cd.id)}: ${condText(cd.id)}`);
    }
    const cc = run.campaign;
    if (!cc) {
      // Wellen-Modus: Region der Welle, dazu der Fluss
      notes.push(waveRegionName(run));
      if (this.wave.terrain.includes(T_RIVER)) notes.push(bossRuleText('fluss'));
    }
    if (cc?.target && nodeAt(cc, cc.target[0], cc.target[1]).t === 'boss') notes.push(bossRuleText(regionsOf(this.run)[cc.region].boss));
    if (notes.length)
      text(this, W / 2, 8, notes.join('   ·   '), MOBILE ? 17 : 14, '#a8d8f0', { backgroundColor: '#0a0c10cc', padding: { x: 10, y: 4 } })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH_FX + 12);
    this.info = terrainInfo(this, this.wave.terrain, DEPTH_UI + 18);
    this.info.outline.setDepth(-18850); // Umriss liegt auf dem Feld (zoomt mit)
    this.zc = setupZoom(this, { uiDepth: DEPTH_FX + 10, dragPan: false, enabled: true, onGesture: () => this.cancelPointer() });
    buildCamp(this);
    renderSquads(this);
    this.setupInput();
    setupPadField(this);
    setupDeployZoom(this);
    renderPlans(this);
  }

  // ---------------- Rückgängig ----------------
  snapshot(): string {
    const r = this.run;
    return JSON.stringify({ gold: r.gold, nextId: r.nextId, squads: r.squads });
  }

  /** Merkt sich den Zustand vor der letzten Änderung. */
  record() {
    const cur = this.snapshot();
    if (cur === this.lastState) return;
    this.undoStack.push(this.lastState);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.lastState = cur;
  }

  undo() {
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
    renderSquads(this);
    refreshCamp(this);
    renderSelection(this);
  }

  /** Fügt ein Objekt dem Auswahlfenster hinzu (auf dem Handy in den vergrößerten Container). */
  padd<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.panelObjs.push(o);
    if (this.panelWrap && (o as unknown as { depth: number }).depth >= DEPTH_UI) wrapAdd(this.panelWrap, o);
    return o;
  }

  /** Befehlsseite in zwei Stufen: Bewegung (mit Unterwahl) und Startzeit. Mit `group` für mehrere Trupps. Gibt die Unterkante zurück. */
  renderOrders(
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
    const explain = (txt?: string) => {
      stats.setColor(txt ? COLOR.text : '#d8cdb8');
      setExplain(stats, txt ?? base);
    };
    const done = () => {
      sfx.play('pick');
      this.record();
      refreshCamp(this);
      saveRun(this.run);
      renderSquads(this);
      renderSelection(this);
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
    // Bewegungsknöpfe größer und mit Bildzeichen, damit das Fenster nicht leer wirkt
    const MROWH = 38;
    const MBH = 32;
    const cw = (IW - 6) / 2;
    let y = y0;

    // Bewegung (Ziel ist immer der nächste Feind)
    heading(t('deploy.movement'), y);
    y += 22;
    const ranged = members.some((q) => unitDef(q.unit).projectile !== 'none');
    const choices = MOVE_CHOICES.filter((m) => m !== 'abstand' || ranged || o.move === 'abstand');
    choices.forEach((m, i) => {
      const c = { x: px + M + cw / 2 + (i % 2) * (cw + 6), y: y + Math.floor(i / 2) * MROWH + MBH / 2 };
      const b = button(
        this,
        c.x,
        c.y,
        cw,
        MBH,
        moveName(m),
        () => {
          if (o.move !== m) apply({ ...o, move: m });
        },
        {
          size: 13,
          font: 'body',
          padLeft: 24,
          onHover: (on) => explain(on ? moveText(m) : undefined),
        },
      );
      b.setActive(o.move === m);
      b.container.add(moveIcon(this, -cw / 2 + 16, 0, m, 1.3));
      add(b.container).setDepth(D + 2);
    });
    y += Math.ceil(choices.length / 2) * MROWH + 2;
    // Unterwahl nur, wo sie gilt
    const opt = (label: string, x: number, w: number, active: boolean, hint: string, f: () => void) => {
      const b = button(this, x + w / 2, y + BH / 2, w, BH, label, f, {
        size: 13,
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
    const rowLabel = (s: string) => add(fitW(text(this, px + M, y + BH / 2, s, 13, COLOR.dim).setOrigin(0, 0.5), LW - 4).setDepth(D + 1));
    if (o.move === 'flanke') {
      const drawing = this.pathDraw !== null && this.pathDraw.members[0] === members[0];
      const has = !!o.path?.length;
      rowLabel(t('deploy.path'));
      if (drawing) {
        add(fitW(text(this, ox, y + BH / 2, t('deploy.dragOnField'), 12, '#9fbf7a').setOrigin(0, 0.5), w2).setDepth(D + 1));
        opt(t('deploy.cancel'), ox + w2 + 6, w2, false, pathText(), () => {
          this.pathDraw = null;
          renderSelection(this);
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
          renderSelection(this);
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
    // Startzeit; wer hält, geht nie los
    if (o.move !== 'halten') {
      y += 2;
      heading(t('deploy.start'), y);
      y += 22;
      const row = (starts: OrderStart[]) => {
        const w = (IW - 6 * (starts.length - 1)) / starts.length;
        starts.forEach((s, i) =>
          opt(startName(s), px + M + i * (w + 6), w, o.start === s, startText(s), () => {
            if (o.start !== s) apply({ ...o, start: s });
          }),
        );
        y += ROWH;
      };
      row([0, 'nah']);
      row([5, 10, 15]);
      y += 4;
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
        { size: 13, font: 'body', onHover: (on) => explain(on ? hint : undefined) },
      );
      if (count < 2) b.setEnabled(false);
      add(b.container).setDepth(D + 2);
      y += 26;
    };
    share('loadout', t('deploy.shareType'), sameGear, t('deploy.shareTypeHint', { name: unitName(sq.unit, this.run.faction) }));
    share(
      'base',
      t('deploy.shareBase', { base: baseLabel(sq.unit.base) }),
      sameBase,
      t('deploy.shareBaseHint', { base: baseLabel(sq.unit.base) }),
    );
    return y + 4;
  }

  /** Vorschau auf dem Feld: was der Trupp mit seinem Bewegungsbefehl vorhat. */
  drawIntent(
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
    const wait = startOf(o);
    const arrow = (pts: { x: number; y: number }[], dashed = wait !== 0) => {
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
    // Startzeit: gestrichelter Pfeil mit Beschriftung über seinem Anfang, bei „Feind nah“ dazu der Kreis, der ihn weckt
    if (wait !== 0) label(wait === 'nah' ? t('deploy.whenNear') : t('deploy.after', { n: wait }), wx - 0.7, start + dir * 2, true);
    if (wait === 'nah' && labels) {
      const c = P(wx, wy);
      g.lineStyle(2, 0x9fbf7a, 0.9).strokeEllipse(c.x, c.y, (NEAR_START / 500) * RX, (NEAR_START / 500) * RY);
    }
    switch (o.move) {
      case 'halten':
        bar(wx, start);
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

  // ---------------- Trupps ----------------
  changed() {
    this.confirmAll = false;
    this.record();
    saveRun(this.run);
    renderSquads(this);
    refreshCamp(this);
    if (this.sel?.squad && !this.run.squads.includes(this.sel.squad)) this.sel = null;
    this.multi = this.multi.filter((q) => this.run.squads.includes(q));
    renderSelection(this);
  }

  // ---------------- Eingabe ----------------
  /** Bricht ein angefangenes Ziehen oder einen Rahmen ab (z. B. wenn ein zweiter Finger zoomt). */
  cancelPointer() {
    this.pending = null;
    this.box = null;
    this.boxG.clear();
    this.hoverG.clear();
    if (this.drag) {
      this.drag.ghost.destroy();
      this.drag = null;
      renderSquads(this);
    }
  }

  setupInput() {
    this.boxG = this.add.graphics().setDepth(DEPTH_FX + 6);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || p.rightButtonDown() || p.middleButtonDown() || this.zc.busy()) return;
      const w = this.zc.world(p);
      if (this.pathDraw) {
        const lead = this.pathDraw.members[0];
        if (lead.cx === null || lead.cy === null || !this.run.squads.includes(lead)) {
          this.pathDraw = null;
          renderSelection(this);
        } else {
          this.pathDraw.pts = [{ x: lead.cx * 2 + 1, y: lead.cy * 2 + 1 }];
          addPathPoint(this, w.x, w.y);
          return;
        }
      }
      const cell = screenToCell(w.x, w.y);
      const s = cell ? squadAt(this, cell.cx, cell.cy) : undefined;
      if (s) this.pending = { squad: s, x: p.x, y: p.y };
      else this.box = { x: w.x, y: w.y, active: false };
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.zc.busy()) return;
      const w = this.zc.world(p);
      if (this.pathDraw?.pts) {
        addPathPoint(this, w.x, w.y);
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
        renderSquads(this);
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
      const own = squadAt(this, cell.cx, cell.cy);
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
        addPathPoint(this, w.x, w.y);
        finishPath(this);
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
        renderSelection(this);
        return;
      }
      if (this.drag) {
        const { squad, ghost } = this.drag;
        ghost.destroy();
        this.drag = null;
        this.hoverG.clear();
        dropSquad(this, squad, screenToCell(w.x, w.y));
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
        renderSelection(this);
        return;
      }
      const own = pend?.squad ?? squadAt(this, cell.cx, cell.cy);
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
      renderSelection(this);
    });
  }
}
