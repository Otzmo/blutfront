// Feldlager: Fenster des gewählten Trupps bzw. der Mehrfachauswahl (Profil, Befehle).
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DEPTH_UI } from '../../gfx/field';
import { cellCorners, PANEL_TOP } from '../../gfx/iso';
import { icon as uiIcon, button, COLOR, panel, text, title, wrapScaled } from '../../gfx/ui';
import { MOBILE, MOBILE_PANEL_SCALE } from '../../gfx/mobile';
import {
  healCost,
  heal,
  missingPermille,
  rankOf,
  promoteCost,
  buyPromotion,
  RIVAL_ID,
  carryBanner,
  MAX_CARRIED,
  heroSquadBonus,
  BAL,
} from '../../core/campaign';
import { type BannerId } from '../../content/effects';
import { RANK_PCT } from '../../content/campaign';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { DEFAULT_ORDERS, GRID } from '../../core/types';
import { groundOn } from '../../core/terrain';
import { loadoutCost, unitDef } from '../../core/units';
import { archetypeOf } from '../../core/archetypes';
import { addBonus, relicBonus, relicSum } from '../../core/relics';
import { canChooseSpec, specBonus } from '../../core/specs';
import { showSpecChoice } from '../../gfx/specUi';
import { autoPlace } from '../../core/autoplace';
import { dismiss, dismissValue, archFull, duplicate, maxSquads, duplicatePrice, squadValue } from '../../core/run';
import { ordersShort } from '../../gfx/orderText';
import { t } from '../../i18n';
import {
  archDesc,
  archName,
  archStrong,
  archWeak,
  armorLabel,
  bannerName,
  bannerText,
  baseName,
  loadoutName,
  rankName,
  specName,
  specText,
  weaponName,
} from '../../gfx/names';
import { terrainLinesFor, terrainName } from '../../gfx/campaignText';
import type { DeployScene } from '../DeployScene';
import { DetailLine, StatMods, profileDetail, PW, M, IW, ZONE_Y1, PANEL_Y, sidePanelX, fitW, setExplain } from './shared';
import { drawRange, terrainAt } from './placement';

/** Reiter im Trupp-Fenster wechseln (Schultertasten / Q, E). */
export function switchTab(scene: DeployScene): boolean {
  if (!scene.sel?.squad) return false;
  scene.tab = scene.tab === 'orders' ? 'profile' : 'orders';
  scene.ordersNote = '';
  sfx.play('pick');
  renderSelection(scene);
  return true;
}

/** Rahmen eines Feldlager-Fensters, nach dem Inhalt gezeichnet (Höhe aus dem Inhalt). */
export function drawFrame(scene: DeployScene, px: number, py: number, _PH: number, color: number, right: boolean) {
  const D = DEPTH_UI + 6;
  // Immer genau so groß wie die Aufstellungszone des Gegners.
  const PH = ZONE_Y1 - py;
  const g = scene.padd(panel(scene, px, py, PW, PH, 0.97));
  g.setDepth(D);
  g.lineStyle(2, color, 0.9).strokeRoundedRect(px, py, PW, PH, 6);
  scene.padd(scene.add.zone(px, py, PW, PH).setOrigin(0).setInteractive().setDepth(D));
  scene.panelRect = { px, py, PW, PH, right };
}

export { unitName } from '../../gfx/names';

// ---------------- Auswahl ----------------
export function clearPanel(scene: DeployScene) {
  scene.panelObjs.forEach((o) => o.destroy());
  scene.panelObjs = [];
  scene.panelWrap = null;
  scene.panelRect = null;
}

/** Handy: Auswahlfenster vergrößert an den Rand gegenüber dem Trupp legen. */
export function finishPanel(scene: DeployScene) {
  const r = scene.panelRect;
  if (!MOBILE || !r || scene.panelWrap) return;
  // Der Bedienblock unten (Gold, Knöpfe) bleibt sichtbar.
  const top = 6;
  const k = Math.min(MOBILE_PANEL_SCALE, (PANEL_TOP - top - 4) / r.PH, PW / r.PW);
  const tx = sidePanelX(r.right, r.PW * k);
  const ty = r.py;
  scene.panelWrap = wrapScaled(scene, scene.panelObjs, r.px, r.py, k, tx, ty);
  scene.panelObjs.push(scene.panelWrap.box);
}

export function renderSelection(scene: DeployScene) {
  renderSelectionInner(scene);
  finishPanel(scene);
}

