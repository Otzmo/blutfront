// Auswertung nach der Schlacht: Übersicht mit Kräfteverlauf und Hinweisen, dazu jeder Trupp einzeln.
import Phaser from 'phaser';
import { battleReport, TIMELINE_POINTS, type BattleReport, type SquadLine } from '../../core/battleReport';
import { type Side } from '../../core/types';
import { DEPTH_UI } from '../../gfx/field';
import { H, W } from '../../gfx/iso';
import { button, COLOR, panel, text, title, type Button } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { unitName } from '../../gfx/names';
import { t } from '../../i18n';
import { sfx } from '../../audio/sfx';
import { shortName } from './shared';
import type { BattleScene } from '../BattleScene';

const D = DEPTH_UI + 30;
const PW = 1120;
const PH = 640;
const X0 = W / 2 - PW / 2;
const Y0 = H / 2 - PH / 2;
const ROWS = 12;
type Tab = 'overview' | 'mine' | 'foes';

/** Öffnet das Auswertungsfenster über dem Ergebnis. */
export function showReport(scene: BattleScene) {
  const rep = battleReport(scene.res!);
  const all: Phaser.GameObjects.GameObject[] = [];
  const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    all.push(o);
    (o as unknown as { setDepth?: (d: number) => void }).setDepth?.(D + 2);
    return o;
  };
  // Blocker: Klicks gehen nicht an das Ergebnisfenster darunter
  all.push(scene.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setDepth(D).setInteractive());
  const pg = panel(scene, X0, Y0, PW, PH, 0.97).setDepth(D + 1);
  all.push(pg);
  keep(title(scene, W / 2, Y0 + 34, t('report.title'), 30).setOrigin(0.5));

  let page: Phaser.GameObjects.GameObject[] = [];
  const pageKeep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    page.push(o);
    (o as unknown as { setDepth?: (d: number) => void }).setDepth?.(D + 2);
    return o;
  };
  const tabs: Record<Tab, Button> = {} as Record<Tab, Button>;
  const order: Tab[] = ['overview', 'mine', 'foes'];
  let current: Tab = 'overview';
  const pick = (k: Tab) => {
    sfx.play('pick');
    show(k);
  };
  // Q/E bzw. LB/RB wechseln den Reiter, solange die Auswertung offen ist
  scene.reportTab = (d) => pick(order[(order.indexOf(current) + d + order.length) % order.length]);
  const show = (tab: Tab, part = 0) => {
    current = tab;
    for (const o of page) o.destroy();
    page = [];
    for (const k of Object.keys(tabs) as Tab[]) tabs[k].setActive(k === tab);
    if (tab === 'overview') overview(scene, rep, pageKeep);
    else squadPage(scene, rep, tab === 'mine' ? 0 : 1, part, pageKeep, (p) => show(tab, p));
  };
  order.forEach((k, i) => {
    tabs[k] = button(scene, W / 2 + (i - 1) * 200, Y0 + 82, 190, 32, t(`report.tab.${k}`), () => pick(k), { size: 15 });
    tabs[k].container.setDepth(D + 3);
    all.push(tabs[k].container);
  });
  const close = button(scene, X0 + PW - 28, Y0 + 26, 34, 34, '×', () => {
    sfx.play('pick');
    scene.reportTab = null;
    for (const o of page) o.destroy();
    for (const o of all) o.destroy();
  });
  close.container.setDepth(D + 3);
  all.push(close.container);
  show('overview');
}

