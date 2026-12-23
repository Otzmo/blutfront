import { logWarn } from '../platform/logging';
import Phaser from 'phaser';
import { menuButton } from '../gfx/settings';
import { groundStyleFor } from '../gfx/groundArt';
import { drawField, DEPTH_DECAL, DEPTH_FX, DEPTH_UI } from '../gfx/field';
import { H, milliToScreen, PANEL_TOP, W } from '../gfx/iso';
import { button, COLOR, fadeTo, fitBox, markObjects, panel, text, title, wrapScaled, type Button } from '../gfx/ui';
import { RING_DEPTH } from '../gfx/units';
import { ensureUnitTexture, WALK_FRAMES } from '../gfx/unitArt';
import { screenToCell } from '../gfx/iso';
import { terrainInfo } from '../gfx/terrainView';
import { CONDITIONS, type ConditionId } from '../content/effects';
import { setupZoom, type ZoomCam } from '../gfx/zoomCam';
import { sceneActions } from '../gfx/focus';
import { windowOpen } from '../gfx/modal';
import { whileActive } from '../gfx/sceneEvents';
import { MOBILE, MOBILE_PANEL_SCALE } from '../gfx/mobile';
import { simulate } from '../core/simulate';
import { EV_STRIDE, TICK_RATE, type BattleResult, type BattleSetup, type Side, type SquadStats } from '../core/types';
import { type Faction } from '../core/units';
import { archName, bannerName, bannerText, condName, factionName, rankName, relicName, relicText, unitName } from '../gfx/names';
import { battleLabel, campaignShort } from '../gfx/campaignText';
import { t } from '../i18n';
import { sfx, type SoundName } from '../audio/sfx';
import { battleSeed, type RunState } from '../core/run';
import { getSettings, loadRun } from '../platform/save';
import { unlockAchievement } from '../platform/steam';
import { currentWave } from '../core/waves';
import { battlePlacements, battleWave, regionsOf, RIVAL_ID, type CampaignOutcome } from '../core/campaign';
import { breathPuff } from '../gfx/atmosphere';
import { PLAY_SPEED, Proj, shortName } from './battle/shared';
import { blowFrame, blowPose, blowProgress, type BlowStyle } from './battle/blowMath';
import { stepSpread, type SpreadState } from './battle/spread';
import { spawnEvent, startBlows, flashHit, FLASH_MS, kill, createEmitters, raiseDead } from './battle/effects';
import { showCondition, endBackdrop } from './battle/intro';
import { buildHud, selectSquad, drawSelection, drawSquadHp, drawBars, unitAt } from './battle/hud';
import { startPlayback, updateProjectiles, persistOutcome } from './battle/playback';
import { showReport } from './battle/report';
import { campaignReason, waveReason, wonByTime } from './battle/resultText';

/** So lange nach eigenem Zoomen oder Verschieben folgt die Kamera nicht. */
const FOLLOW_PAUSE_MS = 4000;

