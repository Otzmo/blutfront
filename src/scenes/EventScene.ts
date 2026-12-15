import Phaser from 'phaser';
import { drawField, DEPTH_UI } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, text, title, soundButton } from '../gfx/ui';
import { eventById, eventOptions } from '../game/events';
import { autoPlace } from '../game/autoplace';
import { loadRun, saveRun } from '../game/run';
import { sfx } from '../audio/sfx';

const OPT_W = 420;
const OPT_H = 150;

/** Zufallsereignis zwischen zwei Wellen. */
export class EventScene extends Phaser.Scene {
  constructor() { super('Event'); }

  create() {
    sfx.music('menu');
    soundButton(this, 32, 32);
    const run = loadRun();
    const ev = run?.pendingEvent ? eventById(run.pendingEvent) : undefined;
    if (!run || !ev) {
      if (run) { run.pendingEvent = null; saveRun(run); }
      this.scene.start(run ? 'Deploy' : 'Menu');
      return;
    }
    this.cameras.main.fadeIn(400, 0, 0, 0);
    drawField(this, { dim: 0.72 });

    text(this, W / 2, 56, 'EREIGNIS', 14, COLOR.blood, { fontFamily: 'Cinzel, serif', fontStyle: '700' }).setOrigin(0.5);
    title(this, W / 2, 96, ev.title, 40).setOrigin(0.5);
    panel(this, W / 2 - 420, 140, 840, 130, 0.8);
    text(this, W / 2, 205, ev.text, 20, COLOR.text, { align: 'center', wordWrap: { width: 780 }, fontStyle: 'italic' }).setOrigin(0.5);

    const options = eventOptions(run, ev);
    const items: Phaser.GameObjects.Container[] = [];
    let chosen = false;
    options.forEach((o, i) => {
      const x = W / 2 + (i - (options.length - 1) / 2) * (OPT_W + 30);
      const y = 400;
      const c = this.add.container(x, y).setDepth(DEPTH_UI + 5);
      const g = this.add.graphics();
      const draw = (hover: boolean) => {
        g.clear();
        g.fillStyle(hover ? 0x241a16 : 0x140f0e, 0.96).fillRoundedRect(-OPT_W / 2, -OPT_H / 2, OPT_W, OPT_H, 8);
        g.lineStyle(hover ? 3 : 2, hover ? 0xe0bc72 : COLOR.panelEdge, 1).strokeRoundedRect(-OPT_W / 2, -OPT_H / 2, OPT_W, OPT_H, 8);
      };
      draw(false);
      const t1 = this.add.text(0, -OPT_H / 2 + 16, o.label, {
        fontFamily: 'Cinzel, serif', fontSize: '22px', fontStyle: '700', color: COLOR.gold,
      }).setOrigin(0.5, 0);
      const t2 = this.add.text(0, -OPT_H / 2 + 54, o.desc, {
        fontFamily: '"EB Garamond", Georgia, serif', fontSize: '17px', color: COLOR.text, align: 'center', wordWrap: { width: OPT_W - 40 },
      }).setOrigin(0.5, 0);
      const zone = this.add.zone(0, 0, OPT_W, OPT_H).setInteractive({ useHandCursor: true });
      c.add([g, t1, t2, zone]);
      c.setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 400, delay: 300 + 150 * i });
      items.push(c);
      zone.on('pointerover', () => { if (!chosen) draw(true); });
      zone.on('pointerout', () => draw(false));
      zone.on('pointerup', () => {
        if (chosen) return;
        chosen = true;
        const result = o.apply(run);
        run.pendingEvent = null;
        autoPlace(run);
        saveRun(run);
        sfx.play('pick');
        items.forEach((it, j) => this.tweens.add({ targets: it, alpha: j === i ? 0.9 : 0.15, duration: 250 }));
        const r = text(this, W / 2, 530, result, 21, COLOR.text, { align: 'center', wordWrap: { width: 800 }, fontStyle: 'italic' }).setOrigin(0.5).setAlpha(0);
        this.tweens.add({ targets: r, alpha: 1, duration: 400 });
        button(this, W / 2, 610, 240, 48, 'Weiter', () => fadeTo(this, 'Deploy'), { primary: true, size: 20 });
      });
    });

    text(this, W / 2, H - 30, 'Die Wahl ist endgültig.', 15, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
  }
}
