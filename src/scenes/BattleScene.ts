import Phaser from 'phaser';
import { helpButton } from '../gfx/help';
import { drawField, DEPTH_CORPSE, DEPTH_DECAL, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { H, milliToScreen, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title, type Button } from '../gfx/ui';
import { RING_DEPTH, teamRing, unitImage } from '../gfx/units';
import { GROUP_COLORS } from '../gfx/orderIcons';
import { ensureUnitTexture } from '../gfx/unitArt';
import { screenToCell } from '../gfx/iso';
import { terrainInfo } from '../gfx/terrainView';
import { simulate } from '../sim/simulate';
import {
  EV_CLEAVE, EV_LOB, EV_MELEE, EV_SHOT, EV_STRIDE, PROJ_CODES, TICK_RATE,
  type BattleResult, type BattleSetup, type Side, type SquadStats,
} from '../sim/types';
import { FACTION_NAMES, loadoutLongName, unitDef, WEAPONS, type Faction, type Loadout } from '../sim/units';
import { DEFAULT_ORDERS } from '../sim/types';
import { ordersShort } from '../game/orderText';
import { sfx, type SoundName } from '../audio/sfx';
import {
  battleSeed, clearRun, GOLD_PER_WIN, loadProfile, loadRun, placements, saveProfile, saveRun, type RunState,
} from '../game/run';
import { currentWave } from '../game/waves';

type ProjName = (typeof PROJ_CODES)[number];
const PROJ_KEY: Record<ProjName, string> = {
  none: 'p_stone', arrow: 'p_arrow', bolt: 'p_bolt', spear: 'p_spear', stone: 'p_stone', boulder: 'p_boulder', ballbolt: 'p_ballbolt',
};
const PROJ_ARC: Record<ProjName, number> = { none: 0, arrow: 34, bolt: 8, spear: 24, stone: 16, boulder: 130, ballbolt: 10 };

interface Proj {
  img: Phaser.GameObjects.Image;
  kind: ProjName;
  start: number;
  arrive: number;
  sx: number;
  sy: number;
  target: number; // Einheit oder -1
  tx: number;
  ty: number;
  arc: number;
}

export class BattleScene extends Phaser.Scene {
  private run!: RunState;
  private res: BattleResult | null = null;
  private sprites: Phaser.GameObjects.Image[] = [];
  private rings: Phaser.GameObjects.Image[] = [];
  private hpG!: Phaser.GameObjects.Graphics;
  private trailG!: Phaser.GameObjects.Graphics;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private zoom = 1.25;
  private dragFrom: { x: number; y: number; sx: number; sy: number } | null = null;
  private panning = false;
  private lastHp!: Int32Array;
  private dead!: Uint8Array;
  private prevX!: Float32Array;
  private flashUntil!: Float64Array;
  private lunge!: Float64Array;
  private lungeDX!: Float32Array;
  private lungeDY!: Float32Array;
  private atkUntil!: Float64Array;
  /** 1 = Schütze kämpft gerade mit der Nahkampfwaffe (andere Textur). */
  private meleeMode!: Uint8Array;
  /** Ausgewählter Trupp (Index in res.squads) oder -1. */
  private selSquad = -1;
  private selG!: Phaser.GameObjects.Graphics;
  private selPanel: Phaser.GameObjects.GameObject[] = [];
  private selText: Phaser.GameObjects.Text | null = null;
  private simTick = 0;
  private speed = 1;
  private evIdx = 0;
  private projs: Proj[] = [];
  private ended = false;
  private skipping = false;
  private emit!: Record<'blood' | 'spark' | 'fire' | 'smoke' | 'dust', Phaser.GameObjects.Particles.ParticleEmitter>;
  private bars!: Phaser.GameObjects.Graphics;
  private counts: [Phaser.GameObjects.Text, Phaser.GameObjects.Text] | null = null;
  private totals: [number, number] = [0, 0];
  private speedBtns: Button[] = [];
  private loading!: Phaser.GameObjects.Text;
  private winGold = 0;

  constructor() { super('Battle'); }

  create() {
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    this.run = run;
    this.res = null;
    this.sprites = [];
    this.rings = [];
    this.zoom = 1.25;
    this.dragFrom = null;
    this.panning = false;
    this.projs = [];
    this.simTick = 0;
    this.speed = 1;
    this.evIdx = 0;
    this.ended = false;
    this.skipping = false;
    this.speedBtns = [];
    this.selSquad = -1;
    this.selPanel = [];
    this.selText = null;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sfx.music('battle');

    const wave = currentWave(run);
    drawField(this, { terrain: wave.terrain });
    const setup: BattleSetup = { seed: battleSeed(run), sides: [placements(run), wave.squads], terrain: wave.terrain };

    title(this, 24, 16, `Welle ${run.wave}`, 26);
    soundButton(this, 190, 32, 28);
    helpButton(this, 228, 32, 28);
    text(this, 26, 54, wave.name, 18, COLOR.dim, { fontFamily: 'Cinzel, serif' });

    // Einheit anklicken zeigt den Trupp, Gelände anklicken seine Wirkung
    const info = terrainInfo(this, wave.terrain, DEPTH_UI + 8);
    info.outline.setDepth(RING_DEPTH - 50);
    this.selG = this.add.graphics().setDepth(-200); // über den Ringen, unter den Figuren
    this.hpG = this.add.graphics().setDepth(9500);
    this.trailG = this.add.graphics().setDepth(DEPTH_FX - 4);
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const panned = this.panning;
      this.dragFrom = null;
      this.panning = false;
      if (panned || over.length > 0 || this.ended) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      const u = this.unitAt(w.x, w.y);
      if (u >= 0) { info.hide(); this.selectSquad(this.res!.units[u].squad); return; }
      this.selectSquad(-1);
      const c = screenToCell(w.x, w.y);
      if (c) info.show(c.cx, c.cy, p.x, p.y);
      else info.hide();
    });
    this.setupCamera();
    this.loading = title(this, W / 2, H / 2, 'Die Heere formieren sich …', 30, COLOR.text).setOrigin(0.5);
    this.createEmitters();
    this.buildHud();

    const onResult = (r: BattleResult) => {
      if (!this.scene.isActive()) return;
      this.loading.destroy();
      this.persistOutcome(r);
      this.startPlayback(r);
    };
    try {
      const worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<BattleResult>) => { worker.terminate(); onResult(e.data); };
      worker.onerror = () => { worker.terminate(); onResult(simulate(setup)); };
      worker.postMessage(setup);
      this.events.once('shutdown', () => worker.terminate());
    } catch {
      onResult(simulate(setup));
    }
  }

  /** Hauptkamera zoomt aufs Feld (Mausrad, Ziehen, +/−), eine zweite Kamera zeigt Bedienelemente unverändert. */
  private setupCamera() {
    const cam = this.cameras.main;
    this.uiCam = this.cameras.add(0, 0, W, H);
    this.uiCam.fadeIn(300, 0, 0, 0);
    const apply = (z: number, sx = W / 2, sy = H / 2) => {
      const before = cam.getWorldPoint(sx, sy);
      this.zoom = Phaser.Math.Clamp(z, 1, 2.4);
      cam.setZoom(this.zoom);
      const after = cam.getWorldPoint(sx, sy);
      cam.scrollX += before.x - after.x;
      cam.scrollY += before.y - after.y;
      this.clampCamera();
    };
    cam.setZoom(this.zoom);
    cam.centerOn(W / 2, H / 2);
    this.clampCamera();
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => apply(this.zoom * (dy > 0 ? 0.9 : 1.1), p.x, p.y));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return;
      this.dragFrom = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY };
      this.panning = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.dragFrom;
      if (!d || !p.isDown) return;
      if (!this.panning && Math.hypot(p.x - d.x, p.y - d.y) < 8) return;
      this.panning = true;
      cam.scrollX = d.sx - (p.x - d.x) / this.zoom;
      cam.scrollY = d.sy - (p.y - d.y) / this.zoom;
      this.clampCamera();
    });
    button(this, 44, H - 32, 52, 38, '−', () => apply(this.zoom / 1.2), { size: 20 });
    button(this, 102, H - 32, 52, 38, '+', () => apply(this.zoom * 1.2), { size: 20 });
    // Welche Kamera zeigt was: Bedienelemente, Nebel und Licht nur die zweite, alles andere die Hauptkamera.
    this.events.on('postupdate', () => {
      const main = cam.id;
      const ui = this.uiCam.id;
      for (const o of this.children.list) o.cameraFilter = (o as unknown as { depth: number }).depth >= DEPTH_FX + 10 ? main : ui;
    });
  }

  private clampCamera() {
    const cam = this.cameras.main;
    const m = { x: cam.scrollX + W / 2, y: cam.scrollY + H / 2 };
    // Sichtbereich bleibt über dem Feld (x 88–1192, y etwa 40–650 mit Figuren und Felswand)
    const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Phaser.Math.Clamp(v, lo, hi));
    const cx = clamp(m.x, 40 + W / 2 / this.zoom, W - 40 - W / 2 / this.zoom);
    const cy = clamp(m.y, 30 + H / 2 / this.zoom, 690 - H / 2 / this.zoom);
    cam.centerOn(this.zoom <= 1.001 ? W / 2 : cx, this.zoom <= 1.001 ? H / 2 : cy);
  }

  // Ergebnis sofort speichern, damit ein Neuladen eine Niederlage nicht ungeschehen macht.
  private persistOutcome(r: BattleResult) {
    const run = this.run;
    const profile = loadProfile();
    profile.best[run.faction] = Math.max(profile.best[run.faction] ?? 0, run.wave);
    if (r.winner === 0) {
      run.scouted = run.squads.filter((q) => q.cx !== null).map((q) => q.unit);
      run.wave++;
      run.battles++;
      run.gold += GOLD_PER_WIN;
      this.winGold = GOLD_PER_WIN;
      saveRun(run);
    } else {
      profile.campaigns++;
      clearRun();
    }
    saveProfile(profile);
  }

  private createEmitters() {
    const base = { emitting: false } as const;
    this.emit = {
      blood: this.add.particles(0, 0, 'blooddrop', {
        ...base, lifespan: { min: 250, max: 500 }, speed: { min: 30, max: 110 }, angle: { min: 200, max: 340 },
        gravityY: 320, scale: { min: 0.5, max: 1.1 },
      }),
      spark: this.add.particles(0, 0, 'spark', {
        ...base, lifespan: 180, speed: { min: 20, max: 90 }, scale: { start: 0.6, end: 0 }, blendMode: 'ADD',
      }),
      fire: this.add.particles(0, 0, 'fire', {
        ...base, lifespan: { min: 300, max: 700 }, speed: { min: 20, max: 110 }, scale: { start: 1.3, end: 0 },
        blendMode: 'ADD', gravityY: -40,
      }),
      smoke: this.add.particles(0, 0, 'smoke', {
        ...base, lifespan: { min: 1000, max: 2000 }, speed: { min: 8, max: 40 }, scale: { start: 0.6, end: 2.2 },
        alpha: { start: 0.7, end: 0 }, gravityY: -25,
      }),
      dust: this.add.particles(0, 0, 'dust', {
        ...base, lifespan: 600, speed: { min: 30, max: 90 }, scale: { start: 0.5, end: 1.6 }, alpha: { start: 0.6, end: 0 },
      }),
    };
    for (const e of Object.values(this.emit)) e.setDepth(DEPTH_FX);
    this.emit.smoke.setDepth(DEPTH_FX - 1);
  }

  private buildHud() {
    panel(this, W / 2 - 250, 14, 500, 62);
    this.bars = this.add.graphics().setDepth(DEPTH_UI + 1);
    text(this, W / 2 - 236, 20, FACTION_NAMES[this.run.faction], 15, COLOR.text);
    text(this, W / 2 + 236, 20, FACTION_NAMES[this.run.enemyFaction], 15, COLOR.text).setOrigin(1, 0);
    this.counts = [
      text(this, W / 2 - 236, 54, '', 13, COLOR.dim),
      text(this, W / 2 + 236, 54, '', 13, COLOR.dim).setOrigin(1, 0),
    ];

    const speeds = [1, 2, 4];
    speeds.forEach((s, i) => {
      const b = button(this, 900 + i * 60, H - 32, 52, 38, `${s}×`, () => { this.speed = s; this.refreshSpeed(); }, { size: 16 });
      this.speedBtns.push(b);
    });
    this.refreshSpeed();
    button(this, W - 104, H - 32, 180, 42, 'Überspringen', () => this.skip(), { size: 16 });
  }

  private refreshSpeed() {
    [1, 2, 4].forEach((s, i) => this.speedBtns[i]?.setActive(s === this.speed));
  }

  private startPlayback(r: BattleResult) {
    this.res = r;
    const n = r.units.length;
    this.lastHp = new Int32Array(n);
    this.dead = new Uint8Array(n);
    this.prevX = new Float32Array(n);
    this.flashUntil = new Float64Array(n);
    this.lunge = new Float64Array(n);
    this.lungeDX = new Float32Array(n);
    this.lungeDY = new Float32Array(n);
    this.atkUntil = new Float64Array(n);
    this.meleeMode = new Uint8Array(n);
    this.totals = [0, 0];
    for (let i = 0; i < n; i++) {
      const u = r.units[i];
      const p = milliToScreen(r.frames[i * 3], r.frames[i * 3 + 1]);
      const key = ensureUnitTexture(this, this.factionOf(u.side), u.unit);
      this.rings.push(teamRing(this, u.unit, p.x, p.y, u.side));
      this.sprites.push(unitImage(this, this.factionOf(u.side), u.unit, p.x, p.y, u.side).setTexture(`${key}_anim`, 'idle'));
      this.lastHp[i] = r.frames[i * 3 + 2];
      this.prevX[i] = p.x;
      this.totals[u.side]++;
    }
    const banner = title(this, W / 2, H / 2 - 40, 'Zum Angriff!', 48, '#c9a45c').setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: banner, alpha: 1, duration: 250, yoyo: true, hold: 700, onComplete: () => banner.destroy() });
    sfx.play('horn');
  }

  private factionOf(side: Side): Faction {
    return side === 0 ? this.run.faction : this.run.enemyFaction;
  }

  /** Spielt einen Effekt, räumlich nach Bildschirmposition verteilt. */
  private sfxAt(name: SoundName, x: number, vol = 1) {
    if (this.skipping || this.speed > 2 && Math.random() < 0.5) return;
    sfx.play(name, (x - W / 2) / (W / 2) * 0.8, vol);
  }

  private skip() {
    if (!this.res || this.ended) return;
    this.simTick = this.res.ticks;
    this.skipping = true;
    for (const p of this.projs) p.img.destroy();
    this.projs = [];
    this.evIdx = this.res.events.length / EV_STRIDE;
  }

  update(time: number, delta: number) {
    const r = this.res;
    if (!r) return;
    const n = r.units.length;
    if (this.simTick < r.ticks) {
      this.simTick = Math.min(r.ticks, this.simTick + (delta / 1000) * TICK_RATE * this.speed);
    }
    const f0 = Math.floor(this.simTick);
    const f1 = Math.min(f0 + 1, r.ticks);
    const a = this.simTick - f0;
    const fr = r.frames;
    const alive: [number, number] = [0, 0];

    for (let i = 0; i < n; i++) {
      if (this.dead[i]) continue;
      const s = this.sprites[i];
      const b0 = (f0 * n + i) * 3;
      const b1 = (f1 * n + i) * 3;
      const x = fr[b0] + (fr[b1] - fr[b0]) * a;
      const y = fr[b0 + 1] + (fr[b1 + 1] - fr[b0 + 1]) * a;
      const p = milliToScreen(x, y);
      const dx = p.x - this.prevX[i];
      if (Math.abs(dx) > 0.15) s.setFlipX(dx < 0);
      const moving = Math.abs(fr[b1] - fr[b0]) + Math.abs(fr[b1 + 1] - fr[b0 + 1]) > 5;
      let ox = 0;
      let oy = moving ? -Math.abs(Math.sin(time / 85 + i)) * 2.2 : 0;
      if (this.lunge[i] > time) {
        const k = (this.lunge[i] - time) / 140;
        ox += this.lungeDX[i] * 4 * k;
        oy += this.lungeDY[i] * 4 * k;
      }
      s.setPosition(p.x + ox, p.y + oy).setDepth(p.y);
      this.rings[i].setPosition(p.x, p.y).setDepth(RING_DEPTH + p.y);
      // Staub hinter Reitern und Kriegsgerät in Bewegung
      if (moving && !this.skipping && r.units[i].unit.base !== 'fuss' && Math.random() < 0.06 * Math.min(2, this.speed)) {
        this.emit.dust.emitParticleAt(p.x - (s.flipX ? -6 : 6), p.y - 1, 1);
      }
      const frame = this.lunge[i] > time || this.atkUntil[i] > time ? 'atk'
        : moving ? ((Math.floor(time / 150) + i) % 2 ? 'w1' : 'w2') : 'idle';
      if (s.frame.name !== frame) s.setFrame(frame);
      this.prevX[i] = p.x;

      const hp = fr[b0 + 2];
      if (hp < this.lastHp[i]) {
        this.flashUntil[i] = time + 90;
        s.setTint(0xff6a5a);
        if (!this.skipping && r.units[i].unit.base !== 'geraet') this.emit.blood.explode(2, p.x, p.y - 10);
      }
      this.lastHp[i] = hp;
      if (hp <= 0) { this.kill(i, p.x, p.y); continue; }
      if (this.flashUntil[i] && this.flashUntil[i] < time) { s.clearTint(); this.flashUntil[i] = 0; }
      alive[r.units[i].side]++;
    }

    // Ereignisse auslösen
    const ev = r.events;
    const evCount = ev.length / EV_STRIDE;
    while (this.evIdx < evCount && ev[this.evIdx * EV_STRIDE] <= f0) {
      this.spawnEvent(this.evIdx * EV_STRIDE, time);
      this.evIdx++;
    }
    this.updateProjectiles();
    this.drawSquadHp();
    this.drawBars(alive);
    this.drawSelection();

    if (this.simTick >= r.ticks && !this.ended) {
      this.ended = true;
      this.time.delayedCall(this.speed > 1 ? 400 : 900, () => this.showResult());
    }
  }

  private unitScreen(i: number) {
    const r = this.res!;
    const n = r.units.length;
    const f0 = Math.floor(this.simTick);
    const f1 = Math.min(f0 + 1, r.ticks);
    const a = this.simTick - f0;
    const b0 = (f0 * n + i) * 3;
    const b1 = (f1 * n + i) * 3;
    return milliToScreen(r.frames[b0] + (r.frames[b1] - r.frames[b0]) * a, r.frames[b0 + 1] + (r.frames[b1 + 1] - r.frames[b0 + 1]) * a);
  }

  private spawnEvent(o: number, time: number) {
    const ev = this.res!.events;
    const tick = ev[o];
    const att = ev[o + 1];
    const type = ev[o + 2];
    const tx = ev[o + 3];
    const ty = ev[o + 4];
    const arrive = ev[o + 5];
    const from = this.unitScreen(att);
    const heightOff = -12;

    if (type === EV_MELEE || type === EV_CLEAVE) {
      this.setMeleeMode(att, true);
      const tp = milliToScreen(tx, ty);
      const d = Math.hypot(tp.x - from.x, tp.y - from.y) || 1;
      this.lunge[att] = time + 140;
      this.lungeDX[att] = (tp.x - from.x) / d;
      this.lungeDY[att] = (tp.y - from.y) / d;
      if (type === EV_MELEE) {
        if ((att + tick) % 3 === 0) this.emit.spark.explode(2, (from.x + tp.x) / 2, (from.y + tp.y) / 2 + heightOff);
        if ((att + tick) % 2 === 0) this.sfxAt('clash', from.x, 0.55);
      } else {
        this.sfxAt('thud', tp.x, 0.8);
        const ring = this.add.image(tp.x, tp.y, 'ring').setDepth(DEPTH_FX - 2).setScale(0.3).setAlpha(0.9);
        this.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
        this.emit.dust.explode(6, tp.x, tp.y);
        this.cameras.main.shake(90, 0.002);
      }
      return;
    }

    this.setMeleeMode(att, false);
    this.atkUntil[att] = time + 200;
    const lob = type >= EV_LOB;
    const kind = PROJ_CODES[type - (lob ? EV_LOB : EV_SHOT)] ?? 'stone';
    const img = this.add.image(from.x, from.y + heightOff, PROJ_KEY[kind]).setDepth(DEPTH_FX - 3);
    if (kind === 'boulder') {
      this.emit.dust.explode(3, from.x, from.y - 6);
      this.sfxAt('thud', from.x, 0.55);
    } else if (kind === 'ballbolt') {
      this.sfxAt('thud', from.x, 0.4);
      this.sfxAt('whoosh', from.x, 0.6);
    } else if (kind === 'arrow' || kind === 'bolt') {
      if ((att + tick) % 2 === 0) this.sfxAt('bow', from.x, kind === 'bolt' ? 0.55 : 0.4);
    } else if ((att + tick) % 2 === 0) {
      this.sfxAt('whoosh', from.x, kind === 'spear' ? 0.5 : 0.3);
    }
    this.projs.push({
      img, kind, start: tick, arrive: Math.max(arrive, tick + 1),
      sx: from.x, sy: from.y + heightOff,
      target: lob ? -1 : tx,
      tx, ty,
      arc: PROJ_ARC[kind],
    });
    void EV_SHOT;
  }

  /** Schützen zeigen im Nahkampf ihre Nahkampfwaffe. */
  private setMeleeMode(i: number, on: boolean) {
    const u = this.res!.units[i];
    if (this.dead[i] || (this.meleeMode[i] === 1) === on || !unitDef(u.unit).melee) return;
    this.meleeMode[i] = on ? 1 : 0;
    if (!u.unit.ranged) return; // Kriegsgerät: Mannschaft, gleiche Grafik
    const l: Loadout = on ? { base: u.unit.base, weapon: u.unit.weapon, armor: u.unit.armor } : u.unit;
    const s = this.sprites[i];
    const frame = s.frame.name;
    s.setTexture(`${ensureUnitTexture(this, this.factionOf(u.side), l)}_anim`, frame);
  }

  /** Lebende Einheit unter dem Mauszeiger (oder -1). */
  private unitAt(x: number, y: number): number {
    const r = this.res;
    if (!r) return -1;
    let best = -1;
    let bestD = 16 * 16;
    for (let i = 0; i < r.units.length; i++) {
      if (this.dead[i]) continue;
      const s = this.sprites[i];
      const dx = s.x - x;
      const dy = s.y - 8 - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  private selectSquad(q: number) {
    this.selSquad = q;
    this.selPanel.forEach((o) => o.destroy());
    this.selPanel = [];
    this.selText = null;
    if (q < 0 || !this.res) { this.selG.clear(); return; }
    const sq = this.res.squads[q];
    const D = DEPTH_UI + 6;
    const x = 150;
    const y = 590;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.selPanel.push(o); return o; };
    add(panel(this, x, y, 360, 110, 0.95)).setDepth(D);
    const enemy = sq.side === 1;
    const icon = add(this.add.image(x + 32, y + 56, ensureUnitTexture(this, this.factionOf(sq.side), sq.unit)).setOrigin(0.5, 1).setDepth(D + 1).setFlipX(enemy));
    icon.setScale(Math.min(0.8, 44 / icon.height, 50 / icon.width));
    add(title(this, x + 64, y + 10, loadoutLongName(sq.unit).replace(/^[^:]*: /, ''), 16, enemy ? '#d0483a' : COLOR.gold).setDepth(D + 1));
    const extra = `${sq.group ? ` · Verband ${sq.group}` : ''}${sq.guards !== undefined ? ' · Leibwache' : ''}`;
    add(text(this, x + 64, y + 34, `${enemy ? 'Feind' : `Befehl: ${ordersShort(sq.orders ?? DEFAULT_ORDERS)}`}${extra}`, 13, COLOR.dim).setDepth(D + 1));
    this.selText = add(text(this, x + 16, y + 64, '', 14, COLOR.text, { lineSpacing: 2 }).setDepth(D + 1));
    add(button(this, x + 360 - 20, y + 20, 24, 24, '×', () => this.selectSquad(-1), { size: 14 }).container).setDepth(D + 2);
  }

  /** Markiert den ausgewählten Trupp und aktualisiert seine Werte. */
  private drawSelection() {
    const g = this.selG;
    g.clear();
    const r = this.res;
    if (!r || this.selSquad < 0) return;
    const sq = r.squads[this.selSquad];
    const n = r.units.length;
    const f0 = Math.floor(this.simTick);
    let alive = 0;
    let hp = 0;
    let maxHp = 0;
    let melee = 0;
    const col = sq.side === 0 ? 0xfff2c8 : 0xff8a70;
    for (let i = 0; i < n; i++) {
      if (r.units[i].squad !== this.selSquad) continue;
      maxHp += r.units[i].maxHp;
      if (this.dead[i]) continue;
      alive++;
      hp += Math.max(0, r.frames[(f0 * n + i) * 3 + 2]);
      if (this.meleeMode[i]) melee++;
      const s = this.sprites[i];
      g.lineStyle(2, col, 1).strokeEllipse(s.x, s.y, 22, 10);
    }
    // Verband und Schützling dünn mitmarkieren
    for (let i = 0; i < n; i++) {
      if (this.dead[i]) continue;
      const q = r.units[i].squad;
      if (q === this.selSquad) continue;
      const other = r.squads[q];
      const inGroup = sq.group !== undefined && other.side === sq.side && other.group === sq.group;
      if (!inGroup && q !== sq.guards) continue;
      const s = this.sprites[i];
      g.lineStyle(1.2, inGroup ? GROUP_COLORS[sq.group! % GROUP_COLORS.length] : 0x9fbf7a, 0.9).strokeEllipse(s.x, s.y, 20, 9);
    }
    if (!this.selText) return;
    const d = unitDef(sq.unit);
    const weapon = sq.unit.ranged
      ? (melee > 0 ? `Nahkampf: ${WEAPONS[sq.unit.weapon].name}` : `Fernkampf: ${WEAPONS[sq.unit.ranged].name}`)
      : d.melee && melee > 0 ? 'Nahkampf: Mannschaft' : WEAPONS[sq.unit.weapon].name;
    this.selText.setText([
      `Figuren ${alive} / ${sq.size} · Leben ${hp} / ${maxHp}`,
      `Waffe: ${weapon}`,
    ].join('\n'));
  }

  /** Kleiner Lebensbalken über jedem verwundeten Trupp. */
  private drawSquadHp() {
    const r = this.res!;
    const g = this.hpG;
    g.clear();
    const nq = r.squads.length;
    const n = r.units.length;
    const f0 = Math.floor(this.simTick);
    const hp = new Float64Array(nq);
    const max = new Float64Array(nq);
    const sx = new Float64Array(nq);
    const top = new Float64Array(nq).fill(1e9);
    const cnt = new Int32Array(nq);
    for (let i = 0; i < n; i++) {
      const q = r.units[i].squad;
      max[q] += r.units[i].maxHp;
      if (this.dead[i]) continue;
      hp[q] += Math.max(0, r.frames[(f0 * n + i) * 3 + 2]);
      const s = this.sprites[i];
      sx[q] += s.x;
      top[q] = Math.min(top[q], s.y);
      cnt[q]++;
    }
    for (let q = 0; q < nq; q++) {
      if (!cnt[q] || hp[q] >= max[q]) continue;
      const x = sx[q] / cnt[q] - 13;
      const y = top[q] - (r.squads[q].unit.base === 'fuss' ? 30 : 36);
      const f = hp[q] / max[q];
      g.fillStyle(0x0a0808, 0.85).fillRect(x - 1, y - 1, 28, 5);
      g.fillStyle(r.squads[q].side === 0 ? 0xd8b45a : 0xc0392b, 1).fillRect(x, y, 26 * f, 3);
    }
  }

  private updateProjectiles() {
    this.trailG.clear();
    for (let k = this.projs.length - 1; k >= 0; k--) {
      const p = this.projs[k];
      const prog = (this.simTick - p.start) / (p.arrive - p.start);
      const end = p.target >= 0 ? this.unitScreen(p.target) : milliToScreen(p.tx, p.ty);
      const ex = end.x;
      const ey = end.y + (p.target >= 0 ? -12 : 0);
      if (prog >= 1) {
        p.img.destroy();
        this.projs.splice(k, 1);
        if (p.kind === 'boulder') this.crash(ex, ey);
        else if (p.kind === 'ballbolt') this.impale(ex, ey);
        else if (p.kind === 'stone') this.emit.dust.explode(1, ex, ey);
        else this.emit.spark.explode(1, ex, ey);
        continue;
      }
      const t = Math.max(0, prog);
      const x = p.sx + (ex - p.sx) * t;
      const y = p.sy + (ey - p.sy) * t - Math.sin(Math.PI * t) * p.arc;
      const t2 = Math.min(1, t + 0.02);
      const x2 = p.sx + (ex - p.sx) * t2;
      const y2 = p.sy + (ey - p.sy) * t2 - Math.sin(Math.PI * t2) * p.arc;
      p.img.setPosition(x, y).setRotation(Math.atan2(y2 - y, x2 - x));
      if (p.kind !== 'stone' && p.kind !== 'boulder') {
        // kurzer Schweif hinter Pfeilen, Bolzen und Speeren
        const t0 = Math.max(0, t - 0.12);
        const x0 = p.sx + (ex - p.sx) * t0;
        const y0 = p.sy + (ey - p.sy) * t0 - Math.sin(Math.PI * t0) * p.arc;
        this.trailG.lineStyle(1.2, 0xe8dcc0, 0.35).lineBetween(x0, y0, x, y);
      }
    }
  }

  /** Felsbrocken der Steinschleuder schlägt ein. */
  private crash(x: number, y: number) {
    this.emit.dust.explode(12, x, y - 4);
    this.emit.smoke.explode(3, x, y - 6);
    const ring = this.add.image(x, y, 'ring').setDepth(DEPTH_FX - 2).setScale(0.3).setAlpha(0.8);
    this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 480, onComplete: () => ring.destroy() });
    if (!this.skipping) {
      this.emit.fire.explode(4, x, y - 6);
      this.emit.smoke.explode(4, x, y - 10);
    }
    this.add.image(x, y, 'scorch').setDepth(DEPTH_DECAL + y).setScale(Phaser.Math.FloatBetween(0.6, 0.9)).setAlpha(0.6);
    if (!this.skipping) {
      for (let k = 0; k < 5; k++) {
        const d = this.add.image(x, y - 4, 'debris').setDepth(DEPTH_FX - 1).setRotation(Math.random() * 3);
        this.tweens.add({
          targets: d, x: x + Phaser.Math.Between(-26, 26), y: y + Phaser.Math.Between(-4, 8), angle: 360,
          duration: 450, ease: 'Quad.easeOut', onComplete: () => d.destroy(),
        });
      }
    }
    this.cameras.main.shake(180, 0.006);
    this.sfxAt('boom', x, 0.8);
  }

  /** Der große Bolzen der Speerschleuder bohrt sich in den Boden. */
  private impale(x: number, y: number) {
    this.emit.dust.explode(5, x, y);
    this.emit.spark.explode(2, x, y - 4);
    this.sfxAt('thud', x, 0.6);
  }

  private kill(i: number, x: number, y: number) {
    this.dead[i] = 1;
    this.rings[i].destroy();
    const s = this.sprites[i];
    const mech = this.res!.units[i].unit.base === 'geraet';
    if (mech) {
      if (!this.skipping) { this.emit.fire.explode(8, x, y - 10); this.emit.smoke.explode(6, x, y - 10); }
    } else {
      if (!this.skipping) this.emit.blood.explode(6, x, y - 10);
      this.add.image(x, y, 'blood').setDepth(DEPTH_DECAL + y)
        .setScale(Phaser.Math.FloatBetween(0.5, 0.9))
        .setFlipX(Math.random() < 0.5).setAlpha(0.85);
    }
    if (!mech && i % 3 === 0) this.sfxAt('death', x, 0.5);
    s.setFrame('idle').setTint(mech ? 0x3a3030 : 0x6a4040).setDepth(DEPTH_CORPSE + y);
    if (this.simTick >= this.res!.ticks) {
      s.setAngle(s.flipX ? -80 : 80).setAlpha(0.7);
    } else {
      this.tweens.add({ targets: s, angle: s.flipX ? -80 : 80, alpha: 0.7, y: y + 2, duration: 260, ease: 'Quad.easeIn' });
    }
  }

  private drawBars(alive: [number, number]) {
    const g = this.bars;
    g.clear();
    const bw = 210;
    const x0 = W / 2 - 236;
    const x1 = W / 2 + 236 - bw;
    const y = 42;
    g.fillStyle(0x221a18, 1).fillRect(x0, y, bw, 10).fillRect(x1, y, bw, 10);
    const f0 = this.totals[0] ? alive[0] / this.totals[0] : 0;
    const f1 = this.totals[1] ? alive[1] / this.totals[1] : 0;
    g.fillStyle(0xb89a5a, 1).fillRect(x0, y, bw * f0, 10);
    g.fillStyle(0xa3231a, 1).fillRect(x1 + bw * (1 - f1), y, bw * f1, 10);
    g.lineStyle(1, COLOR.panelEdge, 1).strokeRect(x0, y, bw, 10).strokeRect(x1, y, bw, 10);
    this.counts?.[0].setText(`${alive[0]} / ${this.totals[0]}`);
    this.counts?.[1].setText(`${alive[1]} / ${this.totals[1]}`);
  }

  private showResult() {
    const r = this.res!;
    const win = r.winner === 0;
    sfx.play(win ? 'victory' : 'defeat');
    const D = DEPTH_UI + 12;
    this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(DEPTH_UI + 10);
    const PW = 680;
    const rowCount = Math.min(6, new Set(r.squads.filter((q) => q.side === 0).map((q) => loadoutLongName(q.unit))).size);
    const PH = 316 + rowCount * 34;
    const top = H / 2 - PH / 2;
    panel(this, W / 2 - PW / 2, top, PW, PH, 0.96).setDepth(DEPTH_UI + 11);
    const t = title(this, W / 2, top + 50, win ? 'SIEG' : 'NIEDERLAGE', 54, win ? '#c9a45c' : '#b3241b').setOrigin(0.5).setDepth(D);
    t.setScale(1.4).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 400, ease: 'Back.easeOut' });
    let sub: string;
    if (win) {
      sub = `${r.survivors[0]} deiner Krieger stehen noch.${r.timeout ? ' Der Feind zieht sich zurück.' : ''}\nBeute: +${this.winGold} Gold. Dein ganzes Heer sammelt sich wieder.`;
    } else if (r.winner === -1) {
      sub = 'Beide Heere sind gefallen. Dein Feldzug endet in Asche.';
    } else {
      sub = `Dein Heer wurde in Welle ${this.run.wave} vernichtet. Der Feldzug ist verloren.`;
    }
    text(this, W / 2, top + 92, sub, 18, COLOR.text, { align: 'center' }).setOrigin(0.5, 0).setDepth(D);

    // ---- Schlachtbericht ----
    const agg = (side: 0 | 1) => {
      const m = new Map<string, SquadStats & { squads: number }>();
      for (const q of r.squads) {
        if (q.side !== side) continue;
        const k = loadoutLongName(q.unit);
        const a = m.get(k) ?? { ...q, size: 0, lost: 0, dealt: 0, taken: 0, kills: 0, squads: 0 };
        a.size += q.size; a.lost += q.lost; a.dealt += q.dealt; a.taken += q.taken; a.kills += q.kills; a.squads++;
        m.set(k, a);
      }
      return [...m.values()].sort((x, y) => y.dealt - x.dealt);
    };
    const mine = agg(0);
    const foes = agg(1);
    const y0 = top + 152;
    const cols = [W / 2 - 310, W / 2 - 20, W / 2 + 70, W / 2 + 160, W / 2 + 250];
    const head = ['Truppe', 'Verluste', 'Schaden', 'Erlitten', 'Getötet'];
    head.forEach((h, i) => text(this, cols[i], y0, h, 13, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' })
      .setOrigin(i === 0 ? 0 : 0.5, 0).setDepth(D));
    const g = this.add.graphics().setDepth(D);
    g.lineStyle(1, COLOR.panelEdge, 1).lineBetween(W / 2 - 300, y0 + 22, W / 2 + 300, y0 + 22);
    const maxDealt = Math.max(1, ...mine.map((q) => q.dealt));
    const rows = mine.slice(0, 6);
    rows.forEach((q, i) => {
      const y = y0 + 32 + i * 34;
      const icon = this.add.image(cols[0] + 14, y + 26, ensureUnitTexture(this, this.run.faction, q.unit)).setOrigin(0.5, 1).setDepth(D);
      icon.setScale(Math.min(0.6, 30 / icon.height, 34 / icon.width));
      text(this, cols[0] + 36, y + 5, `${shortName(q.unit)}${q.squads > 1 ? ` ×${q.squads}` : ''}`, 15, COLOR.text).setDepth(D);
      text(this, cols[1], y + 4, `${q.lost}/${q.size}`, 16, q.lost === q.size ? COLOR.bad : q.lost === 0 ? COLOR.good : COLOR.text).setOrigin(0.5, 0).setDepth(D);
      g.fillStyle(0x221a18, 1).fillRect(cols[2] - 40, y + 25, 80, 5);
      g.fillStyle(0xb8402e, 1).fillRect(cols[2] - 40, y + 25, 80 * q.dealt / maxDealt, 5);
      text(this, cols[2], y + 4, `${q.dealt}`, 16, COLOR.text).setOrigin(0.5, 0).setDepth(D);
      text(this, cols[3], y + 4, `${q.taken}`, 16, COLOR.dim).setOrigin(0.5, 0).setDepth(D);
      text(this, cols[4], y + 4, `${q.kills}`, 16, COLOR.text).setOrigin(0.5, 0).setDepth(D);
    });
    const yb = y0 + 32 + rows.length * 34 + 10;
    const notes: string[] = [];
    if (mine.length) {
      const best = [...mine].sort((a, b) => b.kills - a.kills || b.dealt - a.dealt)[0];
      notes.push(`Held der Schlacht: ${loadoutLongName(best.unit)} (${best.kills} Feinde erschlagen)`);
    }
    if (foes.length) {
      const worst = foes[0];
      notes.push(`Gefährlichster Feind: ${loadoutLongName(worst.unit)} (${worst.dealt} Schaden, ${worst.kills} Opfer)`);
    }
    text(this, W / 2, yb, notes.join('\n'), 16, COLOR.dim, { align: 'center', fontStyle: 'italic', lineSpacing: 4 }).setOrigin(0.5, 0).setDepth(D);

    const b = button(this, W / 2, top + PH - 40, 240, 46, win ? 'Ins Feldlager' : 'Weiter', () => {
      if (!win) fadeTo(this, 'End', { wave: this.run.wave, faction: this.run.faction });
      else fadeTo(this, 'Deploy');
    }, { primary: true, size: 19 });
    b.container.setDepth(DEPTH_UI + 13);
  }
}

function shortName(l: Loadout): string {
  const n = loadoutLongName(l);
  return n.length > 34 ? `${n.slice(0, 33)}…` : n;
}
