// Feldlager: untere Leiste mit Gold, Knöpfen und ☰-Menü.
import { openSettings } from '../../gfx/settings';
import { openHelp } from '../../gfx/help';
import { sfx } from '../../audio/sfx';
import { DEPTH_UI } from '../../gfx/field';
import { FIELD_BOTTOM, H, PANEL_TOP, W } from '../../gfx/iso';
import { icon as uiIcon, button, COLOR, fadeTo, panel, text, title, fpx } from '../../gfx/ui';
import { MOBILE } from '../../gfx/mobile';
import { healAll, healCost } from '../../core/campaign';
import { relicSum } from '../../core/relics';
import { showRelicList } from '../../gfx/relicUi';
import { ARCHETYPES } from '../../core/archetypes';
import { autoPlace } from '../../core/autoplace';
import { dismissAll, dismissValue, maxSquads, recruitPrice, squadValue } from '../../core/run';
import { saveRun } from '../../platform/save';
import { t } from '../../i18n';
import { sceneActions } from '../../gfx/focus';
import { campaignShort } from '../../gfx/campaignText';
import type { DeployScene } from '../DeployScene';
import { renderSelection, switchTab } from './selection';
import { showArchetypePicker, showEnemyList } from './pickers';
import { renderPlans } from './placement';

/** Breite der Angaben links in der Leiste (Welle, Gold, Heer). */
const ARMY_W = MOBILE ? 128 : 132;

