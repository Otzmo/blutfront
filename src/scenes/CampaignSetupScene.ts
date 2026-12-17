// Kampagne: Anführer und Rivalen wählen.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI, drawField } from '../gfx/field';
import { helpButton } from '../gfx/help';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, soundButton, text, title } from '../gfx/ui';
import { ensureUnitTexture } from '../gfx/unitArt';
import { archetypeById, LEADERS, newCampaign, RIVALS, type CommanderDef } from '../game/campaign';
import { clearRun, saveRun, setMode, type LeaderId, type RivalId } from '../game/run';
import type { Faction } from '../sim/units';

export class CampaignSetupScene extends Phaser.Scene {
  private leader: LeaderId = 'anselm';
  private rival: RivalId = 'murgash';

  constructor() { super('CampaignSetup'); }

  create() {
    sfx.music('menu');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    drawField(this, { dim: 0.7 });
    soundButton(this, 32, 32);
    helpButton(this, 72, 32, 30);
    title(this, W / 2, 34, 'Kampagne der Menschen', 34, COLOR.gold).setOrigin(0.5);
    text(this, W / 2, 66, 'Die Orks brechen über die Grenzmark herein. Wirf sie zurück und trage den Krieg in die Aschberge.', 17, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    const CW = 380;
    const CH = 196;
    const xs = [W / 2 - CW * 1.5 - 20, W / 2 - CW / 2, W / 2 + CW / 2 + 20];
    const row = (label: string, y: number, defs: CommanderDef[], faction: Faction, get: () => string, set: (id: string) => void) => {
      title(this, xs[0], y - 30, label, 20, COLOR.text);
      const frames: Phaser.GameObjects.Graphics[] = [];
      const redraw = () => defs.forEach((d, i) => {
        const g = frames[i];
        g.clear();
        if (d.id === get()) g.lineStyle(3, faction === 'menschen' ? COLOR.goldHex : 0xd0483a, 1).strokeRoundedRect(xs[i] - 3, y - 3, CW + 6, CH + 6, 8);
      });
      defs.forEach((d, i) => {
        const x = xs[i];
        panel(this, x, y, CW, CH, 0.92);
        frames.push(this.add.graphics().setDepth(DEPTH_UI + 1));
        const a = archetypeById(d.arch)!;
        const img = this.add.image(x + 46, y + 92, ensureUnitTexture(this, faction, a.unit)).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
        img.setScale(Math.min(1.3, 76 / img.height, 70 / img.width));
        if (!d.available) img.setAlpha(0.35);
        const nameCol = d.available ? (faction === 'menschen' ? COLOR.gold : '#e0a090') : COLOR.dim;
        title(this, x + 92, y + 12, d.name, d.name.length > 22 ? 15 : 17, nameCol).setWordWrapWidth(CW - 104);
        text(this, x + 92, y + 56, `${d.style} · Trupp: ${a.name[faction]}`, 14, COLOR.dim);
        text(this, x + 16, y + 100, d.desc, 14, d.available ? COLOR.text : COLOR.dim, { wordWrap: { width: CW - 32 }, fontStyle: 'italic' });
        d.bonuses.forEach((b, k) => text(this, x + 16, y + 142 + k * 20, `• ${b.text}`, 15, d.available ? '#9fd27a' : COLOR.dim));
        if (!d.available) text(this, x + CW - 14, y + CH - 12, 'folgt', 15, COLOR.bad, { fontStyle: 'italic' }).setOrigin(1, 1);
        const zone = this.add.zone(x, y, CW, CH).setOrigin(0).setInteractive({ useHandCursor: d.available }).setDepth(DEPTH_UI + 3);
        zone.on('pointerup', () => {
          if (!d.available) return;
          set(d.id);
          redraw();
          sfx.play('click');
        });
      });
      redraw();
    };
    row('Dein Anführer', 128, Object.values(LEADERS), 'menschen', () => this.leader, (id) => { this.leader = id as LeaderId; });
    row('Dein Rivale', 384, Object.values(RIVALS), 'orks', () => this.rival, (id) => { this.rival = id as RivalId; });
    text(this, W / 2, 594, 'Der Anführer kämpft in jeder Schlacht mit und darf nicht fallen. Der Rivale stellt sich dir am Ende jeder Region.', 15, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    button(this, W / 2 - 170, H - 56, 220, 50, 'Zurück', () => fadeTo(this, 'Menu'), { size: 18 });
    button(this, W / 2 + 130, H - 56, 300, 50, 'Feldzug beginnen', () => {
      setMode('kampagne');
      clearRun();
      saveRun(newCampaign(this.leader, this.rival));
      fadeTo(this, 'Map');
    }, { primary: true, size: 20 });
  }
}
