import Phaser from 'phaser';
import { helpButton } from '../gfx/help';
import { MOBILE, STANDALONE } from '../gfx/mobile';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from '../gfx/field';
import { ensureDrip, ensureMenuBackdrop, MENU_FIRES, MENU_HORIZON } from '../gfx/menuArt';
import { ensureWarBanner } from '../gfx/battleFx';
import { menuCrows } from '../gfx/atmosphere';
import { H, W } from '../gfx/iso';
import { button, COLOR, fadeTo, FONT_TITLE, panel, text, title, soundButton } from '../gfx/ui';
import { RING_SCALE, unitImage } from '../gfx/units';
import { ensureUnitTexture } from '../gfx/unitArt';
import { FACTION_NAMES, type Faction, type Loadout } from '../sim/units';
import { clearRun, loadProfile, newRun, peekRun, saveRun, setMode } from '../game/run';
import { regionsOf } from '../game/campaign';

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

  /** Gemaltes Bild mit flackernden Feuern, Rauch, Glut, Nebel und Krähen. */
  private drawBackdrop() {
    this.add.image(0, 0, ensureMenuBackdrop(this)).setOrigin(0).setDepth(-40000);
    MENU_FIRES.forEach(([x, y, k], i) => {
      const glow = this.add.image(x, y, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a30).setScale(2.4 * k, 3 * k).setAlpha(0.5).setDepth(-39000);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 160 + i * 37, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add.particles(x, y, 'fire', {
        lifespan: { min: 300, max: 700 }, speedY: { min: -50, max: -20 }, speedX: { min: -8, max: 8 }, scale: { start: 0.55 * k, end: 0 },
        frequency: 70, blendMode: 'ADD',
      }).setDepth(-38999);
      this.add.particles(x, y - 6, 'smoke', {
        lifespan: { min: 4000, max: 7000 }, speedY: { min: -30, max: -16 }, speedX: { min: 6, max: 20 }, scale: { start: 0.6 * k, end: 3.5 * k },
        alpha: { start: 0.5, end: 0 }, frequency: 240 / k, tint: 0x1a1214,
      }).setDepth(-39001);
    });
    // Nebelschwaden über der Ebene
    for (let i = 0; i < 6; i++) {
      const f = this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(MENU_HORIZON + 10, H - 60), 'fog').setScale(Phaser.Math.FloatBetween(2.5, 4), 1.4)
        .setAlpha(0.5).setTint(0xb07050).setDepth(-38000);
      this.tweens.add({ targets: f, x: f.x + Phaser.Math.Between(-200, 200), duration: Phaser.Math.Between(16000, 26000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.add.particles(0, 0, 'ember', {
      x: { min: 0, max: W }, y: H + 10, lifespan: { min: 6000, max: 10000 }, speedY: { min: -70, max: -30 }, speedX: { min: -10, max: 25 },
      scale: { start: 1.2, end: 0.2 }, alpha: { start: 1, end: 0 }, frequency: 110, blendMode: 'ADD',
    }).setDepth(DEPTH_UI - 0.5);
    menuCrows(this);
  }

  /** Titel aus Eisen mit glühendem Rand und Blut, das herabläuft. */
  private drawTitle() {
    const t = this.add.text(W / 2, 72, 'BLUTFRONT', {
      fontFamily: FONT_TITLE, fontSize: '84px', fontStyle: '900', color: '#b0a8a0',
      stroke: '#120404', strokeThickness: 10, shadow: { offsetX: 0, offsetY: 4, color: '#000', blur: 14, fill: true, stroke: true },
    }).setOrigin(0.5).setDepth(DEPTH_UI + 2);
    t.setPadding(10, 10, 10, 10);
    const grad = t.context.createLinearGradient(0, 18, 0, t.height - 18);
    grad.addColorStop(0, '#f0e6dc'); grad.addColorStop(0.42, '#9a9088'); grad.addColorStop(0.5, '#4a3a36');
    grad.addColorStop(0.58, '#a3231a'); grad.addColorStop(1, '#5a0a06');
    t.setFill(grad);
    // pulsierendes Glühen (WebGL)
    const fx = t.preFX?.addGlow(0xff3010, 2, 0, false, 0.1, 12);
    if (fx) this.tweens.add({ targets: fx, outerStrength: 5, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // Blutstropfen unter den Buchstaben
    const drip = ensureDrip(this);
    const x0 = W / 2 - t.width / 2 + 30;
    [0.08, 0.21, 0.37, 0.52, 0.66, 0.83, 0.94].forEach((f, i) => {
      const d = this.add.image(x0 + f * (t.width - 60), 102, drip).setOrigin(0.5, 0).setScale(0.8, 0).setDepth(DEPTH_UI + 1.5);
      this.tweens.add({ targets: d, scaleY: 0.5 + (i % 3) * 0.3, duration: 2600 + i * 400, delay: 600 + i * 350, ease: 'Sine.easeIn', yoyo: true, hold: 3000, repeat: -1, repeatDelay: 2000 });
    });
  }

  create() {
    sfx.music('menu');
    soundButton(this, 32, 32);
    helpButton(this, 72, 32, 30);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.drawBackdrop();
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
    this.add.rectangle(0, 0, W, H, 0x000000, 0.12).setOrigin(0).setDepth(DEPTH_UI - 1);
    // Kriegsbanner hinter beiden Heeren
    for (const [f, x, flip] of [['menschen', 262, false], ['orks', W - 262, true], ['menschen', 46, false], ['orks', W - 46, true]] as const) {
      const g = this.add.graphics().setDepth(DEPTH_UI - 1 + 0.5);
      g.lineStyle(4, 0x050303, 1).lineBetween(x, 520, x, 640);
      g.lineStyle(2.5, f === 'menschen' ? 0x6a4a2a : 0x3a2a1c, 1).lineBetween(x, 520, x, 640);
      const b = this.add.image(x, 522, ensureWarBanner(this, f)).setOrigin(0.5, 0.03).setScale(0.42).setFlipX(flip).setDepth(DEPTH_UI - 1 + 0.6);
      this.tweens.add({ targets: b, angle: flip ? -3 : 3, scaleX: 0.39, duration: 1700 + x % 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    this.drawTitle();
    text(this, W / 2, 128, 'Feldzüge in Asche und Eisen', 22, '#c8a890', { fontStyle: 'italic' }).setOrigin(0.5).setShadow(0, 2, '#000', 6, true, true);

    const profile = loadProfile();

    let onFaction = () => { /* wird unten gesetzt */ };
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
      zone.on('pointerup', () => { this.faction = f; drawSel(); onFaction(); sfx.play('click'); });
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

    // ---- Zwei Modi nebeneinander ----
    const LX = 420;
    const RX = 860;
    title(this, LX, 450, 'Wellen-Modus', 24, COLOR.gold).setOrigin(0.5);
    title(this, RX, 450, 'Kampagne', 24, COLOR.gold).setOrigin(0.5);

    // ---- Archetypen-Modus (nur Wellen-Modus) ----
    const M = MOBILE;
    let arch = (() => { try { return localStorage.getItem(ARCH_KEY) === '1'; } catch { return false; } })();
    const box = this.add.graphics().setDepth(DEPTH_UI + 2);
    const bs = M ? 28 : 20;
    const CY = 490;
    const label = text(this, 0, CY, 'Nur Archetypen (auch beim Gegner)', M ? 20 : 16, COLOR.text).setOrigin(0, 0.5);
    const bx = LX - (label.width + bs + 10) / 2;
    label.setX(bx + bs + 10);
    const drawBox = () => {
      box.clear();
      box.fillStyle(0x1e1816, 1).fillRoundedRect(bx, CY - bs / 2, bs, bs, 4);
      box.lineStyle(2, arch ? COLOR.goldHex : COLOR.panelEdge, 1).strokeRoundedRect(bx, CY - bs / 2, bs, bs, 4);
      if (arch) {
        box.lineStyle(3, COLOR.goldHex, 1);
        box.beginPath(); box.moveTo(bx + bs * 0.22, CY); box.lineTo(bx + bs * 0.42, CY + bs * 0.22); box.lineTo(bx + bs * 0.8, CY - bs * 0.25); box.strokePath();
      }
      label.setColor(arch ? COLOR.gold : COLOR.text);
    };
    drawBox();
    const hit = this.add.zone(bx - 6, CY - (bs + 12) / 2, label.width + bs + 22, bs + 12).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH_UI + 3);
    hit.on('pointerup', () => {
      arch = !arch;
      try { localStorage.setItem(ARCH_KEY, arch ? '1' : '0'); } catch { /* egal */ }
      drawBox();
      sfx.play('click');
    });

    // ---- Wellen-Modus: Start ----
    const saved = peekRun('wellen');
    let confirm = false;
    const startBtn = button(this, LX, 540, 300, 50, 'Neuer Feldzug', () => {
      if (saved && !confirm) {
        confirm = true;
        startBtn.setLabel('Alten Feldzug verwerfen?');
        return;
      }
      setMode('wellen');
      clearRun();
      const run = newRun(this.faction, arch);
      saveRun(run);
      fadeTo(this, 'Deploy');
    }, { primary: true, size: 20 });

    if (saved) {
      button(this, LX, 598, 300, 44, 'Feldzug fortsetzen', () => { setMode('wellen'); fadeTo(this, 'Deploy'); });
      text(this, LX, 624, `${FACTION_NAMES[saved.faction]}${saved.archetypes ? ' (Archetypen)' : ''} · Welle ${saved.wave} · ${saved.gold} Gold · ${saved.squads.length} Trupps`, 14, COLOR.dim).setOrigin(0.5, 0);
    }

    // ---- Kampagne ----
    const camp = peekRun('kampagne');
    text(this, RX, 490, 'Anführer gegen Rivale, drei Regionen, Verluste bleiben', M ? 17 : 15, COLOR.text, { fontStyle: 'italic' }).setOrigin(0.5);
    let confirmCamp = false;
    const campNew = button(this, RX - 80, 540, 220, 50, 'Neue Kampagne', () => {
      if (camp && !confirmCamp) { confirmCamp = true; campNew.setLabel('Verwerfen?'); return; }
      fadeTo(this, 'CampaignSetup', { faction: this.faction });
    }, { primary: true, size: 20 });
    button(this, RX + 120, 540, 160, 50, 'Ruhmeshalle', () => fadeTo(this, 'Fame', { faction: this.faction }), { size: 17 });
    if (camp?.campaign) {
      const c = camp.campaign;
      button(this, RX, 598, 300, 44, 'Kampagne fortsetzen', () => { setMode('kampagne'); fadeTo(this, c.target ? 'Deploy' : 'Map'); });
      text(this, RX, 624, `${FACTION_NAMES[camp.faction]} · ${regionsOf(camp)[c.region].name} · ${camp.gold} Gold · ${camp.squads.length} Trupps`, 14, COLOR.dim).setOrigin(0.5, 0);
    }
    const fameText = text(this, RX, 650, '', 14, COLOR.gold).setOrigin(0.5, 0);
    const syncCamp = () => {
      const fame = profile.fame?.[this.faction] ?? 0;
      const wins = profile.wins?.[this.faction] ?? 0;
      fameText.setText(`Ruhm der ${FACTION_NAMES[this.faction]}: ${fame}${wins ? ` · ${wins} Kampagne${wins > 1 ? 'n' : ''} gewonnen` : ''}`);
    };
    syncCamp();
    onFaction = syncCamp;

    text(this, W / 2, H - 24, `Feldzüge: ${profile.campaigns}`, 14, COLOR.dim).setOrigin(0.5);
    if (MOBILE && !STANDALONE) {
      this.add.rectangle(W / 2, H - 56, 880, 34, 0x050404, 0.85).setDepth(DEPTH_UI + 1);
      text(this, W / 2, H - 56, 'Tipp: Im Browser „Teilen“ → „Zum Home-Bildschirm“ – dann startet Blutfront ohne Browserleisten.', 17, COLOR.gold, { fontStyle: 'italic' }).setOrigin(0.5);
    }
  }
}
