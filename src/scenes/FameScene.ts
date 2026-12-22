// Ruhmeshalle: Banner, Heldenboni, Relikte und Richtungen (Spezialisierungen) mit Ruhm freischalten (je Fraktion).
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureHallBackdrop, ensureHallBanner } from '../gfx/sceneArt';
import { H, W } from '../gfx/iso';
import { MOBILE } from '../gfx/mobile';
import { button, COLOR, fadeTo, fitBox, panel, text, title } from '../gfx/ui';
import { menuButton } from '../gfx/settings';
import { HERO_BONUSES, unlockBanner, unlockedBanners, unlockedBonuses, unlockHeroBonus } from '../core/campaign';
import { loadProfile } from '../platform/save';
import { BANNER_IDS, BANNERS } from '../content/effects';
import { type Faction } from '../core/units';
import { archName, bannerName, bannerText, bonusText, factionName, relicName, relicText, specName, specText } from '../gfx/names';
import { ARCHETYPES } from '../core/archetypes';
import { specsOf, unlockedSpecs, unlockSpec } from '../core/specs';
import { RELICS } from '../content/relics';
import { unlockedRelics, unlockRelic } from '../core/relics';
import { relicIcon } from '../gfx/relicUi';
import { t } from '../i18n';
import { ACHIEVEMENTS } from '../content/achievements';
import { emptyStats, favoriteArch } from '../core/achievements';

export class FameScene extends Phaser.Scene {
  private faction: Faction = 'menschen';
  private tab: 'banner' | 'boni' | 'relikte' | 'richtungen' | 'erfolge' = 'banner';
  constructor() {
    super('Fame');
  }

  init(data: { faction?: Faction }) {
    this.faction = data?.faction ?? 'menschen';
  }

  create() {
    sfx.music('main');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.image(0, 0, ensureHallBackdrop(this)).setOrigin(0).setDepth(-40000);
    // Fackeln an den Säulen
    for (const x of [W / 4 - 60, (W * 3) / 4 + 60]) {
      const glow = this.add
        .image(x, 52, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xff9a40)
        .setScale(4, 6)
        .setAlpha(0.35)
        .setDepth(-39000);
      this.tweens.add({ targets: glow, alpha: 0.22, duration: 180 + (x % 90), yoyo: true, repeat: -1 });
      this.add
        .particles(x, 46, 'fire', {
          lifespan: { min: 250, max: 550 },
          speedY: { min: -45, max: -20 },
          speedX: { min: -6, max: 6 },
          scale: { start: 0.7, end: 0 },
          frequency: 50,
          blendMode: 'ADD',
        })
        .setDepth(-38999);
      this.add.rectangle(x, 58, 6, 22, 0x3a2614).setDepth(-38998);
    }
    this.add
      .particles(0, 0, 'dust', {
        x: { min: 0, max: W },
        y: { min: 0, max: H },
        lifespan: 8000,
        speedX: { min: -4, max: 4 },
        speedY: { min: 2, max: 8 },
        scale: { start: 0.3, end: 0.6 },
        alpha: { start: 0, end: 0.35, ease: 'Sine.easeInOut' },
        frequency: 300,
        tint: 0xffd0a0,
      })
      .setDepth(-38000);
    menuButton(this, W - 34, 34, MOBILE ? 48 : 40);
    this.draw();
  }

  private objs: Phaser.GameObjects.GameObject[] = [];
  /** Aufgeschlagene Seite im Reiter Banner. */
  private bannerPage = 0;