export function renderSelectionInner(scene: DeployScene) {
  clearPanel(scene);
  scene.selG.clear();
  if (scene.multi.length >= 2) {
    renderGroup(scene);
    return;
  }
  const sel = scene.sel;
  if (!sel) return;
  const l = sel.squad ? sel.squad.unit : sel.enemy!.unit;
  const cx = sel.squad ? sel.squad.cx! : sel.enemy!.cx;
  const cy = sel.squad ? sel.squad.cy! : sel.enemy!.cy;
  const vet = sel.enemy?.vet ?? (sel.squad ? RANK_PCT[rankOf(sel.squad)] : 0);
  const d = unitDef(l);
  const tId = terrainAt(scene, cx, cy);
  drawRange(scene, d, cx, cy, sel.side, groundOn(tId, d).range);

  const right = cy >= GRID / 2;
  const px = sidePanelX(right, PW);
  const py = PANEL_Y;
  const enemy = sel.side === 1;
  const ordersTab = !enemy && scene.tab === 'orders';
  const D = DEPTH_UI + 6;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => scene.padd(o);
  const frame = (bottom: number) => drawFrame(scene, px, py, bottom - py + 10, enemy ? COLOR.bloodHex : COLOR.goldHex, right);
  const faction = enemy ? scene.run.enemyFaction : scene.run.faction;
  const icon = add(
    scene.add
      .image(px + M + 16, py + 52, ensureUnitTexture(scene, faction, l))
      .setOrigin(0.5, 1)
      .setDepth(D + 1)
      .setFlipX(enemy),
  );
  icon.setScale(Math.min(0.9, 44 / icon.height, 36 / icon.width));
  const arch0 = archetypeOf(l);
  const name = arch0 ? archName(arch0.id, faction) : l.base === 'geraet' ? weaponName(l.weapon) : baseName(l.base);
  add(fitW(title(scene, px + 48, py + 8, name, 17, enemy ? '#d0483a' : COLOR.gold), PW - 48 - 36).setDepth(D + 1));
  add(
    button(
      scene,
      px + PW - 18,
      py + 20,
      24,
      24,
      '×',
      () => {
        scene.sel = null;
        renderSelection(scene);
      },
      { size: 16 },
    ).container,
  ).setDepth(D + 3);
  // Untertitel: Rolle der Truppart in einem Satz statt der technischen Ausrüstung
  const archSub = archetypeOf(l);
  const sub = archSub
    ? archDesc(archSub.id)
    : l.base === 'geraet'
      ? `${baseName('geraet')} · ${armorLabel(l.base, l.armor)}`
      : loadoutName(l);
  // Eigener Trupp (beide Modi) bzw. nur in der Kampagne (Heilen, Banner, Kraft)
  const own = !enemy ? sel.squad! : null;
  const csq = own && scene.run.campaign ? own : null;
  const rankLine = own
    ? (own.leader ? t('deploy.leaderPrefix') : '') +
      rankName(rankOf(own)) +
      (own.spec ? ` · ${specName(own.spec)}` : '') +
      (vet ? ` (+${vet} %)` : '')
    : '';
  let subText: string;
  let subColor: string;
  if (csq) {
    const size = d.squadSize;
    const alive = csq.hp ? csq.hp.length : size;
    const pct = Math.round((1000 - missingPermille(csq)) / 10);
    subText = rankLine + '\n' + t('deploy.strength', { alive, size, pct });
    subColor = pct < 100 ? '#e0a060' : COLOR.dim;
  } else if (sel.enemy?.id === RIVAL_ID) {
    subText =
      t(sel.enemy.leader === 'flee' ? 'deploy.rivalFlees' : 'deploy.rivalToDeath') +
      (sel.enemy.banner ? ` · ⚑ ${bannerName(sel.enemy.banner)}` : '');
    subColor = '#e0a090';
  } else {
    subText = enemy
      ? t('deploy.enemyPrefix', { sub }) +
        (sel.enemy?.banner ? ` · ⚑ ${bannerName(sel.enemy.banner)}` : '') +
        (sel.enemy?.arrive ? t('deploy.reinforcement') : '')
      : rankLine + '\n' + t('deploy.ownSub', { sub, gold: loadoutCost(l) });
    subColor = sel.enemy?.banner ? '#e0a090' : COLOR.dim;
  }
  const subT = add(
    text(scene, px + 48, py + 31, subText, 13, subColor, { wordWrap: { width: PW - 48 - M }, lineSpacing: -4 }).setDepth(D + 1),
  );
  let y = Math.max(py + 58, subT.y + subT.height + 4);
  if (tId !== 0) {
    add(text(scene, px + M, y, t('deploy.standsIn', { name: terrainName(tId) }), 13, '#9fbf7a').setDepth(D + 1));
    y += 18;
  }
  const hw = (IW - 6) / 2;
  const half = (i: number) => px + M + hw / 2 + i * (hw + 6);
  // Erklärung beim Darüberfahren: auf der Befehlsseite im Erklärtext unten
  let stats: Phaser.GameObjects.Text | null = null;
  const hover = (msg: string) => (on: boolean) => {
    if (ordersTab && stats) setExplain(stats, on ? msg : scene.ordersBase);
  };
  if (own) {
    const cost = csq ? healCost(csq, scene.run.campaign?.leader, relicSum(scene.run, 'healOffPct')) : 0;
    // Banner tragen: durchschalten (keins → eigene Banner), höchstens drei werden getragen.
    const owned = scene.run.campaign?.banners ?? [];
    if (owned.length) {
      const cur = own.banner ?? null;
      const bb = button(
        scene,
        half(0),
        y + 12,
        hw,
        24,
        cur ? `⚑ ${bannerName(cur)}` : t('deploy.noBanner'),
        () => {
          const list: (BannerId | null)[] = [null, ...owned];
          let k = list.indexOf(cur);
          for (let tries = 0; tries < list.length; tries++) {
            k = (k + 1) % list.length;
            if (carryBanner(scene.run, own, list[k])) break;
          }
          sfx.play('pick');
          scene.changed();
        },
        {
          size: 13,
          font: 'body',
          onHover: hover(
            cur
              ? t('deploy.bannerNext', { name: bannerName(cur), text: bannerText(cur), max: MAX_CARRIED })
              : t('deploy.bannerGive', { max: MAX_CARRIED }),
          ),
        },
      );
      add(bb.container).setDepth(D + 3);
    }
    if (cost > 0) {
      const hb = button(
        scene,
        half(1),
        y + 12,
        hw,
        24,
        t('deploy.heal', { gold: cost }),
        () => {
          if (scene.run.gold < cost) return;
          scene.run.gold -= cost;
          heal(own);
          sfx.play('pick');
          scene.changed();
        },
        { size: 13, font: 'body' },
      );
      hb.setEnabled(scene.run.gold >= cost);
      add(hb.container).setDepth(D + 3);
    }
    // Veteranenrang kaufen und Richtung wählen: in den freien Platz der Reihe, sonst in eine neue Reihe
    const pc = promoteCost(own);
    let slot = owned.length ? (cost > 0 ? 2 : 1) : cost > 0 ? 1 : 0;
    const nextSlot = () => {
      if (slot === 2) {
        y += 30;
        slot = 0;
      }
    };
    if (pc > 0) {
      nextSlot();
      const next = rankOf(own) + 1;
      const pb = button(
        scene,
        half(slot),
        y + 12,
        hw,
        24,
        t('deploy.promote', { rank: t(`rank.${next}`), gold: pc }),
        () => {
          if (!buyPromotion(scene.run, own)) return;
          sfx.play('pick');
          scene.changed();
        },
        { size: 13, font: 'body', onHover: hover(t('deploy.promoteHint', { rank: t(`rank.${next}`), pct: RANK_PCT[next] })) },
      );
      pb.setEnabled(scene.run.gold >= pc);
      add(pb.container).setDepth(D + 3);
      slot++;
    }
    if (canChooseSpec(own)) {
      nextSlot();
      const sb = button(
        scene,
        half(slot),
        y + 12,
        hw,
        24,
        t('spec.choose'),
        () => {
          sfx.play('click');
          showSpecChoice(scene, scene.run, own, () => scene.changed());
        },
        { size: 13, font: 'body', primary: true, onHover: hover(t('spec.chooseHint')) },
      );
      add(sb.container).setDepth(D + 3);
      slot++;
    }
    if (slot > 0) y += 30;
  }

  stats = add(text(scene, px + M, y, '', 13, COLOR.text, { wordWrap: { width: IW }, lineSpacing: -2 }).setDepth(D + 1));
  // Ausführliches Profil (Reiter „Profil“ bzw. beim Feind)
  const detail = (yy: number): number => {
    const mods: StatMods = enemy
      ? sel.enemy!
      : addBonus(
          addBonus(scene.run.campaign ? heroSquadBonus(scene.run.campaign.leader, l, !!csq?.leader) : {}, relicBonus(scene.run, l)),
          specBonus(own!),
        );
    const extra: DetailLine[] = [];
    if (csq?.leader) extra.push({ t: t('deploy.leaderNote', { pct: BAL.leaderHp }), color: '#9fd27a' });
    if (sel.enemy?.leader)
      extra.push({
        t: t(sel.enemy.leader === 'flee' ? 'deploy.rivalNoteFlee' : 'deploy.rivalNoteDeath'),
        color: '#e0a090',
      });
    if (own?.spec && rankOf(own) >= 1)
      extra.push({ t: t('spec.note', { name: specName(own.spec), text: specText(own.spec, rankOf(own)) }), color: '#e0c27a' });
    const banner = enemy ? sel.enemy!.banner : csq?.banner;
    if (banner) extra.push({ t: t('deploy.bannerNote', { name: bannerName(banner), text: bannerText(banner) }), color: '#e0c27a' });
    if (tId !== 0)
      extra.push({ t: t('deploy.terrainNote', { name: terrainName(tId), lines: terrainLinesFor(tId, d).join(' · ') }), color: '#9fbf7a' });
    const arch = archetypeOf(l);
    if (arch)
      extra.push({
        t: t('deploy.archNote', { desc: archDesc(arch.id), strong: archStrong(arch.id), weak: archWeak(arch.id) }),
        color: COLOR.dim,
      });
    const lines = profileDetail(l, vet, mods, extra).map((ln) => ({
      head: ln.head,
      tx: add(
        text(scene, px + M, yy, ln.t, ln.head ? 14 : 13, ln.head ? COLOR.gold : (ln.color ?? COLOR.text), {
          wordWrap: { width: IW },
          lineSpacing: -3,
          ...(ln.head ? { fontFamily: 'Cinzel, serif' } : {}),
        }).setDepth(D + 1),
      ),
    }));
    const top = yy;
    const place = (k: number) => {
      yy = top;
      for (const { head, tx } of lines) {
        tx.setScale(k).setWordWrapWidth(IW / k);
        tx.setY(head ? yy + 3 : yy);
        yy += tx.displayHeight + (head ? 1 : 2);
      }
    };
    place(1);
    // Große Schrift oder lange Übersetzung: die Liste schrumpft, bis sie über der Leiste (am Handy: im Rahmen) endet
    const limit = MOBILE ? ZONE_Y1 - 6 : PANEL_TOP - 16;
    for (let k = 0.96; yy > limit && k > 0.55; k -= 0.04) place(k);
    return yy;
  };
  if (enemy) {
    const e = sel.enemy!;
    const tx = add(
      text(scene, px + M, y, t('battle.order', { order: ordersShort(e.orders ?? DEFAULT_ORDERS) }), 14, '#e0a090', {
        wordWrap: { width: IW },
      }).setDepth(D + 1),
    );
    frame(detail(tx.y + tx.height + 4));
    scene.drawIntent(e, 1);
    return;
  }
  const sq = sel.squad!;
  if (scene.noteFor !== sq) {
    scene.ordersNote = '';
    scene.noteFor = sq;
  }
  scene.drawIntent(sq, 0);

  // Reiter: Profil / Befehle, dazu Nochmal und Entlassen
  const tabs = ['profile', 'orders'] as const;
  const tw = (IW - 6 * (tabs.length - 1)) / tabs.length;
  tabs.forEach((tb, i) => {
    const b = button(
      scene,
      px + M + tw / 2 + i * (tw + 6),
      y + 12,
      tw,
      24,
      t(tb === 'orders' ? 'deploy.tabOrders' : 'deploy.tabProfile'),
      () => {
        if (scene.tab === tb) return;
        scene.tab = tb;
        scene.ordersNote = '';
        sfx.play('pick');
        renderSelection(scene);
      },
      { size: 14 },
    );
    b.setActive(scene.tab === tb);
    if (tb === 'orders') b.container.add(uiIcon(scene, 'orders', -tw / 2 + 14, 0, 16).setDepth(0));
    add(b.container).setDepth(D + 2);
  });
  y += 30;
  // Nochmal kaufen: gleiche Truppart, gleiche Befehle
  const price = duplicatePrice(scene.run, sq);
  const again = button(
    scene,
    half(0),
    y + 12,
    hw,
    24,
    t('deploy.again', { gold: price }),
    () => {
      if (scene.run.squads.length >= maxSquads(scene.run) || !duplicate(scene.run, sq)) return;
      autoPlace(scene.run);
      sfx.play('pick');
      scene.changed();
    },
    { size: 13, font: 'body', onHover: hover(t('deploy.againHint')) },
  );
  if (scene.run.gold < price || scene.run.squads.length >= maxSquads(scene.run) || archFull(scene.run, sq.unit)) again.setEnabled(false);
  add(again.container).setDepth(D + 2);
  const disHint = scene.run.campaign
    ? t('deploy.dismissHalf', { gold: dismissValue(sq, scene.run) })
    : t('deploy.dismissFull', { gold: dismissValue(sq) });
  const dis = button(
    scene,
    half(1),
    y + 12,
    hw,
    24,
    t(scene.confirmDismiss ? 'deploy.sure' : 'deploy.dismiss'),
    () => {
      if (!scene.confirmDismiss) {
        scene.confirmDismiss = true;
        renderSelection(scene);
        return;
      }
      scene.confirmDismiss = false;
      dismiss(scene.run, sq);
      scene.sel = null;
      scene.changed();
    },
    { size: 13, font: 'body', onHover: hover(disHint) },
  );
  if (sq.leader) dis.setEnabled(false);
  add(dis.container).setDepth(D + 2);
  y += 34;
  if (ordersTab) {
    y = scene.renderOrders(sq, px, y, D, add, stats);
    setExplain(stats.setPosition(px + M, y).setColor('#d8cdb8'), scene.ordersBase);
    frame(y + 108);
    return;
  }
  frame(detail(y));
}

