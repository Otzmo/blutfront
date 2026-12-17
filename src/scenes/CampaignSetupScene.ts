// Kampagne: Anführer und Rivalen wählen.
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureMenuBackdrop } from '../gfx/menuArt';
import { ensureMedallion, ensureMedallionBg, ensureParchment, ensureSeal } from '../gfx/sceneArt';
import { helpButton } from '../gfx/help';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, FONT_TITLE, soundButton, text, title } from '../gfx/ui';
import { ensureUnitTexture } from '../gfx/unitArt';
import { archetypeById, commandersOf, newCampaign, type CommanderDef } from '../game/campaign';
import { clearRun, saveRun, setMode, type CommanderId } from '../game/run';
import { CONDITIONS, BANNERS } from '../sim/effects';
import { otherFaction, type Faction } from '../sim/units';

export class CampaignSetupScene extends Phaser.Scene {
  private leader: CommanderId = 'anselm';
  private rival: CommanderId = 'murgash';
  private faction: Faction = 'menschen';

  constructor() { super('CampaignSetup'); }

  init(data: { faction?: Faction }) {
    this.faction = data?.faction ?? 'menschen';
    this.leader = commandersOf(this.faction)[0].id;
    this.rival = commandersOf(otherFaction(this.faction))[0].id;
  }

  create() {
    const own = this.faction;
    const foe = otherFaction(own);
    sfx.music('menu');
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.add.image(0, 0, ensureMenuBackdrop(this)).setOrigin(0).setDepth(-40000);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.5).setOrigin(0).setDepth(-39000);
    this.add.particles(0, 0, 'ember', {
      x: { min: 0, max: W }, y: H + 10, lifespan: { min: 6000, max: 10000 }, speedY: { min: -60, max: -25 }, speedX: { min: -10, max: 20 },
      scale: { start: 1, end: 0.2 }, alpha: { start: 0.9, end: 0 }, frequency: 160, blendMode: 'ADD',
    }).setDepth(-38000);
    soundButton(this, 32, 32);
    helpButton(this, 72, 32, 30);
    title(this, W / 2, 34, own === 'menschen' ? 'Kampagne der Menschen' : 'Kampagne der Orks', 34, COLOR.gold).setOrigin(0.5);
    text(this, W / 2, 66, own === 'menschen'
      ? 'Die Orks brechen über die Grenzmark herein. Wirf sie zurück und trage den Krieg in die Aschberge.'
      : 'Die Clans sammeln sich in den Aschbergen. Brich durch das Schwarzmoor und brenne die Grenzmark nieder.', 17, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    const CW = 380;
    const CH = 206;
    const xs = [W / 2 - CW * 1.5 - 20, W / 2 - CW / 2, W / 2 + CW / 2 + 20];
    const INK = '#2a1a0e';
    const parch = ensureParchment(this, CW, CH, 3);
    const row = (label: string, y: number, defs: CommanderDef[], faction: Faction, get: () => string, set: (id: string) => void) => {
      title(this, xs[0], y - 30, label, 20, COLOR.text);
      const enemy = faction === foe;
      const frames: Phaser.GameObjects.Graphics[] = [];
      const papers: Phaser.GameObjects.Image[] = [];
      const seals: Phaser.GameObjects.Image[] = [];
      const redraw = () => defs.forEach((d, i) => {
        const g = frames[i];
        const on = d.id === get();
        g.clear();
        if (on) g.lineStyle(3, enemy ? 0xd0483a : COLOR.goldHex, 1).strokeRoundedRect(xs[i] - 4, y - 4, CW + 8, CH + 8, 6);
        papers[i].setTint(on ? 0xffffff : 0xa89880);
        seals[i].setVisible(on);
        if (on) { seals[i].setScale(1.6).setAlpha(0); this.tweens.add({ targets: seals[i], scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' }); }
      });
      defs.forEach((d, i) => {
        const x = xs[i];
        papers.push(this.add.image(x, y, parch).setOrigin(0).setDepth(DEPTH_UI));
        frames.push(this.add.graphics().setDepth(DEPTH_UI + 1));
        const a = archetypeById(d.arch)!;
        // großes Bildnis im Medaillon
        const mx = x + 64;
        const my = y + 64;
        this.add.image(mx, my, ensureMedallionBg(this, enemy)).setDepth(DEPTH_UI + 1.5);
        const img = this.add.image(mx, y + 150, ensureUnitTexture(this, faction, a.unit)).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2)
          .setScale(a.unit.base === 'fuss' ? 1.9 : 1.45).setFlipX(enemy);
        const mask = this.make.graphics({}, false).fillCircle(mx, my, 37);
        img.setMask(mask.createGeometryMask());
        this.add.image(mx, my, ensureMedallion(this, enemy)).setDepth(DEPTH_UI + 2.5);
        const nameCol = enemy ? '#7a1a10' : '#4a2a0a';
        text(this, x + 122, y + 12, d.name, d.name.length > 22 ? 15 : 17, nameCol, { fontFamily: FONT_TITLE, fontStyle: '700', wordWrap: { width: CW - 136 } });
        text(this, x + 122, y + 54, `${d.style} · Trupp: ${a.name[faction]}`, 13, '#5a4028', { wordWrap: { width: CW - 136 } });
        text(this, x + 122, y + 74, d.desc, 13, INK, { wordWrap: { width: CW - 136 }, fontStyle: 'italic' });
        d.bonuses.forEach((b, k) => text(this, x + 18, y + 128 + k * 19, `• ${b.text}`, 15, '#2e5a14'));
        if (enemy) text(this, x + 18, y + CH - 24, `Bossschlacht: ${CONDITIONS[d.weather].name}, ${BANNERS[d.banner].name}`, 13, '#5a4028', { fontStyle: 'italic' });
        seals.push(this.add.image(x + CW - 30, y + CH - 30, ensureSeal(this, enemy ? 0x8a1a12 : 0x9a2018)).setDepth(DEPTH_UI + 3).setVisible(false));
        const zone = this.add.zone(x, y, CW, CH).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
        zone.on('pointerup', () => {
          set(d.id);
          redraw();
          sfx.play('click');
        });
      });
      redraw();
    };
    row('Dein Anführer', 128, commandersOf(own), own, () => this.leader, (id) => { this.leader = id as CommanderId; });
    row('Dein Rivale', 384, commandersOf(foe), foe, () => this.rival, (id) => { this.rival = id as CommanderId; });
    text(this, W / 2, 606, 'Der Anführer kämpft in jeder Schlacht mit und darf nicht fallen. Der Rivale stellt sich dir am Ende jeder Region.', 15, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    button(this, W / 2 - 170, H - 56, 220, 50, 'Zurück', () => fadeTo(this, 'Menu'), { size: 18 });
    button(this, W / 2 + 130, H - 56, 300, 50, 'Feldzug beginnen', () => {
      setMode('kampagne');
      clearRun();
      saveRun(newCampaign(this.leader, this.rival));
      fadeTo(this, 'Map');
    }, { primary: true, size: 20 });
  }
}
