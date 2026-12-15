import Phaser from 'phaser';
import { drawField, DEPTH_CORPSE, DEPTH_DECAL, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { H, milliToScreen, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title, type Button } from '../gfx/ui';
import { unitImage } from '../gfx/units';
import { simulate } from '../sim/simulate';
import {
  EV_BOLT, EV_CLEAVE, EV_FIRE, EV_HEX, EV_MELEE, EV_SHELL, EV_SPEAR, EV_STRIDE, TICK_RATE,
  type BattleResult, type BattleSetup, type SquadStats,
} from '../sim/types';
import { FACTION_NAMES, UNITS, type UnitKind } from '../sim/units';
import { sfx, type SoundName } from '../audio/sfx';
import {
  battleSeed, clearRun, loadProfile, loadRun, MAX_DIFFICULTY, placements, saveProfile, saveRun,
  TOTAL_WAVES, type RunState,
} from '../game/run';
import { rollRewards } from '../game/rewards';
import { currentWave } from '../game/waves';

interface Proj {
  img: Phaser.GameObjects.Image;
  type: number;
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
  private lastHp!: Int32Array;
  private dead!: Uint8Array;
  private prevX!: Float32Array;
  private flashUntil!: Float64Array;
  private lunge!: Float64Array;
  private lungeDX!: Float32Array;
  private lungeDY!: Float32Array;
  private atkUntil!: Float64Array;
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

  constructor() { super('Battle'); }

  create() {
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    this.run = run;
    this.res = null;
    this.sprites = [];
    this.projs = [];
    this.simTick = 0;
    this.speed = 1;
    this.evIdx = 0;
    this.ended = false;
    this.skipping = false;
    this.speedBtns = [];
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sfx.music('battle');

    drawField(this);
    const wave = currentWave(run);
    const setup: BattleSetup = { seed: battleSeed(run), sides: [placements(run), wave.squads] };

    title(this, 24, 16, `Welle ${run.wave}`, 26);
    soundButton(this, 190, 32, 28);
    text(this, 26, 54, wave.name, 18, wave.boss ? COLOR.bad : COLOR.dim, { fontFamily: 'Cinzel, serif' });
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

  // Ergebnis sofort speichern, damit ein Neuladen eine Niederlage nicht ungeschehen macht.
  private persistOutcome(r: BattleResult) {
    const run = this.run;
    const profile = loadProfile();
    if (r.winner === 0) {
      run.wave++;
      run.nextWaveBuff = 0;
      run.battles++;
      profile.bestWave = Math.max(profile.bestWave, run.wave - 1);
      if (run.wave > TOTAL_WAVES) {
        profile.victories++;
        profile.unlocked = Math.max(profile.unlocked, Math.min(MAX_DIFFICULTY, run.difficulty + 1));
        clearRun();
      } else {
        run.pendingRewards = rollRewards(run);
        saveRun(run);
      }
    } else {
      profile.bestWave = Math.max(profile.bestWave, run.wave - 1);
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
      const b = button(this, 1060 + i * 64, 612, 56, 38, `${s}×`, () => { this.speed = s; this.refreshSpeed(); }, { size: 16 });
      this.speedBtns.push(b);
    });
    this.refreshSpeed();
    button(this, 1124, 664, 184, 42, 'Überspringen', () => this.skip(), { size: 16 });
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
    this.totals = [0, 0];
    for (let i = 0; i < n; i++) {
      const u = r.units[i];
      const p = milliToScreen(r.frames[i * 3], r.frames[i * 3 + 1]);
      this.sprites.push(unitImage(this, u.kind, p.x, p.y, u.side).setTexture(`${u.kind}_anim`, 'idle'));
      this.lastHp[i] = r.frames[i * 3 + 2];
      this.prevX[i] = p.x;
      this.totals[u.side]++;
    }
    const banner = title(this, W / 2, H / 2 - 40, 'Zum Angriff!', 48, '#c9a45c').setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: banner, alpha: 1, duration: 250, yoyo: true, hold: 700, onComplete: () => banner.destroy() });
    sfx.play('horn');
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
      const frame = this.lunge[i] > time || this.atkUntil[i] > time ? 'atk'
        : moving ? ((Math.floor(time / 150) + i) % 2 ? 'w1' : 'w2') : 'idle';
      if (s.frame.name !== frame) s.setFrame(frame);
      this.prevX[i] = p.x;

      const hp = fr[b0 + 2];
      if (hp < this.lastHp[i]) {
        this.flashUntil[i] = time + 90;
        s.setTint(0xff6a5a);
        if (!this.skipping && UNITS[r.units[i].kind].armorClass !== 'geraet') this.emit.blood.explode(2, p.x, p.y - 10);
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
    this.drawBars(alive);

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

    this.atkUntil[att] = time + 200;
    const key = type === EV_BOLT ? 'bolt' : type === EV_SPEAR ? 'spear' : type === EV_FIRE ? 'fireball' : type === EV_HEX ? 'hexball' : 'shell';
    const img = this.add.image(from.x, from.y + heightOff, key).setDepth(DEPTH_FX - 3);
    const area = type === EV_SHELL || type === EV_FIRE || type === EV_HEX;
    if (type === EV_SHELL) {
      this.emit.fire.explode(4, from.x + (this.sprites[att].flipX ? -12 : 12), from.y - 18);
      this.emit.smoke.explode(3, from.x, from.y - 18);
      this.sfxAt('thud', from.x, 0.5);
    } else if (type === EV_BOLT) {
      this.sfxAt('bow', from.x, 0.5);
    } else {
      this.sfxAt('whoosh', from.x, type === EV_SPEAR ? 0.5 : 0.7);
    }
    if (area) img.setBlendMode(Phaser.BlendModes.ADD);
    this.projs.push({
      img, type, start: tick, arrive: Math.max(arrive, tick + 1),
      sx: from.x, sy: from.y + heightOff,
      target: area ? -1 : tx,
      tx, ty,
      arc: type === EV_SHELL ? 110 : type === EV_FIRE || type === EV_HEX ? 45 : type === EV_SPEAR ? 26 : 10,
    });
  }

  private updateProjectiles() {
    for (let k = this.projs.length - 1; k >= 0; k--) {
      const p = this.projs[k];
      const prog = (this.simTick - p.start) / (p.arrive - p.start);
      const end = p.target >= 0 ? this.unitScreen(p.target) : milliToScreen(p.tx, p.ty);
      const ex = end.x;
      const ey = end.y + (p.target >= 0 ? -12 : 0);
      if (prog >= 1) {
        p.img.destroy();
        this.projs.splice(k, 1);
        if (p.type === EV_SHELL) this.explode(ex, ey);
        else if (p.type === EV_FIRE) this.burn(ex, ey);
        else if (p.type === EV_HEX) this.hex(ex, ey);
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
    }
  }

  private explode(x: number, y: number) {
    this.emit.fire.explode(14, x, y - 6);
    this.emit.smoke.explode(7, x, y - 10);
    this.emit.dust.explode(5, x, y);
    this.add.image(x, y, 'scorch').setDepth(DEPTH_DECAL + y).setScale(Phaser.Math.FloatBetween(0.9, 1.3)).setAlpha(0.8);
    this.cameras.main.shake(140, 0.004);
    this.sfxAt('boom', x);
  }

  private burn(x: number, y: number) {
    if (this.skipping) return;
    this.emit.fire.explode(9, x, y - 4);
    this.emit.smoke.explode(2, x, y - 8);
    this.sfxAt('fire', x, 0.8);
  }

  private hex(x: number, y: number) {
    if (this.skipping) return;
    const m = this.add.image(x, y - 4, 'hexmist').setDepth(DEPTH_FX - 2).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setAlpha(0.95);
    this.tweens.add({ targets: m, scale: 2.2, alpha: 0, duration: 600, ease: 'Quad.easeOut', onComplete: () => m.destroy() });
    this.sfxAt('hex', x, 0.7);
  }

  private kill(i: number, x: number, y: number) {
    this.dead[i] = 1;
    const s = this.sprites[i];
    const kind = this.res!.units[i].kind;
    const mech = UNITS[kind].armorClass === 'geraet';
    if (mech) {
      if (!this.skipping) { this.emit.fire.explode(8, x, y - 10); this.emit.smoke.explode(6, x, y - 10); }
    } else {
      if (!this.skipping) this.emit.blood.explode(kind === 'o_troll' ? 18 : 6, x, y - 10);
      this.add.image(x, y, 'blood').setDepth(DEPTH_DECAL + y)
        .setScale(kind === 'o_troll' ? 1.6 : Phaser.Math.FloatBetween(0.5, 0.9))
        .setFlipX(Math.random() < 0.5).setAlpha(0.85);
    }
    if (kind === 'o_troll' && !this.skipping) this.cameras.main.shake(200, 0.005);
    if (!mech && (i % 3 === 0 || kind === 'o_troll')) this.sfxAt('death', x, kind === 'o_troll' ? 1 : 0.5);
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
    const victory = win && this.run.wave > TOTAL_WAVES;
    sfx.play(win ? 'victory' : 'defeat');
    const D = DEPTH_UI + 12;
    this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(DEPTH_UI + 10);
    const PW = 680;
    const rowCount = Math.min(6, new Set(r.squads.filter((q) => q.side === 0).map((q) => q.kind)).size);
    const PH = 300 + rowCount * 34;
    const top = H / 2 - PH / 2;
    panel(this, W / 2 - PW / 2, top, PW, PH, 0.96).setDepth(DEPTH_UI + 11);
    const t = title(this, W / 2, top + 50, win ? 'SIEG' : 'NIEDERLAGE', 54, win ? '#c9a45c' : '#b3241b').setOrigin(0.5).setDepth(D);
    t.setScale(1.4).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 400, ease: 'Back.easeOut' });
    let sub: string;
    if (win) {
      sub = `${r.survivors[0]} deiner Krieger stehen noch.${r.timeout ? ' Der Feind zieht sich zurück.' : ''}`;
    } else if (r.winner === -1) {
      sub = 'Beide Heere sind gefallen. Dein Feldzug endet in Asche.';
    } else {
      sub = `Dein Heer wurde in Welle ${this.run.wave} vernichtet. Der Feldzug ist verloren.`;
    }
    text(this, W / 2, top + 92, sub, 18, COLOR.text, { align: 'center' }).setOrigin(0.5, 0).setDepth(D);

    // ---- Schlachtbericht ----
    const agg = (side: 0 | 1) => {
      const m = new Map<UnitKind, SquadStats & { squads: number }>();
      for (const q of r.squads) {
        if (q.side !== side) continue;
        const a = m.get(q.kind) ?? { ...q, size: 0, lost: 0, dealt: 0, taken: 0, kills: 0, squads: 0 };
        a.size += q.size; a.lost += q.lost; a.dealt += q.dealt; a.taken += q.taken; a.kills += q.kills; a.squads++;
        m.set(q.kind, a);
      }
      return [...m.values()].sort((x, y) => y.dealt - x.dealt);
    };
    const mine = agg(0);
    const foes = agg(1);
    const y0 = top + 136;
    const cols = [W / 2 - 300, W / 2 - 60, W / 2 + 40, W / 2 + 140, W / 2 + 240];
    const head = ['Truppe', 'Verluste', 'Schaden', 'Erlitten', 'Getötet'];
    head.forEach((h, i) => text(this, cols[i], y0, h, 13, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' })
      .setOrigin(i === 0 ? 0 : 0.5, 0).setDepth(D));
    const g = this.add.graphics().setDepth(D);
    g.lineStyle(1, COLOR.panelEdge, 1).lineBetween(W / 2 - 300, y0 + 22, W / 2 + 300, y0 + 22);
    const maxDealt = Math.max(1, ...mine.map((q) => q.dealt));
    const rows = mine.slice(0, 6);
    rows.forEach((q, i) => {
      const y = y0 + 32 + i * 34;
      const icon = this.add.image(cols[0] + 14, y + 24, q.kind).setOrigin(0.5, 1).setDepth(D);
      icon.setScale(Math.min(0.75, 30 / icon.height));
      text(this, cols[0] + 36, y + 4, `${UNITS[q.kind].name}${q.squads > 1 ? ` ×${q.squads}` : ''}`, 16, COLOR.text).setDepth(D);
      text(this, cols[1], y + 4, `${q.lost}/${q.size}`, 16, q.lost === q.size ? COLOR.bad : q.lost === 0 ? COLOR.good : COLOR.text).setOrigin(0.5, 0).setDepth(D);
      g.fillStyle(0x5a1410, 0.8).fillRect(cols[2] - 40, y + 24, 80 * q.dealt / maxDealt, 3);
      text(this, cols[2], y + 4, `${q.dealt}`, 16, COLOR.text).setOrigin(0.5, 0).setDepth(D);
      text(this, cols[3], y + 4, `${q.taken}`, 16, COLOR.dim).setOrigin(0.5, 0).setDepth(D);
      text(this, cols[4], y + 4, `${q.kills}`, 16, COLOR.text).setOrigin(0.5, 0).setDepth(D);
    });
    const yb = y0 + 32 + rows.length * 34 + 10;
    const notes: string[] = [];
    if (mine.length) {
      const best = [...mine].sort((a, b) => b.kills - a.kills || b.dealt - a.dealt)[0];
      notes.push(`Held der Schlacht: ${UNITS[best.kind].name} (${best.kills} Feinde erschlagen)`);
    }
    if (foes.length) {
      const worst = foes[0];
      notes.push(`Gefährlichster Feind: ${UNITS[worst.kind].name} (${worst.dealt} Schaden, ${worst.kills} Opfer)`);
    }
    text(this, W / 2, yb, notes.join('\n'), 16, COLOR.dim, { align: 'center', fontStyle: 'italic', lineSpacing: 4 }).setOrigin(0.5, 0).setDepth(D);

    const b = button(this, W / 2, top + PH - 40, 220, 46, win ? (victory ? 'Triumph!' : 'Beute wählen') : 'Weiter', () => {
      if (!win) fadeTo(this, 'End', { victory: false, wave: this.run.wave, faction: this.run.faction });
      else if (victory) fadeTo(this, 'End', { victory: true, wave: TOTAL_WAVES, faction: this.run.faction, difficulty: this.run.difficulty });
      else fadeTo(this, 'Reward');
    }, { primary: true, size: 19 });
    b.container.setDepth(DEPTH_UI + 13);
  }
}
