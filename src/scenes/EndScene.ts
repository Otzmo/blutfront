import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawField } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, text, title, soundButton } from '../gfx/ui';
import { FACTION_NAMES, type Faction } from '../sim/units';
import { loadProfile, MAX_DIFFICULTY, TOTAL_WAVES } from '../game/run';
import { DIFFICULTY_NAMES } from './MenuScene';

export class EndScene extends Phaser.Scene {
  constructor() { super('End'); }

  create(data: { victory: boolean; wave: number; faction: Faction; difficulty?: number }) {
    sfx.music('menu');
    soundButton(this, 32, 32);
    this.cameras.main.fadeIn(500, 0, 0, 0);
    drawField(this, { dim: 0.65 });
    const profile = loadProfile();
    if (data.victory) {
      title(this, W / 2, 200, 'TRIUMPH', 84, '#c9a45c').setOrigin(0.5);
      text(this, W / 2, 280, `Der Kriegsherr ist gefallen. Die ${FACTION_NAMES[data.faction]} haben alle ${TOTAL_WAVES} Wellen überstanden.`, 22, COLOR.text).setOrigin(0.5);
      const d = data.difficulty ?? 1;
      if (d < MAX_DIFFICULTY) {
        text(this, W / 2, 330, `Neue Schwierigkeit freigeschaltet: ${DIFFICULTY_NAMES[Math.min(MAX_DIFFICULTY, d + 1)]}`, 20, COLOR.good).setOrigin(0.5);
      } else {
        text(this, W / 2, 330, 'Du hast die höchste Schwierigkeit gemeistert.', 20, COLOR.good).setOrigin(0.5);
      }
    } else {
      title(this, W / 2, 200, 'GEFALLEN', 84, '#8a1a12').setOrigin(0.5);
      text(this, W / 2, 280, `Dein Heer der ${FACTION_NAMES[data.faction]} fiel in Welle ${data.wave} von ${TOTAL_WAVES}.`, 22, COLOR.text).setOrigin(0.5);
      text(this, W / 2, 320, 'Die Krähen werden satt. Ein neuer Feldzug wartet.', 19, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
    }
    text(this, W / 2, 400, `Siege: ${profile.victories}   ·   Beste Welle: ${profile.bestWave}`, 17, COLOR.dim).setOrigin(0.5);
    button(this, W / 2, 480, 260, 52, 'Zum Hauptmenü', () => fadeTo(this, 'Menu'), { primary: true, size: 19 });
    void H;
  }
}
