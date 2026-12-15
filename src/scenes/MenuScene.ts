import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawField, DEPTH_UI } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, text, title, type Button, soundButton } from '../gfx/ui';
import { squadImages } from '../gfx/units';
import { FACTION_NAMES, FACTION_UNITS, UNITS, type Faction } from '../sim/units';
import { autoPlace } from '../game/autoplace';
import { clearRun, loadProfile, loadRun, MAX_DIFFICULTY, newRun, saveRun, TOTAL_WAVES } from '../game/run';

export const DIFFICULTY_NAMES = ['', 'Rekrut', 'Söldner', 'Veteran', 'Schlächter', 'Blutgott'];

const FACTION_TEXT: Record<Faction, string> = {
  menschen: 'Die letzten Fürstentümer, gehüllt in Stahl und Gebet.\nDisziplin, Armbrüste, Feuerpriester und schwere Reiterei.',
  orks: 'Die Horden aus den Aschebergen.\nÜbermacht, Blutschamanen, Wolfsreiter und Trolle.',
};

export class MenuScene extends Phaser.Scene {
  private faction: Faction = 'menschen';
  private difficulty = 1;

  constructor() { super('Menu'); }

  create() {
    sfx.music('menu');
    soundButton(this, 32, 32);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    drawField(this);
    // Zwei Heere stehen sich gegenüber
    for (const [kind, cx, cy] of [['h_halberd', 5, 9], ['h_halberd', 6, 9], ['h_knight', 3, 10], ['h_xbow', 5, 11], ['h_mortar', 7, 12]] as const) {
      squadImages(this, kind, cx, cy, 0, 0);
    }
    for (const [kind, cx, cy] of [['o_warrior', 7, 4], ['o_warrior', 8, 4], ['o_troll', 9, 3], ['o_thrower', 8, 2], ['o_wolf', 10, 4]] as const) {
      squadImages(this, kind, cx, cy, 0, 1);
    }
    this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setDepth(DEPTH_UI - 1);

    title(this, W / 2, 70, 'BLUTFRONT', 76, '#a3231a').setOrigin(0.5);
    text(this, W / 2, 128, 'Ein Feldzug in Asche und Eisen', 22, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    const profile = loadProfile();
    this.difficulty = Math.min(profile.unlocked, MAX_DIFFICULTY);

    // ---- Fraktionen ----
    const cards: Record<Faction, Phaser.GameObjects.Graphics> = {} as never;
    (['menschen', 'orks'] as Faction[]).forEach((f, idx) => {
      const x = idx === 0 ? 220 : 660;
      const y = 170;
      const w = 400;
      const h = 230;
      panel(this, x, y, w, h);
      const sel = this.add.graphics().setDepth(DEPTH_UI + 1);
      cards[f] = sel;
      title(this, x + w / 2, y + 26, FACTION_NAMES[f], 28, idx === 0 ? '#c8ccd2' : '#8fb05a').setOrigin(0.5);
      const nameLine = text(this, x + w / 2, y + 140, '', 14, COLOR.dim).setOrigin(0.5, 0);
      FACTION_UNITS[f].forEach((k, i) => {
        const ix = x + 45 + i * 62;
        const img = this.add.image(ix, y + 130, k).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
        img.setScale(Math.min(1, 66 / img.height, 60 / img.width));
        img.setInteractive({ useHandCursor: true });
        img.on('pointerover', () => nameLine.setText(UNITS[k].name).setColor(COLOR.text));
        img.on('pointerout', () => nameLine.setText('').setColor(COLOR.dim));
      });
      text(this, x + w / 2, y + 172, FACTION_TEXT[f], 15, COLOR.text, { align: 'center' }).setOrigin(0.5, 0);
      const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
      zone.on('pointerup', () => { this.faction = f; drawSel(); });
    });
    const drawSel = () => {
      (['menschen', 'orks'] as Faction[]).forEach((f, idx) => {
        const g = cards[f];
        g.clear();
        if (f === this.faction) {
          const x = idx === 0 ? 220 : 660;
          g.lineStyle(3, COLOR.goldHex, 1);
          g.strokeRoundedRect(x - 3, 167, 406, 236, 8);
        }
      });
    };
    drawSel();

    // ---- Schwierigkeit ----
    text(this, W / 2, 425, 'Schwierigkeit', 18, COLOR.gold, { fontFamily: 'Cinzel, serif' }).setOrigin(0.5);
    const diffLabel = text(this, W / 2, 500, '', 16, COLOR.dim).setOrigin(0.5);
    const diffBtns: Button[] = [];
    const refreshDiff = () => {
      diffBtns.forEach((b, i) => b.setActive(i + 1 === this.difficulty));
      diffLabel.setText(`${DIFFICULTY_NAMES[this.difficulty]}  ·  ${this.difficulty === 1 ? 'Für den Einstieg' : `Gegner +${(this.difficulty - 1) * 12}% stärker, wachsen schneller`}`);
    };
    for (let d = 1; d <= MAX_DIFFICULTY; d++) {
      const roman = ['I', 'II', 'III', 'IV', 'V'][d - 1];
      const b = button(this, W / 2 + (d - 3) * 62, 465, 52, 40, roman, () => { this.difficulty = d; refreshDiff(); });
      if (d > profile.unlocked) {
        b.setEnabled(false);
        this.add.image(W / 2 + (d - 3) * 62 + 18, 452, 'lock').setDepth(DEPTH_UI + 6).setScale(0.8);
      }
      diffBtns.push(b);
    }
    refreshDiff();

    // ---- Start ----
    const saved = loadRun();
    let confirm = false;
    const startBtn = button(this, W / 2, 565, 280, 50, 'Neuer Feldzug', () => {
      if (saved && !confirm) {
        confirm = true;
        startBtn.setLabel('Alten Feldzug verwerfen?');
        return;
      }
      clearRun();
      const run = newRun(this.faction, this.difficulty);
      autoPlace(run);
      saveRun(run);
      fadeTo(this, 'Deploy');
    }, { primary: true, size: 20 });

    if (saved) {
      const label = saved.pendingRewards ? 'Beute wählen' : saved.pendingEvent ? 'Ereignis' : `Welle ${saved.wave}/${TOTAL_WAVES}`;
      button(this, W / 2, 625, 280, 44, 'Feldzug fortsetzen', () => {
        fadeTo(this, saved.pendingRewards ? 'Reward' : saved.pendingEvent ? 'Event' : 'Deploy');
      });
      text(this, W / 2, 656, `${FACTION_NAMES[saved.faction]} · ${DIFFICULTY_NAMES[saved.difficulty]} · ${label}`, 14, COLOR.dim).setOrigin(0.5, 0);
    }

    text(this, W / 2, H - 24, `Siege: ${profile.victories}   ·   Beste Welle: ${profile.bestWave}`, 14, COLOR.dim).setOrigin(0.5);
  }
}
