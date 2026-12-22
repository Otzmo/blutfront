import { randomSeed } from '../platform/random';
import Phaser from 'phaser';
import { MOBILE, STANDALONE } from '../gfx/mobile';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureDrip, ensureMenuBackdrop, MENU_FIRES, MENU_HORIZON } from '../gfx/menuArt';
import { ensureWarBanner } from '../gfx/battleFx';
import { drawCrown, drawFlag } from '../gfx/campaignMarks';
import { menuCrows } from '../gfx/atmosphere';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, FONT_TITLE, panel, text, title, fitBox } from '../gfx/ui';
import { renderScale } from '../gfx/hires';
import { RING_SCALE, unitImage } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { otherFaction, type Faction, type Loadout } from '../core/units';
import { newRun } from '../core/run';
import { clearRun, loadProfile, peekRun, saveRun, setMode } from '../platform/save';
import { archetypeById, DIFFICULTIES } from '../core/campaign';
import { regionName } from '../gfx/campaignText';
import { t } from '../i18n';
import { menuButton } from '../gfx/settings';
import { takeNotices } from '../platform/storage';
import { desktop } from '../platform/desktop';

/** Spielbare Fraktionen. Vorerst nur die Menschen (Wunsch des Nutzers); die Orks erscheinen nur als Gegner. */
const PLAYABLE: Faction[] = ['menschen'];

/** Bild auf der Wellen-Karte: fünf der 9 Trupparten. */
const SHOWCASE_IDS = ['pikeniere', 'armbrust', 'bogen', 'ritter', 'belagerung'];

export class MenuScene extends Phaser.Scene {
  private faction: Faction = 'menschen';

  constructor() {
    super('Menu');
  }

