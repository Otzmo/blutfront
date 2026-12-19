// Fenster „Einstellungen“: Lautstärken, Ton, Sprache, Vollbild, Kamerawackeln, Steuerung.
// Jede Änderung gilt sofort und wird gespeichert. Werte werden in den Zeilen aktualisiert (kein Neuaufbau),
// damit der Fokus beim Controller auf dem Knopf bleibt.
import Phaser from 'phaser';
import { sfx, type Volume } from '../audio/sfx';
import { getLanguage, LANGS, setLanguage, t } from '../i18n';
import { isFullscreen, onFullscreenChange, setFullscreen } from '../platform/display';
import { getSettings, updateSettings } from '../platform/save';
import { openControls } from './controls';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, panel, text, title } from './ui';

export function openSettings(scene: Phaser.Scene, opts: { onLanguage?: () => void } = {}) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  const offs: (() => void)[] = [];
  let langChanged = false;
  const close = () => {
    offs.forEach((f) => f());
    objs.forEach((o) => o.destroy());
    if (langChanged) opts.onLanguage?.();
  };

  const ROWS = 8;
  const ROW = 44;
  const PW = 640;
  const PH = 110 + ROWS * ROW;
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setDepth(D).setInteractive());
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, t('settings.title'), 26)).setDepth(D + 2);
  add(button(scene, x0 + PW - 26, y0 + 28, 30, 30, '×', close, { size: 18 }).container).setDepth(D + 3);
  const note = add(
    text(scene, x0 + PW / 2, y0 + PH - 26, '', 14, COLOR.dim)
      .setOrigin(0.5)
      .setDepth(D + 2),
  );

  const colCtl = x0 + PW - 150;
  const rowY = (i: number) => y0 + 80 + i * ROW;
  const label = (i: number, key: string) =>
    add(
      text(scene, x0 + 28, rowY(i), t(key), 17, COLOR.text)
        .setOrigin(0, 0.5)
        .setDepth(D + 2),
    );
  const btn = (x: number, y: number, w: number, s: string, fn: () => void, size = 15) => {
    const b = button(scene, x, y, w, ROW - 10, s, fn, { size, font: 'body' });
    add(b.container).setDepth(D + 3);
    return b;
  };
  const onOff = (v: boolean) => t(v ? 'settings.on' : 'settings.off');

  // Lautstärken: − Wert +
  const parts: [keyof Volume, string][] = [
    ['master', 'settings.master'],
    ['music', 'settings.music'],
    ['sfx', 'settings.sfx'],
  ];
  parts.forEach(([part, key], i) => {
    const y = rowY(i);
    label(i, key);
    const val = add(
      text(scene, colCtl, y, '', 17, '#e0c27a')
        .setOrigin(0.5)
        .setDepth(D + 2),
    );
    const show = () => val.setText(`${sfx.getVolume()[part] * 10} %`);
    const step = (d: number) => {
      sfx.unlock();
      sfx.setVolume(part, sfx.getVolume()[part] + d);
      show();
      sfx.play('click');
    };
    btn(colCtl - 85, y, 44, '−', () => step(-1), 20);
    btn(colCtl + 85, y, 44, '+', () => step(1), 20);
    show();
  });

  // Ton an/aus
  label(3, 'settings.sound');
  const snd = btn(colCtl, rowY(3), 214, onOff(!sfx.muted), () => sfx.toggleMute());
  offs.push(sfx.onMuteChange((m) => snd.setLabel(onOff(!m))));

  // Sprache
  label(4, 'settings.language');
  const lang = btn(colCtl, rowY(4), 214, t(`lang.${getLanguage()}`), () => {
    const next = LANGS[(LANGS.indexOf(getLanguage()) + 1) % LANGS.length];
    setLanguage(next);
    updateSettings({ language: next });
    lang.setLabel(t(`lang.${next}`));
    langChanged = true;
    note.setText(t(opts.onLanguage ? 'settings.langOnClose' : 'settings.langLater'));
  });

  // Vollbild
  label(5, 'settings.fullscreen');
  const fs = btn(colCtl, rowY(5), 214, onOff(isFullscreen()), () => {
    const on = !isFullscreen();
    setFullscreen(on);
    updateSettings({ fullscreen: on });
    fs.setLabel(onOff(on));
  });
  offs.push(onFullscreenChange(() => fs.setLabel(onOff(isFullscreen()))));

  // Kamerawackeln
  label(6, 'settings.shake');
  const shake = btn(colCtl, rowY(6), 214, onOff(getSettings().shake !== false), () => {
    const on = getSettings().shake === false;
    updateSettings({ shake: on });
    shake.setLabel(onOff(on));
  });

  // Steuerung
  label(7, 'settings.controls');
  btn(colCtl, rowY(7), 214, t('settings.customize'), () => {
    close();
    openControls(scene);
  });
}
