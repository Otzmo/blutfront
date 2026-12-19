// Hilfe: Regelseiten als Fenster über der aktuellen Szene.
import { MOBILE } from './mobile';
import Phaser from 'phaser';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, panel, text, title } from './ui';
import { loadoutCost } from '../core/units';
import { ARCHETYPES } from '../core/archetypes';
import { MOVE_CHOICES, moveText, pathAttackText, pathHoldText, pathText } from './orderText';
import { archDesc, archName, archStrong, archWeak } from './names';
import { terrainLines, terrainName } from './campaignText';
import { t, tList } from '../i18n';
import { actionGlyph } from './glyphs';
import type { Action } from '../input/actions';

interface Page {
  id: string;
  /** Zusätzliche Zeilen nach dem festen Text. */
  extra?: () => string[];
}

const PAGES: Page[] = [
  { id: 'flow' },
  { id: 'campaign' },
  { id: 'combat' },
  {
    id: 'units',
    extra: () =>
      ARCHETYPES.map((a) =>
        t('help.units.entry', {
          human: archName(a.id, 'menschen'),
          orc: archName(a.id, 'orks'),
          cost: loadoutCost(a.unit),
          desc: archDesc(a.id),
          strong: archStrong(a.id),
          weak: archWeak(a.id),
        }),
      ),
  },
  { id: 'terrain', extra: () => [1, 2, 3, 4].map((id) => `${terrainName(id)}: ${terrainLines(id).join(' · ')}`) },
  {
    id: 'orders',
    extra: () => [...MOVE_CHOICES.map((m) => `• ${moveText(m)}`), `• ${pathText()}`, `• ${pathAttackText()}`, `• ${pathHoldText()}`],
  },
  {
    id: 'controls',
    extra: () => {
      const g = (a: Action, pad: boolean) => actionGlyph(a, pad);
      return [
        '',
        t('help.controls.keyboard', {
          confirm: g('confirm', false),
          back: g('back', false),
          undo: g('undo', false),
          help: g('help', false),
        }),
        t('help.controls.pad', { confirm: g('confirm', true), back: g('back', true), tab: `${g('tabPrev', true)}/${g('tabNext', true)}` }),
      ];
    },
  },
];

const pageName = (p: Page) => t(`help.${p.id}.name`);
const pageBody = (p: Page) => [...tList(`help.${p.id}.lines`), ...(p.extra?.() ?? [])].join('\n');

/** Öffnet das Hilfefenster. */
export function openHelp(scene: Phaser.Scene, start = 0) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
  const close = () => objs.forEach((o) => o.destroy());
  const dim = add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setDepth(D).setInteractive());
  dim.on('pointerup', close);
  // Handy: fast der ganze Bildschirm, größere Schrift und Reiter
  const M = MOBILE;
  const PW = M ? W - 16 : 900;
  const PH = M ? H - 12 : 600;
  const FS = M ? 22 : 16;
  const TW = Math.min(M ? 196 : 134, Math.floor((PW - 48) / PAGES.length) - 6);
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, t('help.title'), M ? 30 : 28)).setDepth(D + 2);
  add(
    button(scene, x0 + PW - (M ? 34 : 26), y0 + (M ? 34 : 28), M ? 48 : 30, M ? 48 : 30, '×', close, { size: M ? 26 : 18 }).container,
  ).setDepth(D + 3);
  const body = add(
    text(scene, x0 + 28, y0 + (M ? 124 : 112), '', FS, COLOR.text, { wordWrap: { width: PW - 56 }, lineSpacing: 3 }),
  ).setDepth(D + 2);
  const tabs = PAGES.map((pg, i) => {
    const b = button(scene, x0 + 24 + TW / 2 + i * (TW + 6), y0 + (M ? 84 : 76), TW, M ? 44 : 30, pageName(pg), () => show(i), {
      size: M ? 19 : 15,
    });
    add(b.container).setDepth(D + 3);
    return b;
  });
  const show = (i: number) => {
    tabs.forEach((b, k) => b.setActive(k === i));
    body.setFontSize(FS).setText(pageBody(PAGES[i]));
    // Zu lange Seiten etwas kleiner setzen
    let size = FS;
    while (body.height > PH - (M ? 140 : 130) && size > 11) {
      size--;
      body.setFontSize(size);
    }
  };
  show(start);
}

/** Runder „?“-Knopf, der die Hilfe öffnet. */
export function helpButton(scene: Phaser.Scene, x: number, y: number, size = 28) {
  return button(scene, x, y, size, size, '?', () => openHelp(scene), { size: Math.round(size * 0.6) });
}
