// Feldlager mit Steuerkreuz oder Pfeiltasten: ein Zeiger springt Feld für Feld über die Karte.
// Bestätigen nimmt einen eigenen Trupp auf und stellt ihn wieder hin, zeigt Gegner und Gelände.
// Hinein kommt man mit „Hoch“ aus der unteren Leiste (wenn darüber kein Knopf mehr liegt), hinaus mit „Zurück“ oder „Runter“ am Rand.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DEPTH_FX } from '../../gfx/field';
import { cellCenter, cellCorners } from '../../gfx/iso';
import { COLOR, text } from '../../gfx/ui';
import { whileActive } from '../../gfx/sceneEvents';
import { pauseFocus, sceneActions, sceneEdge } from '../../gfx/focus';
import { actionGlyph } from '../../gfx/glyphs';
import { cursorActive, lastDevice } from '../../input/hub';
import type { Dir } from '../../input/nav';
import { GRID, PLAYER_ROWS } from '../../core/types';
import { isPlayerCell } from '../../core/run';
import { t } from '../../i18n';
import type { DeployScene } from '../DeployScene';
import { dropSquad, squadAt } from './placement';
import { renderSelection } from './selection';

const NEIGHBORS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const SCREEN_DIR: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Nachbarfeld, das auf dem Bildschirm am ehesten in Richtung `dir` liegt (Ansicht ist schräg), oder null am Rand. */
export function stepCell(cx: number, cy: number, dir: Dir): { cx: number; cy: number } | null {
  const a = cellCenter(cx, cy);
  const [ux, uy] = SCREEN_DIR[dir];
  let best: { cx: number; cy: number } | null = null;
  let bestDot = 0.5;
  for (const [dx, dy] of NEIGHBORS) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
    const b = cellCenter(nx, ny);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dot = ((b.x - a.x) * ux + (b.y - a.y) * uy) / len;
    if (dot > bestDot) {
      bestDot = dot;
      best = { cx: nx, cy: ny };
    }
  }
  return best;
}

function startCell(scene: DeployScene): { cx: number; cy: number } {
  const own = scene.sel?.squad ?? scene.run.squads.find((q) => q.cx !== null && q.cy !== null);
  if (own && own.cx !== null && own.cy !== null) return { cx: own.cx, cy: own.cy };
  return { cx: Math.floor(GRID / 2), cy: PLAYER_ROWS[Math.floor(PLAYER_ROWS.length / 2)] };
}

export function padEnter(scene: DeployScene) {
  scene.pathDraw = null;
  scene.padCur = startCell(scene);
  scene.padCarry = null;
  pauseFocus(scene, true);
  sfx.play('click');
  drawPadCursor(scene);
}

export function padExit(scene: DeployScene) {
  if (!scene.padCur) return;
  scene.padCur = null;
  scene.padCarry = null;
  scene.hoverG.clear();
  drawPadCursor(scene);
  pauseFocus(scene, false);
}

function confirm(scene: DeployScene) {
  const cur = scene.padCur!;
  const carry = scene.padCarry;
  scene.confirmDismiss = false;
  if (carry) {
    scene.padCarry = null;
    if (carry.cx === cur.cx && carry.cy === cur.cy) sfx.play('click');
    else dropSquad(scene, carry, cur);
    drawPadCursor(scene);
    return;
  }
  const own = squadAt(scene, cur.cx, cur.cy);
  const foe = scene.wave.squads.find((s) => s.cx === cur.cx && s.cy === cur.cy);
  scene.info.hide();
  if (own) {
    if (!scene.multi.includes(own)) scene.multi = [];
    scene.sel = { side: 0, squad: own };
    scene.padCarry = own;
    sfx.play('click');
  } else if (foe) {
    scene.multi = [];
    scene.sel = { side: 1, enemy: foe };
    sfx.play('click');
  } else {
    scene.sel = null;
    scene.multi = [];
    const c = cellCenter(cur.cx, cur.cy);
    scene.info.show(cur.cx, cur.cy, c.x, c.y);
  }
  renderSelection(scene);
  drawPadCursor(scene);
}