/** Übersicht: Summen beider Seiten, Kräfteverlauf, Hinweise. */
function overview(scene: BattleScene, rep: BattleReport, keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T) {
  const top = Y0 + 124;
  // Summen
  const lx = X0 + 40;
  const cA = X0 + 300;
  const cB = X0 + 400;
  keep(text(scene, cA, top, t('report.mine'), 15, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' }).setOrigin(0.5, 0));
  keep(text(scene, cB, top, t('report.foes'), 15, COLOR.bad, { fontFamily: 'Cinzel, serif', fontStyle: '700' }).setOrigin(0.5, 0));
  const rows: [string, (s: Side) => string][] = [
    ['squads', (s) => `${rep.totals[s].squads}`],
    ['warriors', (s) => `${rep.totals[s].size}`],
    ['lost', (s) => `${rep.totals[s].lost}`],
    ['dealt', (s) => `${rep.totals[s].dealt}`],
    ['kills', (s) => `${rep.totals[s].kills}`],
    ['value', (s) => `${rep.totals[s].value}`],
  ];
  rows.forEach(([k, f], i) => {
    const y = top + 30 + i * 30;
    keep(text(scene, lx, y, t(`report.row.${k}`), 16, COLOR.dim));
    keep(text(scene, cA, y, f(0), 17, COLOR.text).setOrigin(0.5, 0));
    keep(text(scene, cB, y, f(1), 17, COLOR.text).setOrigin(0.5, 0));
  });
  const yInfo = top + 30 + rows.length * 30 + 10;
  const lines = [t('report.duration', { s: rep.seconds })];
  if (rep.turnSecond) lines.push(t('report.turn', { s: rep.turnSecond }));
  else if (rep.turnSecond === 0) lines.push(t('report.ledAll'));
  keep(text(scene, lx, yInfo, lines.join('\n'), 16, COLOR.text, { lineSpacing: 4 }));

  // Kräfteverlauf
  const gx = X0 + 500;
  const gy = top + 26;
  const gw = 560;
  const gh = 250;
  keep(text(scene, gx, top, t('report.chart'), 15, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' }));
  const g = keep(scene.add.graphics());
  g.fillStyle(0x0d0a0a, 0.8).fillRect(gx, gy, gw, gh);
  g.lineStyle(1, COLOR.panelEdge, 1).strokeRect(gx, gy, gw, gh);
  for (const pct of [25, 50, 75]) {
    const y = gy + gh - (gh * pct) / 100;
    g.lineStyle(1, 0x3a3028, 1).lineBetween(gx, y, gx + gw, y);
    keep(text(scene, gx - 6, y, `${pct} %`, 13, COLOR.dim).setOrigin(1, 0.5));
  }
  const line = (vals: number[], color: number) => {
    g.lineStyle(3, color, 1);
    g.beginPath();
    vals.forEach((v, i) => {
      const x = gx + (gw * i) / (TIMELINE_POINTS - 1);
      const y = gy + gh - (gh * v) / 100;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.strokePath();
  };
  line(rep.timeline[1], 0xd0483a);
  line(rep.timeline[0], COLOR.goldHex);
  if (rep.turnSecond && rep.seconds > 0) {
    const x = gx + (gw * Math.min(rep.turnSecond, rep.seconds)) / rep.seconds;
    g.lineStyle(1, 0xe8d6a8, 0.7).lineBetween(x, gy, x, gy + gh);
    keep(text(scene, x, gy + gh + 4, t('report.turnMark'), 13, '#e8d6a8').setOrigin(0.5, 0));
  }
  keep(text(scene, gx, gy + gh + 4, '0 s', 13, COLOR.dim));
  keep(text(scene, gx + gw, gy + gh + 4, `${rep.seconds} s`, 13, COLOR.dim).setOrigin(1, 0));
  keep(text(scene, gx + 10, gy + 8, `— ${t('report.mine')}`, 14, COLOR.gold));
  keep(text(scene, gx + 10, gy + 26, `— ${t('report.foes')}`, 14, COLOR.bad));

  // Hinweise zur Auswertung, je Truppart zusammengefasst
  const mine = rep.squads[0];
  const hints: string[] = [];
  const name = (q: SquadLine) => unitName(q.unit, scene.factionOf(q.side));
  const groups = new Map<string, { dealt: number; value: number }>();
  for (const q of mine) {
    const gr = groups.get(name(q)) ?? { dealt: 0, value: 0 };
    gr.dealt += q.dealt;
    gr.value += q.value;
    groups.set(name(q), gr);
  }
  const byValue = [...groups.entries()]
    .map(([n, gr]) => ({ n, per: Math.floor((gr.dealt * 100) / Math.max(1, gr.value)) }))
    .sort((a, b) => b.per - a.per);
  if (byValue.length) hints.push(t('report.hint.bestValue', { name: byValue[0].n, n: byValue[0].per }));
  if (byValue.length > 1) {
    const w = byValue[byValue.length - 1];
    hints.push(t('report.hint.worstValue', { name: w.n, n: w.per }));
  }
  const wiped = mine.filter((q) => q.lost === q.size).length;
  if (wiped) hints.push(t('report.hint.wiped', { n: wiped }));
  if (rep.squads[1].length) {
    const foe = rep.squads[1][0];
    hints.push(t('report.hint.topFoe', { name: name(foe), n: foe.dealt }));
  }
  const ratio = Math.round((rep.totals[0].dealt * 100) / Math.max(1, rep.totals[1].dealt));
  hints.push(t('report.hint.ratio', { pct: ratio }));
  keep(text(scene, lx, Y0 + PH - 168, t('report.hints'), 15, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' }));
  keep(
    text(scene, lx, Y0 + PH - 140, hints.map((h) => `• ${h}`).join('\n'), 16, COLOR.text, { lineSpacing: 6, wordWrap: { width: PW - 80 } }),
  );
}

/** Jeder Trupp einer Seite einzeln, in Seiten zu 12. */
function squadPage(
  scene: BattleScene,
  rep: BattleReport,
  side: Side,
  part: number,
  keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
  go: (part: number) => void,
) {
  const list = rep.squads[side];
  const pages = Math.max(1, Math.ceil(list.length / ROWS));
  const p = Math.min(part, pages - 1);
  const top = Y0 + 124;
  const cols = [X0 + 40, X0 + 520, X0 + 640, X0 + 760, X0 + 880, X0 + 1010];
  const heads = ['squad', 'lost', 'dealt', 'taken', 'kills', 'per100'];
  heads.forEach((h, i) =>
    keep(
      text(scene, cols[i], top, t(`report.col.${h}`), 14, COLOR.gold, { fontFamily: 'Cinzel, serif', fontStyle: '700' }).setOrigin(
        i === 0 ? 0 : 0.5,
        0,
      ),
    ),
  );
  const g = keep(scene.add.graphics());
  g.lineStyle(1, COLOR.panelEdge, 1).lineBetween(X0 + 30, top + 24, X0 + PW - 30, top + 24);
  const maxDealt = Math.max(1, ...list.map((q) => q.dealt));
  const fac = scene.factionOf(side);
  list.slice(p * ROWS, p * ROWS + ROWS).forEach((q, i) => {
    const y = top + 32 + i * 34;
    const icon = keep(scene.add.image(cols[0] + 14, y + 26, ensureUnitTexture(scene, fac, q.unit)).setOrigin(0.5, 1));
    icon.setScale(Math.min(0.6, 30 / icon.height, 34 / icon.width));
    const lead = q.id === 999 ? ' ♛' : scene.run.squads.find((s) => s.id === q.id && side === 0)?.leader ? ' ♛' : '';
    keep(text(scene, cols[0] + 36, y + 5, `${shortName(q.unit, fac)}${lead}`, 15, COLOR.text));
    keep(
      text(
        scene,
        cols[1],
        y + 4,
        `${q.lost}/${q.size}`,
        16,
        q.lost === q.size ? COLOR.bad : q.lost === 0 ? COLOR.good : COLOR.text,
      ).setOrigin(0.5, 0),
    );
    g.fillStyle(0x221a18, 1).fillRect(cols[2] - 40, y + 25, 80, 5);
    g.fillStyle(side === 0 ? 0xb8902e : 0xb8402e, 1).fillRect(cols[2] - 40, y + 25, (80 * q.dealt) / maxDealt, 5);
    keep(text(scene, cols[2], y + 4, `${q.dealt}`, 16, COLOR.text).setOrigin(0.5, 0));
    keep(text(scene, cols[3], y + 4, `${q.taken}`, 16, COLOR.dim).setOrigin(0.5, 0));
    keep(text(scene, cols[4], y + 4, `${q.kills}`, 16, COLOR.text).setOrigin(0.5, 0));
    keep(text(scene, cols[5], y + 4, `${q.dealtPer100}`, 16, COLOR.text).setOrigin(0.5, 0));
  });
  keep(text(scene, X0 + 40, Y0 + PH - 40, t('report.per100Note'), 13, COLOR.dim));
  if (pages > 1) {
    const prev = button(scene, X0 + PW - 200, Y0 + PH - 32, 44, 32, '◂', () => go(p - 1), { size: 16 });
    const next = button(scene, X0 + PW - 60, Y0 + PH - 32, 44, 32, '▸', () => go(p + 1), { size: 16 });
    prev.setEnabled(p > 0);
    next.setEnabled(p < pages - 1);
    keep(prev.container);
    keep(next.container);
    prev.container.setDepth(D + 3);
    next.container.setDepth(D + 3);
    keep(text(scene, X0 + PW - 130, Y0 + PH - 32, `${p + 1}/${pages}`, 15, COLOR.text).setOrigin(0.5));
  }
}
