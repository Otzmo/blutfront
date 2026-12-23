// Fenster „Einstellungen“: Lautstärken, Ton, Sprache, Schriftgröße, Grafik, Vollbild, Kamerawackeln, Steuerung, Hilfe, Lizenzen.
// Jede Änderung gilt sofort und wird gespeichert. Werte werden in den Zeilen aktualisiert (kein Neuaufbau),
// damit der Fokus beim Controller auf dem Knopf bleibt.
import Phaser from 'phaser';
import { dimScreen } from './modal';
import { sfx, type Volume } from '../audio/sfx';
import { getLanguage, LANGS, setLanguage, t } from '../i18n';
import { applyPageLanguage, loadLangFonts } from './langSupport';
import { isFullscreen, onFullscreenChange, setFullscreen } from '../platform/display';
import { getSettings, updateSettings } from '../platform/save';
import { openControls } from './controls';
import { openHelp } from './help';
import { openLicenses } from './licenses';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { getQuality, onQuality, setQuality, wasLowered } from './quality';
import { nextQuality } from './qualityMath';
import { button, COLOR, getTextSize, panel, setTextSize, text, TEXT_SIZES, title } from './ui';

/** `onRebuild`: Bildschirm neu aufbauen, wenn Sprache oder Schriftgröße geändert wurden (beim Schließen). */
export function openSettings(scene: Phaser.Scene, opts: { onRebuild?: () => void } = {}) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  const offs: (() => void)[] = [];
  let rebuild = false;
  /** `toSub`: es öffnet gleich ein anderes Fenster (Steuerung, Hilfe, Lizenzen); dann nicht neu aufbauen, sonst verschwände es mit. */
  const close = (toSub = false) => {
    objs.forEach((o) => o.destroy());
    if (rebuild && !toSub) opts.onRebuild?.();
  };

  const ROWS = 12;
  const ROW = 44;
  const PW = 640;
  const PH = 110 + ROWS * ROW;
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  const dim = add(dimScreen(scene, D));
  // Beim Schließen und auch, wenn die Szene mit offenem Fenster wechselt: nichts darf mehr zerstörte Knöpfe beschriften
  dim.once(Phaser.GameObjects.Events.DESTROY, () => offs.forEach((f) => f()));
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, t('settings.title'), 26)).setDepth(D + 2);
  add(button(scene, x0 + PW - 26, y0 + 28, 30, 30, '×', () => close(), { size: 18 }).container).setDepth(D + 3);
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
    applyPageLanguage();
    void loadLangFonts(next);
    updateSettings({ language: next });
    lang.setLabel(t(`lang.${next}`));
    rebuild = true;
    note.setText(t(opts.onRebuild ? 'settings.langOnClose' : 'settings.langLater'));
  });

  // Schriftgröße
  label(5, 'settings.textSize');
  const ts = btn(colCtl, rowY(5), 214, `${getTextSize()} %`, () => {
    const next = TEXT_SIZES[(TEXT_SIZES.indexOf(getTextSize()) + 1) % TEXT_SIZES.length];
    setTextSize(next);
    updateSettings({ textSize: next });
    ts.setLabel(`${next} %`);
    rebuild = true;
    note.setText(t(opts.onRebuild ? 'settings.textOnClose' : 'settings.langLater'));
  });

  // Grafik: gilt sofort; senkt das Spiel sie selbst, steht der Grund unten
  label(6, 'settings.quality');
  const gq = btn(colCtl, rowY(6), 214, t(`settings.q.${getQuality()}`), () => {
    const next = nextQuality(getQuality());
    setQuality(next);
    updateSettings({ quality: next });
  });
  const showQuality = () => {
    gq.setLabel(t(`settings.q.${getQuality()}`));
    note.setText(wasLowered() ? t('settings.qualityLowered') : '');
  };
  showQuality();
  offs.push(onQuality(showQuality));

  // Vollbild
  label(7, 'settings.fullscreen');
  const fs = btn(colCtl, rowY(7), 214, onOff(isFullscreen()), () => {
    const on = !isFullscreen();
    setFullscreen(on);
    updateSettings({ fullscreen: on });
    fs.setLabel(onOff(on));
  });
  offs.push(onFullscreenChange(() => fs.setLabel(onOff(isFullscreen()))));

  // Kamerawackeln
  label(8, 'settings.shake');
  const shake = btn(colCtl, rowY(8), 214, onOff(getSettings().shake !== false), () => {
    const on = getSettings().shake === false;
    updateSettings({ shake: on });
    shake.setLabel(onOff(on));
  });

  // Steuerung
  label(9, 'settings.controls');
  btn(colCtl, rowY(9), 214, t('settings.customize'), () => {
    close(true);
    openControls(scene);
  });

  // Hilfe: Kriegshandbuch
  label(10, 'settings.help');
  btn(colCtl, rowY(10), 214, t('settings.openHelp'), () => {
    close(true);
    // Mit der Maus erst nach dem Loslassen öffnen, sonst schließt das Loslassen das Handbuch gleich wieder
    const open = () => scene.time.delayedCall(0, () => openHelp(scene));
    if (scene.input.activePointer.isDown) scene.input.once(Phaser.Input.Events.POINTER_UP, open);
    else open();
  });

  // Lizenzen der fremden Bausteine
  label(11, 'settings.licenses');
  btn(colCtl, rowY(11), 214, t('settings.openLicenses'), () => {
    close(true);
    openLicenses(scene);
  });
}

/** Knopf „☰“ (drei Striche): öffnet die Einstellungen mit Ton, Sprache, Hilfe und Steuerung. */
export function menuButton(scene: Phaser.Scene, x: number, y: number, size = 34, onRebuild: () => void = () => scene.scene.restart()) {
  return button(scene, x, y, size, size, '☰', () => openSettings(scene, { onRebuild }), { size: Math.round(size * 0.6), font: 'body' });
}