// ---------------- Lager (eine schmale Leiste unten) ----------------
export function buildCamp(scene: DeployScene) {
  const run = scene.run;
  const M = MOBILE;
  const T = PANEL_TOP;
  const bh = H - T - 6; // Höhe der Leiste
  const yc = T + bh / 2;
  const h = bh - 10; // Knopfhöhe
  panel(scene, 6, T, W - 12, bh);
  // Platzhalter von links nach rechts
  let x = 18;
  const next = (w: number) => {
    const cx = x + w / 2;
    x += w + 8;
    return cx;
  };
  // Welle, Gold, Heer
  if (run.campaign) title(scene, x, T + 4, campaignShort(run), M ? 17 : 15);
  else title(scene, x, T + 4, t('wave.label', { n: run.wave }), M ? 19 : 17);
  uiIcon(scene, 'gold', x + 8, T + (M ? 38 : 33), M ? 20 : 17);
  scene.goldText = title(scene, x + (M ? 21 : 19), T + (M ? 27 : 24), '', M ? 18 : 15, '#e0c27a');
  scene.armyText = text(scene, x, T + (M ? 50 : 43), '', 13, COLOR.dim);
  next(ARMY_W);
  // Anwerben: ein Knopf öffnet die Liste der Archetypen
  // Am Handy schmaler, wenn „Alle heilen“ dazukommt, sonst bleibt für „Zum Kampf!“ kein Platz
  const bw = M && run.campaign ? 176 : 3 * (M ? 96 : 86) + 16;
  scene.archBtn = button(scene, next(bw), yc, bw, h, '', () => showArchetypePicker(scene), { size: 14 });
  const a1 = scene.add
    .text(0, -h / 4 + 1, t('deploy.recruitBtn'), {
      fontFamily: '"Cinzel", serif',
      fontSize: `${fpx(M ? 19 : 16)}px`,
      fontStyle: '700',
      color: COLOR.gold,
      stroke: '#000',
      strokeThickness: 3,
    })
    .setOrigin(0.5);
  const a2 = scene.add
    .text(0, h / 4, t('deploy.unitTypes', { n: ARCHETYPES.length }), {
      fontFamily: '"EB Garamond", serif',
      fontSize: `${fpx(M ? 15 : 13)}px`,
      fontStyle: '600',
      color: COLOR.text,
    })
    .setOrigin(0.5);
  for (const line of [a1, a2]) line.setScale(Math.min(1, (bw - 14) / line.width));
  scene.archBtn.container.addAt([a1, a2], 2);
  const fs = M ? 17 : 14;
  const aw = M ? 116 : 110;
  button(
    scene,
    next(aw),
    yc,
    aw,
    h,
    t('deploy.autoplace'),
    () => {
      autoPlace(scene.run, true);
      scene.changed();
    },
    { size: fs },
  );
  const uw = M ? 96 : 86;
  scene.undoBtn = button(scene, next(uw), yc, uw, h, t('deploy.undo'), () => scene.undo(), { size: fs });
  const pw = M ? 124 : 116;
  scene.plansBtn = button(
    scene,
    next(pw),
    yc,
    pw,
    h,
    t('deploy.enemyPlans'),
    () => {
      scene.showPlans = !scene.showPlans;
      renderPlans(scene);
    },
    {
      size: fs,
      onHover: (on) => {
        scene.planHint?.setVisible(on);
      },
    },
  );
  scene.planHint = text(scene, W / 2, FIELD_BOTTOM - (M ? 70 : 50), t('deploy.enemyPlansHint'), M ? 18 : 14, COLOR.text, {
    align: 'center',
    backgroundColor: '#0d0a0acc',
    padding: { x: 10, y: 6 },
  })
    .setOrigin(0.5, 1)
    .setDepth(DEPTH_UI + 20)
    .setVisible(false);
  // Gegner: Knopf mit Gold und Trupps, öffnet die Liste mit Befehlen
  const ew = M ? 150 : 150;
  const w = scene.wave;
  const vet = w.squads[0]?.vet ?? 0;
  const eb = button(scene, next(ew), yc, ew, h, '', () => showEnemyList(scene), { size: 14 });
  const t1 = scene.add
    .text(0, -h / 4 + 1, t('deploy.enemyBtn'), {
      fontFamily: '"Cinzel", serif',
      fontSize: `${fpx(M ? 17 : 14)}px`,
      fontStyle: '700',
      color: '#e0a090',
      stroke: '#000',
      strokeThickness: 3,
    })
    .setOrigin(0.5);
  const t2 = scene.add
    .text(0, h / 4, t('deploy.enemySummary', { gold: w.budget, n: w.squads.length }) + (vet ? ` · +${vet} %` : ''), {
      fontFamily: '"EB Garamond", serif',
      fontSize: `${fpx(M ? 14 : 13)}px`,
      fontStyle: '600',
      color: vet ? COLOR.bad : COLOR.text,
    })
    .setOrigin(0.5);
  for (const line of [t1, t2]) line.setScale(Math.min(1, (ew - 12) / line.width));
  eb.container.addAt([t1, t2], 2);
  // Kampagne: alle Trupps auffüllen und heilen (kostet Gold)
  if (run.campaign) {
    const hw = M ? 140 : 124;
    scene.healAllBtn = button(
      scene,
      next(hw),
      yc,
      hw,
      h,
      t('deploy.healAll'),
      () => {
        const cost = healAllCost(scene);
        if (cost <= 0 || scene.run.gold < cost) return;
        scene.run.gold -= cost;
        healAll(scene.run);
        sfx.play('pick');
        scene.changed();
      },
      { size: fs },
    );
  }
  // Mehr: Alle entlassen, Hilfe, Ton, Hauptmenü
  const mw = M ? 64 : 52;
  const mx = next(mw);
  button(scene, mx, yc, mw, h, '☰', () => toggleMore(scene), { size: M ? 24 : 20, font: 'body' });
  buildMore(scene, mx, T);
  scene.fight = button(
    scene,
    (x + W - 12) / 2,
    yc,
    W - 12 - x,
    h,
    t('deploy.toBattle'),
    () => {
      if (!scene.run.squads.length) return;
      saveRun(scene.run);
      fadeTo(scene, 'Battle');
    },
    { primary: true, size: M ? 22 : 18 },
  );
  sceneActions(scene, {
    undo: () => {
      scene.undo();
      return true;
    },
    // Zurück: offenes Fenster oder Auswahl schließen; ohne beides bleibt es beim Fokus (Schließen-Knöpfe)
    back: () => {
      const open = scene.pathDraw || scene.multi.length || scene.sel || scene.moreObjs.some((o) => o.visible);
      if (!open) return false;
      scene.pathDraw = null;
      scene.multi = [];
      scene.sel = null;
      scene.moreObjs.forEach((o) => o.setVisible(false));
      renderSelection(scene);
      return true;
    },
    tabNext: () => switchTab(scene),
    tabPrev: () => switchTab(scene),
  });
  scene.lastState = scene.snapshot();
  refreshCamp(scene);
}

