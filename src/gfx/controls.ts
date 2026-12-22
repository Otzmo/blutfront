// Fenster „Steuerung“: Tastenbelegung ansehen und ändern, Controller-Knöpfe anzeigen.
import Phaser from 'phaser';
import { dimScreen } from './modal';
import { ACTIONS, DEFAULT_KEYS, diffBindings, padGlyph, rebind } from '../input/actions';
import { captureKey, currentPadLayout, getBindings, setBindings } from '../input/hub';
import { keyLabel } from './glyphs';
import { t } from '../i18n';
import { updateSettings } from '../platform/save';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, panel, text, title } from './ui';

export function openControls(scene: Phaser.Scene) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  let stopCapture: (() => void) | null = null;
  const close = () => {
    objs.forEach((o) => o.destroy());
  };
  const reopen = () => {
    close();
    openControls(scene);
  };
  const save = () => updateSettings({ keys: diffBindings(getBindings()) });

  const PW = 720;
  const ROW = 34;
  const PH = 150 + ACTIONS.length * ROW;
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  const dim = add(dimScreen(scene, D));
  // Auch bei einem Szenenwechsel mit offenem Fenster nicht weiter auf eine Taste warten
  dim.once(Phaser.GameObjects.Events.DESTROY, () => stopCapture?.());
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, t('controls.title'), 26)).setDepth(D + 2);
  add(button(scene, x0 + PW - 26, y0 + 28, 30, 30, '×', close, { size: 18 }).container).setDepth(D + 3);
  const hint = add(text(scene, x0 + 24, y0 + 50, t('controls.hint'), 14, COLOR.dim).setDepth(D + 2));
  const colKey = x0 + 380;
  const colPad = x0 + PW - 90;
  add(
    text(scene, colKey, y0 + 78, t('controls.keyboard'), 14, COLOR.gold)
      .setOrigin(0.5, 0)
      .setDepth(D + 2),
  );
  add(
    text(scene, colPad, y0 + 78, t('controls.controller'), 14, COLOR.gold)
      .setOrigin(0.5, 0)
      .setDepth(D + 2),
  );
  const b = getBindings();
  ACTIONS.forEach((a, i) => {
    const y = y0 + 104 + i * ROW;
    add(
      text(scene, x0 + 24, y + ROW / 2, t(`controls.action.${a}`), 16, COLOR.text)
        .setOrigin(0, 0.5)
        .setDepth(D + 2),
    );
    const keyBtn = button(
      scene,
      colKey,
      y + ROW / 2,
      220,
      ROW - 6,
      b[a].map(keyLabel).join('  /  '),
      () => {
        stopCapture?.();
        keyBtn.setLabel(t('controls.press'));
        hint.setText(t('controls.pressHint'));
        stopCapture = captureKey((key) => {
          stopCapture = null;
          if (key) {
            setBindings(rebind(getBindings(), a, key));
            save();
          }
          reopen();
        });
      },
      { size: 14, font: 'body' },
    );
    add(keyBtn.container).setDepth(D + 3);
    add(
      text(scene, colPad, y + ROW / 2, padGlyph(a, currentPadLayout()), 16, '#e0c27a')
        .setOrigin(0.5)
        .setDepth(D + 2),
    );
  });
  add(
    button(
      scene,
      x0 + PW / 2,
      y0 + PH - 30,
      220,
      32,
      t('controls.reset'),
      () => {
        setBindings({ ...DEFAULT_KEYS });
        save();
        reopen();
      },
      { size: 14 },
    ).container,
  ).setDepth(D + 3);
}
