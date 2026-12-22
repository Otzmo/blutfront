import { archDesc as archDescText, archName, factionName, heroNames } from '../gfx/names';
import { t } from '../i18n';
// Kampagne: eigenen Helden zusammenstellen. Der Rivale wird zufällig erzeugt und zeigt sich erst im Feldzug.
import { randomSeed } from '../platform/random';
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureMenuBackdrop } from '../gfx/menuArt';
import { ensureMedallion, ensureMedallionBg, ensureParchment } from '../gfx/sceneArt';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, FONT_TITLE, icon, text, title, fitBox, type Button } from '../gfx/ui';
import { ensureUnitTexture, UNIT_RES } from '../gfx/unitArt';
import {
  archetypeById,
  CAMPAIGN_START_GOLD,
  heroCost,
  HERO_ARCHS,
  HERO_BONUS_SLOTS,
  HERO_BONUSES,
  DIFFICULTIES,
  DEFAULT_DIFFICULTY,
  bankFame,
  bonusAllowed,
  heroName,
  newCampaign,
  unlockedBonuses,
} from '../core/campaign';
import { type HeroDef } from '../core/run';
import { clearRun, loadProfile, peekRun, saveProfile, saveRun, setMode } from '../platform/save';
import { otherFaction, type Faction } from '../core/units';
import { menuButton } from '../gfx/settings';
import { MOBILE } from '../gfx/mobile';

const INK = '#2a1a0e';
/** Größe der Medaillons mit Bildnis (Held und Rivale). */
const MED_K = 1.25;

export class CampaignSetupScene extends Phaser.Scene {
  private faction: Faction = 'menschen';
  private hero!: HeroDef;
  private difficulty = DEFAULT_DIFFICULTY;

  constructor() {
    super('CampaignSetup');
  }

  /** `hero`, `difficulty`: getroffene Wahl nach einem Neuaufbau (neue Sprache oder Schriftgröße). */
  init(data: { faction?: Faction; hero?: HeroDef; difficulty?: string }) {
    this.faction = data?.faction ?? 'menschen';
    if (data?.hero && data.difficulty) {
      this.hero = data.hero;
      this.difficulty = data.difficulty;
      return;
    }
    const open = new Set(unlockedBonuses(this.faction));
    const prof = loadProfile();
    const last = prof.lastHero?.[this.faction];
    this.difficulty = DIFFICULTIES.some((d) => d.id === prof.lastDifficulty) ? prof.lastDifficulty! : DEFAULT_DIFFICULTY;
    const bonuses = (last?.bonuses ?? []).filter((b, i, all) => open.has(b) && bonusAllowed(all.slice(0, i), b));
    for (const b of ['ruestung', 'schaden', 'leben']) if (bonuses.length < HERO_BONUS_SLOTS && bonusAllowed(bonuses, b)) bonuses.push(b);
    this.hero = {
      name: last?.name ?? heroName(heroNames(this.faction), randomSeed()),
      arch: last && HERO_ARCHS.includes(last.arch) ? last.arch : HERO_ARCHS[0],
      bonuses,
    };
  }

