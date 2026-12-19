// Kampagne: eigenen Helden zusammenstellen. Der Rivale wird zufällig erzeugt und zeigt sich erst im Feldzug.
import { randomSeed } from '../platform/random';
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureMenuBackdrop } from '../gfx/menuArt';
import { ensureMedallion, ensureMedallionBg, ensureParchment } from '../gfx/sceneArt';
import { helpButton } from '../gfx/help';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, FONT_TITLE, icon, soundButton, text, title, type Button } from '../gfx/ui';
import { ensureUnitTexture } from '../gfx/unitArt';
import {
  archetypeById,
  CAMPAIGN_START_GOLD,
  heroCost,
  HERO_ARCHS,
  HERO_BONUS_SLOTS,
  HERO_BONUSES,
  heroName,
  newCampaign,
  unlockedBonuses,
} from '../core/campaign';
import { type HeroDef } from '../core/run';
import { clearRun, loadProfile, saveProfile, saveRun, setMode } from '../platform/save';
import { FACTION_NAMES, otherFaction, type Faction } from '../core/units';

const INK = '#2a1a0e';

export class CampaignSetupScene extends Phaser.Scene {
  private faction: Faction = 'menschen';
  private hero!: HeroDef;

  constructor() {
    super('CampaignSetup');
  }

  init(data: { faction?: Faction }) {
    this.faction = data?.faction ?? 'menschen';
    const open = new Set(unlockedBonuses(this.faction));
    const last = loadProfile().lastHero?.[this.faction];
    const bonuses = (last?.bonuses ?? []).filter((b) => open.has(b));
    for (const b of ['ruestung', 'schaden', 'leben']) if (bonuses.length < HERO_BONUS_SLOTS && !bonuses.includes(b)) bonuses.push(b);
    this.hero = {
      name: last?.name ?? heroName(this.faction, Math.floor(Math.random() * 1e9)),
      arch: last && HERO_ARCHS.includes(last.arch) ? last.arch : HERO_ARCHS[0],
      bonuses,
    };
  }

