// Feldlager: Anwerben-Fenster und Gegnerliste.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DEPTH_UI } from '../../gfx/field';
import { button, COLOR, text, title, fpx } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { DEFAULT_ORDERS } from '../../core/types';
import { loadoutCost, type Loadout } from '../../core/units';
import { ARCHETYPES } from '../../core/archetypes';
import { autoPlace } from '../../core/autoplace';
import { archFull, maxSquads, recruitArchetype, recruitPrice } from '../../core/run';
import { MAX_SAME_ARCH } from '../../core/campaign';
import { ordersShort } from '../../gfx/orderText';
import { t } from '../../i18n';
import { archDesc, archName, archStrong, archWeak, loadoutLongName } from '../../gfx/names';
import type { DeployScene } from '../DeployScene';
import { PW, M, IW, ZONE_Y1, PANEL_Y, sidePanelX, fitW } from './shared';
import { renderSelection, clearPanel, finishPanel, drawFrame, unitName } from './selection';

/** Handy: Übersicht über das gegnerische Heer als Fenster. */
export function showEnemyList(scene: DeployScene) {
  clearPanel(scene);
  scene.selG.clear();
  scene.sel = null;
  scene.multi = [];
  // nach Truppart und Befehl zusammengefasst, damit man gezielt kontern kann
  const byKey = new Map<string, { l: Loadout; n: number; ord: string }>();
  for (const e of scene.wave.squads) {
    const ord = ordersShort(e.orders ?? DEFAULT_ORDERS);
    const k = `${loadoutLongName(e.unit)}|${ord}`;
    const g = byKey.get(k);
    if (g) g.n++;
    else byKey.set(k, { l: e.unit, n: 1, ord });
  }
  const all = [...byKey.values()].sort((a, b) => b.n * loadoutCost(b.l) - a.n * loadoutCost(a.l));
  const px = sidePanelX(true, PW);
  const py = PANEL_Y;
  const D = DEPTH_UI + 6;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => scene.padd(o);
  const w = scene.wave;
  add(title(scene, px + M, py + 10, t('deploy.enemies'), 18, '#e0a090').setDepth(D + 1));
  add(button(scene, px + PW - 18, py + 20, 24, 24, '×', () => renderSelection(scene), { size: 16 }).container).setDepth(D + 3);
  const vet = w.squads[0]?.vet ?? 0;
  const head = add(
    text(
      scene,
      px + M,
      py + 36,
      t('deploy.enemySummary', { gold: w.budget, n: w.squads.length }) +
        (vet ? t('deploy.veterans', { pct: vet }) : '') +
        '\n' +
        t('deploy.tapEnemy'),
      13,
      vet ? COLOR.bad : COLOR.dim,
      { wordWrap: { width: IW }, lineSpacing: -3 },
    ).setDepth(D + 1),
  );
  let y = head.y + head.height + 8;
  const maxY = ZONE_Y1 - 26;
  let shown = 0;
  // Jede Truppart als Karte mit großem Bild; die Zeilenhöhe passt sich der Anzahl an
  const rowH = Phaser.Math.Clamp(Math.floor((maxY - y) / Math.max(1, all.length)), 44, 76);
  const pic = rowH - 8;
  for (const e of all) {
    if (shown && y + rowH > maxY) break;
    const card = add(scene.add.graphics().setDepth(D));
    card.fillStyle(0x000000, 0.28).fillRoundedRect(px + M - 4, y, IW + 8, rowH - 4, 6);
    card.lineStyle(1, 0x6a3a2a, 0.7).strokeRoundedRect(px + M - 4, y, IW + 8, rowH - 4, 6);
    const img = add(
      scene.add
        .image(px + M + pic / 2, y + rowH - 6, ensureUnitTexture(scene, scene.run.enemyFaction, e.l))
        .setOrigin(0.5, 1)
        .setFlipX(true)
        .setDepth(D + 1),
    );
    img.setScale(Math.min(pic / img.height, pic / img.width));
    const tx = px + M + pic + 10;
    const t1 = add(
      text(scene, tx, y + 4, unitName(e.l, scene.run.enemyFaction), 15, COLOR.text, {
        wordWrap: { width: IW - pic - 50 },
        lineSpacing: -4,
      }).setDepth(D + 1),
    );
    add(
      title(scene, px + PW - M - 4, y + (rowH - 4) / 2, `${e.n}×`, 20, '#e0a090')
        .setOrigin(1, 0.5)
        .setDepth(D + 1),
    );
    add(
      text(scene, tx, t1.y + t1.height, e.ord, 12, '#e0a090', {
        fontStyle: 'italic',
        wordWrap: { width: IW - pic - 50 },
        lineSpacing: -3,
      }).setDepth(D + 1),
    );
    y += rowH;
    shown++;
  }
  if (all.length > shown) {
    add(
      text(scene, px + PW - M, y, t('deploy.more', { n: all.length - shown }), 13, COLOR.dim)
        .setOrigin(1, 0)
        .setDepth(D + 1),
    );
    y += 20;
  }
  drawFrame(scene, px, py, y - py + 4, COLOR.bloodHex, false);
  finishPanel(scene);
}