export class BattleScene extends Phaser.Scene {
  run!: RunState;
  res: BattleResult | null = null;
  sprites: Phaser.GameObjects.Image[] = [];
  rings: Phaser.GameObjects.Image[] = [];
  hpG!: Phaser.GameObjects.Graphics;
  flagG!: Phaser.GameObjects.Graphics;
  /** Leuchten unter Trupps, die ein eigenes Banner stärkt. */
  buffG!: Phaser.GameObjects.Graphics;
  /** Verstärkung: Einheit noch nicht auf dem Feld. */
  hidden!: Uint8Array;
  leaderId = -1;
  trailG!: Phaser.GameObjects.Graphics;
  zc!: ZoomCam;
  lastHp!: Int32Array;
  dead!: Uint8Array;
  prevX!: Float32Array;
  /** Waagrechter Versatz je Figur (versetzte Glieder, nur Darstellung, `rankShift`). */
  shiftX!: Float32Array;
  flashUntil!: Float64Array;
  /** Heller Abdruck der Figur bei einem Treffer (je Figur einer, entsteht beim ersten Treffer). */
  flashImg: (Phaser.GameObjects.Image | null)[] = [];
  /** Takt, in dem der laufende Hieb oder Schuss trifft, und seine Bewegungsart. */
  blowTick!: Float64Array;
  blow: (BlowStyle | null)[] = [];
  /** Auseinanderrücken im Gedränge (nur Darstellung). */
  spread!: SpreadState;
  lungeDX!: Float32Array;
  lungeDY!: Float32Array;
  /** 1 = Schütze kämpft gerade mit der Nahkampfwaffe (andere Textur). */
  meleeMode!: Uint8Array;
  /** Ausgewählter Trupp (Index in res.squads) oder -1. */
  selSquad = -1;
  selG!: Phaser.GameObjects.Graphics;
  selPanel: Phaser.GameObjects.GameObject[] = [];
  selText: Phaser.GameObjects.Text | null = null;
  simTick = 0;
  speed = 1;
  evIdx = 0;
  /** Wie `evIdx`, läuft aber voraus: So beginnt das Ausholen vor dem Treffer. */
  blowIdx = 0;
  projs: Proj[] = [];
  ended = false;
  skipping = false;
  emit!: Record<'blood' | 'spark' | 'fire' | 'smoke' | 'dust' | 'clod', Phaser.GameObjects.Particles.ParticleEmitter>;
  bars!: Phaser.GameObjects.Graphics;
  hudX: [number, number] = [345, 860];
  hudY = 0;
  counts: [Phaser.GameObjects.Text, Phaser.GameObjects.Text] | null = null;
  totals: [number, number] = [0, 0];
  speedBtns: Button[] = [];
  loading!: Phaser.GameObjects.Text;
  winGold = 0;
  /** Kampagne: Folgen der Schlacht (Gold, Ruhm, Aufstiege, Verluste). */
  outcome: CampaignOutcome | null = null;
  newAchievements: string[] = [];
  /** Offene Auswertung: wechselt ihren Reiter vor (1) oder zurück (-1); null = geschlossen. */
  reportTab: ((d: 1 | -1) => void) | null = null;
  /** Wellen-Modus: Diese Schlacht hat die Bestmarke übertroffen. */
  newRecord = false;
  /** Zeitlupe (nur Darstellung): bis wann und mit welchem Faktor. */
  slowUntil = 0;
  slowK = 1;
  /** Vorspann läuft bis zu dieser Zeit; vorher steht die Schlacht. */
  introUntil = 0;
  introObjs: Phaser.GameObjects.GameObject[] = [];
  firstClash = false;
  /** Tick des letzten Todes vor dem Sieg (für die Zeitlupe am Schluss) oder -1. */
  finalTick = -1;
  finalDone = false;
  /** Reiter und Kriegsgerät, deren erster Aufprall schon gezeigt wurde. */
  charged!: Uint8Array;
  glows: (Phaser.GameObjects.Image | null)[] = [];
  /** Lebende Figuren je Anführer-Trupp (eigener Anführer bzw. Rivale). */
  leaderAlive = new Map<number, number>();
  decals = 0;
  /** Gerade sichtbare Waffenspuren. */
  trails = 0;
  stuck = 0;
  splinter!: Phaser.GameObjects.Particles.ParticleEmitter;
  introInfo = { place: '', foe: '', weather: '' };
  cond: ConditionId | null = null;
  /** Zurückzucken nach einem Treffer bis zu dieser Zeit. */
  hitUntil!: Float64Array;
  /** Fackel je Einheit (Licht und Flamme) bei Nacht und Nebel. */
  torches: ([Phaser.GameObjects.Image, Phaser.GameObjects.Image, Phaser.GameObjects.Image] | null)[] = [];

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
    this.reportTab = null;
    this.outcome = null;
    this.newAchievements = [];
    this.sprites = [];
    this.rings = [];
    this.projs = [];
    this.simTick = 0;
    this.speed = 1;
    this.evIdx = 0;
    this.blowIdx = 0;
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
    this.trails = 0;
    this.stuck = 0;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sfx.music('main');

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
    if (vet) text(this, 18, yc + 14, t('battle.enemyVet', { pct: vet }), M ? 15 : 13, COLOR.bad).setOrigin(0, 0.5);
    // Einstellungen ohne Neuaufbau: die Schlacht liefe sonst von vorn; neue Sprache gilt ab dem nächsten Bildschirm
    menuButton(this, M ? 172 : 168, yc, M ? 38 : 30, () => undefined);

