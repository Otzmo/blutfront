// Ereignis-Fenster: Text, Wahlmöglichkeiten mit ihren möglichen Folgen, danach das Ergebnis.
// Genutzt von Karte (Kampagne) und Feldlager (Wellen-Modus).
import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { EVENT_BY_ID, type EventChoice, type EventEffect } from '../content/events';
import type { BannerId } from '../content/effects';
import { canChooseEvent, chooseEvent, eventChoices, type EventLine, type EventResult } from '../core/events';
import type { RunState } from '../core/run';
import { num, t } from '../i18n';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { archName, bannerName, rankName, relicName } from './names';
import { button, COLOR, markObjects, panel, text, title } from './ui';

const signed = (n: number) => (n > 0 ? '+' : '−') + num(Math.abs(n));

/** Eine mögliche Wirkung als kurzer Text (vor der Wahl). */
function fxText(fx: EventEffect): string {
  switch (fx.k) {
    case 'gold':
    case 'fame':
    case 'enemy':
      return t(`event.fx.${fx.k}`, { n: signed(fx.n) });
    case 'wound':
      return t('event.fx.wound', { n: fx.n });
    case 'xp':
      return fx.n === 1 ? t('event.fx.xp1') : t('event.fx.xpN', { n: fx.n });
    case 'recruit':
      return t('event.fx.recruit', { rank: rankName(fx.rank) });
    default:
      return t(`event.fx.${fx.k}`);
  }
}

/** Alle möglichen Ausgänge einer Wahl („60 %: ein Relikt · 40 %: nichts“). */
export function choiceText(c: EventChoice): string {
  const one = (fx: EventEffect[]) => (fx.length ? fx.map(fxText).join(', ') : t('event.fx.nothing'));
  if (c.outcomes.length === 1) return one(c.outcomes[0].fx);
  return c.outcomes.map((o) => t('event.chance', { pct: o.pct, fx: one(o.fx) })).join(t('event.or'));
}

/** Ein eingetretenes Ergebnis als Satz. */
export function resultText(run: RunState, l: EventLine): string {
  switch (l.k) {
    case 'gold':
    case 'fame':
    case 'enemy':
      return t(`event.res.${l.k}`, { n: signed(l.n) });
    case 'wound':
    case 'fallback':
      return t(`event.res.${l.k}`, { n: l.n });
    case 'xp':
    case 'lose':
    case 'recruit':
      return t(`event.res.${l.k}`, { arch: archName(l.id, run.faction), rank: rankName(l.rank) });
    case 'relic':
      return t('event.res.relic', { name: relicName(l.id) });
    case 'banner':
      return t('event.res.banner', { name: bannerName(l.id as BannerId) });
    default:
      return t(`event.res.${l.k}`);
  }
}

/** Offenes Ereignis zeigen. `save` speichert den Lauf, `done` baut die Szene neu auf. */
export function showEvent(scene: Phaser.Scene, run: RunState, save: (run: RunState) => void, done: () => void) {
  const ev = run.event ? EVENT_BY_ID.get(run.event) : undefined;
  if (!ev) return;
  const all = markObjects(scene);
  const D = DEPTH_UI + 30;
  const PW = 900;
  const choices = eventChoices(run, ev);
  const ROW = 74;
  const PH = 200 + choices.length * ROW;
  const px = W / 2 - PW / 2;
  const py = Math.max(10, H / 2 - PH / 2 - 20);
  scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive();
  panel(scene, px, py, PW, PH, 0.97).setDepth(D + 1);
  // Zeichen des Ereignisses in einem Siegel
  const g = scene.add.graphics().setDepth(D + 2);
  g.fillStyle(0x000000, 0.4).fillCircle(px + 62, py + 64, 38);
  g.fillStyle(0x6a1a12, 1).fillCircle(px + 60, py + 62, 36);
  g.lineStyle(3, 0xe0c27a, 1).strokeCircle(px + 60, py + 62, 33);
  text(scene, px + 60, py + 62, ev.glyph, 34, '#f4e2b0')
    .setOrigin(0.5)
    .setDepth(D + 3);
  title(scene, px + 116, py + 22, t(`event.${ev.id}.name`), 26, COLOR.gold).setDepth(D + 2);
  text(scene, px + 116, py + 60, t(`event.${ev.id}.text`), 16, COLOR.text, { wordWrap: { width: PW - 150 }, lineSpacing: -2 }).setDepth(
    D + 2,
  );
  const body = markObjects(scene);
  choices.forEach(({ i, c }, k) => {
    const y = py + 140 + k * ROW;
    const ok = canChooseEvent(run, i);
    const b = button(
      scene,
      px + 40 + 140,
      y + 22,
      280,
      44,
      t(`event.${ev.id}.c${i}`),
      () => {
        const res = chooseEvent(run, i);
        if (!res) return;
        save(run);
        sfx.play('pick');
        for (const o of body()) o.destroy();
        showResult(scene, run, res, px, py, PW, PH, D, () => {
          for (const o of all()) o.destroy();
          done();
        });
      },
      { size: 16, primary: ok },
    );
    b.setEnabled(ok);
    b.container.setDepth(D + 3);
    const info = (c.cost ? t('event.cost', { n: c.cost }) + ' — ' : '') + choiceText(c);
    text(scene, px + 340, y + 22, info, 15, ok ? '#e8d8b0' : COLOR.dim, { wordWrap: { width: PW - 380 }, lineSpacing: -3 })
      .setOrigin(0, 0.5)
      .setDepth(D + 2);
  });
}

function showResult(
  scene: Phaser.Scene,
  run: RunState,
  res: EventResult,
  _px: number,
  py: number,
  PW: number,
  PH: number,
  D: number,
  close: () => void,
) {
  const head = res.risky ? t(res.outcome === 0 ? 'event.lucky' : 'event.unlucky') : t('event.done');
  title(scene, W / 2, py + 140, head, 22, res.risky && res.outcome > 0 ? '#e0705f' : COLOR.gold)
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  const lines = res.lines.map((l) => resultText(run, l)).join('\n');
  text(scene, W / 2, py + 176, lines, 17, COLOR.text, { align: 'center', wordWrap: { width: PW - 120 } })
    .setOrigin(0.5, 0)
    .setDepth(D + 2);
  button(scene, W / 2, py + PH - 36, 220, 44, t('event.next'), close, { size: 16, primary: true }).container.setDepth(D + 3);
}