function move(scene: DeployScene, dir: Dir) {
  const cur = scene.padCur!;
  const next = stepCell(cur.cx, cur.cy, dir);
  if (!next) {
    // unten aus dem Feld heraus: zurück zu den Knöpfen
    if (dir === 'down' && !scene.padCarry) padExit(scene);
    return;
  }
  scene.padCur = next;
  scene.info.hide();
  drawPadCursor(scene);
  const c = cellCenter(next.cx, next.cy);
  scene.zc.reveal(c.x, c.y);
}

/** Zeiger, beim Tragen die Zielfelder (grün = frei, rot = geht nicht) und ein kurzer Hinweis auf die Knöpfe. */
export function drawPadCursor(scene: DeployScene) {
  scene.padG ??= scene.add.graphics().setDepth(DEPTH_FX + 7);
  scene.padHint ??= text(scene, 0, 0, '', 13, COLOR.text)
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_FX + 7);
  const g = scene.padG.clear();
  const cur = scene.padCur;
  scene.padHint.setVisible(!!cur);
  if (!cur) return;
  const carry = scene.padCarry;
  if (carry && carry.cx !== null && carry.cy !== null) {
    const group = scene.multi.length >= 2 && scene.multi.includes(carry) ? scene.multi : [carry];
    const dx = cur.cx - carry.cx;
    const dy = cur.cy - carry.cy;
    const ok = group.every((q) => isPlayerCell(q.cx! + dx, q.cy! + dy));
    for (const q of group) {
      const tc = cellCorners(q.cx! + dx, q.cy! + dy);
      g.fillStyle(ok ? 0x7fbf5a : 0xd0483a, 0.25).fillPoints(tc, true);
      g.lineStyle(2, ok ? 0x9fdf7a : 0xd0483a, 0.8).strokePoints(tc, true);
    }
  }
  const corners = cellCorners(cur.cx, cur.cy);
  g.lineStyle(5, 0x000000, 0.55).strokePoints(corners, true);
  g.lineStyle(3, COLOR.goldHex, 1).strokePoints(corners, true);
  const pad = lastDevice() === 'gamepad';
  const own = squadAt(scene, cur.cx, cur.cy);
  const foe = scene.wave.squads.some((s) => s.cx === cur.cx && s.cy === cur.cy);
  const a = actionGlyph('confirm', pad);
  const b = actionGlyph('back', pad);
  const what = carry
    ? t('deploy.pad.place', { a })
    : own
      ? t('deploy.pad.pick', { a })
      : foe
        ? t('deploy.pad.look', { a })
        : t('deploy.pad.terrain', { a });
  const back = carry ? t('deploy.pad.cancel', { b }) : t('deploy.pad.leave', { b });
  const c = cellCenter(cur.cx, cur.cy);
  const top = Math.min(...corners.map((p) => p.y));
  scene.padHint.setText(`${what}   ${back}`).setPosition(c.x, top - 4);
  scene.padHint.setBackgroundColor('#140e0ccc').setPadding(5, 2, 5, 2);
}

/** Meldet Steuerkreuz und Bestätigen für das Feld an. Einmal in `create`. */
export function setupPadField(scene: DeployScene) {
  const active = () => !!scene.padCur;
  const dir = (d: Dir) => () => {
    if (!active()) return false;
    move(scene, d);
    return true;
  };
  sceneActions(scene, {
    up: dir('up'),
    down: dir('down'),
    left: dir('left'),
    right: dir('right'),
    confirm: () => {
      if (!active()) return false;
      confirm(scene);
      return true;
    },
    back: () => {
      if (!active()) return false;
      if (scene.padCarry) {
        scene.padCarry = null;
        drawPadCursor(scene);
      } else padExit(scene);
      return true;
    },
    undo: () => {
      // Rückgängig ersetzt die Trupps: ein getragener wäre danach ein alter Stand
      scene.padCarry = null;
      return false;
    },
  });
  sceneEdge(scene, (d) => {
    if (d !== 'up' || active()) return false;
    padEnter(scene);
    return true;
  });
  // Maus oder Stick-Zeiger übernehmen: Feldzeiger weg
  whileActive(scene, Phaser.Scenes.Events.UPDATE, () => {
    if (active() && (cursorActive() || lastDevice() === 'mouse')) padExit(scene);
  });
}
