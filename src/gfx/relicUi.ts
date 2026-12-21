// Relikte anzeigen: Bild (Reliquiar mit Edelstein und Zeichen), Wahlfenster nach der Schlacht, Liste im Besitz.
// Genutzt von Karte (Kampagne), Feldlager (Wellen-Modus) und Ruhmeshalle.
import Phaser from 'phaser';
import { RELIC_BY_ID } from '../content/relics';
import { chooseRelic, relicDefs } from '../core/relics';
import type { RunState } from '../core/run';
import { t } from '../i18n';
import { sfx } from '../audio/sfx';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { relicName, relicText } from './names';
import { button, COLOR, markObjects, panel, text, title } from './ui';

/** Bild eines Relikts: goldene Fassung, Edelstein in der Farbe des Relikts, Zeichen darauf. */
export function relicIcon(scene: Phaser.Scene, x: number, y: number, size: number, id: string, dim = false): Phaser.GameObjects.Container {
  const r = RELIC_BY_ID.get(id);
  const col = r?.color ?? 0x888888;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const R = size / 2;
  g.fillStyle(0x000000, 0.4).fillCircle(2, 3, R);
  g.fillStyle(dim ? 0x5a4a2a : 0xb08a3a, 1).fillCircle(0, 0, R);
  g.lineStyle(Math.max(1.5, R * 0.08), dim ? 0x3a2a14 : 0xf0d080, 1).strokeCircle(0, 0, R - 1);
  g.fillStyle(col, dim ? 0.45 : 1).fillCircle(0, 0, R * 0.72);
  g.fillStyle(0xffffff, dim ? 0.08 : 0.25).fillCircle(-R * 0.25, -R * 0.28, R * 0.3);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.fillStyle(dim ? 0x6a5a3a : 0xf8e0a0, 1).fillCircle(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, Math.max(1, R * 0.07));
  }
  const glyph = scene.add
    .text(0, 0, r?.glyph ?? '?', { fontFamily: 'serif', fontSize: `${Math.round(size * 0.5)}px`, color: dim ? '#a89878' : '#fff4d8' })
    .setOrigin(0.5)
    .setStroke('#000', 3);
  c.add([g, glyph]);
  if (dim) c.setAlpha(0.8);
  return c;
}

/** Karte eines Relikts: Bild, Name und Wirkung. */
export function relicCard(scene: Phaser.Scene, x: number, y: number, w: number, h: number, id: string, depth: number, dim = false) {
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(0x000000, dim ? 0.22 : 0.32).fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(1.5, RELIC_BY_ID.get(id)?.color ?? 0x888888, dim ? 0.45 : 0.9).strokeRoundedRect(x, y, w, h, 6);
  const S = Math.min(h - 16, 64);
  relicIcon(scene, x + 10 + S / 2, y + h / 2, S, id, dim).setDepth(depth);
  const tx = x + 22 + S;
  const tw = w - (tx - x) - 10;
  const nm = title(scene, tx, y + 8, relicName(id), 17, dim ? '#c8b080' : COLOR.gold).setDepth(depth);
  if (nm.width > tw) nm.setScale(tw / nm.width);
  text(scene, tx, y + 32, relicText(id), 14, COLOR.text, { wordWrap: { width: tw }, lineSpacing: -2 }).setDepth(depth);
}

/** Nach der Schlacht: eines von zwei Relikten wählen. `save` speichert den Lauf, `done` baut die Szene neu auf. */
export function showRelicChoice(scene: Phaser.Scene, run: RunState, save: (run: RunState) => void, done: () => void) {
  const ch = run.relicChoice ?? [];
  if (!ch.length) return;
  const fresh = markObjects(scene);
  const D = DEPTH_UI + 30;
  const PW = 900;
  const PH = 320;
  const px = W / 2 - PW / 2;
  const py = H / 2 - PH / 2 - 30;
  scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive();
  panel(scene, px, py, PW, PH, 0.97).setDepth(D + 1);
  title(scene, W / 2, py + 26, t('relic.chooseTitle'), 26, COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  text(scene, W / 2, py + 62, t('relic.chooseHint'), 15, COLOR.dim, { align: 'center', wordWrap: { width: PW - 100 } })
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  const cw = (PW - 100) / 2;
  ch.forEach((id, i) => {
    const x = px + 40 + i * (cw + 20);
    relicCard(scene, x, py + 100, cw, 120, id, D + 2);
    button(
      scene,
      x + cw / 2,
      py + 260,
      240,
      44,
      t('relic.take', { name: relicName(id) }),
      () => {
        if (!chooseRelic(run, id)) return;
        save(run);
        sfx.play('pick');
        for (const o of fresh()) o.destroy();
        done();
      },
      { size: 15, primary: true },
    ).container.setDepth(D + 3);
  });
}

/** Fenster mit den Relikten des Laufs. */
export function showRelicList(scene: Phaser.Scene, run: RunState) {
  const fresh = markObjects(scene);
  const D = DEPTH_UI + 30;
  const own = relicDefs(run.relics);
  const cols = 2;
  const rows = Math.max(1, Math.ceil(own.length / cols));
  const CH = 86;
  const PW = 900;
  const PH = Math.min(H - 40, 150 + rows * (CH + 8));
  const px = W / 2 - PW / 2;
  const py = H / 2 - PH / 2;
  const close = () => {
    for (const o of fresh()) o.destroy();
  };
  scene.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setDepth(D).setInteractive();
  panel(scene, px, py, PW, PH, 0.97).setDepth(D + 1);
  title(scene, W / 2, py + 22, t('relic.listTitle', { n: own.length }), 24, COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  if (!own.length)
    text(scene, W / 2, py + 70, t(run.campaign ? 'relic.noneCampaign' : 'relic.noneWaves'), 16, COLOR.text, {
      align: 'center',
      wordWrap: { width: PW - 120 },
    })
      .setOrigin(0.5, 0)
      .setDepth(D + 2);
  const cw = (PW - 100) / 2;
  own.forEach((r, k) => {
    relicCard(scene, px + 40 + (k % cols) * (cw + 20), py + 64 + Math.floor(k / cols) * (CH + 8), cw, CH, r.id, D + 2);
  });
  button(scene, W / 2, py + PH - 36, 200, 42, t('map.close'), close, { size: 16 }).container.setDepth(D + 3);
}
