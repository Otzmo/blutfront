import Phaser from 'phaser';
import { helpButton } from '../gfx/help';
import { MOBILE, STANDALONE } from '../gfx/mobile';
import { sfx } from '../audio/sfx';
import { drawField, DEPTH_UI } from '../gfx/field';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, panel, text, title, soundButton } from '../gfx/ui';
import { RING_SCALE, unitImage } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { FACTION_NAMES, type Faction, type Loadout } from '../sim/units';
import { clearRun, loadProfile, loadRun, newRun, saveRun, START_GOLD } from '../game/run';

const FACTION_TEXT: Record<Faction, string> = {
  menschen: 'Die letzten Fürstentümer, gehüllt in Stahl und Gebet.\nSchmiede deine Trupps zu einer eisernen Linie.',
  orks: 'Die Horden aus den Aschebergen.\nWölfe, rostige Klingen und rohe Kriegsmaschinen.',
};

const ARCH_KEY = 'blutfront.archetypes';

const SHOWCASE: Loadout[] = [
  { base: 'fuss', weapon: 'speer', armor: 'schwer', shield: true },
  { base: 'fuss', weapon: 'schwert', ranged: 'armbrust', armor: 'schwer' },
  { base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' },
  { base: 'reiter', weapon: 'lanze', armor: 'schwer' },
  { base: 'geraet', weapon: 'steinschleuder', armor: 'leicht' },
];

export class MenuScene extends Phaser.Scene {
  private faction: Faction = 'menschen';

  constructor() { super('Menu'); }

  create() {
    sfx.music('menu');
    soundButton(this, 32, 32);
    helpButton(this, 72, 32, 30);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    drawField(this);
    // Zwei Heere stehen sich unten links und rechts gegenüber
    const lineup = (f: Faction, side: 0 | 1, units: [Loadout, number, number][]) => {
      for (const [l, x, y] of units) {
        const px = side === 0 ? x : W - x;
        this.add.image(px, y, `teamring${side}`).setScale(RING_SCALE[l.base] * 1.6).setDepth(DEPTH_UI - 1 + y / 1000);
        unitImage(this, f, l, px, y, side, 1.6).setDepth(DEPTH_UI - 1 + y / 1000 + 0.0001);
      }
    };
    const army = (front: Loadout, mid: Loadout, back: Loadout, horse: Loadout, mach: Loadout): [Loadout, number, number][] => {
      const out: [Loadout, number, number][] = [[mach, 70, 600]];
      for (let i = 0; i < 6; i++) out.push([back, 130 + i * 34, 612 - i * 4]);
      for (let i = 0; i < 6; i++) out.push([mid, 110 + i * 34, 650 - i * 4]);
      for (let i = 0; i < 6; i++) out.push([front, 90 + i * 34, 688 - i * 4]);
      out.push([horse, 352, 630], [horse, 372, 668]);
      return out;
    };
    lineup('menschen', 0, army(
      { base: 'fuss', weapon: 'schwert', ranged: 'armbrust', armor: 'mittel' }, { base: 'fuss', weapon: 'schwert', armor: 'schwer', shield: true },
      { base: 'fuss', weapon: 'speer', offhand: 'speer', armor: 'mittel' }, { base: 'reiter', weapon: 'lanze', armor: 'schwer' },
      { base: 'geraet', weapon: 'steinschleuder', armor: 'leicht' },
    ));
    lineup('orks', 1, army(
      { base: 'fuss', weapon: 'schwert', ranged: 'langbogen', armor: 'leicht' }, { base: 'fuss', weapon: 'axt', armor: 'mittel' },
      { base: 'fuss', weapon: 'axt', offhand: 'axt', armor: 'schwer' }, { base: 'reiter', weapon: 'saebel', armor: 'mittel' },
      { base: 'geraet', weapon: 'kriegswagen', armor: 'schwer' },
    ));
    this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setDepth(DEPTH_UI - 1);

    title(this, W / 2, 70, 'BLUTFRONT', 76, '#a3231a').setOrigin(0.5);
    text(this, W / 2, 128, 'Ein endloser Feldzug in Asche und Eisen', 22, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    const profile = loadProfile();

    // ---- Fraktionen ----
    const cards = {} as Record<Faction, Phaser.GameObjects.Graphics>;
    (['menschen', 'orks'] as Faction[]).forEach((f, idx) => {
      const x = idx === 0 ? 220 : 660;
      const y = 170;
      const w = 400;
      const h = 250;
      panel(this, x, y, w, h);
      const sel = this.add.graphics().setDepth(DEPTH_UI + 1);
      cards[f] = sel;
      title(this, x + w / 2, y + 26, FACTION_NAMES[f], 28, idx === 0 ? '#c8ccd2' : '#8fb05a').setOrigin(0.5);
      SHOWCASE.forEach((l, i) => {
        const ix = x + 48 + i * 76;
        const img = this.add.image(ix, y + 132, ensureUnitTexture(this, f, l)).setOrigin(0.5, 1).setDepth(DEPTH_UI + 2);
        img.setScale(Math.min(1.1, 74 / img.height, 70 / img.width));
      });
      text(this, x + w / 2, y + 150, FACTION_TEXT[f], 15, COLOR.text, { align: 'center' }).setOrigin(0.5, 0);
      const best = profile.best[f] ?? 0;
      text(this, x + w / 2, y + 212, best > 0 ? `Beste Welle: ${best}` : 'Noch kein Feldzug', 16, best > 0 ? COLOR.gold : COLOR.dim, { fontFamily: 'Cinzel, serif' }).setOrigin(0.5, 0);
      const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
      zone.on('pointerup', () => { this.faction = f; drawSel(); sfx.play('click'); });
    });
    const drawSel = () => {
      (['menschen', 'orks'] as Faction[]).forEach((f, idx) => {
        const g = cards[f];
        g.clear();
        if (f === this.faction) {
          const x = idx === 0 ? 220 : 660;
          g.lineStyle(3, COLOR.goldHex, 1);
          g.strokeRoundedRect(x - 3, 167, 406, 256, 8);
        }
      });
    };
    drawSel();

    text(this, W / 2, 446, `Du beginnst mit ${START_GOLD} Gold und ohne Heer. Jede Welle wird der Feind etwas stärker.`, 16, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5);

    // ---- Archetypen-Modus ----
    const M = MOBILE;
    let arch = (() => { try { return localStorage.getItem(ARCH_KEY) === '1'; } catch { return false; } })();
    const box = this.add.graphics().setDepth(DEPTH_UI + 2);
    const bs = M ? 28 : 20;
    const label = text(this, 0, 484, 'Nur Archetypen: feste Trupps, kein freies Ausrüsten (auch beim Gegner)', M ? 20 : 16, COLOR.text).setOrigin(0, 0.5);
    const bx = W / 2 - (label.width + bs + 10) / 2;
    label.setX(bx + bs + 10);
    const drawBox = () => {
      box.clear();
      box.fillStyle(0x1e1816, 1).fillRoundedRect(bx, 484 - bs / 2, bs, bs, 4);
      box.lineStyle(2, arch ? COLOR.goldHex : COLOR.panelEdge, 1).strokeRoundedRect(bx, 484 - bs / 2, bs, bs, 4);
      if (arch) {
        box.lineStyle(3, COLOR.goldHex, 1);
        box.beginPath(); box.moveTo(bx + bs * 0.22, 484); box.lineTo(bx + bs * 0.42, 484 + bs * 0.22); box.lineTo(bx + bs * 0.8, 484 - bs * 0.25); box.strokePath();
      }
      label.setColor(arch ? COLOR.gold : COLOR.text);
    };
    drawBox();
    const hit = this.add.zone(bx - 6, 484 - (bs + 12) / 2, label.width + bs + 22, bs + 12).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
    hit.on('pointerup', () => {
      arch = !arch;
      try { localStorage.setItem(ARCH_KEY, arch ? '1' : '0'); } catch { /* egal */ }
      drawBox();
      sfx.play('click');
    });

    // ---- Start ----
    const saved = loadRun();
    let confirm = false;
    const startBtn = button(this, W / 2, 540, 300, 50, 'Neuer Feldzug', () => {
      if (saved && !confirm) {
        confirm = true;
        startBtn.setLabel('Alten Feldzug verwerfen?');
        return;
      }
      clearRun();
      const run = newRun(this.faction, arch);
      saveRun(run);
      fadeTo(this, 'Deploy');
    }, { primary: true, size: 20 });

    if (saved) {
      button(this, W / 2, 598, 300, 44, 'Feldzug fortsetzen', () => fadeTo(this, 'Deploy'));
      text(this, W / 2, 624, `${FACTION_NAMES[saved.faction]}${saved.archetypes ? ' (Archetypen)' : ''} · Welle ${saved.wave} · ${saved.gold} Gold · ${saved.squads.length} Trupps`, 14, COLOR.dim).setOrigin(0.5, 0);
    }

    text(this, W / 2, H - 24, `Feldzüge: ${profile.campaigns}`, 14, COLOR.dim).setOrigin(0.5);
    if (MOBILE && !STANDALONE) {
      this.add.rectangle(W / 2, H - 56, 880, 34, 0x050404, 0.85).setDepth(DEPTH_UI + 1);
      text(this, W / 2, H - 56, 'Tipp: Im Browser „Teilen“ → „Zum Home-Bildschirm“ – dann startet Blutfront ohne Browserleisten.', 17, COLOR.gold, { fontStyle: 'italic' }).setOrigin(0.5);
    }
  }
}
