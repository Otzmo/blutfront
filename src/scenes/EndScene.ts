import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { ensureWarBanner } from '../gfx/battleFx';
import { H, W } from '../gfx/iso';
import { ensureMenuBackdrop, MENU_HORIZON } from '../gfx/menuArt';
import { ensureScroll } from '../gfx/sceneArt';
import { button, COLOR, FONT_TITLE, fadeTo, text, title } from '../gfx/ui';
import { menuButton } from '../gfx/settings';
import { MOBILE } from '../gfx/mobile';
import { type Faction, type Loadout } from '../core/units';
import { factionName } from '../gfx/names';
import { regionNameOf } from '../gfx/campaignText';
import { t, tList } from '../i18n';
import { unitImage } from '../gfx/units';
import { loadProfile } from '../platform/save';
import { archetypeById } from '../core/campaign';

const INK = '#2a1a0e';

export class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  create(data: {
    wave: number;
    /** Wellen-Modus: Bestmarke übertroffen. */
    record?: boolean;
    faction: Faction;
    campaign?: { won: boolean; byTime?: boolean; gaveUp?: boolean; fame: number; battles: number; region: number; regionId?: string };
  }) {
    sfx.music('main');
    menuButton(this, W - 34, 34, MOBILE ? 48 : 40);
    this.cameras.main.fadeIn(500, 0, 0, 0);
    const won = !!data.campaign?.won;
    this.backdrop(won, data.faction);
    // Schriftrolle mit der Bilanz
    const SW = 620;
    const SH = 230;
    const scroll = this.add.image(W / 2, 334, ensureScroll(this, SW, SH)).setDepth(10);
    scroll.setScale(1, 0.05).setAlpha(0);
    this.tweens.add({ targets: scroll, scaleY: 1, alpha: 1, duration: 650, delay: 300, ease: 'Cubic.easeOut' });
    const lines: Phaser.GameObjects.GameObject[] = [];
    const line = (y: number, str: string, size: number, color: string, opts: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {}) => {
      const t = text(this, W / 2, y, str, size, color, { align: 'center', wordWrap: { width: SW - 70 }, ...opts })
        .setOrigin(0.5)
        .setDepth(11)
        .setAlpha(0);
      lines.push(t);
      return t;
    };
    if (data.campaign) {
      const c = data.campaign;
      const p = loadProfile();
      const big = title(this, W / 2, 120, t(c.won ? 'end.won' : c.gaveUp ? 'end.gaveUp' : 'end.fallen'), 88, c.won ? COLOR.gold : '#b3241b')
        .setOrigin(0.5)
        .setDepth(12);
      this.punch(big);
      line(
        262,
        c.won
          ? // Der erste Text meldet den Tod des Rivalen; bei einem Sieg nach Zeit lebt er noch.
            Phaser.Utils.Array.GetRandom(tList('end.campaign.won').slice(c.byTime ? 1 : 0))
          : t(c.gaveUp ? 'end.campaign.gaveUp' : 'end.campaign.fallen', { region: regionNameOf(data.faction, c.region, c.regionId) }),
        22,
        INK,
        { fontStyle: 'italic' },
      );
      line(318, t('end.campaign.stats', { n: c.battles, fame: c.fame }), 22, '#6a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' });
      line(368, t('end.campaign.fameTotal', { faction: factionName(data.faction), n: p.fame?.[data.faction] ?? 0 }), 16, '#5a4028', {
        fontStyle: 'italic',
      });
    } else {
      const profile = loadProfile();
      const best = profile.best[data.faction] ?? 0;
      const big = title(this, W / 2, 120, t('end.fallen'), 88, '#b3241b')
        .setOrigin(0.5)
        .setDepth(12);
      this.punch(big);
      line(258, t('end.waves.fell', { faction: factionName(data.faction), n: data.wave }), 22, INK);
      line(296, t('end.waves.survived', { n: data.wave - 1 }), 18, '#5a4028', { fontStyle: 'italic' });
      if (data.record) line(338, t('end.waves.record'), 28, '#7a4a0a', { fontFamily: FONT_TITLE, fontStyle: '700' });
      else line(338, t('end.waves.best', { faction: factionName(data.faction), n: best }), 18, INK);
      line(384, t('end.waves.crows'), 17, '#5a4028', { fontStyle: 'italic' });
    }
    lines.forEach((t, i) => this.tweens.add({ targets: t, alpha: 1, duration: 400, delay: 800 + i * 220 }));
    const b = button(this, W / 2, 520, 260, 52, t('common.toMenu'), () => fadeTo(this, 'Menu'), { primary: true, size: 19 });
    b.container.setAlpha(0);
    this.tweens.add({ targets: b.container, alpha: 1, duration: 400, delay: 1500 });
  }

  /** Titel schlägt ein. */
  private punch(t: Phaser.GameObjects.Text) {
    t.setScale(1.8).setAlpha(0);
    this.tweens.add({
      targets: t,
      scale: 1,
      alpha: 1,
      duration: 420,
      ease: 'Back.easeOut',
      onComplete: () => this.cameras.main.shake(180, 0.006),
    });
  }

  /** Triumph: goldenes Licht, Strahlen, aufrechte Banner. Niederlage: brennendes Feld, Rauch, zerrissenes Banner. */
  private backdrop(won: boolean, f: Faction) {
    this.add
      .image(0, 0, ensureMenuBackdrop(this))
      .setOrigin(0)
      .setDepth(-40000)
      .setTint(won ? 0xffe8c0 : 0xff9070);
    if (!won) this.add.rectangle(0, 0, W, H, 0x100000, 0.4).setOrigin(0).setDepth(-39500);
    if (won) {
      const sun = this.add
        .image(W * 0.56, MENU_HORIZON, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffd080)
        .setScale(14, 10)
        .setAlpha(0.45)
        .setDepth(-39400);
      this.tweens.add({ targets: sun, alpha: 0.3, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // das siegreiche Heer jubelt im Vordergrund
      const army: Loadout[] = ['pikeniere', 'schildwall', 'schlaechter', 'bogen', 'ritter'].map((id) => ({ ...archetypeById(id)!.unit }));
      for (let i = 0; i < 17; i++) {
        const l = army[(i * 3) % army.length];
        const x = 30 + i * 76 + (i % 2) * 18;
        const y = H + 8 - (i % 3) * 18;
        const u = unitImage(this, f, l, x, y, i % 2 ? 1 : 0, 2.6, i)
          .setDepth(20 + y / 1000)
          .setTint(0xb0a090);
        this.tweens.add({
          targets: u,
          y: y - 7,
          duration: 260 + (i % 4) * 40,
          yoyo: true,
          repeat: -1,
          repeatDelay: 300 + ((i * 137) % 900),
          delay: (i * 211) % 1200,
          ease: 'Quad.easeOut',
        });
      }
      const shade = this.add.graphics().setDepth(19);
      shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.6, 0.6).fillRect(0, H - 120, W, 120);
      for (let k = 0; k < 11; k++) {
        const ray = this.add
          .image(W / 2, MENU_HORIZON, 'fx_ray')
          .setOrigin(0.5, 1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAngle(-75 + k * 15)
          .setScale(2.2, 1.5)
          .setAlpha(0)
          .setDepth(-39000);
        this.tweens.add({ targets: ray, alpha: 0.12 + (k % 3) * 0.05, duration: 1200, delay: k * 60 });
        this.tweens.add({ targets: ray, angle: ray.angle + 5, duration: 7000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.add
        .particles(0, 0, 'ember', {
          x: { min: 0, max: W },
          y: H + 10,
          lifespan: 6000,
          speedY: { min: -90, max: -40 },
          speedX: { min: -15, max: 15 },
          scale: { start: 1.3, end: 0.2 },
          alpha: { start: 1, end: 0 },
          frequency: 60,
          tint: 0xffe0a0,
          blendMode: 'ADD',
        })
        .setDepth(-38000);
    } else {
      // Flammen über die ganze Ebene
      for (let i = 0; i < 14; i++) {
        const x = 40 + i * 92 + Phaser.Math.Between(-20, 20);
        const y = MENU_HORIZON + 60 + Phaser.Math.Between(0, 220);
        const k = 0.6 + (y - MENU_HORIZON) / 300;
        this.add
          .particles(x, y, 'fire', {
            lifespan: { min: 400, max: 900 },
            speedY: { min: -70 * k, max: -30 * k },
            speedX: { min: -10, max: 10 },
            scale: { start: 0.9 * k, end: 0 },
            frequency: 45,
            blendMode: 'ADD',
            x: { min: -20 * k, max: 20 * k },
          })
          .setDepth(-38999);
        this.add
          .particles(x, y - 20, 'smoke', {
            lifespan: { min: 4000, max: 7000 },
            speedY: { min: -40, max: -20 },
            speedX: { min: 5, max: 20 },
            scale: { start: k, end: 5 * k },
            alpha: { start: 0.45, end: 0 },
            frequency: 260,
            tint: 0x150c0c,
          })
          .setDepth(-39001);
      }
      this.add
        .particles(0, 0, 'ember', {
          x: { min: 0, max: W },
          y: H + 10,
          lifespan: 7000,
          speedY: { min: -110, max: -40 },
          speedX: { min: -20, max: 30 },
          scale: { start: 1.3, end: 0.2 },
          alpha: { start: 1, end: 0 },
          frequency: 35,
          blendMode: 'ADD',
        })
        .setDepth(-38000);
      this.add
        .image(W / 2, H / 2, 'fx_burn')
        .setDisplaySize(W, H)
        .setDepth(-37000)
        .setAlpha(0.8);
    }
    // Banner links und rechts
    const key = won ? ensureWarBanner(this, f) : ensureWarBanner(this, f, true);
    for (const [x, flip] of [
      [150, false],
      [W - 150, true],
    ] as const) {
      const b = this.add.image(x, -20, key).setOrigin(0.5, 0).setScale(1.5).setFlipX(flip).setDepth(5);
      if (!won) b.setTint(0x9a8070).setAngle(flip ? -6 : 6);
      this.tweens.add({ targets: b, angle: b.angle + (flip ? -1.5 : 1.5), duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
}