/** Kleines Menü über dem ☰-Knopf: selten gebrauchte Befehle. */
export function buildMore(scene: DeployScene, mx: number, T: number) {
  const M = MOBILE;
  const bw = M ? 230 : 190;
  const bh = M ? 52 : 36;
  // Relikte gibt es nur in der Kampagne (Wunsch des Nutzers Dezember 2026)
  const camp = !!scene.run.campaign;
  const n = camp ? 6 : 5;
  const PH = n * (bh + 8) + 8;
  const px = Math.min(W - 8 - bw - 16, mx - (bw + 16) / 2);
  const py = T - PH - 6;
  const bg = panel(scene, px, py, bw + 16, PH, 0.97).setDepth(DEPTH_UI + 30);
  const cx = px + 8 + bw / 2;
  const at = (i: number) => py + 8 + bh / 2 + (i >= 3 && !camp ? i - 1 : i) * (bh + 8);
  const fs = M ? 18 : 15;
  const close = () => scene.moreObjs.forEach((o) => o.setVisible(false));
  scene.dismissAllBtn = button(
    scene,
    cx,
    at(0),
    bw,
    bh,
    t('deploy.dismissAll'),
    () => {
      if (!scene.run.squads.length) return;
      if (!scene.confirmAll) {
        scene.confirmAll = true;
        refreshCamp(scene);
        return;
      }
      scene.confirmAll = false;
      dismissAll(scene.run);
      sfx.play('pick');
      scene.sel = null;
      close();
      scene.changed();
    },
    { size: fs },
  );
  const help = button(
    scene,
    cx,
    at(1),
    bw,
    bh,
    t('deploy.help'),
    () => {
      close();
      openHelp(scene);
    },
    { size: fs },
  );
  const relics = camp
    ? button(
        scene,
        cx,
        at(2),
        bw,
        bh,
        t('relic.menu', { n: scene.run.relics?.length ?? 0 }),
        () => {
          close();
          showRelicList(scene, scene.run);
        },
        { size: fs },
      )
    : null;
  const soundLabel = () => t(sfx.muted ? 'deploy.soundOn' : 'deploy.soundOff');
  const snd = button(
    scene,
    cx,
    at(3),
    bw,
    bh,
    soundLabel(),
    () => {
      sfx.toggleMute();
      sfx.play('click');
    },
    { size: fs },
  );
  const off = sfx.onMuteChange(() => snd.setLabel(soundLabel()));
  scene.events.once('shutdown', off);
  const settings = button(
    scene,
    cx,
    at(4),
    bw,
    bh,
    t('settings.button'),
    () => {
      close();
      openSettings(scene, {
        onRebuild: () => {
          saveRun(scene.run);
          scene.scene.restart();
        },
      });
    },
    { size: fs },
  );
  const menu = button(scene, cx, at(5), bw, bh, t('map.mainMenu'), () => fadeTo(scene, 'Menu'), { size: fs });
  scene.moreObjs = [
    bg,
    scene.dismissAllBtn.container,
    help.container,
    ...(relics ? [relics.container] : []),
    snd.container,
    settings.container,
    menu.container,
  ];
  for (const o of scene.moreObjs) o.setDepth(DEPTH_UI + 30);
  close();
}

export function healAllCost(scene: DeployScene): number {
  return scene.run.squads.reduce((sum, q) => sum + healCost(q, scene.run.campaign?.leader, relicSum(scene.run, 'healOffPct')), 0);
}

export function toggleMore(scene: DeployScene) {
  const open = !scene.moreObjs[0].visible;
  scene.confirmAll = false;
  refreshCamp(scene);
  scene.moreObjs.forEach((o) => o.setVisible(open));
}

export function refreshCamp(scene: DeployScene) {
  const run = scene.run;
  scene.goldText.setText(t('map.gold', { n: run.gold })).setScale(1);
  scene.goldText.setScale(Math.min(1, (ARMY_W - 21) / scene.goldText.width));
  const value = run.squads.reduce((s, q) => s + squadValue(q), 0);
  scene.armyText.setText(t('deploy.army', { n: run.squads.length, max: maxSquads(scene.run), value })).setScale(1);
  scene.armyText.setScale(Math.min(1, ARMY_W / scene.armyText.width));
  scene.archBtn?.setEnabled(run.squads.length < maxSquads(scene.run) && ARCHETYPES.some((a) => recruitPrice(run, a) <= run.gold));
  scene.fight.setEnabled(run.squads.length > 0);
  scene.undoBtn.setEnabled(scene.undoStack.length > 0);
  const back = run.squads.reduce((sum, q) => sum + dismissValue(q, run), 0);
  scene.dismissAllBtn.setLabel(scene.confirmAll ? t('deploy.reallyGold', { gold: back }) : t('deploy.dismissAll'));
  scene.dismissAllBtn.setEnabled(run.squads.some((q) => !q.leader));
  if (scene.healAllBtn) {
    const hc = healAllCost(scene);
    scene.healAllBtn.setLabel(hc > 0 ? t('deploy.healAllCost', { gold: hc }) : t('deploy.allHealthy'));
    scene.healAllBtn.setEnabled(hc > 0 && run.gold >= hc);
  }
}
