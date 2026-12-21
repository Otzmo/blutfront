// Spezialisierung wählen: Fenster mit den zwei Richtungen der Truppart (Feldlager, beide Spielmodi).
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { archetypeOf } from '../core/archetypes';
import type { RunState, Squad } from '../core/run';
import { availableSpecs, chooseSpec, specsOf } from '../core/specs';
import { t } from '../i18n';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { archName, specName, specText } from './names';
import { button, COLOR, markObjects, panel, text, title } from './ui';

/** Fenster zur Wahl der Richtung. `done` läuft nach der Wahl (Szene neu aufbauen). */
export function showSpecChoice(scene: Phaser.Scene, run: RunState, sq: Squad, done: () => void) {
  const arch = archetypeOf(sq.unit);
  if (!arch) return;
  const fresh = markObjects(scene);
  const close = () => {
    for (const o of fresh()) o.destroy();
  };
  const D = DEPTH_UI + 30;
  const PW = 900;
  const PH = 360;
  const px = W / 2 - PW / 2;
  const py = H / 2 - PH / 2 - 30;
  const open = new Set(availableSpecs(run));
  scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive();
  panel(scene, px, py, PW, PH, 0.97).setDepth(D + 1);
  title(scene, W / 2, py + 24, t('spec.chooseTitle', { name: archName(arch.id, run.faction) }), 26, COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  text(scene, W / 2, py + 60, t('spec.chooseHint'), 15, COLOR.dim, { align: 'center', wordWrap: { width: PW - 100 } })
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  const cw = (PW - 100) / 2;
  specsOf(arch.id).forEach((s, i) => {
    const x = px + 40 + i * (cw + 20);
    const y = py + 104;
    const ok = open.has(s.id);
    const g = scene.add.graphics().setDepth(D + 2);
    g.fillStyle(0x000000, ok ? 0.32 : 0.2).fillRoundedRect(x, y, cw, 136, 6);
    g.lineStyle(1.5, COLOR.goldHex, ok ? 0.9 : 0.35).strokeRoundedRect(x, y, cw, 136, 6);
    title(scene, x + cw / 2, y + 10, specName(s.id), 20, ok ? COLOR.gold : '#c8b080')
      .setOrigin(0.5, 0)
      .setDepth(D + 3);
    text(scene, x + cw / 2, y + 44, specText(s.id), 16, ok ? COLOR.text : COLOR.dim, { align: 'center', wordWrap: { width: cw - 24 } })
      .setOrigin(0.5, 0)
      .setDepth(D + 3);
    text(scene, x + cw / 2, y + 96, `${t('spec.eliteNote')}: ${specText(s.id, 2)}`, 13, COLOR.dim, {
      align: 'center',
      wordWrap: { width: cw - 24 },
    })
      .setOrigin(0.5, 0)
      .setDepth(D + 3);
    const b = button(
      scene,
      x + cw / 2,
      py + 274,
      ok ? 200 : 300,
      44,
      ok ? t('spec.take') : t('spec.locked'),
      () => {
        if (!chooseSpec(run, sq, s.id)) return;
        sfx.play('pick');
        close();
        done();
      },
      { size: 15, primary: ok },
    );
    b.setEnabled(ok);
    b.container.setDepth(D + 3);
  });
  button(scene, W / 2, py + PH - 30, 180, 36, t('spec.cancel'), close, { size: 14 }).container.setDepth(D + 3);
}