/** Panel für mehrere gewählte Trupps: gemeinsame Befehle, gemeinsam entlassen. */
export function renderGroup(scene: DeployScene) {
  const group = scene.multi;
  for (const q of group) {
    if (q.cx === null || q.cy === null) continue;
    scene.selG.fillStyle(0xe0c27a, 0.18).fillPoints(cellCorners(q.cx, q.cy), true);
    scene.selG.lineStyle(2, 0xe0c27a, 0.95).strokePoints(cellCorners(q.cx, q.cy), true);
  }
  const right = (group[0].cy ?? 0) >= GRID / 2;
  const px = sidePanelX(right, PW);
  const py = PANEL_Y;
  const D = DEPTH_UI + 6;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => scene.padd(o);
  const value = group.reduce((sum, q) => sum + squadValue(q), 0);
  add(fitW(title(scene, px + M, py + 8, t('deploy.groupSelected', { n: group.length }), 17, COLOR.gold), IW - 30).setDepth(D + 1));
  add(
    button(
      scene,
      px + PW - 18,
      py + 20,
      24,
      24,
      '×',
      () => {
        scene.multi = [];
        renderSelection(scene);
      },
      { size: 16 },
    ).container,
  ).setDepth(D + 3);
  const sub = add(
    text(scene, px + M, py + 32, t('deploy.groupValue', { gold: value }), 13, COLOR.dim, {
      wordWrap: { width: IW },
      lineSpacing: -3,
    }).setDepth(D + 1),
  );
  let y = sub.y + sub.height + 8;
  const stats = add(text(scene, px + M, y, '', 13, COLOR.text, { wordWrap: { width: IW }, lineSpacing: -2 }).setDepth(D + 1));
  for (const q of group) scene.drawIntent(q, 0);
  y = scene.renderOrders(group[0], px, y, D, add, stats, group);
  const back = group.reduce((sum, q) => sum + dismissValue(q, scene.run), 0);
  const dis = button(
    scene,
    px + PW / 2,
    y + 12,
    IW,
    24,
    scene.confirmDismiss ? t('deploy.reallyAll') : t('deploy.dismissGroup', { gold: back }),
    () => {
      if (!scene.confirmDismiss) {
        scene.confirmDismiss = true;
        renderSelection(scene);
        return;
      }
      scene.confirmDismiss = false;
      for (const q of group) dismiss(scene.run, q);
      scene.multi = [];
      scene.changed();
    },
    { size: 13, font: 'body' },
  );
  add(dis.container).setDepth(D + 2);
  y += 32;
  setExplain(stats.setPosition(px + M, y).setColor('#d8cdb8'), scene.ordersBase);
  drawFrame(scene, px, py, y + 108 - py, COLOR.goldHex, right);
}
