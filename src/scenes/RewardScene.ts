import Phaser from 'phaser';
import { drawField, DEPTH_UI } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { COLOR, fadeTo, text, title } from '../gfx/ui';
import { UNITS } from '../sim/units';
import { applyReward, rewardText, rewardTitle, rollRewards, type Reward } from '../game/rewards';
import { autoPlace } from '../game/autoplace';
import { isBoss, loadRun, saveRun } from '../game/run';

const CARD_W = 300;
const CARD_H = 380;

export class RewardScene extends Phaser.Scene {
  constructor() { super('Reward'); }

  create() {
    const run = loadRun();
    if (!run) { this.scene.start('Menu'); return; }
    if (!run.pendingRewards) { run.pendingRewards = rollRewards(run); saveRun(run); }
    this.cameras.main.fadeIn(300, 0, 0, 0);
    drawField(this, { dim: 0.6 });

    const boss = isBoss(run.wave - 1);
    title(this, W / 2, 70, boss ? 'Der Feldherr ist gefallen!' : 'Wähle deine Beute', 40).setOrigin(0.5);
    text(this, W / 2, 118, boss ? 'Doppelte Beute für den Sieg über die Vorhut.' : `Welle ${run.wave - 1} geschlagen. Eine Belohnung darfst du behalten.`, 19, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    let picked = false;
    run.pendingRewards.forEach((r: Reward, i: number) => {
      const x = W / 2 + (i - 1) * (CARD_W + 30);
      const y = 390;
      const c = this.add.container(x, y).setDepth(DEPTH_UI + 5);
      const g = this.add.graphics();
      const draw = (hover: boolean) => {
        g.clear();
        g.fillStyle(hover ? 0x241a16 : 0x140f0e, 0.96).fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 8);
        g.lineStyle(hover ? 3 : 2, hover ? 0xe0bc72 : (r.type === 'squad' ? COLOR.panelEdge : 0x6a2a1e), 1)
          .strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 8);
      };
      draw(false);
      const tag = this.add.text(0, -CARD_H / 2 + 18, r.type === 'squad' ? 'NEUE TRUPPEN' : 'VERBESSERUNG', {
        fontFamily: 'Cinzel, serif', fontSize: '13px', fontStyle: '700', color: r.type === 'squad' ? COLOR.gold : '#d06a4a',
      }).setOrigin(0.5);
      const img = this.add.image(0, -32, r.kind).setOrigin(0.5, 1);
      img.setScale(Math.min(2.2, 112 / img.height, 190 / img.width));
      const extra: Phaser.GameObjects.Image[] = [];
      if (r.type === 'squad' && r.count > 1) {
        const img2 = this.add.image(40, -24, r.kind).setOrigin(0.5, 1).setScale(img.scale * 0.8).setAlpha(0.8);
        extra.push(img2);
      }
      const t1 = this.add.text(0, -16, rewardTitle(r), {
        fontFamily: 'Cinzel, serif', fontSize: '21px', fontStyle: '700', color: COLOR.text, align: 'center', wordWrap: { width: CARD_W - 30 },
      }).setOrigin(0.5, 0);
      const t2 = this.add.text(0, 26, rewardText(r), {
        fontFamily: '"EB Garamond", Georgia, serif', fontSize: '17px', color: COLOR.dim, align: 'center', wordWrap: { width: CARD_W - 36 },
      }).setOrigin(0.5, 0);
      const owned = run.squads.filter((s) => s.kind === r.kind).length;
      const t3 = this.add.text(0, CARD_H / 2 - 30, `Im Heer: ${owned} Trupp${owned === 1 ? '' : 's'} ${UNITS[r.kind].name}`, {
        fontFamily: '"EB Garamond", Georgia, serif', fontSize: '14px', color: owned ? COLOR.good : '#6a6058',
      }).setOrigin(0.5);
      c.add([g, tag, ...extra, img, t1, t2, t3]);
      c.setAlpha(0).setY(y + 30);
      this.tweens.add({ targets: c, alpha: 1, y, duration: 350, delay: 120 * i, ease: 'Quad.easeOut' });
      const zone = this.add.zone(0, 0, CARD_W, CARD_H).setInteractive({ useHandCursor: true });
      c.add(zone);
      zone.on('pointerover', () => { draw(true); this.tweens.add({ targets: c, scale: 1.03, duration: 120 }); });
      zone.on('pointerout', () => { draw(false); this.tweens.add({ targets: c, scale: 1, duration: 120 }); });
      zone.on('pointerup', () => {
        if (picked) return;
        picked = true;
        applyReward(run, r);
        run.pendingRewards = null;
        autoPlace(run); // neue Trupps automatisch einreihen, alte bleiben stehen
        saveRun(run);
        this.cameras.main.flash(200, 120, 90, 40);
        fadeTo(this, 'Deploy');
      });
    });

    text(this, W / 2, H - 30, 'Neue Trupps werden automatisch aufgestellt und lassen sich vor der nächsten Welle umstellen.', 15, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
  }
}