  create() {
    const own = this.faction;
    const foe = otherFaction(own);
    sfx.music('main');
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
    menuButton(this, W - 34, 34, MOBILE ? 48 : 40, () =>
      this.scene.restart({ faction: own, hero: this.hero, difficulty: this.difficulty }),
    );
    title(this, W / 2, 34, t('setup.title'), 34, COLOR.gold).setOrigin(0.5);
    text(this, W / 2, 66, t('setup.intro'), 17, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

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
    fitBox(
      text(this, HX + 150, Y + 58, t('setup.heroInfo'), 14, INK, {
        fontStyle: 'italic',
      }).setDepth(DEPTH_UI + 3),
      HW - 250 - 150 - 10,
      24,
    );
    button(
      this,
      HX + 150 + 80,
      Y + 100,
      160,
      32,
      t('setup.otherName'),
      () => {
        this.hero.name = heroName(heroNames(own), randomSeed(), this.hero.name);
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
    fitBox(
      text(this, GX + 40, Y + 30, t('setup.startGold', { n: CAMPAIGN_START_GOLD }), 18, '#4a2a0a', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
      }).setDepth(DEPTH_UI + 3),
      226 - 46,
      30,
    );
    const goldCost = text(this, GX + 14, Y + 62, '', 15, INK).setDepth(DEPTH_UI + 3);
    const goldLeft = text(this, GX + 14, Y + 90, '', 17, '#4a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);

    fitBox(
      text(this, HX + 24, Y + 150, t('setup.archLabel'), 17, '#4a2a0a', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
      }).setDepth(DEPTH_UI + 3),
      HW - 48,
      22,
    );
    const archBtns: [string, Button][] = HERO_ARCHS.map((id, i) => {
      const a = archetypeById(id)!;
      const b = button(
        this,
        HX + 24 + 112 + (i % 3) * 232,
        Y + 186 + Math.floor(i / 3) * 34,
        224,
        30,
        t('setup.archButton', { name: archName(a.id, own), n: heroCost(id) }),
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
    text(this, HX + 24, Y + 306, t('setup.bonusLabel', { n: HERO_BONUS_SLOTS }), 17, '#4a2a0a', {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
    }).setDepth(DEPTH_UI + 3);
    const open = new Set(unlockedBonuses(own));
    const bonusBtns: [string, Button][] = HERO_BONUSES.map((b, i) => {
      const unlocked = open.has(b.id);
      const label = unlocked ? t(`bonusShort.${b.id}`) : `${t(`bonusShort.${b.id}`)}\n🔒 ${t('fame.cost', { n: b.fame })}`;
      const btn = button(
        this,
        HX + 24 + 112 + (i % 3) * 232,
        Y + 344 + Math.floor(i / 3) * 38,
        224,
        34,
        label,
        () => {
          const k = this.hero.bonuses.indexOf(b.id);
          if (k >= 0) this.hero.bonuses.splice(k, 1);
          else {
            // kein Wert doppelt: ein gewählter Bonus derselben Gruppe weicht
            this.hero.bonuses = this.hero.bonuses.filter((id) => bonusAllowed([id], b.id));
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
    text(this, HX + 24, Y + CH - 26, t('setup.lockedInfo', { faction: factionName(own), n: fame }), 14, INK, {
      fontStyle: 'italic',
    }).setDepth(DEPTH_UI + 3);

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
    text(this, RX + 150, Y + 22, t('setup.rivalTitle'), 24, '#7a1a10', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);
    text(this, RX + 150, Y + 58, t('setup.rivalSub', { faction: factionName(foe) }), 14, INK, {
      fontStyle: 'italic',
      wordWrap: { width: RW - 170 },
    }).setDepth(DEPTH_UI + 3);
    fitBox(
      text(this, RX + 24, Y + 160, t('setup.rivalText'), 16, INK, { wordWrap: { width: RW - 48 } }).setDepth(DEPTH_UI + 3),
      RW - 48,
      208,
    );

    // ---- Schwierigkeit: nur das Gold der Gegner ändert sich ----
    text(this, RX + 24, Y + 376, t('setup.difficulty'), 17, '#4a2a0a', { fontFamily: FONT_TITLE, fontStyle: '700' }).setDepth(DEPTH_UI + 3);
    const diffDesc = text(this, RX + 24, Y + 452, '', 14, INK, { wordWrap: { width: RW - 48 } }).setDepth(DEPTH_UI + 3);
    const won = new Set(loadProfile().wonDifficulty?.[own] ?? []);
    const diffBtns: [string, Button][] = DIFFICULTIES.map((d, i) => {
      const b = button(
        this,
        RX + 24 + 60 + i * 128,
        Y + 422,
        122,
        38,
        (won.has(d.id) ? '✓ ' : '') + t(`difficulty.${d.id}.name`),
        () => {
          this.difficulty = d.id;
          sfx.play('click');
          refresh();
        },
        { size: 14, font: 'body' },
      );
      b.container.setDepth(DEPTH_UI + 4);
      return [d.id, b];
    });

    const start = button(
      this,
      W / 2 + 130,
      H - 56,
      300,
      50,
      t('setup.start'),
      () => {
        if (this.hero.bonuses.length < HERO_BONUS_SLOTS) return;
        const p = loadProfile();
        p.lastHero = { ...(p.lastHero ?? {}), [own]: { ...this.hero, bonuses: [...this.hero.bonuses] } };
        p.lastDifficulty = this.difficulty;
        saveProfile(p);
        setMode('kampagne');
        // Der alte Feldzug endet hiermit wie beim Aufgeben: Sein Ruhm bleibt erhalten.
        const old = peekRun('kampagne');
        if (old) bankFame(old);
        clearRun();
        saveRun(newCampaign(own, this.hero, randomSeed(), heroNames(foe), this.difficulty));
        fadeTo(this, 'Map');
      },
      { primary: true, size: 20 },
    );
    button(this, W / 2 - 170, H - 56, 220, 50, t('common.back'), () => fadeTo(this, 'Menu'), { size: 18 });

    const refresh = () => {
      nameT.setScale(1).setText(this.hero.name);
      nameT.setScale(Math.min(1, (GX - HX - 160) / nameT.width));
      const a = archetypeById(this.hero.arch)!;
      portrait
        .setTexture(ensureUnitTexture(this, own, a.unit))
        .setScale(((a.unit.base === 'fuss' ? 1.9 : 1.25) * MED_K) / UNIT_RES)
        .setY(Y + 72 + (a.unit.base === 'fuss' ? 86 : a.unit.base === 'reiter' ? 52 : 34) * MED_K);
      archDesc.setText(archDescText(a.id));
      fitBox(goldCost.setText(t('setup.goldHero', { n: heroCost(this.hero.arch) })), 226 - 24, 26);
      fitBox(goldLeft.setText(t('setup.goldLeft', { n: CAMPAIGN_START_GOLD - heroCost(this.hero.arch) })), 226 - 24, 26);
      for (const [id, b] of archBtns) b.setActive(id === this.hero.arch);
      for (const [id, b] of bonusBtns) b.setActive(this.hero.bonuses.includes(id));
      for (const [id, b] of diffBtns) b.setActive(this.difficulty === id);
      const diff = DIFFICULTIES.find((d) => d.id === this.difficulty)!;
      diffDesc.setText(t(`difficulty.${diff.id}.desc`, { pct: diff.enemyPct }));
      start.setEnabled(this.hero.bonuses.length === HERO_BONUS_SLOTS);
    };
    refresh();
  }

  /** Medaillon mit Bildnis; gibt das Bild zurück, damit es wechseln kann. */
  private medallion(mx: number, my: number, f: Faction, enemy: boolean): Phaser.GameObjects.Image {
    this.add
      .image(mx, my, ensureMedallionBg(this, enemy))
      .setDepth(DEPTH_UI + 1.5)
      .setScale(MED_K);
    const img = this.add
      .image(mx, my + 86 * MED_K, ensureUnitTexture(this, f, archetypeById(HERO_ARCHS[0])!.unit))
      .setOrigin(0.5, 1)
      .setDepth(DEPTH_UI + 2)
      .setScale((1.9 * MED_K) / UNIT_RES)
      .setFlipX(enemy);
    const mask = this.make.graphics({}, false).fillCircle(mx, my, 37 * MED_K);
    img.setMask(mask.createGeometryMask());
    this.add
      .image(mx, my, ensureMedallion(this, enemy))
      .setDepth(DEPTH_UI + 2.5)
      .setScale(MED_K);
    return img;
  }
}