    // Einheit anklicken zeigt den Trupp, Gelände anklicken seine Wirkung
    const info = terrainInfo(this, wave.terrain, DEPTH_UI + 8, true);
    info.outline.setDepth(RING_DEPTH - 50);
    this.selG = this.add.graphics().setDepth(-200); // über den Ringen, unter den Figuren
    this.hpG = this.add.graphics().setDepth(9500);
    this.flagG = this.add.graphics().setDepth(9400);
    this.buffG = this.add.graphics().setDepth(RING_DEPTH - 40);
    this.leaderId = run.squads.find((q) => q.leader)?.id ?? -1;
    if (wave.condition) showCondition(this, wave.condition);
    this.cond = wave.condition ?? null;
    const rivalHere = wave.squads.some((q) => q.id === RIVAL_ID) && run.campaign;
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
      const u = unitAt(this, w.x, w.y);
      if (u >= 0) {
        info.hide();
        selectSquad(this, this.res!.units[u].squad);
        return;
      }
      selectSquad(this, -1);
      const c = screenToCell(w.x, w.y);
      if (c) info.show(c.cx, c.cy, p.x, p.y);
      else info.hide();
    });
    this.setupCamera();
    this.loading = title(this, W / 2, H / 2, t('battle.loading'), 30, COLOR.text).setOrigin(0.5);
    createEmitters(this);
    buildHud(this);

    const onResult = (r: BattleResult) => {
      if (!this.scene.isActive()) return;
      this.loading.destroy();
      persistOutcome(this, r);
      startPlayback(this, r);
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

  /**
   * Hauptkamera zoomt aufs Feld (Mausrad, Ziehen, zwei Finger, +/−, Q/E bzw. LB/RB), eine zweite Kamera zeigt die
   * Bedienelemente unverändert. Startet mit der ganzen Karte. Vergrößert folgt die Kamera sanft dem Kampf bzw. dem
   * gewählten Trupp, außer der Spieler hat gerade selbst gezoomt oder verschoben. Pfeiltasten verschieben, Zurück zeigt alles.
   */
  setupCamera() {
    this.zc = setupZoom(this, { uiDepth: DEPTH_FX + 10, dragPan: true, enabled: true, startZoom: 1 });
    const zoomBy = (k: number) => this.zc.apply(this.zc.zoom * k);
    const zoomed = () => this.zc.zoom > 1.001;
    const pan = (dx: number, dy: number) => () => {
      if (!zoomed() || this.reportTab) return false;
      this.zc.panBy(dx, dy);
      return true;
    };
    sceneActions(this, {
      tabNext: () => {
        if (this.reportTab) this.reportTab(1);
        else zoomBy(1.25);
        return true;
      },
      tabPrev: () => {
        if (this.reportTab) this.reportTab(-1);
        else zoomBy(0.8);
        return true;
      },
      up: pan(0, -90),
      down: pan(0, 90),
      left: pan(-90, 0),
      right: pan(90, 0),
      back: () => {
        if (!zoomed() || this.reportTab) return false;
        this.zc.apply(1);
        return true;
      },
    });
    whileActive(this, Phaser.Scenes.Events.UPDATE, () => this.follow());
    // Handy: Zoomen mit zwei Fingern, daher ohne Knöpfe
    if (MOBILE) return;
    const yc = PANEL_TOP + (H - PANEL_TOP - 6) / 2;
    button(this, 250, yc, 46, 46, '−', () => zoomBy(1 / 1.25), { size: 20 });
    button(this, 302, yc, 46, 46, '+', () => zoomBy(1.25), { size: 20 });
  }

  /**
   * Bild der Figur: Angriff in vier Phasen (Ausholen, Schwung, Treffer, Nachschwingen) nach dem Fortschritt des Stoßes
   * bzw. des Schusses, im Gehen ein Laufzyklus aus WALK_FRAMES Bildern, sonst Stand.
   */
  unitFrame(i: number, time: number, moving: boolean): string {
    const b = this.blow[i];
    const t = b ? blowProgress(b, this.blowTick[i], this.simTick) : -1;
    if (b && t >= 0) return `a${blowFrame(b, t)}`;
    if (!moving) return 'idle';
    // ein Zyklus wie früher zwei Schritte (480 ms bei 1×), schneller mit dem Tempo, höchstens dreifach
    const cycle = 480 / Math.min(3, this.speed * PLAY_SPEED);
    return `w${(Math.floor((time / cycle) * WALK_FRAMES) + i) % WALK_FRAMES}`;
  }

  /** Kamera folgt (nur vergrößert): gewählter Trupp, sonst die Mitte aller kämpfenden Figuren. */
  follow() {
    const r = this.res;
    if (!r || this.zc.zoom <= 1.001 || this.time.now - this.zc.lastUser < FOLLOW_PAUSE_MS) return;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < r.units.length; i++) {
      if (this.dead[i] || this.hidden[i]) continue;
      if (this.selSquad >= 0 && r.units[i].squad !== this.selSquad) continue;
      sx += this.sprites[i].x;
      sy += this.sprites[i].y;
      n++;
    }
    if (n) this.zc.drift(sx / n, sy / n, 0.03);
  }

  refreshSpeed() {
    [1, 2, 4].forEach((s, i) => this.speedBtns[i]?.setActive(s === this.speed));
  }

  /** Zeitlupe für kurze Zeit (nur Darstellung). */
  /** Kamerawackeln, außer der Spieler hat es in den Einstellungen abgeschaltet. */
  shake(ms: number, k: number) {
    if (getSettings().shake !== false) this.cameras.main.shake(ms, k);
  }

  slowMo(ms: number, k: number) {
    if (this.skipping || this.speed >= 4) return;
    const active = this.slowUntil > this.time.now;
    this.slowUntil = Math.max(this.slowUntil, this.time.now + ms);
    this.slowK = active ? Math.min(this.slowK, k) : k;
  }

  factionOf(side: Side): Faction {
    return side === 0 ? this.run.faction : this.run.enemyFaction;
  }

  /** Spielt einen Effekt, räumlich nach Bildschirmposition verteilt. */
  sfxAt(name: SoundName, x: number, vol = 1) {
    if (this.skipping || (this.speed > 2 && Math.random() < 0.5)) return;
    sfx.play(name, ((x - W / 2) / (W / 2)) * 0.8, vol);
  }

  update(time: number, delta: number) {
    const r = this.res;
    if (!r) return;
    // Einstellungen, Steuerung oder Handbuch offen: Die Schlacht steht still.
    if (windowOpen(this)) {
      this.slowUntil += delta;
      return;
    }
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
    startBlows(this);
    raiseDead(this, f0);
    const sp = this.spread;
    for (let i = 0; i < n; i++) {
      if (this.dead[i]) continue;
      const p = milliToScreen(fr[(f0 * n + i) * 3], fr[(f0 * n + i) * 3 + 1]);
      sp.x[i] = p.x + this.shiftX[i];
      sp.y[i] = p.y;
    }
    stepSpread(sp, (i) => !this.dead[i] && !this.hidden[i], Math.min(3, delta / 16.7));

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
      p.x += this.shiftX[i] + sp.ox[i];
      p.y += sp.oy[i];
      const dx = p.x - this.prevX[i];
      if (Math.abs(dx) > 0.15) s.setFlipX(dx < 0);
      const moving = Math.abs(fr[b1] - fr[b0]) + Math.abs(fr[b1 + 1] - fr[b0 + 1]) > 5;
      let ox = 0;
      let oy = moving ? -Math.abs(Math.sin(time / 85 + i)) * 2.2 : 0;
      let ang = 0;
      let sy = 1;
      const face = s.flipX ? -1 : 1;
      const b = this.blow[i];
      const bt = b ? blowProgress(b, this.blowTick[i], this.simTick) : -1;
      if (b && bt >= 0) {
        // Ausholen, Schwung, Treffer: je Waffe eigener Rhythmus (blowMath)
        const pose = blowPose(b, bt);
        ox += this.lungeDX[i] * pose.step;
        oy += this.lungeDY[i] * pose.step - pose.lift;
        ang = pose.lean * face;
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
      const frame = this.unitFrame(i, time, moving);
      if (s.frame.name !== frame) s.setFrame(frame);
      this.prevX[i] = p.x;

      const hp = fr[b0 + 2];
      if (hp < this.lastHp[i]) {
        this.flashUntil[i] = time + 90;
        this.hitUntil[i] = time + 130;
        flashHit(this, i);
        if (!this.skipping && r.units[i].unit.base !== 'geraet') {
          if ((i + f0) % 2 === 0) this.emit.blood.explode(1, p.x, p.y - 10);
          // bleibende Blutspritzer am Boden
          if (this.decals < 500 && Math.random() < 0.12) {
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
        kill(this, i, p.x, p.y);
        continue;
      }
      const fl = this.flashImg[i];
      if (fl?.visible) {
        const left = this.flashUntil[i] - time;
        if (left <= 0) fl.setVisible(false);
        else
          fl.setPosition(s.x, s.y)
            .setFrame(s.frame.name)
            .setFlipX(s.flipX)
            .setAngle(s.angle)
            .setDepth(s.depth + 0.01)
            .setAlpha((left / FLASH_MS) * 0.6);
      }
      alive[r.units[i].side]++;
    }

    // Ereignisse auslösen
    const ev = r.events;
    const evCount = ev.length / EV_STRIDE;
    while (this.evIdx < evCount && ev[this.evIdx * EV_STRIDE] <= f0) {
      spawnEvent(this, this.evIdx * EV_STRIDE);
      this.evIdx++;
    }
    updateProjectiles(this);
    drawSquadHp(this);
    drawBars(this, alive);
    drawSelection(this);

    if (this.simTick >= r.ticks && !this.ended) {
      this.ended = true;
      this.time.delayedCall(this.speed > 1 ? 400 : 900, () => this.showResult());
    }
  }

  reinfShown = false;

  /** Große Meldung in der Mitte (Verstärkung usw.). */
  announce(msg: string, color = '#e0705f') {
    const t = title(this, W / 2, 120, msg, 32, color)
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH_UI + 9);
    this.tweens.add({ targets: t, alpha: 1, duration: 250, yoyo: true, hold: 1600, onComplete: () => t.destroy() });
  }

  showResult() {
    const r = this.res!;
    const win = r.winner === 0;
    const D = DEPTH_UI + 12;
    this.add
      .rectangle(0, 0, W, H, 0x000000, 0.6)
      .setOrigin(0)
      .setDepth(DEPTH_UI + 10);
    let sub: string;
    const oc = this.outcome;
    if (this.run.campaign && oc) {
      const lines = campaignReason(r, oc).map((k) => t(`battle.result.${k}`, { name: this.run.campaign!.rival.name, n: r.survivors[0] }));
      if (win) {
        lines.push(
          t('battle.result.loot', { gold: oc.gold, fame: oc.fame }) +
            (oc.lostSquads ? t(oc.lostSquads > 1 ? 'battle.result.lostMany' : 'battle.result.lostOne', { n: oc.lostSquads }) : ''),
        );
        if (oc.banner) lines.push(t('battle.result.banner', { name: bannerName(oc.banner), text: bannerText(oc.banner) }));
        if (oc.bannerChoice) lines.push(t('battle.result.bannerChoice'));
        if (oc.relic) lines.push(t('battle.result.relic', { name: relicName(oc.relic), text: relicText(oc.relic) }));
        if (oc.relicChoice) lines.push(t('battle.result.relicChoice'));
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
        lines.push(t('battle.result.fame', { n: this.run.campaign.fame }));
      }
      sub = lines.join('\n');
    } else {
      const lines = waveReason(r).map((k) => t(`battle.result.${k}`, { n: win ? r.survivors[0] : this.run.wave }));
      if (win) lines.push(t('battle.result.waveLoot', { gold: this.winGold }));
      sub = lines.join('\n');
    }
    const PW = 680;
    const fresh = markObjects(this);
    const subText = text(this, W / 2, 0, sub, 18, COLOR.text, { align: 'center', wordWrap: { width: PW - 48 } })
      .setOrigin(0.5, 0)
      .setDepth(D);
    // Die Tabelle beginnt unter dem Text, das Fenster wächst mit (höchstens bis zum Bildrand).
    fitBox(subText, PW - 48, 170);
    const tableY = 92 + Math.max(this.run.campaign ? 84 : 60, subText.displayHeight + 14);
    const rowCount = Math.min(6, new Set(r.squads.filter((q) => q.side === 0).map((q) => unitName(q.unit, this.run.faction))).size);
    const PH = 316 + rowCount * 34 + tableY - 152;
    const top = H / 2 - PH / 2;
    endBackdrop(this, win, top);
    panel(this, W / 2 - PW / 2, top, PW, PH, 0.96).setDepth(DEPTH_UI + 11);
    const head = title(this, W / 2, top + 50, t(win ? 'battle.victory' : 'battle.defeat'), 54, win ? '#c9a45c' : '#b3241b')
      .setOrigin(0.5)
      .setDepth(D);
    head.setScale(1.4).setAlpha(0);
    this.tweens.add({ targets: head, scale: 1, alpha: 1, duration: 400, ease: 'Back.easeOut' });
    subText.setY(top + 92);

    // ---- Schlachtbericht ----
    const agg = (side: 0 | 1) => {
      const m = new Map<string, SquadStats & { squads: number }>();
      for (const q of r.squads) {
        if (q.side !== side) continue;
        const k = unitName(q.unit, this.factionOf(side));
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
    const y0 = top + tableY;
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
      text(
        this,
        cols[0] + 36,
        y + 5,
        `${shortName(q.unit, this.run.faction)}${q.squads > 1 ? ` ×${q.squads}` : ''}`,
        15,
        COLOR.text,
      ).setDepth(D);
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
    // Hier zählt der einzelne Trupp wie in der Auswertung, nicht die ganze Truppart
    const single = (side: Side) => r.squads.filter((q) => q.side === side);
    if (mine.length) {
      const best = single(0).sort((a, b) => b.kills - a.kills || b.dealt - a.dealt)[0];
      notes.push(t(win ? 'battle.hero' : 'battle.bravest', { name: unitName(best.unit, this.run.faction), n: best.kills }));
    }
    const worst = single(1).sort((a, b) => b.dealt - a.dealt)[0];
    if (worst) {
      notes.push(t('battle.worst', { name: unitName(worst.unit, this.run.enemyFaction), dealt: worst.dealt, n: worst.kills }));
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
              campaign: {
                won: !!this.outcome?.campaignWon,
                byTime: wonByTime(this.res!),
                fame: camp.fame,
                battles: camp.battleNo,
                region: camp.region,
                regionId: regionsOf(this.run)[camp.region]?.id,
              },
            });
          return;
        }
        if (!win) fadeTo(this, 'End', { wave: this.run.wave, faction: this.run.faction, record: this.newRecord });
        else fadeTo(this, 'Deploy');
      },
      { primary: true, size: 19 },
    );
    b.container.setDepth(DEPTH_UI + 13);
    const rb = button(
      this,
      W / 2 - PW / 2 + 110,
      top + PH - 40,
      170,
      40,
      t('report.open'),
      () => {
        sfx.play('pick');
        showReport(this);
      },
      { size: 15 },
    );
    rb.container.setDepth(DEPTH_UI + 13);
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
    this.showAchievements();
  }

  /** Neue Erfolge an Steam melden und zeigen: als Schilder unten links neben dem Fenster; auf dem Handy (kein Platz daneben) kurz oben. */
  private showAchievements() {
    for (const id of this.newAchievements) unlockAchievement(id);
    this.newAchievements.forEach((id, i) => {
      const y = MOBILE ? 28 + i * 44 : H - 34 - i * 44;
      const c = this.add
        .container(MOBILE ? W / 2 : 150, y)
        .setDepth(DEPTH_UI + 14)
        .setAlpha(0);
      const label = text(this, 0, 0, t('achievement.unlocked', { name: t(`achievement.${id}.name`) }), 18, COLOR.gold).setOrigin(0.5);
      const bg = this.add.rectangle(0, 0, label.width + 48, 38, 0x1a120a, 0.94).setStrokeStyle(2, 0xc9a45c);
      c.add([bg, label]);
      if (!MOBILE) c.setScale(Math.min(1, 284 / bg.width));
      this.tweens.add({ targets: c, alpha: 1, y: y + 6, duration: 400, delay: 900 + i * 500 });
      if (MOBILE) this.tweens.add({ targets: c, alpha: 0, duration: 400, delay: 4500 + i * 500, onComplete: () => c.destroy() });
      this.time.delayedCall(900 + i * 500, () => sfx.play('pick'));
    });
  }
}