/** Archetypen-Modus: Liste der festen Trupps zum Anwerben. */
export function showArchetypePicker(scene: DeployScene) {
  clearPanel(scene);
  scene.selG.clear();
  scene.sel = null;
  scene.multi = [];
  const f = scene.run.faction;
  const ROW = 46;
  const px = sidePanelX(true, PW);
  const py = PANEL_Y;
  const D = DEPTH_UI + 6;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => scene.padd(o);
  add(title(scene, px + M, py + 10, t('deploy.recruit'), 18, COLOR.gold).setDepth(D + 1));
  add(button(scene, px + PW - 18, py + 20, 24, 24, '×', () => renderSelection(scene), { size: 16 }).container).setDepth(D + 3);
  add(
    text(
      scene,
      px + M,
      py + 36,
      t('deploy.goldSquads', { gold: scene.run.gold, n: scene.run.squads.length, max: maxSquads(scene.run) }),
      13,
      COLOR.dim,
    ).setDepth(D + 1),
  );
  let y = py + 58;
  const NOTE = t('deploy.recruitNote');
  let note: Phaser.GameObjects.Text | null = null;
  ARCHETYPES.forEach((a) => {
    const cost = recruitPrice(scene.run, a);
    const full = archFull(scene.run, a.unit);
    const ok = scene.run.gold >= cost && scene.run.squads.length < maxSquads(scene.run) && !full;
    const b = button(
      scene,
      px + PW / 2,
      y + ROW / 2 - 2,
      IW,
      ROW - 4,
      '',
      () => {
        if (!ok || !recruitArchetype(scene.run, a)) return;
        autoPlace(scene.run);
        sfx.play('pick');
        scene.changed();
        showArchetypePicker(scene);
      },
      {
        size: 13,
        onHover: (on) => note?.setText(on ? `${archName(a.id, f)}: ${archDesc(a.id)}` : NOTE).setColor(on ? COLOR.text : COLOR.dim),
      },
    );
    b.setEnabled(ok);
    const L = -IW / 2;
    const img = scene.add.image(L + 20, ROW / 2 - 6, ensureUnitTexture(scene, f, a.unit)).setOrigin(0.5, 1);
    img.setScale(Math.min(0.6, 32 / img.height, 32 / img.width));
    const t3 = scene.add
      .text(IW / 2 - 8, -ROW / 2 + 6, full ? t('deploy.archMax', { n: MAX_SAME_ARCH }) : t('map.gold', { n: cost }), {
        fontFamily: '"Cinzel", serif',
        fontSize: `${fpx(13)}px`,
        fontStyle: '700',
        color: ok ? '#e0c27a' : full ? COLOR.dim : COLOR.bad,
      })
      .setOrigin(1, 0);
    const t1 = fitW(
      scene.add.text(L + 42, -ROW / 2 + 5, archName(a.id, f), {
        fontFamily: '"Cinzel", serif',
        fontSize: `${fpx(14)}px`,
        fontStyle: '700',
        color: ok ? COLOR.gold : COLOR.dim,
      }),
      IW / 2 - 8 - t3.width - 6 - (L + 42),
    );
    const t2 = fitW(
      scene.add.text(L + 42, 2, `▲ ${archStrong(a.id)}  ▼ ${archWeak(a.id)}`, {
        fontFamily: '"EB Garamond", serif',
        fontSize: `${fpx(12)}px`,
        color: COLOR.text,
      }),
      IW - 50,
    );
    b.container.addAt([img, t1, t2, t3], 2);
    add(b.container).setDepth(D + 2);
    y += ROW;
  });
  note = add(text(scene, px + M, y + 4, NOTE, 13, COLOR.dim, { wordWrap: { width: IW }, lineSpacing: -3 }).setDepth(D + 1));
  y += 4 + 56;
  drawFrame(scene, px, py, y - py, COLOR.goldHex, true);
  finishPanel(scene);
}