  /** Gemaltes Bild mit flackernden Feuern, Rauch, Glut, Nebel und Krähen. */
  private drawBackdrop() {
    this.add.image(0, 0, ensureMenuBackdrop(this)).setOrigin(0).setDepth(-40000);
    MENU_FIRES.forEach(([x, y, k], i) => {
      const glow = this.add
        .image(x, y, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xff8a30)
        .setScale(2.4 * k, 3 * k)
        .setAlpha(0.5)
        .setDepth(-39000);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 160 + i * 37, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add
        .particles(x, y, 'fire', {
          lifespan: { min: 300, max: 700 },
          speedY: { min: -50, max: -20 },
          speedX: { min: -8, max: 8 },
          scale: { start: 0.55 * k, end: 0 },
          frequency: 70,
          blendMode: 'ADD',
        })
        .setDepth(-38999);
      this.add
        .particles(x, y - 6, 'smoke', {
          lifespan: { min: 4000, max: 7000 },
          speedY: { min: -30, max: -16 },
          speedX: { min: 6, max: 20 },
          scale: { start: 0.6 * k, end: 3.5 * k },
          alpha: { start: 0.5, end: 0 },
          frequency: 240 / k,
          tint: 0x1a1214,
        })
        .setDepth(-39001);
    });
    // Nebelschwaden über der Ebene
    for (let i = 0; i < 6; i++) {
      const f = this.add
        .image(Phaser.Math.Between(0, W), Phaser.Math.Between(MENU_HORIZON + 10, H - 60), 'fog')
        .setScale(Phaser.Math.FloatBetween(2.5, 4), 1.4)
        .setAlpha(0.5)
        .setTint(0xb07050)
        .setDepth(-38000);
      this.tweens.add({
        targets: f,
        x: f.x + Phaser.Math.Between(-200, 200),
        duration: Phaser.Math.Between(16000, 26000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    this.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: H + 10,
        lifespan: { min: 6000, max: 10000 },
        speedY: { min: -70, max: -30 },
        speedX: { min: -10, max: 25 },
        scale: { start: 1.2, end: 0.2 },
        alpha: { start: 1, end: 0 },
        frequency: 110,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_UI - 0.5);
    // Funken steigen aus dem Feld zwischen den Heeren
    this.add
      .particles(0, 0, 'ember', {
        x: { min: 380, max: W - 380 },
        y: { min: 560, max: 700 },
        lifespan: { min: 1800, max: 3200 },
        speedY: { min: -60, max: -25 },
        speedX: { min: -12, max: 12 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: 0xffa050,
        frequency: 90,
        blendMode: 'ADD',
      })
      .setDepth(DEPTH_UI - 0.9);
    // Bodennebel, der langsam über die Ebene zieht
    for (let i = 0; i < 4; i++) {
      const f = this.add
        .image(-300 + i * 480, Phaser.Math.Between(600, 690), 'fog')
        .setScale(5, 1.1)
        .setAlpha(0.35)
        .setTint(0xc08060)
        .setDepth(DEPTH_UI - 0.95);
      this.tweens.add({ targets: f, x: f.x + 480, duration: 30000, repeat: -1, onRepeat: () => f.setX(f.x - 480) });
    }
    this.volcanoLightning();
    menuCrows(this);
  }

  /** Ab und zu zuckt ein Blitz in der Aschewolke über dem Vulkan. */
  private volcanoLightning() {
    const g = this.add.graphics().setDepth(-38500).setBlendMode(Phaser.BlendModes.ADD);
    const flash = this.add
      .image(1060, 120, 'fx_glow')
      .setTint(0xffb070)
      .setScale(6, 4)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-38600);
    const strike = () => {
      g.clear();
      let x = 1060 + Phaser.Math.Between(-30, 30);
      let y = 140;
      g.lineStyle(2, 0xffe0b0, 1).beginPath().moveTo(x, y);
      while (y > 40) {
        x += Phaser.Math.Between(-14, 14);
        y -= Phaser.Math.Between(10, 18);
        g.lineTo(x, y);
      }
      g.strokePath();
      g.setAlpha(1);
      flash.setAlpha(0.5);
      this.tweens.add({ targets: [g, flash], alpha: 0, duration: 260, ease: 'Quad.easeOut' });
      this.time.delayedCall(Phaser.Math.Between(4000, 9000), strike);
    };
    this.time.delayedCall(2500, strike);
  }

  /** Titel aus Eisen mit glühendem Rand und Blut, das herabläuft. */
  private drawTitle() {
    const tt = this.add
      .text(W / 2, 72, t('game.title'), {
        fontFamily: FONT_TITLE,
        fontSize: '84px',
        fontStyle: '900',
        color: '#b0a8a0',
        stroke: '#120404',
        strokeThickness: 10,
        shadow: { offsetX: 0, offsetY: 4, color: '#000', blur: 14, fill: true, stroke: true },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH_UI + 2);
    tt.setPadding(10, 10, 10, 10);
    const grad = tt.context.createLinearGradient(0, 18, 0, tt.height - 18);
    grad.addColorStop(0, '#f0e6dc');
    grad.addColorStop(0.42, '#9a9088');
    grad.addColorStop(0.5, '#4a3a36');
    grad.addColorStop(0.58, '#a3231a');
    grad.addColorStop(1, '#5a0a06');
    tt.setFill(grad);
    // pulsierendes Glühen: roter Schein hinter dem Titel (als Bild, damit er in jeder Auflösung passt)
    const glow = this.add
      .text(tt.x, tt.y, tt.text, { fontFamily: tt.style.fontFamily, fontSize: tt.style.fontSize, fontStyle: tt.style.fontStyle })
      .setOrigin(0.5)
      .setColor('#ff3010')
      .setStroke('#ff3010', 14)
      .setPadding(40, 40, 40, 40)
      .setDepth(DEPTH_UI + 1.4)
      .setAlpha(0.35);
    glow.setShadow(0, 0, '#ff3010', 22 * renderScale(), true, true);
    this.tweens.add({ targets: glow, alpha: 0.85, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // Blutstropfen unter den Buchstaben
    const drip = ensureDrip(this);
    const x0 = W / 2 - tt.width / 2 + 30;
    [0.08, 0.21, 0.37, 0.52, 0.66, 0.83, 0.94].forEach((f, i) => {
      const d = this.add
        .image(x0 + f * (tt.width - 60), 100, drip)
        .setOrigin(0.5, 0)
        .setScale(1.3, 0)
        .setDepth(DEPTH_UI + 1.5);
      this.tweens.add({
        targets: d,
        scaleY: 0.9 + (i % 3) * 0.45,
        duration: 2600 + i * 400,
        delay: 600 + i * 350,
        ease: 'Sine.easeIn',
        yoyo: true,
        hold: 3000,
        repeat: -1,
        repeatDelay: 2000,
      });
    });
  }

  create() {
    sfx.music('main');
    menuButton(this, W - 34, 34, MOBILE ? 48 : 40);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.drawBackdrop();
    // Zwei Heere stehen sich unten links und rechts gegenüber
    const lineup = (f: Faction, side: 0 | 1, units: [Loadout, number, number][]) => {
      for (const [l, x, y] of units) {
        const px = side === 0 ? x : W - x;
        this.add
          .image(px, y, `teamring${side}`)
          .setScale(RING_SCALE[l.base] * 2.2)
          .setDepth(DEPTH_UI - 1 + y / 1000);
        unitImage(this, f, l, px, y, side, 2.2).setDepth(DEPTH_UI - 1 + y / 1000 + 0.0001);
      }
    };
    const army = (front: Loadout, mid: Loadout, back: Loadout, horse: Loadout, mach: Loadout): [Loadout, number, number][] => {
      // Schmal und weit außen, damit nichts unter den Karten in der Mitte steht.
      // Größer und zur Mitte gerückt; unter den Karten ist Platz.
      const out: [Loadout, number, number][] = [[mach, 56, 578]];
      for (let i = 0; i < 5; i++) out.push([back, 118 + i * 38, 590 - i * 4]);
      for (let i = 0; i < 5; i++) out.push([mid, 100 + i * 38, 636 - i * 4]);
      for (let i = 0; i < 5; i++) out.push([front, 82 + i * 38, 684 - i * 4]);
      out.push([horse, 340, 610], [horse, 364, 668]);
      return out;
    };
    // Beide Heere nur aus den 9 Trupparten (Orks haben dieselben Einheiten, Regel 8).
    const u = (id: string): Loadout => ({ ...archetypeById(id)!.unit });
    for (const [f, side] of [
      ['menschen', 0],
      ['orks', 1],
    ] as const) {
      lineup(f, side, army(u('bogen'), u('schildwall'), u('pikeniere'), u('ritter'), u('belagerung')));
    }
    this.add
      .rectangle(0, 0, W, H, 0x000000, 0.12)
      .setOrigin(0)
      .setDepth(DEPTH_UI - 1);
    // Kriegsbanner hinter beiden Heeren
    for (const [f, x, flip] of [
      ['menschen', 316, false],
      ['orks', W - 316, true],
      ['menschen', 40, false],
      ['orks', W - 40, true],
    ] as const) {
      const g = this.add.graphics().setDepth(DEPTH_UI - 1 + 0.5);
      g.lineStyle(4, 0x050303, 1).lineBetween(x, 490, x, 620);
      g.lineStyle(2.5, f === 'menschen' ? 0x6a4a2a : 0x3a2a1c, 1).lineBetween(x, 490, x, 620);
      const b = this.add
        .image(x, 492, ensureWarBanner(this, f))
        .setOrigin(0.5, 0.03)
        .setScale(0.42)
        .setFlipX(flip)
        .setDepth(DEPTH_UI - 1 + 0.6);
      this.tweens.add({
        targets: b,
        angle: flip ? -3 : 3,
        scaleX: 0.39,
        duration: 1700 + (x % 400),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    this.drawTitle();
    text(this, W / 2, 130, t('menu.subtitle'), 30, '#e0c4a8', { fontStyle: 'italic' })
      .setOrigin(0.5)
      .setShadow(0, 2, '#000', 8, true, true);

    this.faction = PLAYABLE[0];
    const profile = loadProfile();
    const M = MOBILE;
    const f = this.faction;

    // ---- Zwei gleich große Karten: Wellen-Modus und Kampagne ----
    const CW = 340;
    const CH = 278;
    const CY = 205;
    const LX = W / 2 - CW - 15;
    const RX = W / 2 + 15;
    const card = (x: number, name: string, desc: string, stats: string) => {
      // weicher Schatten, damit die Karte über dem Bild schwebt
      const sh = this.add.graphics().setDepth(DEPTH_UI - 0.2);
      for (let k = 0; k < 6; k++)
        sh.fillStyle(0x000000, 0.1).fillRoundedRect(x + 8 - k * 3, CY + 12 - k * 3, CW + k * 6, CH + k * 6, 6 + k * 3);
      panel(this, x, CY, CW, CH, 0.9);
      title(this, x + CW / 2, CY + 28, name, 26, COLOR.gold).setOrigin(0.5);
      // höchstens zwei Zeilen zwischen Bild und Zahlen; große Schrift wird hier eingepasst
      fitBox(
        text(this, x + CW / 2, CY + 116, desc, M ? 18 : 16, COLOR.text, {
          fontStyle: 'italic',
          align: 'center',
          wordWrap: { width: CW - 30 },
        }).setOrigin(0.5),
        CW - 30,
        M ? 50 : 46,
      );
      const st = text(this, x + CW / 2, CY + (M ? 156 : 150), stats, M ? 19 : 16, COLOR.gold, { fontFamily: FONT_TITLE }).setOrigin(0.5);
      st.setScale(Math.min(1, (CW - 24) / st.width));
    };

    // Wellen-Modus: kleine Schlachtreihe als Bild
    const best = profile.best[f] ?? 0;
    card(LX, t('menu.waves.title'), t('menu.waves.desc'), best > 0 ? t('menu.waves.best', { n: best }) : t('menu.waves.none'));
    SHOWCASE_IDS.forEach((id, i) => {
      const img = this.add
        .image(LX + CW / 2 + (i - 2) * 50, CY + 96, ensureUnitTexture(this, f, archetypeById(id)!.unit))
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_UI + 2);
      img.setScale(Math.min(0.85, 52 / img.height, 52 / img.width));
    });
    // Kampagne: Banner und Krone des Rivalen
    const fame = profile.fame?.[f] ?? 0;
    const wins = profile.wins?.[f] ?? 0;
    // Nur die höchste gewonnene Schwierigkeit, damit die Zeile auf die Karte passt (alle stehen in den Erfolgen)
    const topWon = DIFFICULTIES.filter((d) => profile.wonDifficulty?.[f]?.includes(d.id)).at(-1);
    card(
      RX,
      t('menu.campaign.title'),
      t('menu.campaign.desc'),
      t('menu.campaign.fame', { n: fame }) +
        (wins ? ` · ${t(wins > 1 ? 'menu.campaign.winsN' : 'menu.campaign.wins1', { n: wins })}` : '') +
        (topWon ? ` (${t(`difficulty.${topWon.id}.name`)})` : ''),
    );
    // Dein Held gegen den Rivalen (mit Krone), dazwischen ein Banner
    const duel: [Faction, number, boolean][] = [
      [f, -52, false],
      [otherFaction(f), 52, true],
    ];
    for (const [ff, dx, flip] of duel) {
      const img = this.add
        .image(RX + CW / 2 + dx, CY + 98, ensureUnitTexture(this, ff, archetypeById('ritter')!.unit))
        .setOrigin(0.5, 1)
        .setFlipX(flip)
        .setDepth(DEPTH_UI + 2);
      img.setScale(Math.min(1, 50 / img.height, 66 / img.width));
    }
    const fg = this.add.graphics().setDepth(DEPTH_UI + 2);
    drawFlag(fg, RX + CW / 2 - 4, CY + 96, COLOR.goldHex, 26);
    drawCrown(fg, RX + CW / 2 + 52, CY + 47, 0xd0483a);

    // Knöpfe: gibt es einen Spielstand, ist „Fortsetzen“ der Hauptknopf und „Neu“ der kleine.
    const PY = CY + 196;
    const SY = CY + 252;
    const modeButtons = (
      x: number,
      hasSave: boolean,
      status: string,
      cont: () => void,
      fresh: () => void,
      newLabel: string,
      extra?: [string, () => void],
      hint?: string,
    ) => {
      const cx = x + CW / 2;
      if (hasSave) {
        button(this, cx, PY, CW - 40, 48, t('menu.continue'), cont, { primary: true, size: 21 });
        text(this, cx, CY + 228, status, M ? 16 : 14, '#b8a890').setOrigin(0.5);
      } else {
        button(this, cx, PY, CW - 40, 48, newLabel, fresh, { primary: true, size: 21 });
        // ohne Nebenknopf füllt ein Hinweis die Zeile, damit beide Karten gleich voll sind
        if (!extra && hint) text(this, cx, SY, hint, M ? 16 : 14, '#b8a890', { fontStyle: 'italic' }).setOrigin(0.5);
      }
      const sec: [string, () => void][] = [];
      if (hasSave) {
        let confirm = false;
        sec.push([
          newLabel,
          () => {
            if (!confirm) {
              confirm = true;
              b0?.setLabel(t('menu.discardOld'));
              return;
            }
            fresh();
          },
        ]);
      }
      if (extra) sec.push(extra);
      let b0: ReturnType<typeof button> | undefined;
      const bw = sec.length > 1 ? (CW - 50) / 2 : CW - 120;
      sec.forEach(([label, on], k) => {
        const bx = sec.length > 1 ? x + 20 + bw / 2 + k * (bw + 10) : cx;
        const b = button(this, bx, SY, bw, 34, label, on, { size: M ? 17 : 15 });
        if (k === 0 && hasSave) b0 = b;
      });
    };

    const saved = peekRun('wellen');
    modeButtons(
      LX,
      !!saved,
      saved ? t('menu.waves.status', { wave: saved.wave, gold: saved.gold, n: saved.squads.length }) : '',
      () => {
        setMode('wellen');
        fadeTo(this, 'Deploy');
      },
      () => {
        setMode('wellen');
        clearRun();
        saveRun(newRun(f, randomSeed()));
        fadeTo(this, 'Deploy');
      },
      t('menu.waves.new'),
      undefined,
      t('menu.waves.hint'),
    );

    const camp = peekRun('kampagne');
    const c = camp?.campaign;
    modeButtons(
      RX,
      !!c,
      camp && c ? t('menu.campaign.status', { region: regionName(camp, c.region), gold: camp.gold, n: camp.squads.length }) : '',
      () => {
        setMode('kampagne');
        fadeTo(this, c?.target ? 'Deploy' : 'Map');
      },
      () => fadeTo(this, 'CampaignSetup', { faction: f }),
      t('menu.campaign.new'),
      [t('menu.hall'), () => fadeTo(this, 'Fame', { faction: f })],
    );

    const notice = takeNotices().join(' ');
    if (notice) {
      const ny = CY - (MOBILE && !STANDALONE ? 60 : 22);
      this.add
        .rectangle(W / 2, ny, 900, 32, 0x050404, 0.85)
        .setStrokeStyle(1, COLOR.goldHex, 0.6)
        .setDepth(DEPTH_UI + 1);
      text(this, W / 2, ny, notice, M ? 17 : 15, COLOR.gold, { fontStyle: 'italic' })
        .setOrigin(0.5)
        .setDepth(DEPTH_UI + 2);
    }
    // Fußzeile
    // Desktop-App: Beenden (im Browser schließt man den Tab).
    if (desktop) {
      const d = desktop;
      button(this, W - 100, H - 20, 170, 28, t('menu.quit'), () => d.quit(), { size: 13 });
    }
    if (MOBILE && !STANDALONE) {
      this.add.rectangle(W / 2, CY - 22, 880, 30, 0x050404, 0.85).setDepth(DEPTH_UI + 1);
      text(this, W / 2, CY - 22, t('menu.homeTip'), 17, COLOR.gold, { fontStyle: 'italic' }).setOrigin(0.5);
    }
  }
}
