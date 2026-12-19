import { logWarn } from '../platform/logging';
import Phaser from 'phaser';
import { helpButton } from '../gfx/help';
import { groundStyleFor } from '../gfx/groundArt';
import { drawField, DEPTH_CORPSE, DEPTH_DECAL, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { H, milliToScreen, PANEL_TOP, W } from '../gfx/iso';
import { button, COLOR, fadeTo, icon, markObjects, panel, soundButton, text, title, wrapScaled, type Button } from '../gfx/ui';
import { RING_DEPTH, teamRing, unitImage } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { screenToCell } from '../gfx/iso';
import { breakWall, terrainInfo } from '../gfx/terrainView';
import { drawCrown, drawFlag } from '../gfx/campaignMarks';
import { BANNER_RADIUS, BANNERS, CONDITIONS, type ConditionId } from '../content/effects';
import { CELL as CELL_F, GRID as GRID_N, SCALE as SCALE_M } from '../core/types';
import { setupZoom, ZOOM_ENABLED, type ZoomCam } from '../gfx/zoomCam';
import { MOBILE, MOBILE_PANEL_SCALE } from '../gfx/mobile';
import { simulate } from '../core/simulate';
import {
  EV_CLEAVE,
  EV_LOB,
  EV_MELEE,
  EV_SHOT,
  EV_STRIDE,
  EV_WALL,
  PROJ_CODES,
  TICK_RATE,
  type BattleResult,
  type BattleSetup,
  type Side,
  type SquadStats,
} from '../core/types';
import { unitDef, type Faction, type Loadout } from '../core/units';
import { archName, bannerName, bannerText, condName, condText, factionName, loadoutLongName, rankName, weaponName } from '../gfx/names';
import { battleLabel, campaignShort } from '../gfx/campaignText';
import { t } from '../i18n';
import { DEFAULT_ORDERS } from '../core/types';
import { ordersShort } from '../gfx/orderText';
import { sfx, type SoundName } from '../audio/sfx';
import { battleSeed, GOLD_PER_WIN, type RunState } from '../core/run';
import { clearRun, getSettings, loadProfile, loadRun, saveProfile, saveRun } from '../platform/save';
import { currentWave } from '../core/waves';
import { applyCampaignResult, bankFame, battlePlacements, battleWave, type CampaignOutcome } from '../core/campaign';
import { archetypeOf } from '../core/archetypes';
import { droppedWeapon, ensureWarBanner } from '../gfx/battleFx';
import { addWeather, breathPuff } from '../gfx/atmosphere';

type ProjName = (typeof PROJ_CODES)[number];
/** Grundtempo der Wiedergabe: 1× zeigt die Schlacht doppelt so schnell wie in Echtzeit. */
const PLAY_SPEED = 2;
/** Dauer einer Nahkampfbewegung (Ausholen und Stoß) in ms. */
const LUNGE_MS = 230;
const PROJ_KEY: Record<ProjName, string> = {
  none: 'p_stone',
  arrow: 'p_arrow',
  bolt: 'p_bolt',
  spear: 'p_spear',
  stone: 'p_stone',
  boulder: 'p_boulder',
  ballbolt: 'p_ballbolt',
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
  shadow: Phaser.GameObjects.Image | null;
}

export class BattleScene extends Phaser.Scene {
  private run!: RunState;
  private res: BattleResult | null = null;
  private sprites: Phaser.GameObjects.Image[] = [];
  private rings: Phaser.GameObjects.Image[] = [];
  private hpG!: Phaser.GameObjects.Graphics;
  private flagG!: Phaser.GameObjects.Graphics;
  /** Verstärkung: Einheit noch nicht auf dem Feld. */
  private hidden!: Uint8Array;
  private leaderId = -1;
  private trailG!: Phaser.GameObjects.Graphics;
  private zc!: ZoomCam;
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
  private hudX: [number, number] = [345, 860];
  private hudY = 0;
  private counts: [Phaser.GameObjects.Text, Phaser.GameObjects.Text] | null = null;
  private totals: [number, number] = [0, 0];
  private speedBtns: Button[] = [];
  private loading!: Phaser.GameObjects.Text;
  private winGold = 0;
  private outcome: CampaignOutcome | null = null;
  /** Zeitlupe (nur Darstellung): bis wann und mit welchem Faktor. */
  private slowUntil = 0;
  private slowK = 1;
  /** Vorspann läuft bis zu dieser Zeit; vorher steht die Schlacht. */
  private introUntil = 0;
  private introObjs: Phaser.GameObjects.GameObject[] = [];
  private firstClash = false;
  /** Tick des letzten Todes vor dem Sieg (für die Zeitlupe am Schluss) oder -1. */
  private finalTick = -1;
  private finalDone = false;
  /** Reiter und Kriegsgerät, deren erster Aufprall schon gezeigt wurde. */
  private charged!: Uint8Array;
  private glows: (Phaser.GameObjects.Image | null)[] = [];
  /** Lebende Figuren je Anführer-Trupp (eigener Anführer bzw. Rivale). */
  private leaderAlive = new Map<number, number>();
  private decals = 0;
  private stuck = 0;
  private splinter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private introInfo = { place: '', foe: '', weather: '' };
  private cond: ConditionId | null = null;
  /** Zurückzucken nach einem Treffer bis zu dieser Zeit. */
  private hitUntil!: Float64Array;
  /** Fackel je Einheit (Licht und Flamme) bei Nacht und Nebel. */
  private torches: ([Phaser.GameObjects.Image, Phaser.GameObjects.Image, Phaser.GameObjects.Image] | null)[] = [];

  constructor() {
    super('Battle');
  }

  create() {
    const run = loadRun();
    if (!run) {
      this.scene.start('Menu');
      return;
    }
    this.run = run;
    this.res = null;
    this.outcome = null;
    this.sprites = [];
    this.rings = [];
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
    this.reinfShown = false;
    this.slowUntil = 0;
    this.slowK = 1;
    this.introUntil = 0;
    this.introObjs = [];
    this.firstClash = false;
    this.finalTick = -1;
    this.finalDone = false;
    this.glows = [];
    this.torches = [];
    this.cond = null;
    this.leaderAlive = new Map();
    this.decals = 0;
    this.stuck = 0;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sfx.music('battle');

    if (run.campaign && !run.campaign.target) {
      this.scene.start('Map');
      return;
    }
    const wave = battleWave(run, currentWave);
    drawField(this, { style: groundStyleFor(this.run), terrain: wave.terrain });
    const setup: BattleSetup = {
      seed: battleSeed(run),
      sides: [battlePlacements(run), wave.squads],
      terrain: wave.terrain,
      ...(wave.condition ? { condition: wave.condition } : {}),
    };

    // Alle Anzeigen und Knöpfe liegen unten; die untere Zeile sitzt auf Höhe yb.
    // Eine schmale Leiste unten: Welle, Ton, Hilfe, Zoom, Kräfte, Tempo, Überspringen
    const M = MOBILE;
    const bh = H - PANEL_TOP - 6;
    const yc = PANEL_TOP + bh / 2;
    panel(this, 6, PANEL_TOP, W - 12, bh);
    const vet = wave.squads[0]?.vet ?? 0;
    title(
      this,
      18,
      vet ? yc - 10 : yc,
      run.campaign ? campaignShort(run) : t('wave.label', { n: run.wave }),
      M ? (run.campaign ? 19 : 24) : run.campaign ? 16 : 20,
    ).setOrigin(0, 0.5);
    if (vet) text(this, 18, yc + 14, t('battle.enemyVet', { pct: vet }), M ? 15 : 12, COLOR.bad).setOrigin(0, 0.5);
    soundButton(this, M ? 172 : 168, yc, M ? 38 : 30);
    helpButton(this, M ? 218 : 204, yc, M ? 38 : 30);

    // Einheit anklicken zeigt den Trupp, Gelände anklicken seine Wirkung
    const info = terrainInfo(this, wave.terrain, DEPTH_UI + 8);
    info.outline.setDepth(RING_DEPTH - 50);
    this.selG = this.add.graphics().setDepth(-200); // über den Ringen, unter den Figuren
    this.hpG = this.add.graphics().setDepth(9500);
    this.flagG = this.add.graphics().setDepth(9400);
    this.leaderId = run.squads.find((q) => q.leader)?.id ?? -1;
    if (wave.condition) this.showCondition(wave.condition);
    this.cond = wave.condition ?? null;
    const rivalHere = wave.squads.some((q) => q.id === 999) && run.campaign;
    this.introInfo = {
      place: battleLabel(run),
      foe: rivalHere
        ? t('battle.rivalLeads', { name: run.campaign!.rival.name })
        : t('battle.foeArmy', { faction: factionName(run.enemyFaction) }),
      weather: wave.condition ? `${CONDITIONS[wave.condition].icon} ${condName(wave.condition)}` : t('battle.clearSky'),
    };
    this.trailG = this.add.graphics().setDepth(DEPTH_FX - 4);
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const panned = this.zc.busy();
      if (panned || over.length > 0 || this.ended) return;
      const w = this.zc.world(p);
      const u = this.unitAt(w.x, w.y);
      if (u >= 0) {
        info.hide();
        this.selectSquad(this.res!.units[u].squad);
        return;
      }
      this.selectSquad(-1);
      const c = screenToCell(w.x, w.y);
      if (c) info.show(c.cx, c.cy, p.x, p.y);
      else info.hide();
    });
    this.setupCamera();
    this.loading = title(this, W / 2, H / 2, t('battle.loading'), 30, COLOR.text).setOrigin(0.5);
    this.createEmitters();
    this.buildHud();

    const onResult = (r: BattleResult) => {
      if (!this.scene.isActive()) return;
      this.loading.destroy();
      this.persistOutcome(r);
      this.startPlayback(r);
    };
    try {
      const worker = new Worker(new URL('../platform/simWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<BattleResult>) => {
        worker.terminate();
        onResult(e.data);
      };
      worker.onerror = (e) => {
        logWarn(`Rechen-Worker fehlgeschlagen, rechne im Hauptthread: ${e.message}`);
        worker.terminate();
        onResult(simulate(setup));
      };
      worker.postMessage(setup);
      this.events.once('shutdown', () => worker.terminate());
    } catch (e) {
      logWarn(`Rechen-Worker nicht verfügbar, rechne im Hauptthread: ${String(e)}`);
      onResult(simulate(setup));
    }
  }

  /** Hauptkamera zoomt aufs Feld (Mausrad, Ziehen, zwei Finger, +/−), eine zweite Kamera zeigt Bedienelemente unverändert. */
  private setupCamera() {
    this.zc = setupZoom(this, { uiDepth: DEPTH_FX + 10, dragPan: true, startZoom: 1.25 });
    // Handy: Zoomen mit zwei Fingern, daher ohne Knöpfe
    if (MOBILE || !ZOOM_ENABLED) return;
    const yc = PANEL_TOP + (H - PANEL_TOP - 6) / 2;
    button(this, 250, yc, 46, 46, '−', () => this.zc.apply(this.zc.zoom / 1.2), { size: 20 });
    button(this, 302, yc, 46, 46, '+', () => this.zc.apply(this.zc.zoom * 1.2), { size: 20 });
  }

  // Ergebnis sofort speichern, damit ein Neuladen eine Niederlage nicht ungeschehen macht.
  private persistOutcome(r: BattleResult) {
    const run = this.run;
    if (run.campaign) {
      this.outcome = applyCampaignResult(run, r);
      this.winGold = this.outcome.gold;
      if (this.outcome.win && !this.outcome.campaignWon) saveRun(run);
      else {
        bankFame(run);
        clearRun();
      }
      return;
    }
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
        ...base,
        lifespan: { min: 250, max: 500 },
        speed: { min: 30, max: 110 },
        angle: { min: 200, max: 340 },
        gravityY: 320,
        scale: { min: 0.5, max: 1.1 },
      }),
      spark: this.add.particles(0, 0, 'spark', {
        ...base,
        lifespan: 180,
        speed: { min: 20, max: 90 },
        scale: { start: 0.6, end: 0 },
        blendMode: 'ADD',
      }),
      fire: this.add.particles(0, 0, 'fire', {
        ...base,
        lifespan: { min: 300, max: 700 },
        speed: { min: 20, max: 110 },
        scale: { start: 1.3, end: 0 },
        blendMode: 'ADD',
        gravityY: -40,
      }),
      smoke: this.add.particles(0, 0, 'smoke', {
        ...base,
        lifespan: { min: 1000, max: 2000 },
        speed: { min: 8, max: 40 },
        scale: { start: 0.6, end: 2.2 },
        alpha: { start: 0.7, end: 0 },
        gravityY: -25,
      }),
      dust: this.add.particles(0, 0, 'dust', {
        ...base,
        lifespan: 600,
        speed: { min: 30, max: 90 },
        scale: { start: 0.5, end: 1.6 },
        alpha: { start: 0.6, end: 0 },
      }),
    };
    for (const e of Object.values(this.emit)) e.setDepth(DEPTH_FX);
    this.emit.smoke.setDepth(DEPTH_FX - 1);
    this.splinter = this.add
      .particles(0, 0, 'fx_splinter', {
        emitting: false,
        lifespan: { min: 380, max: 700 },
        speed: { min: 40, max: 130 },
        angle: { min: 200, max: 340 },
        gravityY: 380,
        rotate: { min: 0, max: 360 },
        scale: { min: 0.5, max: 1 },
      })
      .setDepth(DEPTH_FX);
  }

  private buildHud() {
    const M = MOBILE;
    const bh = H - PANEL_TOP - 6;
    const yc = PANEL_TOP + bh / 2;
    const h = bh - 10;
    // Kräfteanzeige in der Mitte der Leiste
    this.hudX = M ? [250, 800] : [345, 860];
    this.hudY = yc + 4;
    const [a, b] = this.hudX;
    const fs = M ? 16 : 13;
    this.bars = this.add.graphics().setDepth(DEPTH_UI + 1);
    icon(this, 'troops', a + 8, yc - 12, M ? 18 : 15);
    icon(this, 'troops', b - 8, yc - 12, M ? 18 : 15)
      .setFlipX(true)
      .setTint(0xff9a8a);
    this.counts = [
      text(this, a + 20, yc - 4, '', fs, COLOR.text).setOrigin(0, 1),
      text(this, b - 20, yc - 4, '', fs, COLOR.text).setOrigin(1, 1),
    ];
    const sw = M ? 64 : 52;
    const s0 = M ? 848 : 900;
    [1, 2, 4].forEach((s, i) => {
      const btn = button(
        this,
        s0 + i * (sw + 6),
        yc,
        sw,
        h,
        `${s}×`,
        () => {
          this.speed = s;
          this.refreshSpeed();
        },
        { size: M ? 20 : 16 },
      );
      this.speedBtns.push(btn);
    });
    this.refreshSpeed();
    const sx = s0 + 2 * (sw + 6) + sw / 2 + 10;
    button(this, (sx + W - 12) / 2, yc, W - 12 - sx, h, t('battle.skip'), () => this.skip(), { size: M ? 20 : 16 });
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
    this.hidden = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const u = r.units[i];
      if (r.squads[u.squad].arrive) this.hidden[i] = 1;
      const p = milliToScreen(r.frames[i * 3], r.frames[i * 3 + 1]);
      const key = ensureUnitTexture(this, this.factionOf(u.side), u.unit, i);
      this.rings.push(teamRing(this, u.unit, p.x, p.y, u.side));
      this.sprites.push(unitImage(this, this.factionOf(u.side), u.unit, p.x, p.y, u.side, 1, i).setTexture(`${key}_anim`, 'idle'));
      this.lastHp[i] = r.frames[i * 3 + 2];
      this.prevX[i] = p.x;
      this.totals[u.side]++;
      if (this.hidden[i]) {
        this.sprites[i].setVisible(false);
        this.rings[i].setVisible(false);
      }
      // Anführer (eigener) und Rivale leuchten
      const sid = r.squads[u.squad].id;
      const lead = (u.side === 0 && sid === this.leaderId && this.leaderId >= 0) || (u.side === 1 && sid === 999);
      if (lead) {
        const g = this.add
          .image(p.x, p.y, 'fx_glow')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.32)
          .setScale(0.8)
          .setTint(u.side === 0 ? 0xffd890 : 0xff7050)
          .setDepth(RING_DEPTH + p.y + 0.5)
          .setVisible(!this.hidden[i]);
        this.tweens.add({ targets: g, alpha: 0.14, scale: 0.95, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.glows.push(g);
        this.leaderAlive.set(u.squad, (this.leaderAlive.get(u.squad) ?? 0) + 1);
      } else this.glows.push(null);
    }
    this.charged = new Uint8Array(n);
    this.hitUntil = new Float64Array(n);
    // Bei Nacht und Nebel trägt jede vierte Figur eine Fackel
    const dark = this.cond === 'nacht' || this.cond === 'nebel';
    for (let i = 0; i < n; i++) {
      const u = r.units[i];
      if (!dark || u.unit.base === 'geraet' || (i * 7 + u.squad) % 4 !== 0) {
        this.torches.push(null);
        continue;
      }
      const s = this.sprites[i];
      const light = this.add
        .image(s.x, s.y - 14, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffa040)
        .setScale(1.5)
        .setAlpha(this.cond === 'nacht' ? 0.42 : 0.3)
        .setDepth(DEPTH_FX + 3)
        .setVisible(s.visible);
      const flame = this.add
        .image(s.x, s.y - 22, 'fire')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.32)
        .setDepth(DEPTH_FX + 3)
        .setVisible(s.visible);
      this.tweens.add({ targets: flame, scaleY: 0.42, scaleX: 0.26, duration: 110 + (i % 5) * 20, yoyo: true, repeat: -1 });
      const stick = this.add
        .image(s.x, s.y - 20, 'fx_torch')
        .setOrigin(0.5, 0)
        .setDepth(DEPTH_FX + 2.5)
        .setVisible(s.visible)
        .setTint(0x8a7060);
      this.torches.push([light, flame, stick]);
    }
    // Tick des letzten Todes: dort läuft der Schluss in Zeitlupe
    if (r.winner !== -1 && !r.timeout) {
      for (let i = 0; i < n; i++) {
        if (r.frames[(r.ticks * n + i) * 3 + 2] > 0) continue;
        let lo = 0;
        let hi = r.ticks;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (r.frames[(m * n + i) * 3 + 2] <= 0) hi = m;
          else lo = m + 1;
        }
        this.finalTick = Math.max(this.finalTick, lo);
      }
    }
    this.playIntro();
  }

  /** Vorspann: Balken wie im Kino, Ort, Gegner und Wetter, dann das Horn. */
  private playIntro() {
    const D = DEPTH_UI + 9;
    const dur = 2300;
    this.introUntil = this.time.now + dur;
    const barH = 64;
    const top = this.add.rectangle(0, -barH, W, barH, 0x000000, 1).setOrigin(0).setDepth(D);
    const bot = this.add.rectangle(0, PANEL_TOP, W, barH, 0x000000, 1).setOrigin(0).setDepth(D);
    this.tweens.add({ targets: top, y: 0, duration: 380, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: bot, y: PANEL_TOP - barH, duration: 380, ease: 'Quad.easeOut' });
    const band = this.add
      .image(W / 2, H / 2 - 50, 'fx_ray')
      .setDepth(D)
      .setAngle(90)
      .setScale(1.6, 2.6)
      .setAlpha(0)
      .setTint(0x000000);
    const shade = this.add
      .rectangle(W / 2, H / 2 - 50, W, 150, 0x000000, 0.55)
      .setDepth(D)
      .setAlpha(0);
    const place = title(this, W / 2, H / 2 - 78, this.introInfo.place, MOBILE ? 44 : 40, '#e0c27a')
      .setOrigin(0.5)
      .setDepth(D + 1)
      .setAlpha(0)
      .setScale(1.15);
    const foe = text(this, W / 2, H / 2 - 34, this.introInfo.foe, MOBILE ? 22 : 19, '#d8c8b0', { fontStyle: 'italic' })
      .setOrigin(0.5)
      .setDepth(D + 1)
      .setAlpha(0);
    const weather = text(this, W / 2, H / 2 - 6, this.introInfo.weather, MOBILE ? 19 : 16, '#a8d8f0')
      .setOrigin(0.5)
      .setDepth(D + 1)
      .setAlpha(0);
    const rule = this.add
      .graphics()
      .setDepth(D + 1)
      .setAlpha(0);
    rule.lineStyle(1.5, 0xc9a45c, 0.8).lineBetween(W / 2 - 220, H / 2 - 54, W / 2 + 220, H / 2 - 54);
    rule
      .fillStyle(0xc9a45c, 1)
      .fillCircle(W / 2 - 224, H / 2 - 54, 2.5)
      .fillCircle(W / 2 + 224, H / 2 - 54, 2.5);
    this.introObjs = [top, bot, band, shade, place, foe, weather, rule];
    this.tweens.add({ targets: shade, alpha: 1, duration: 300 });
    this.tweens.add({ targets: place, alpha: 1, scale: 1, duration: 600, delay: 150, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: [foe, rule], alpha: 1, duration: 500, delay: 550 });
    this.tweens.add({ targets: weather, alpha: 1, duration: 500, delay: 850 });
    this.time.delayedCall(250, () => sfx.play('horn'));
    this.time.delayedCall(dur - 450, () => this.endIntro());
    this.input.once('pointerdown', () => this.endIntro());
  }

  private endIntro() {
    if (!this.introObjs.length) return;
    const objs = this.introObjs;
    this.introObjs = [];
    this.introUntil = 0;
    this.tweens.add({
      targets: objs,
      alpha: 0,
      duration: 380,
      onComplete: () => objs.forEach((o) => o.destroy()),
    });
    const [top, bot] = objs as Phaser.GameObjects.Rectangle[];
    this.tweens.add({ targets: top, y: -top.height, duration: 420 });
    this.tweens.add({ targets: bot, y: PANEL_TOP, duration: 420 });
    if (this.skipping) return;
    const banner = title(this, W / 2, H / 2 - 40, t('battle.charge'), 52, '#c9a45c')
      .setOrigin(0.5)
      .setAlpha(0)
      .setScale(1.4)
      .setDepth(DEPTH_UI + 9);
    this.tweens.add({ targets: banner, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: banner, alpha: 0, duration: 300, delay: 900, onComplete: () => banner.destroy() });
    sfx.play('horn');
  }

  /** Zeitlupe für kurze Zeit (nur Darstellung). */
  /** Kamerawackeln, außer der Spieler hat es in den Einstellungen abgeschaltet. */
  private shake(ms: number, k: number) {
    if (getSettings().shake !== false) this.cameras.main.shake(ms, k);
  }

  private slowMo(ms: number, k: number) {
    if (this.skipping || this.speed >= 4) return;
    const active = this.slowUntil > this.time.now;
    this.slowUntil = Math.max(this.slowUntil, this.time.now + ms);
    this.slowK = active ? Math.min(this.slowK, k) : k;
  }

  private factionOf(side: Side): Faction {
    return side === 0 ? this.run.faction : this.run.enemyFaction;
  }

  /** Spielt einen Effekt, räumlich nach Bildschirmposition verteilt. */
  private sfxAt(name: SoundName, x: number, vol = 1) {
    if (this.skipping || (this.speed > 2 && Math.random() < 0.5)) return;
    sfx.play(name, ((x - W / 2) / (W / 2)) * 0.8, vol);
  }

  private skip() {
    if (!this.res || this.ended) return;
    this.simTick = this.res.ticks;
    this.skipping = true;
    this.endIntro();
    this.slowUntil = 0;
    for (const p of this.projs) {
      p.img.destroy();
      p.shadow?.destroy();
    }
    this.projs = [];
    this.evIdx = this.res.events.length / EV_STRIDE;
  }

  update(time: number, delta: number) {
    const r = this.res;
    if (!r) return;
    const n = r.units.length;
    if (this.simTick < r.ticks && time >= this.introUntil) {
      let k = 1;
      if (time < this.slowUntil) k = this.slowK;
      else this.slowK = 1;
      // Schluss: der letzte Tod in Zeitlupe
      if (!this.finalDone && this.finalTick >= 0 && this.simTick >= this.finalTick - 10 && !this.skipping) {
        this.finalDone = true;
        this.slowMo(1300, 0.22);
        k = this.slowK;
      }
      this.simTick = Math.min(r.ticks, this.simTick + (delta / 1000) * TICK_RATE * this.speed * PLAY_SPEED * k);
    }
    const f0 = Math.floor(this.simTick);
    const f1 = Math.min(f0 + 1, r.ticks);
    const a = this.simTick - f0;
    const fr = r.frames;
    const alive: [number, number] = [0, 0];

    for (let i = 0; i < n; i++) {
      if (this.dead[i]) continue;
      if (this.hidden[i]) {
        if (this.simTick < (r.squads[r.units[i].squad].arrive ?? 0)) {
          alive[r.units[i].side]++;
          continue;
        }
        this.hidden[i] = 0;
        this.sprites[i].setVisible(true).setAlpha(0);
        this.rings[i].setVisible(true);
        this.tweens.add({ targets: this.sprites[i], alpha: 1, duration: 400 });
        this.glows[i]?.setVisible(true);
        this.torches[i]?.forEach((o) => o.setVisible(true));
        if (r.units[i].side === 1 && !this.reinfShown) {
          this.reinfShown = true;
          this.announce(t('battle.reinforcements'));
        }
      }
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
      let ang = 0;
      let sy = 1;
      const face = s.flipX ? -1 : 1;
      if (this.lunge[i] > time) {
        // Ausholen (kurz zurück und nach hinten lehnen), dann Stoß nach vorn
        const t = 1 - (this.lunge[i] - time) / LUNGE_MS;
        const f = t < 0.35 ? -(t / 0.35) * 0.6 : Math.sin(((t - 0.35) / 0.65) * Math.PI) * 1.5;
        ox += this.lungeDX[i] * 3.2 * f;
        oy += this.lungeDY[i] * 3.2 * f;
        ang = f * 6 * face;
      } else if (!moving) {
        // Atmen im Stand
        sy = 1 + Math.sin(time / 520 + i * 1.7) * 0.022;
      }
      if (this.hitUntil[i] > time) {
        // Zurückzucken nach einem Treffer
        const k = (this.hitUntil[i] - time) / 130;
        ox -= face * 2.4 * k;
        ang -= face * 5 * k;
      }
      s.setPosition(p.x + ox, p.y + oy)
        .setDepth(p.y)
        .setAngle(ang);
      s.scaleY = s.scaleX * sy;
      if (
        (this.cond === 'frost' || this.cond === 'glatteis') &&
        !this.skipping &&
        r.units[i].unit.base !== 'geraet' &&
        Math.random() < 0.004
      ) {
        breathPuff(this, p.x + ox, p.y + oy - (r.units[i].unit.base === 'reiter' ? 26 : 22), face);
      }
      const torch = this.torches[i];
      if (torch) {
        torch[0].setPosition(p.x + ox + face * 5, p.y + oy - 16);
        torch[1].setPosition(p.x + ox + face * 5, p.y + oy - 24);
        torch[2].setPosition(p.x + ox + face * 5, p.y + oy - 22);
      }
      this.rings[i].setPosition(p.x, p.y).setDepth(RING_DEPTH + p.y);
      this.glows[i]?.setPosition(p.x, p.y).setDepth(RING_DEPTH + p.y + 0.5);
      // Staub hinter Reitern und Kriegsgerät in Bewegung
      if (moving && !this.skipping && r.units[i].unit.base !== 'fuss' && Math.random() < 0.06 * Math.min(2, this.speed)) {
        this.emit.dust.emitParticleAt(p.x - (s.flipX ? -6 : 6), p.y - 1, 1);
      }
      const frame =
        this.lunge[i] > time || this.atkUntil[i] > time
          ? 'atk'
          : moving
            ? (Math.floor((time * Math.min(3, this.speed * PLAY_SPEED)) / 240) + i) % 2
              ? 'w1'
              : 'w2'
            : 'idle';
      if (s.frame.name !== frame) s.setFrame(frame);
      this.prevX[i] = p.x;

      const hp = fr[b0 + 2];
      if (hp < this.lastHp[i]) {
        this.flashUntil[i] = time + 90;
        this.hitUntil[i] = time + 130;
        s.setTint(0xff6a5a);
        if (!this.skipping && r.units[i].unit.base !== 'geraet') {
          this.emit.blood.explode(2, p.x, p.y - 10);
          // bleibende Blutspritzer am Boden
          if (this.decals < 500 && Math.random() < 0.18) {
            this.decals++;
            this.add
              .image(p.x + Phaser.Math.Between(-7, 7), p.y + Phaser.Math.Between(-2, 3), `fx_splat${this.decals % 3}`)
              .setDepth(DEPTH_DECAL + p.y)
              .setFlipX(Math.random() < 0.5)
              .setAlpha(0.8)
              .setScale(Phaser.Math.FloatBetween(0.7, 1.1));
          }
        }
      }
      this.lastHp[i] = hp;
      if (hp <= 0) {
        this.kill(i, p.x, p.y);
        continue;
      }
      if (this.flashUntil[i] && this.flashUntil[i] < time) {
        s.clearTint();
        this.flashUntil[i] = 0;
      }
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
    if (type === EV_WALL) {
      breakWall(this, tx);
      const c = milliToScreen(
        (tx % GRID_N) * CELL_F * SCALE_M + (CELL_F * SCALE_M) / 2,
        Math.floor(tx / GRID_N) * CELL_F * SCALE_M + (CELL_F * SCALE_M) / 2,
      );
      this.emit.dust.explode(14, c.x, c.y - 6);
      if (!this.skipping) {
        this.splinter.explode(16, c.x, c.y - 10);
        this.emit.smoke.explode(3, c.x, c.y - 8);
        this.shake(140, 0.004);
      }
      this.sfxAt('thud', c.x, 1);
      return;
    }
    const from = this.unitScreen(att);
    const heightOff = -12;

    if (type === EV_MELEE || type === EV_CLEAVE) {
      this.setMeleeMode(att, true);
      const tp = milliToScreen(tx, ty);
      const d = Math.hypot(tp.x - from.x, tp.y - from.y) || 1;
      this.lunge[att] = time + LUNGE_MS;
      this.lungeDX[att] = (tp.x - from.x) / d;
      this.lungeDY[att] = (tp.y - from.y) / d;
      if (!this.skipping) {
        const base = this.res!.units[att].unit.base;
        if (!this.firstClash) {
          // Erster Zusammenprall: kurz Zeitlupe, Staubring, Beben
          this.firstClash = true;
          this.slowMo(650, 0.35);
          this.shake(220, 0.005);
          const ring = this.add
            .image(tp.x, tp.y, 'ring')
            .setDepth(DEPTH_FX - 2)
            .setScale(0.4)
            .setAlpha(0.9)
            .setTint(0xb8a080);
          this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          this.emit.dust.explode(16, tp.x, tp.y);
          this.sfxAt('thud', tp.x, 1);
        } else if (base !== 'fuss' && !this.charged[att]) {
          // Aufprall von Reitern und Streitwagen beim ersten Treffer
          this.charged[att] = 1;
          this.emit.dust.explode(9, tp.x, tp.y);
          this.emit.spark.explode(3, tp.x, tp.y - 10);
          const ring = this.add
            .image(tp.x, tp.y, 'ring')
            .setDepth(DEPTH_FX - 2)
            .setScale(0.3)
            .setAlpha(0.8)
            .setTint(0xb8a080);
          this.tweens.add({ targets: ring, scale: 1.8, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
          this.shake(110, 0.003);
          this.sfxAt('thud', tp.x, 0.8);
        }
      }
      if (type === EV_MELEE) {
        if ((att + tick) % 3 === 0) this.emit.spark.explode(2, (from.x + tp.x) / 2, (from.y + tp.y) / 2 + heightOff);
        if ((att + tick) % 2 === 0) this.sfxAt('clash', from.x, 0.55);
      } else {
        this.sfxAt('thud', tp.x, 0.8);
        const ring = this.add
          .image(tp.x, tp.y, 'ring')
          .setDepth(DEPTH_FX - 2)
          .setScale(0.3)
          .setAlpha(0.9);
        this.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
        this.emit.dust.explode(6, tp.x, tp.y);
        this.shake(90, 0.002);
      }
      return;
    }

    this.setMeleeMode(att, false);
    this.atkUntil[att] = time + 200;
    const lob = type >= EV_LOB;
    const kind = PROJ_CODES[type - (lob ? EV_LOB : EV_SHOT)] ?? 'stone';
    const img = this.add.image(from.x, from.y + heightOff, PROJ_KEY[kind]).setDepth(DEPTH_FX - 3);
    const shadow = this.skipping
      ? null
      : this.add
          .image(from.x, from.y, 'fx_shadow')
          .setDepth(DEPTH_DECAL + 9000)
          .setAlpha(0.5)
          .setScale(kind === 'boulder' ? 2.2 : kind === 'ballbolt' ? 1.4 : 0.8);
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
      img,
      kind,
      start: tick,
      arrive: Math.max(arrive, tick + 1),
      sx: from.x,
      sy: from.y + heightOff,
      target: lob ? -1 : tx,
      tx,
      ty,
      arc: PROJ_ARC[kind],
      shadow,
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
    s.setTexture(`${ensureUnitTexture(this, this.factionOf(u.side), l, i)}_anim`, frame);
  }

  /** Lebende Einheit unter dem Mauszeiger (oder -1). */
  private unitAt(x: number, y: number): number {
    const r = this.res;
    if (!r) return -1;
    let best = -1;
    let bestD = 16 * 16;
    for (let i = 0; i < r.units.length; i++) {
      if (this.dead[i] || this.hidden[i]) continue;
      const s = this.sprites[i];
      const dx = s.x - x;
      const dy = s.y - 8 - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private selectSquad(q: number) {
    this.selSquad = q;
    this.selPanel.forEach((o) => o.destroy());
    this.selPanel = [];
    this.selText = null;
    if (q < 0 || !this.res) {
      this.selG.clear();
      return;
    }
    const sq = this.res.squads[q];
    const D = DEPTH_UI + 6;
    const x = W - 6 - 360 - 72; // über der feindlichen Zone
    const y = 12;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.selPanel.push(o);
      return o;
    };
    add(panel(this, x, y, 360, 110, 0.95)).setDepth(D);
    const enemy = sq.side === 1;
    const icon = add(
      this.add
        .image(x + 32, y + 56, ensureUnitTexture(this, this.factionOf(sq.side), sq.unit))
        .setOrigin(0.5, 1)
        .setDepth(D + 1)
        .setFlipX(enemy),
    );
    icon.setScale(Math.min(0.8, 44 / icon.height, 50 / icon.width));
    add(
      title(
        this,
        x + 64,
        y + 10,
        (() => {
          const a = archetypeOf(sq.unit);
          return a ? archName(a.id, this.factionOf(sq.side)) : '';
        })() || loadoutLongName(sq.unit).replace(/^[^:]*: /, ''),
        16,
        enemy ? '#d0483a' : COLOR.gold,
      ).setDepth(D + 1),
    );
    add(
      text(
        this,
        x + 64,
        y + 34,
        enemy ? t('battle.enemy') : t('battle.order', { order: ordersShort(sq.orders ?? DEFAULT_ORDERS) }),
        13,
        COLOR.dim,
      ).setDepth(D + 1),
    );
    this.selText = add(text(this, x + 16, y + 64, '', 14, COLOR.text, { lineSpacing: 2 }).setDepth(D + 1));
    add(button(this, x + 360 - 20, y + 20, 24, 24, '×', () => this.selectSquad(-1), { size: 14 }).container).setDepth(D + 2);
    if (MOBILE) {
      // Handy: vergrößert unten links über der Knopfleiste
      const k = MOBILE_PANEL_SCALE;
      this.selPanel.push(wrapScaled(this, this.selPanel, x, y, k, W - 10 - 360 * k, 8).box);
    }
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
    if (!this.selText) return;
    const d = unitDef(sq.unit);
    const weapon = sq.unit.ranged
      ? melee > 0
        ? t('battle.meleeWith', { weapon: weaponName(sq.unit.weapon) })
        : t('battle.rangedWith', { weapon: weaponName(sq.unit.ranged) })
      : d.melee && melee > 0
        ? t('battle.meleeCrew')
        : weaponName(sq.unit.weapon);
    this.selText.setText([t('battle.figures', { alive, size: sq.size, hp, maxHp }), t('battle.weapon', { weapon })].join('\n'));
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
      if (this.dead[i] || this.hidden[i]) continue;
      hp[q] += Math.max(0, r.frames[(f0 * n + i) * 3 + 2]);
      const s = this.sprites[i];
      sx[q] += s.x;
      top[q] = Math.min(top[q], s.y);
      cnt[q]++;
    }
    const fg = this.flagG;
    fg.clear();
    for (let q = 0; q < nq; q++) {
      if (!cnt[q]) continue;
      const sq = r.squads[q];
      const mx = sx[q] / cnt[q];
      const lead = sq.side === 0 ? sq.id === this.leaderId && this.leaderId >= 0 : sq.id === 999;
      const flagH = sq.unit.base === 'fuss' ? 30 : 38;
      if (sq.banner) {
        // Umkreis des Banners (Weltkreis um die Truppmitte) und die Fahne selbst
        let wx = 0;
        let wy = 0;
        let k = 0;
        for (let i = 0; i < n; i++)
          if (r.units[i].squad === q && !this.dead[i]) {
            wx += r.frames[(f0 * n + i) * 3];
            wy += r.frames[(f0 * n + i) * 3 + 1];
            k++;
          }
        if (k) {
          wx /= k;
          wy /= k;
          const pts: Phaser.Math.Vector2[] = [];
          for (let a = 0; a < 24; a++) {
            const p = milliToScreen(
              wx + Math.cos((a / 24) * Math.PI * 2) * BANNER_RADIUS,
              wy + Math.sin((a / 24) * Math.PI * 2) * BANNER_RADIUS,
            );
            pts.push(new Phaser.Math.Vector2(p.x, p.y));
          }
          fg.lineStyle(1.5, BANNERS[sq.banner].color, 0.45).strokePoints(pts, true);
        }
        drawFlag(fg, mx + 10, top[q] - 4, BANNERS[sq.banner].color, flagH, sq.side === 1, this.time.now + q * 300);
      }
      if (lead) drawCrown(fg, mx, top[q] - flagH - 2, sq.side === 1 ? 0xd0483a : 0xe0c27a);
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
        p.shadow?.destroy();
        this.projs.splice(k, 1);
        if (p.kind === 'boulder') this.crash(ex, ey);
        else if (p.kind === 'ballbolt') this.impale(ex, ey);
        else if (p.kind === 'stone') this.emit.dust.explode(1, ex, ey);
        else {
          this.emit.spark.explode(1, ex, ey);
          // Pfeile und Bolzen bleiben stecken: Salven im Boden, Fehlschüsse neben dem Ziel
          const ground = p.target < 0 || Math.random() < 0.22;
          if (ground && p.kind !== 'spear' && this.stuck < 320 && !this.skipping) {
            this.stuck++;
            const gx = ex + (p.target < 0 ? 0 : Phaser.Math.Between(-9, 9));
            const gy = (p.target < 0 ? ey : ey + 12) + Phaser.Math.Between(-2, 3);
            this.add
              .image(gx, gy, p.kind === 'bolt' ? 'fx_stuck_bolt' : 'fx_stuck_arrow')
              .setOrigin(0.4, 0.9)
              .setDepth(DEPTH_DECAL + 5000 + gy)
              .setFlipX(p.sx > ex);
          } else if (p.target >= 0 && Math.random() < 0.3 && !this.skipping) this.splinter.explode(2, ex, ey);
        }
        continue;
      }
      const t = Math.max(0, prog);
      const x = p.sx + (ex - p.sx) * t;
      const y = p.sy + (ey - p.sy) * t - Math.sin(Math.PI * t) * p.arc;
      const t2 = Math.min(1, t + 0.02);
      const x2 = p.sx + (ex - p.sx) * t2;
      const y2 = p.sy + (ey - p.sy) * t2 - Math.sin(Math.PI * t2) * p.arc;
      p.img.setPosition(x, y).setRotation(Math.atan2(y2 - y, x2 - x));
      if (p.shadow) {
        // Schatten folgt dem Geschoss am Boden; je höher, desto blasser
        const gy = p.sy + 12 + (ey + (p.target >= 0 ? 12 : 0) - p.sy - 12) * t;
        const h = Math.sin(Math.PI * t) * p.arc;
        p.shadow.setPosition(x, gy).setAlpha(0.5 * Math.max(0.25, 1 - h / 160));
      }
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
    const ring = this.add
      .image(x, y, 'ring')
      .setDepth(DEPTH_FX - 2)
      .setScale(0.3)
      .setAlpha(0.8);
    this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 480, onComplete: () => ring.destroy() });
    if (!this.skipping) {
      this.emit.fire.explode(4, x, y - 6);
      this.emit.smoke.explode(4, x, y - 10);
    }
    this.add
      .image(x, y, 'scorch')
      .setDepth(DEPTH_DECAL + y)
      .setScale(Phaser.Math.FloatBetween(0.6, 0.9))
      .setAlpha(0.6);
    this.add
      .image(x, y + 1, 'fx_crater')
      .setDepth(DEPTH_DECAL + y + 1)
      .setScale(Phaser.Math.FloatBetween(0.75, 1))
      .setFlipX(Math.random() < 0.5);
    if (!this.skipping) {
      for (let k = 0; k < 5; k++) {
        const d = this.add
          .image(x, y - 4, 'debris')
          .setDepth(DEPTH_FX - 1)
          .setRotation(Math.random() * 3);
        this.tweens.add({
          targets: d,
          x: x + Phaser.Math.Between(-26, 26),
          y: y + Phaser.Math.Between(-4, 8),
          angle: 360,
          duration: 450,
          ease: 'Quad.easeOut',
          onComplete: () => d.destroy(),
        });
      }
    }
    this.shake(180, 0.006);
    this.sfxAt('boom', x, 0.8);
  }

  /** Der große Bolzen der Speerschleuder bohrt sich in den Boden. */
  private impale(x: number, y: number) {
    this.emit.dust.explode(5, x, y);
    this.emit.spark.explode(2, x, y - 4);
    if (!this.skipping) this.splinter.explode(5, x, y - 4);
    if (this.stuck < 320) {
      this.stuck++;
      this.add
        .image(x, y + 10, 'fx_stuck_bolt')
        .setOrigin(0.4, 0.9)
        .setScale(1.8)
        .setDepth(DEPTH_DECAL + 5000 + y);
    }
    this.sfxAt('thud', x, 0.6);
  }

  private kill(i: number, x: number, y: number) {
    this.dead[i] = 1;
    this.rings[i].destroy();
    const s = this.sprites[i];
    const u = this.res!.units[i];
    const mech = u.unit.base === 'geraet';
    const g = this.glows[i];
    if (g) {
      this.tweens.killTweensOf(g);
      this.tweens.add({ targets: g, alpha: 0, scale: 2, duration: 500, onComplete: () => g.destroy() });
      this.glows[i] = null;
      const left = (this.leaderAlive.get(u.squad) ?? 1) - 1;
      this.leaderAlive.set(u.squad, left);
      if (left === 0 && !this.skipping) this.leaderFell(u.side, x, y);
    }
    if (mech) {
      if (!this.skipping) {
        this.emit.fire.explode(10, x, y - 10);
        this.emit.smoke.explode(6, x, y - 10);
        this.splinter.explode(14, x, y - 12);
        this.shake(140, 0.003);
        this.sfxAt('boom', x, 0.5);
        // Rauchsäule über dem Wrack
        this.time.addEvent({ delay: 260, repeat: 14, callback: () => this.emit.smoke.explode(1, x + Phaser.Math.Between(-4, 4), y - 14) });
      }
      this.add
        .image(x, y + 2, 'fx_wreck')
        .setDepth(DEPTH_DECAL + y + 1)
        .setFlipX(Math.random() < 0.5);
      this.add
        .image(x, y, 'scorch')
        .setDepth(DEPTH_DECAL + y)
        .setScale(0.7)
        .setAlpha(0.5);
    } else {
      // Waffe fällt neben den Gefallenen
      const w = droppedWeapon(u.unit);
      if (w) {
        const dir = s.flipX ? -1 : 1;
        this.add
          .image(x + dir * Phaser.Math.Between(6, 12), y + Phaser.Math.Between(-1, 4), w)
          .setDepth(DEPTH_DECAL + 2000 + y)
          .setRotation((Math.random() - 0.5) * 0.9)
          .setFlipX(dir < 0)
          .setAlpha(0.95);
      }
      if (u.unit.shield && Math.random() < 0.5) {
        this.add
          .image(x - (s.flipX ? -1 : 1) * 7, y + 3, 'fx_drop_shield')
          .setDepth(DEPTH_DECAL + 2000 + y)
          .setAlpha(0.95);
      }
      if (!this.skipping) this.emit.blood.explode(6, x, y - 10);
      this.add
        .image(x, y, 'blood')
        .setDepth(DEPTH_DECAL + y)
        .setScale(Phaser.Math.FloatBetween(0.5, 0.9))
        .setFlipX(Math.random() < 0.5)
        .setAlpha(0.85);
    }
    if (!mech && i % 3 === 0) this.sfxAt('death', x, 0.5);
    if (!this.skipping && this.finalTick >= 0 && Math.abs(this.simTick - this.finalTick) < 1.5) {
      // der letzte Tod: Blitz und Beben
      const fl = this.add
        .rectangle(W / 2, H / 2, W, H, 0xfff0d0, 0.35)
        .setDepth(DEPTH_UI - 1)
        .setScrollFactor(0);
      this.tweens.add({ targets: fl, alpha: 0, duration: 450, onComplete: () => fl.destroy() });
      this.shake(260, 0.006);
      this.sfxAt('thud', x, 1);
    }
    const torch = this.torches[i];
    if (torch) {
      this.torches[i] = null;
      // die Fackel fällt und glimmt am Boden aus
      this.tweens.add({ targets: [torch[1], torch[2]], y: y - 2, duration: 250 });
      this.tweens.add({ targets: torch[2], angle: 80, duration: 250 });
      this.tweens.add({ targets: torch, alpha: 0, duration: 2500, delay: 400, onComplete: () => torch.forEach((o) => o.destroy()) });
    }
    s.setFrame('idle').setDepth(DEPTH_CORPSE + y);
    s.scaleY = s.scaleX;
    // fällt nach hinten (vom Gegner weg)
    const back = s.flipX ? 1 : -1;
    const fall = mech ? 0 : back * -84;
    const dark = mech ? 0x3a3030 : 0x6a4040;
    if (this.simTick >= this.res!.ticks || this.skipping) {
      s.setAngle(mech ? 4 : fall)
        .setAlpha(0.75)
        .setTint(dark)
        .setPosition(x, y + 2);
    } else {
      s.setTint(0xb07060);
      this.tweens.chain({
        targets: s,
        tweens: [
          { x: x + back * 4, y: y - 5, angle: fall * 0.15, duration: 110, ease: 'Quad.easeOut' },
          { x: x + back * 7, y: y + 2, angle: mech ? 6 : fall, duration: 240, ease: 'Quad.easeIn' },
          { angle: mech ? 4 : fall * 0.94, duration: 90, yoyo: true, ease: 'Sine.easeOut' },
        ],
      });
      this.tweens.add({ targets: s, alpha: 0.75, duration: 700, delay: 300, onStart: () => s.setTint(dark) });
    }
  }

  /** Der Anführer einer Seite ist gefallen: Lichtsäule, Zeitlupe, Meldung. */
  private leaderFell(side: Side, x: number, y: number) {
    const c = this.run.campaign;
    const name = side === 0 ? t('battle.ownLeaderFell') : c ? t('battle.rivalFell', { name: c.rival.name }) : t('battle.enemyLeaderFell');
    this.slowMo(1000, 0.3);
    const ray = this.add
      .image(x, y + 4, 'fx_ray')
      .setOrigin(0.5, 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(side === 0 ? 0xff6040 : 0xffd890)
      .setScale(0.6, 0.35)
      .setAlpha(0)
      .setDepth(DEPTH_FX - 1);
    this.tweens.add({ targets: ray, alpha: 0.9, duration: 250, yoyo: true, hold: 600, onComplete: () => ray.destroy() });
    this.shake(200, 0.004);
    this.announce(name, side === 0 ? '#e0705f' : '#e0c27a');
  }

  private drawBars(alive: [number, number]) {
    const g = this.bars;
    g.clear();
    const [a, b] = this.hudX;
    const bw = Math.floor((b - a - 30) / 2);
    const x0 = a;
    const x1 = b - bw;
    const y = this.hudY;
    g.fillStyle(0x221a18, 1).fillRect(x0, y, bw, 10).fillRect(x1, y, bw, 10);
    const f0 = this.totals[0] ? alive[0] / this.totals[0] : 0;
    const f1 = this.totals[1] ? alive[1] / this.totals[1] : 0;
    g.fillStyle(0xb89a5a, 1).fillRect(x0, y, bw * f0, 10);
    g.fillStyle(0xa3231a, 1).fillRect(x1 + bw * (1 - f1), y, bw * f1, 10);
    g.lineStyle(1, COLOR.panelEdge, 1).strokeRect(x0, y, bw, 10).strokeRect(x1, y, bw, 10);
    this.counts?.[0].setText(`${factionName(this.run.faction)}  ${alive[0]} / ${this.totals[0]}`);
    this.counts?.[1].setText(`${alive[1]} / ${this.totals[1]}  ${factionName(this.run.enemyFaction)}`);
  }

  private reinfShown = false;

  /** Große Meldung in der Mitte (Verstärkung usw.). */
  private announce(msg: string, color = '#e0705f') {
    const t = title(this, W / 2, 120, msg, 32, color)
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH_UI + 9);
    this.tweens.add({ targets: t, alpha: 1, duration: 250, yoyo: true, hold: 1600, onComplete: () => t.destroy() });
    sfx.play('horn');
  }

  /** Bedingung der Schlacht: Anzeige oben und ein Schleier über dem Feld. */
  private showCondition(id: ConditionId) {
    const c = CONDITIONS[id];
    addWeather(this, id);
    const lbl = text(this, W / 2, 10, `${c.icon} ${condName(id)}: ${condText(id)}`, MOBILE ? 18 : 15, '#a8d8f0', {
      backgroundColor: '#0a0c10cc',
      padding: { x: 10, y: 4 },
    })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 4);
    void lbl;
  }

  /** Schlussbild hinter der Tafel: Sieg mit Lichtstrahlen und goldenen Funken, Niederlage mit glühendem Feld und Asche; Banner links und rechts. */
  private endBackdrop(win: boolean, top: number) {
    const D = DEPTH_UI + 10.5;
    if (win) {
      for (let k = 0; k < 9; k++) {
        const ray = this.add
          .image(W / 2, H / 2 + 40, 'fx_ray')
          .setOrigin(0.5, 1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAngle(-80 + k * 20)
          .setScale(2.4, 1.4)
          .setAlpha(0)
          .setDepth(D);
        this.tweens.add({ targets: ray, alpha: 0.18 + (k % 2) * 0.08, duration: 900, delay: k * 40 });
        this.tweens.add({ targets: ray, angle: ray.angle + 6, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.add
        .particles(0, 0, 'ember', {
          x: { min: W / 2 - 420, max: W / 2 + 420 },
          y: H + 10,
          lifespan: 4200,
          speedY: { min: -120, max: -60 },
          speedX: { min: -15, max: 15 },
          scale: { start: 1.4, end: 0.2 },
          alpha: { start: 0.9, end: 0 },
          frequency: 70,
          tint: 0xffe0a0,
          blendMode: 'ADD',
        })
        .setDepth(D);
    } else {
      const burn = this.add
        .image(W / 2, H / 2, 'fx_burn')
        .setDisplaySize(W, H)
        .setAlpha(0)
        .setDepth(D);
      this.tweens.add({ targets: burn, alpha: 1, duration: 900 });
      this.tweens.add({ targets: burn, alpha: 0.75, duration: 1400, yoyo: true, repeat: -1, delay: 900, ease: 'Sine.easeInOut' });
      this.add
        .particles(0, 0, 'ember', {
          x: { min: 0, max: W },
          y: H + 10,
          lifespan: 5000,
          speedY: { min: -90, max: -30 },
          speedX: { min: -30, max: 30 },
          scale: { start: 1.2, end: 0.3 },
          alpha: { start: 0.9, end: 0 },
          frequency: 50,
          blendMode: 'ADD',
        })
        .setDepth(D);
      this.add
        .particles(0, 0, 'smoke', {
          x: { min: 0, max: W },
          y: H + 30,
          lifespan: 6000,
          speedY: { min: -50, max: -20 },
          scale: { start: 2, end: 5 },
          alpha: { start: 0.35, end: 0 },
          frequency: 220,
          tint: 0x201010,
        })
        .setDepth(D);
    }
    if (MOBILE) return; // auf dem Handy füllt die Tafel fast den Schirm
    // Banner: Sieger aufrecht, Verlierer zerrissen
    const f = win ? this.run.faction : this.run.enemyFaction;
    const key = ensureWarBanner(this, f);
    const lose = ensureWarBanner(this, win ? this.run.enemyFaction : this.run.faction, true);
    for (const [x, k, flip] of [
      [W / 2 - 440, key, false],
      [W / 2 + 440, key, true],
    ] as const) {
      const b = this.add
        .image(x, top - 20, k)
        .setOrigin(0.5, 0)
        .setDepth(D + 0.2)
        .setFlipX(flip)
        .setScale(1.25)
        .setAlpha(0);
      b.y -= 60;
      this.tweens.add({ targets: b, y: top - 20, alpha: 1, duration: 700, ease: 'Back.easeOut' });
      this.tweens.add({ targets: b, angle: flip ? -1.5 : 1.5, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const torn = this.add
      .image(W / 2 + (win ? 540 : -540), top + 300, lose)
      .setOrigin(0.5, 0)
      .setDepth(D + 0.1)
      .setAngle(win ? 12 : -12)
      .setScale(0.9)
      .setAlpha(0)
      .setTint(0x8a7a70);
    this.tweens.add({ targets: torn, alpha: 0.85, duration: 900, delay: 300 });
  }

  private showResult() {
    const r = this.res!;
    const win = r.winner === 0;
    sfx.play(win ? 'victory' : 'defeat');
    const D = DEPTH_UI + 12;
    this.add
      .rectangle(0, 0, W, H, 0x000000, 0.6)
      .setOrigin(0)
      .setDepth(DEPTH_UI + 10);
    const PW = 680;
    const rowCount = Math.min(6, new Set(r.squads.filter((q) => q.side === 0).map((q) => loadoutLongName(q.unit))).size);
    const PH = 316 + rowCount * 34 + (this.run.campaign ? 24 : 0);
    const top = H / 2 - PH / 2;
    this.endBackdrop(win, top);
    const fresh = markObjects(this);
    panel(this, W / 2 - PW / 2, top, PW, PH, 0.96).setDepth(DEPTH_UI + 11);
    const head = title(this, W / 2, top + 50, t(win ? 'battle.victory' : 'battle.defeat'), 54, win ? '#c9a45c' : '#b3241b')
      .setOrigin(0.5)
      .setDepth(D);
    head.setScale(1.4).setAlpha(0);
    this.tweens.add({ targets: head, scale: 1, alpha: 1, duration: 400, ease: 'Back.easeOut' });
    let sub: string;
    const oc = this.outcome;
    if (this.run.campaign && oc) {
      const lines: string[] = [];
      if (win) {
        if (oc.campaignWon) lines.push(t('battle.result.campaignWon', { name: this.run.campaign.rival.name }));
        else if (oc.regionDone) lines.push(t(oc.rivalFled ? 'battle.result.rivalFled' : 'battle.result.fortressFell'));
        else lines.push(t('battle.result.survivors', { n: r.survivors[0] }));
        lines.push(
          t('battle.result.loot', { gold: oc.gold, fame: oc.fame }) +
            (oc.lostSquads ? t(oc.lostSquads > 1 ? 'battle.result.lostMany' : 'battle.result.lostOne', { n: oc.lostSquads }) : ''),
        );
        if (oc.banner) lines.push(t('battle.result.banner', { name: bannerName(oc.banner), text: bannerText(oc.banner) }));
        if (oc.bannerChoice) lines.push(t('battle.result.bannerChoice'));
        if (oc.promoted.length)
          lines.push(
            t('battle.result.promoted', {
              list:
                oc.promoted
                  .slice(0, 3)
                  .map((p) => `${archName(p.arch, this.run.faction)}: ${rankName(p.rank)}`)
                  .join(', ') + (oc.promoted.length > 3 ? ' …' : ''),
            }),
          );
      } else {
        lines.push(t(oc.leaderFell ? 'battle.result.leaderLost' : 'battle.result.armyLost'));
        lines.push(t('battle.result.fame', { n: this.run.campaign.fame }));
      }
      sub = lines.join('\n');
    } else if (win) {
      sub =
        t('battle.result.survivors', { n: r.survivors[0] }) +
        (r.timeout ? ' ' + t('battle.result.retreat') : '') +
        '\n' +
        t('battle.result.waveLoot', { gold: this.winGold });
    } else if (r.winner === -1) {
      sub = t('battle.result.draw');
    } else {
      sub = t('battle.result.waveLost', { n: this.run.wave });
    }
    text(this, W / 2, top + 92, sub, 18, COLOR.text, { align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(D);

    // ---- Schlachtbericht ----
    const agg = (side: 0 | 1) => {
      const m = new Map<string, SquadStats & { squads: number }>();
      for (const q of r.squads) {
        if (q.side !== side) continue;
        const k = loadoutLongName(q.unit);
        const a = m.get(k) ?? { ...q, size: 0, lost: 0, dealt: 0, taken: 0, kills: 0, squads: 0 };
        a.size += q.size;
        a.lost += q.lost;
        a.dealt += q.dealt;
        a.taken += q.taken;
        a.kills += q.kills;
        a.squads++;
        m.set(k, a);
      }
      return [...m.values()].sort((x, y) => y.dealt - x.dealt);
    };
    const mine = agg(0);
    const foes = agg(1);
    const y0 = top + 152 + (this.run.campaign ? 24 : 0);
    const cols = [W / 2 - 310, W / 2 - 20, W / 2 + 70, W / 2 + 160, W / 2 + 250];
    const cols0 = ['squad', 'lost', 'dealt', 'taken', 'kills'].map((k) => t(`battle.table.${k}`));
    cols0.forEach((h, i) =>
      text(this, cols[i], y0, h, 13, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' })
        .setOrigin(i === 0 ? 0 : 0.5, 0)
        .setDepth(D),
    );
    const g = this.add.graphics().setDepth(D);
    g.lineStyle(1, COLOR.panelEdge, 1).lineBetween(W / 2 - 300, y0 + 22, W / 2 + 300, y0 + 22);
    const maxDealt = Math.max(1, ...mine.map((q) => q.dealt));
    const rows = mine.slice(0, 6);
    rows.forEach((q, i) => {
      const y = y0 + 32 + i * 34;
      const icon = this.add
        .image(cols[0] + 14, y + 26, ensureUnitTexture(this, this.run.faction, q.unit))
        .setOrigin(0.5, 1)
        .setDepth(D);
      icon.setScale(Math.min(0.6, 30 / icon.height, 34 / icon.width));
      text(this, cols[0] + 36, y + 5, `${shortName(q.unit)}${q.squads > 1 ? ` ×${q.squads}` : ''}`, 15, COLOR.text).setDepth(D);
      text(this, cols[1], y + 4, `${q.lost}/${q.size}`, 16, q.lost === q.size ? COLOR.bad : q.lost === 0 ? COLOR.good : COLOR.text)
        .setOrigin(0.5, 0)
        .setDepth(D);
      g.fillStyle(0x221a18, 1).fillRect(cols[2] - 40, y + 25, 80, 5);
      g.fillStyle(0xb8402e, 1).fillRect(cols[2] - 40, y + 25, (80 * q.dealt) / maxDealt, 5);
      text(this, cols[2], y + 4, `${q.dealt}`, 16, COLOR.text)
        .setOrigin(0.5, 0)
        .setDepth(D);
      text(this, cols[3], y + 4, `${q.taken}`, 16, COLOR.dim)
        .setOrigin(0.5, 0)
        .setDepth(D);
      text(this, cols[4], y + 4, `${q.kills}`, 16, COLOR.text)
        .setOrigin(0.5, 0)
        .setDepth(D);
    });
    const yb = y0 + 32 + rows.length * 34 + 10;
    const notes: string[] = [];
    if (mine.length) {
      const best = [...mine].sort((a, b) => b.kills - a.kills || b.dealt - a.dealt)[0];
      notes.push(t('battle.hero', { name: loadoutLongName(best.unit), n: best.kills }));
    }
    if (foes.length) {
      const worst = foes[0];
      notes.push(t('battle.worst', { name: loadoutLongName(worst.unit), dealt: worst.dealt, n: worst.kills }));
    }
    text(this, W / 2, yb, notes.join('\n'), 16, COLOR.dim, { align: 'center', fontStyle: 'italic', lineSpacing: 4 })
      .setOrigin(0.5, 0)
      .setDepth(D);

    const camp = this.run.campaign;
    const b = button(
      this,
      W / 2,
      top + PH - 40,
      240,
      46,
      t(camp ? (win && !this.outcome?.campaignWon ? 'battle.toMap' : 'battle.next') : win ? 'battle.toCamp' : 'battle.next'),
      () => {
        if (camp) {
          if (win && !this.outcome?.campaignWon) fadeTo(this, 'Map');
          else
            fadeTo(this, 'End', {
              wave: this.run.wave,
              faction: this.run.faction,
              campaign: { won: !!this.outcome?.campaignWon, fame: camp.fame, battles: camp.battleNo, region: camp.region },
            });
          return;
        }
        if (!win) fadeTo(this, 'End', { wave: this.run.wave, faction: this.run.faction });
        else fadeTo(this, 'Deploy');
      },
      { primary: true, size: 19 },
    );
    b.container.setDepth(DEPTH_UI + 13);
    if (MOBILE) {
      const k = Math.min(MOBILE_PANEL_SCALE, (H - 12) / PH, (W - 12) / PW);
      wrapScaled(
        this,
        fresh().filter((o) => (o as unknown as { depth: number }).depth >= DEPTH_UI + 11),
        W / 2,
        H / 2,
        k,
        W / 2,
        H / 2,
      );
    }
  }
}

function shortName(l: Loadout): string {
  const n = loadoutLongName(l);
  return n.length > 34 ? `${n.slice(0, 33)}…` : n;
}
