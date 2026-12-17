import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { drawField } from '../gfx/field';
import { W } from '../gfx/iso';
import { button, COLOR, fadeTo, text, title, soundButton } from '../gfx/ui';
import { FACTION_NAMES, type Faction } from '../sim/units';
import { loadProfile } from '../game/run';
import { REGIONS_BY } from '../game/campaign';

export class EndScene extends Phaser.Scene {
  constructor() { super('End'); }

  create(data: { wave: number; faction: Faction; campaign?: { won: boolean; gaveUp?: boolean; fame: number; battles: number; region: number } }) {
    sfx.music('menu');
    soundButton(this, 32, 32);
    this.cameras.main.fadeIn(500, 0, 0, 0);
    drawField(this, { dim: 0.65 });
    if (data.campaign) {
      const c = data.campaign;
      const p = loadProfile();
      title(this, W / 2, 190, c.won ? 'SIEG' : c.gaveUp ? 'AUFGEGEBEN' : 'GEFALLEN', 84, c.won ? COLOR.gold : '#8a1a12').setOrigin(0.5);
      text(this, W / 2, 270, c.won ? 'Der Rivale ist tot, die Aschberge brennen. Die Grenzmark ist frei.'
        : c.gaveUp ? `Du hast den Feldzug in ${REGIONS_BY[data.faction][c.region].name} beendet.` : `Dein Feldzug endete in ${REGIONS_BY[data.faction][c.region].name}.`, 24, COLOR.text).setOrigin(0.5);
      text(this, W / 2, 312, `${c.battles} Schlachten gewonnen · Ruhm +${c.fame}`, 20, COLOR.gold).setOrigin(0.5);
      text(this, W / 2, 352, `Ruhm der ${FACTION_NAMES[data.faction]} insgesamt: ${p.fame?.[data.faction] ?? 0}. Mit Ruhm werden später Banner freigeschaltet.`, 17, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
      button(this, W / 2, 460, 260, 52, 'Zum Hauptmenü', () => fadeTo(this, 'Menu'), { primary: true, size: 19 });
      return;
    }
    const profile = loadProfile();
    const best = profile.best[data.faction] ?? 0;
    const record = data.wave >= best;
    title(this, W / 2, 190, 'GEFALLEN', 84, '#8a1a12').setOrigin(0.5);
    text(this, W / 2, 270, `Dein Heer der ${FACTION_NAMES[data.faction]} fiel in Welle ${data.wave}.`, 24, COLOR.text).setOrigin(0.5);
    text(this, W / 2, 312, `${data.wave - 1} Wellen hast du überstanden.`, 19, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
    if (record) {
      title(this, W / 2, 372, 'Neuer Rekord!', 30, COLOR.gold).setOrigin(0.5);
    } else {
      text(this, W / 2, 372, `Deine beste Welle mit den ${FACTION_NAMES[data.faction]}: ${best}`, 19, COLOR.text).setOrigin(0.5);
    }
    text(this, W / 2, 420, 'Die Krähen werden satt. Ein neuer Feldzug wartet.', 18, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);
    button(this, W / 2, 500, 260, 52, 'Zum Hauptmenü', () => fadeTo(this, 'Menu'), { primary: true, size: 19 });
  }
}
