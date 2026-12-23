// Fenster „Lizenzen“: links die fremden Bausteine des Spiels, rechts ihr Lizenztext zum Durchblättern.
import Phaser from 'phaser';
import { LICENSES, reflow } from '../content/licenses';
import { t } from '../i18n';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { MOBILE } from './mobile';
import { dimScreen } from './modal';
import { button, COLOR, panel, text, title } from './ui';

export function openLicenses(scene: Phaser.Scene) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  const close = () => objs.forEach((o) => o.destroy());

  const M = MOBILE;
  const PW = M ? W - 16 : 960;
  const PH = M ? H - 12 : 620;
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  add(dimScreen(scene, D));
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, t('licenses.title'), 26)).setDepth(D + 2);
  const X = M ? 48 : 30;
  add(button(scene, x0 + PW - X / 2 - 11, y0 + X / 2 + 13, X, X, '×', close, { size: M ? 26 : 18 }).container).setDepth(D + 3);
  const intro = add(
    text(scene, x0 + 24, y0 + 54, t('licenses.intro'), M ? 18 : 15, COLOR.dim, { wordWrap: { width: PW - 60 - X } }).setDepth(D + 2),
  );

  const top = Math.max(y0 + 92, intro.y + intro.height + 12);
  const BW = M ? 270 : 220;
  const BH = M ? 56 : 38;
  const NAV = M ? 48 : 34;
  const left = x0 + 24 + BW + 24;
  const inner = x0 + PW - 28 - left;
  const navY = y0 + PH - 18 - NAV / 2;
  const body = add(text(scene, left, top, '', M ? 20 : 15, COLOR.text, { wordWrap: { width: inner }, lineSpacing: 2 }).setDepth(D + 2));
  // So viele Zeilen passen auf eine Seite (gemessen, wegen der einstellbaren Schriftgröße)
  const one = body.setText('X').height;
  const perPage = Math.max(1, Math.floor((navY - NAV / 2 - 10 - top - one) / (body.setText('X\nX').height - one)) + 1);

  let pages: string[] = [];
  let page = 0;
  const turn = (d: number) => {
    page = Phaser.Math.Clamp(page + d, 0, pages.length - 1);
    body.setText(pages[page]);
    count.setText(t('licenses.page', { n: page + 1, m: pages.length }));
    prev.setEnabled(page > 0);
    next.setEnabled(page < pages.length - 1);
  };
  const NW = M ? 170 : 130;
  const nav = (x: number, key: string, d: number) => {
    const b = button(scene, x, navY, NW, NAV, t(key), () => turn(d), { size: M ? 20 : 15, font: 'body' });
    add(b.container).setDepth(D + 3);
    return b;
  };
  const prev = nav(left + NW / 2, 'licenses.prev', -1);
  const next = nav(left + inner - NW / 2, 'licenses.next', 1);
  const count = add(
    text(scene, left + inner / 2, navY, '', M ? 20 : 15, COLOR.dim)
      .setOrigin(0.5)
      .setDepth(D + 2),
  );

  const tabs = LICENSES.map((l, i) => {
    const b = button(scene, x0 + 24 + BW / 2, top + BH / 2 + i * (BH + 8), BW, BH, l.name ?? t(`licenses.${l.id}`), () => show(i), {
      size: M ? 20 : 15,
      font: 'body',
    });
    add(b.container).setDepth(D + 3);
    return b;
  });
  const show = (i: number) => {
    tabs.forEach((b, k) => b.setActive(k === i));
    const lines = body.getWrappedText(reflow(LICENSES[i].body));
    pages = [];
    while (lines.length) {
      // Keine Leerzeile am Seitenanfang
      while (lines[0]?.trim() === '') lines.shift();
      if (lines.length) pages.push(lines.splice(0, perPage).join('\n'));
    }
    page = 0;
    turn(0);
  };
  show(0);
}