  private draw() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.objs.push(o);
      return o;
    };
    const f = this.faction;
    const p = loadProfile();
    const fame = p.fame?.[f] ?? 0;
    const have = new Set<string>(unlockedBanners(f));
    add(title(this, W / 2, 34, t('fame.title', { faction: factionName(f) }), 32, COLOR.gold).setOrigin(0.5));
    add(
      text(
        this,
        W / 2,
        68,
        this.tab === 'banner'
          ? t('fame.bannerInfo', { n: fame })
          : this.tab === 'boni'
            ? t('fame.bonusInfo', { n: fame })
            : this.tab === 'relikte'
              ? t('fame.relicInfo', { n: fame })
              : this.tab === 'richtungen'
                ? t('fame.specInfo', { n: fame })
                : t('fame.achInfo', { n: p.achievements?.length ?? 0, m: ACHIEVEMENTS.length }),
        MOBILE ? 18 : 16,
        COLOR.text,
      ).setOrigin(0.5),
    );
    const tabKey = {
      banner: 'fame.tabBanner',
      boni: 'fame.tabBonus',
      relikte: 'fame.tabRelic',
      richtungen: 'fame.tabSpec',
      erfolge: 'fame.tabAch',
    };
    (['banner', 'boni', 'relikte', 'richtungen', 'erfolge'] as const).forEach((tb, i) => {
      const b = button(
        this,
        W / 2 + (i - 2) * 226,
        106,
        214,
        MOBILE ? 40 : 34,
        t(tabKey[tb]),
        () => {
          if (this.tab === tb) return;
          this.tab = tb;
          sfx.play('click');
          this.draw();
        },
        { size: 16 },
      );
      b.setActive(this.tab === tb);
      add(b.container);
    });
    const cols = 2;
    const CW = 600;
    const CH = MOBILE ? 66 : 62;
    const x0 = W / 2 - CW - 10;
    const y0 = 132;
    if (this.tab === 'erfolge') {
      // Erfolge links in zwei Spalten, Statistik rechts
      const got = new Set(p.achievements ?? []);
      const AW = 380;
      const AH = 52;
      ACHIEVEMENTS.forEach((a, k) => {
        const x = x0 + (k % 2) * (AW + 12);
        const y = y0 + Math.floor(k / 2) * (AH + 4);
        const own = got.has(a.id);
        add(panel(this, x, y, AW, AH, own ? 0.82 : 0.6));
        add(text(this, x + 22, y + AH / 2, own ? '★' : '☆', 22, own ? COLOR.gold : COLOR.dim).setOrigin(0.5));
        const nm = add(title(this, x + 42, y + 5, t(`achievement.${a.id}.name`), 16, own ? COLOR.gold : COLOR.text));
        fitBox(nm, AW - 52, 24);
        if (nm.displayWidth > AW - 52) nm.setScale((AW - 52) / nm.width);
        const ds = add(text(this, x + 42, y + 27, t(`achievement.${a.id}.desc`, { n: a.n ?? 0 }), 13, own ? COLOR.text : COLOR.dim));
        fitBox(ds, AW - 52, 22);
        if (ds.displayWidth > AW - 52) ds.setScale((AW - 52) / ds.width);
      });
      const s = p.stats ?? emptyStats();
      const sx = x0 + 2 * (AW + 12) + 8;
      const SW = W - sx - (W / 2 - CW - 10);
      add(panel(this, sx, y0, SW, 300, 0.85));
      add(title(this, sx + SW / 2, y0 + 24, t('fame.stats'), 20, COLOR.gold).setOrigin(0.5));
      const fav = favoriteArch(s);
      const rows: [string, string][] = [
        [t('fame.stat.battles'), String(s.battles)],
        [t('fame.stat.wonLost'), `${s.won} / ${s.lost}`],
        [t('fame.stat.kills'), String(s.kills)],
        [t('fame.stat.fallen'), String(s.fallen)],
        [t('fame.stat.dealt'), String(s.dealt)],
        [t('fame.stat.favorite'), fav ? archName(fav, f) : '–'],
      ];
      rows.forEach(([k, v], i) => {
        const y = y0 + 64 + i * 36;
        add(text(this, sx + 20, y, k, 16, COLOR.text).setOrigin(0, 0.5));
        const val = add(title(this, sx + SW - 20, y, v, 17, COLOR.gold).setOrigin(1, 0.5));
        if (val.width > SW / 2) val.setScale(SW / 2 / val.width);
      });
    } else if (this.tab === 'richtungen') {
      // Je Truppart eine Reihe: Name links, die zwei Richtungen rechts daneben
      const haveS = new Set(unlockedSpecs(f));
      const RH = MOBILE ? 52 : 50;
      const LW = 170;
      const SW = (2 * CW + 20 - LW - 20) / 2;
      ARCHETYPES.forEach((a, row) => {
        const y = y0 + row * (RH + 4);
        const an = add(title(this, x0 + LW - 8, y + RH / 2, archName(a.id, f), 16, COLOR.gold).setOrigin(1, 0.5));
        an.setScale(Math.min(1, (LW - 8) / an.width));
        specsOf(a.id).forEach((sp, k) => {
          const x = x0 + LW + k * (SW + 10);
          const own = haveS.has(sp.id);
          add(panel(this, x, y, SW, RH, own ? 0.8 : 0.66));
          const room = SW - 160;
          const nm = add(title(this, x + 12, y + 4, specName(sp.id), 16, own ? COLOR.gold : COLOR.text));
          if (nm.width > room) nm.setScale(room / nm.width);
          const tx = add(text(this, x + 12, y + 26, specText(sp.id), 13, COLOR.dim));
          if (tx.width > room) tx.setScale(room / tx.width);
          if (own) add(text(this, x + SW - 14, y + RH / 2, t('fame.unlocked'), 15, '#9fd27a', { fontStyle: 'italic' }).setOrigin(1, 0.5));
          else {
            const btn = button(
              this,
              x + SW - 76,
              y + RH / 2,
              136,
              MOBILE ? 44 : 36,
              t('fame.cost', { n: sp.fame }),
              () => {
                if (unlockSpec(f, sp.id)) {
                  sfx.play('pick');
                  this.draw();
                }
              },
              { size: 15, primary: fame >= sp.fame },
            );
            btn.setEnabled(fame >= sp.fame);
            add(btn.container);
          }
        });
      });
    } else if (this.tab === 'relikte') {
      const haveR = new Set(unlockedRelics(f));
      RELICS.forEach((r, k) => {
        const x = x0 + (k % cols) * (CW + 20);
        const y = y0 + Math.floor(k / cols) * (CH + 6);
        const own = r.fame === 0 || haveR.has(r.id);
        add(panel(this, x, y, CW, CH, own ? 0.8 : 0.66));
        add(relicIcon(this, x + 8 + (CH - 12) / 2, y + CH / 2, CH - 12, r.id, !own).setDepth(DEPTH_UI + 2));
        const room = CW - 250;
        const nm = add(title(this, x + CH + 6, y + 6, relicName(r.id), 17, own ? COLOR.gold : COLOR.text));
        fitBox(nm, room, 26);
        if (nm.displayWidth > room) nm.setScale(room / nm.width);
        const tx = add(text(this, x + CH + 6, y + 29, relicText(r.id), 14, COLOR.dim, { wordWrap: { width: room }, lineSpacing: -3 }));
        fitBox(tx, room, CH - 30, 0.55);
        if (own)
          add(
            text(this, x + CW - 20, y + CH / 2, t(r.fame === 0 ? 'fame.freeFromStart' : 'fame.unlocked'), 16, '#9fd27a', {
              fontStyle: 'italic',
            }).setOrigin(1, 0.5),
          );
        else {
          const btn = button(
            this,
            x + CW - 86,
            y + CH / 2,
            150,
            MOBILE ? 52 : 40,
            t('fame.cost', { n: r.fame }),
            () => {
              if (unlockRelic(f, r.id)) {
                sfx.play('pick');
                this.draw();
              }
            },
            { size: 16, primary: fame >= r.fame },
          );
          btn.setEnabled(fame >= r.fame);
          add(btn.container);
        }
      });
    } else if (this.tab === 'boni') {
      const haveB = new Set(unlockedBonuses(f));
      HERO_BONUSES.forEach((b, k) => {
        const x = x0 + (k % cols) * (CW + 20);
        const y = y0 + Math.floor(k / cols) * (CH + 6);
        const own = b.fame === 0 || haveB.has(b.id);
        add(panel(this, x, y, CW, CH, own ? 0.8 : 0.66));
        const name = add(title(this, x + 20, y + CH / 2, bonusText(b.id), 18, own ? COLOR.gold : COLOR.text).setOrigin(0, 0.5));
        // lange Texte brechen um, damit sie nicht unter Knopf oder Vermerk laufen
        const room = CW - 200;
        if (name.width > room) name.setFontSize(16).setLineSpacing(-3).setWordWrapWidth(room);
        if (name.height > CH - 8) name.setScale((CH - 8) / name.height);
        if (own)
          add(
            text(this, x + CW - 20, y + CH / 2, t(b.fame === 0 ? 'fame.freeFromStart' : 'fame.unlocked'), 16, '#9fd27a', {
              fontStyle: 'italic',
            }).setOrigin(1, 0.5),
          );
        else {
          const btn = button(
            this,
            x + CW - 86,
            y + CH / 2,
            150,
            MOBILE ? 52 : 40,
            t('fame.cost', { n: b.fame }),
            () => {
              if (unlockHeroBonus(f, b.id)) {
                sfx.play('pick');
                this.draw();
              }
            },
            { size: 16, primary: fame >= b.fame },
          );
          btn.setEnabled(fame >= b.fame);
          add(btn.container);
        }
      });
    } else {
      // Banner seitenweise: 7 Reihen zu 2 je Seite
      const per = cols * 7;
      const pages = Math.ceil(BANNER_IDS.length / per);
      this.bannerPage = Math.min(this.bannerPage, pages - 1);
      if (pages > 1) {
        const turn = (d: number) => () => {
          this.bannerPage = (this.bannerPage + d + pages) % pages;
          sfx.play('click');
          this.draw();
        };
        add(button(this, W / 2 - 190, H - 40, 56, 50, '◂', turn(-1), { size: 22 }).container);
        add(button(this, W / 2 + 190, H - 40, 56, 50, '▸', turn(1), { size: 22 }).container);
        add(text(this, W / 2 - 236, H - 40, t('fame.page', { n: this.bannerPage + 1, m: pages }), 16, COLOR.text).setOrigin(1, 0.5));
      }
      BANNER_IDS.slice(this.bannerPage * per, (this.bannerPage + 1) * per).forEach((id, k) => {
        const b = BANNERS[id];
        const x = x0 + (k % cols) * (CW + 20);
        const y = y0 + Math.floor(k / cols) * (CH + 6);
        const own = have.has(id);
        add(panel(this, x, y, CW, CH, own ? 0.8 : 0.66));
        const ban = add(
          this.add
            .image(x + 8, y + 2, ensureHallBanner(this, id, b.color, !own))
            .setOrigin(0)
            .setScale((0.78 * CH) / 70)
            .setDepth(DEPTH_UI + 2),
        );
        if (own) this.tweens.add({ targets: ban, angle: 1.5, duration: 1800 + k * 70, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        const room = CW - 250;
        const nm = add(title(this, x + 70, y + 6, bannerName(b.id), 17, own ? COLOR.gold : COLOR.text));
        fitBox(nm, room, 26);
        if (nm.displayWidth > room) nm.setScale(room / nm.width);
        const tx = add(text(this, x + 70, y + 29, bannerText(b.id), 14, COLOR.dim, { wordWrap: { width: room }, lineSpacing: -3 }));
        fitBox(tx, room, CH - 30, 0.55);
        if (own) add(text(this, x + CW - 20, y + CH / 2, t('fame.unlocked'), 16, '#9fd27a', { fontStyle: 'italic' }).setOrigin(1, 0.5));
        else {
          const btn = button(
            this,
            x + CW - 86,
            y + CH / 2,
            150,
            MOBILE ? 52 : 40,
            t('fame.cost', { n: b.fame }),
            () => {
              if (unlockBanner(f, id)) {
                sfx.play('pick');
                this.draw();
              }
            },
            { size: 16, primary: fame >= b.fame },
          );
          btn.setEnabled(fame >= b.fame);
          add(btn.container);
        }
      });
    }
    const back = button(this, W / 2, H - 40, 240, 50, t('common.back'), () => fadeTo(this, 'Menu'), { size: 18 });
    add(back.container);
  }
}