  create() {
    const own = this.faction;
    const foe = otherFaction(own);
    sfx.music('menu');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.image(0, 0, ensureMenuBackdrop(this)).setOrigin(0).setDepth(-40000);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setOrigin(0).setDepth(-39000);
    this.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: H + 10,
        lifespan: { min: 6000, max: 10000 },
        speedY: { min: -60, max: -25 },
        speedX: { min: -10, max: 20 },
        scale: { start: 1, end: 0.2 },
        alpha: { start: 0.9, end: 0 },
        frequency: 160,
        blendMode: 'ADD',
      })
      .setDepth(-38000);
    soundButton(this, 32, 32);
    helpButton(this, 72, 32, 30);
    title(this, W / 2, 34, own === 'menschen' ? 'Kampagne der Menschen' : 'Kampagne der Orks', 34, COLOR.gold).setOrigin(0.5);
    text(
      this,
      W / 2,
      66,
      own === 'menschen'
        ? 'Die Orks brechen über die Grenzmark herein. Wirf sie zurück und trage den Krieg in die Aschberge.'
        : 'Die Clans sammeln sich in den Aschbergen. Brich durch das Schwarzmoor und brenne die Grenzmark nieder.',
      17,
      COLOR.dim,
      { fontStyle: 'italic' },
    ).setOrigin(0.5);

    const Y = 100;
    const CH = 520;
    // ---- Eigener Held ----
    const HX = 50;
    const HW = 730;
    this.add
      .image(HX, Y, ensureParchment(this, HW, CH, 5))
      .setOrigin(0)
      .setDepth(DEPTH_UI);
    const portrait = this.medallion(HX + 70, Y + 72, own, false);
    const nameT = text(this, HX + 150, Y + 22, '', 24, '#4a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);
    text(this, HX + 150, Y + 58, 'Dein Held kämpft in jeder Schlacht mit und darf nicht fallen.', 14, INK, {
      fontStyle: 'italic',
    }).setDepth(DEPTH_UI + 3);
    button(
      this,
      HX + 150 + 80,
      Y + 100,
      160,
      32,
      'Anderer Name',
      () => {
        this.hero.name = heroName(own, Math.floor(Math.random() * 1e9), this.hero.name);
        sfx.play('click');
        refresh();
      },
      { size: 14, font: 'body' },
    ).container.setDepth(DEPTH_UI + 4);

    // Goldrechnung: Startgold, Preis des Heldentrupps, Rest zum Anwerben.
    const GX = HX + HW - 250;
    this.add
      .rectangle(GX, Y + 18, 226, 112, 0x3a2410, 0.16)
      .setOrigin(0)
      .setStrokeStyle(2, 0x6a4a20, 0.7)
      .setDepth(DEPTH_UI + 2);
    icon(this, 'gold', GX + 22, Y + 40, 22).setDepth(DEPTH_UI + 3);
    text(this, GX + 40, Y + 30, `Startgold: ${CAMPAIGN_START_GOLD}`, 18, '#4a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(
      DEPTH_UI + 3,
    );
    const goldCost = text(this, GX + 14, Y + 62, '', 15, INK).setDepth(DEPTH_UI + 3);
    const goldLeft = text(this, GX + 14, Y + 90, '', 17, '#4a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);

    text(this, HX + 24, Y + 150, 'Truppart (Preis geht vom Startgold ab)', 17, '#4a2a0a', {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
    }).setDepth(DEPTH_UI + 3);
    const archBtns: [string, Button][] = HERO_ARCHS.map((id, i) => {
      const a = archetypeById(id)!;
      const b = button(
        this,
        HX + 24 + 112 + (i % 3) * 232,
        Y + 186 + Math.floor(i / 3) * 34,
        224,
        30,
        `${a.name[own]} · ${heroCost(id)} Gold`,
        () => {
          this.hero.arch = id;
          sfx.play('click');
          refresh();
        },
        { size: 13 },
      );
      b.container.setDepth(DEPTH_UI + 4);
      return [id, b];
    });
    const archDesc = text(this, HX + 24, Y + 274, '', 14, INK, { wordWrap: { width: HW - 48 } }).setDepth(DEPTH_UI + 3);

    const fame = loadProfile().fame?.[own] ?? 0;
    text(this, HX + 24, Y + 318, `Boni (${HERO_BONUS_SLOTS} wählen, gelten für alle Trupps)`, 17, '#4a2a0a', {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
    }).setDepth(DEPTH_UI + 3);
    const open = new Set(unlockedBonuses(own));
    const bonusBtns: [string, Button][] = HERO_BONUSES.map((b, i) => {
      const unlocked = open.has(b.id);
      const label = unlocked ? b.text.replace('Alle Trupps ', '') : `${b.text.replace('Alle Trupps ', '')}\n🔒 ${b.fame} Ruhm`;
      const btn = button(
        this,
        HX + 24 + 112 + (i % 3) * 232,
        Y + 364 + Math.floor(i / 3) * 46,
        224,
        42,
        label,
        () => {
          const k = this.hero.bonuses.indexOf(b.id);
          if (k >= 0) this.hero.bonuses.splice(k, 1);
          else {
            if (this.hero.bonuses.length >= HERO_BONUS_SLOTS) this.hero.bonuses.shift();
            this.hero.bonuses.push(b.id);
          }
          sfx.play('click');
          refresh();
        },
        { size: 13, font: 'body' },
      );
      btn.setEnabled(unlocked);
      btn.container.setDepth(DEPTH_UI + 4);
      return [b.id, btn];
    });
    text(
      this,
      HX + 24,
      Y + CH - 30,
      `Gesperrte Boni schaltest du in der Ruhmeshalle frei (Hauptmenü). Ruhm der ${FACTION_NAMES[own]}: ${fame}`,
      14,
      INK,
      { fontStyle: 'italic' },
    ).setDepth(DEPTH_UI + 3);

    // ---- Rivale: unbekannt ----
    const RX = 810;
    const RW = 420;
    this.add
      .image(RX, Y, ensureParchment(this, RW, CH, 6))
      .setOrigin(0)
      .setDepth(DEPTH_UI);
    const shade = this.medallion(RX + 70, Y + 72, foe, true);
    shade
      .setTexture(ensureUnitTexture(this, foe, archetypeById(HERO_ARCHS[1])!.unit))
      .setTint(0x000000)
      .setAlpha(0.85);
    title(this, RX + 70, Y + 72, '?', 46, '#e0c27a')
      .setOrigin(0.5)
      .setDepth(DEPTH_UI + 4);
    text(this, RX + 150, Y + 22, 'Dein Rivale', 24, '#7a1a10', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);
    text(this, RX + 150, Y + 58, `Ein unbekannter Heerführer der ${FACTION_NAMES[foe]}.`, 14, INK, {
      fontStyle: 'italic',
      wordWrap: { width: RW - 170 },
    }).setDepth(DEPTH_UI + 3);
    text(
      this,
      RX + 24,
      Y + 160,
      [
        'Er wartet am Ende jeder Region in seiner Festung.',
        '',
        'Sein Trupp, seine Kriegsordnung, seine zwei Boni, sein Banner und das Wetter seiner Festungen werden zufällig bestimmt.',
        '',
        'Jede gewonnene Schlacht verrät dir eine Angabe über ihn. Vor seiner Festung weißt du alles.',
        '',
        'Seine Boni gelten nur in seinen Festungen.',
      ].join('\n'),
      16,
      INK,
      { wordWrap: { width: RW - 48 } },
    ).setDepth(DEPTH_UI + 3);

    const start = button(
      this,
      W / 2 + 130,
      H - 56,
      300,
      50,
      'Feldzug beginnen',
      () => {
        if (this.hero.bonuses.length < HERO_BONUS_SLOTS) return;
        const p = loadProfile();
        p.lastHero = { ...(p.lastHero ?? {}), [own]: { ...this.hero, bonuses: [...this.hero.bonuses] } };
        saveProfile(p);
        setMode('kampagne');
        clearRun();
        saveRun(newCampaign(own, this.hero, randomSeed()));
        fadeTo(this, 'Map');
      },
      { primary: true, size: 20 },
    );
    button(this, W / 2 - 170, H - 56, 220, 50, 'Zurück', () => fadeTo(this, 'Menu'), { size: 18 });

    const refresh = () => {
      nameT.setText(this.hero.name);
      const a = archetypeById(this.hero.arch)!;
      portrait
        .setTexture(ensureUnitTexture(this, own, a.unit))
        .setScale(a.unit.base === 'fuss' ? 1.9 : 1.25)
        .setY(Y + 72 + (a.unit.base === 'fuss' ? 86 : a.unit.base === 'reiter' ? 52 : 34));
      archDesc.setText(a.desc);
      goldCost.setText(`− Heldentrupp: ${heroCost(this.hero.arch)}`);
      goldLeft.setText(`= ${CAMPAIGN_START_GOLD - heroCost(this.hero.arch)} zum Anwerben`);
      for (const [id, b] of archBtns) b.setActive(id === this.hero.arch);
      for (const [id, b] of bonusBtns) b.setActive(this.hero.bonuses.includes(id));
      start.setEnabled(this.hero.bonuses.length === HERO_BONUS_SLOTS);
    };
    refresh();
  }

  /** Medaillon mit Bildnis; gibt das Bild zurück, damit es wechseln kann. */
  private medallion(mx: number, my: number, f: Faction, enemy: boolean): Phaser.GameObjects.Image {
    this.add.image(mx, my, ensureMedallionBg(this, enemy)).setDepth(DEPTH_UI + 1.5);
    const img = this.add
      .image(mx, my + 86, ensureUnitTexture(this, f, archetypeById(HERO_ARCHS[0])!.unit))
      .setOrigin(0.5, 1)
      .setDepth(DEPTH_UI + 2)
      .setScale(1.9)
      .setFlipX(enemy);
    const mask = this.make.graphics({}, false).fillCircle(mx, my, 37);
    img.setMask(mask.createGeometryMask());
    this.add.image(mx, my, ensureMedallion(this, enemy)).setDepth(DEPTH_UI + 2.5);
    return img;
  }
}
