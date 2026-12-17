// Ruhmeshalle: Banner mit Ruhm freischalten (je Fraktion).
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawFlag } from '../gfx/campaignMarks';
import { DEPTH_UI, drawField } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { MOBILE } from '../gfx/mobile';
import { button, COLOR, fadeTo, panel, soundButton, text, title } from '../gfx/ui';
import { unlockBanner } from '../game/campaign';
import { loadProfile } from '../game/run';
import { BANNER_IDS, BANNERS } from '../sim/effects';
import { FACTION_NAMES, type Faction } from '../sim/units';

export class FameScene extends Phaser.Scene {
  private faction: Faction = 'menschen';
  constructor() { super('Fame'); }

  init(data: { faction?: Faction }) { this.faction = data?.faction ?? 'menschen'; }

  create() {
    sfx.music('menu');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    drawField(this, { dim: 0.75 });
    soundButton(this, 32, 32);
    this.draw();
  }

  private objs: Phaser.GameObjects.GameObject[] = [];

  private draw() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { this.objs.push(o); return o; };
    const f = this.faction;
    const p = loadProfile();
    const fame = p.fame?.[f] ?? 0;
    const have = new Set(p.banners?.[f] ?? []);
    add(title(this, W / 2, 34, `Ruhmeshalle der ${FACTION_NAMES[f]}`, 32, COLOR.gold).setOrigin(0.5));
    add(text(this, W / 2, 68, `Ruhm: ${fame} · Freigeschaltete Banner kann man in der Kampagne erbeuten (schwere Schlachten und Bosse).`, MOBILE ? 18 : 16, COLOR.text).setOrigin(0.5));
    const cols = 2;
    const CW = 600;
    const CH = MOBILE ? 72 : 70;
    const x0 = W / 2 - CW - 10;
    const y0 = 96;
    BANNER_IDS.forEach((id, k) => {
      const b = BANNERS[id];
      const x = x0 + (k % cols) * (CW + 20);
      const y = y0 + Math.floor(k / cols) * (CH + 6);
      const own = have.has(id);
      add(panel(this, x, y, CW, CH, own ? 0.95 : 0.85));
      const g = add(this.add.graphics().setDepth(DEPTH_UI + 2));
      drawFlag(g, x + 26, y + CH - 12, b.color, 46);
      add(title(this, x + 70, y + 8, b.name, 17, own ? COLOR.gold : COLOR.text));
      add(text(this, x + 70, y + 32, b.text, 14, COLOR.dim, { wordWrap: { width: CW - 250 } }));
      if (own) add(text(this, x + CW - 20, y + CH / 2, 'freigeschaltet', 16, '#9fd27a', { fontStyle: 'italic' }).setOrigin(1, 0.5));
      else {
        const btn = button(this, x + CW - 86, y + CH / 2, 150, MOBILE ? 52 : 40, `${b.fame} Ruhm`, () => {
          if (unlockBanner(f, id)) { sfx.play('pick'); this.draw(); }
        }, { size: 16, primary: fame >= b.fame });
        btn.setEnabled(fame >= b.fame);
        add(btn.container);
      }
    });
    const back = button(this, W / 2, H - 40, 240, 50, 'Zurück', () => fadeTo(this, 'Menu'), { size: 18 });
    add(back.container);
  }
}
