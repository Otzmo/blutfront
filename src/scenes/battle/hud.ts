// Schlacht: Leiste unten, Kräfteanzeige, gewählter Trupp und Lebensbalken.
import Phaser from 'phaser';
import { DEPTH_UI } from '../../gfx/field';
import { H, milliToScreen, PANEL_TOP, W } from '../../gfx/iso';
import { button, COLOR, icon, panel, text, title, wrapScaled } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { drawCrown, drawFlag, glowColor } from '../../gfx/campaignMarks';
import { BANNER_RADIUS, BANNERS, bannerFits } from '../../content/effects';
import { archetypeOf } from '../../core/archetypes';
import { MOBILE, MOBILE_PANEL_SCALE } from '../../gfx/mobile';
import { unitDef } from '../../core/units';
import { factionName, unitName, weaponName } from '../../gfx/names';
import { t } from '../../i18n';
import { DEFAULT_ORDERS } from '../../core/types';
import { ordersShort } from '../../gfx/orderText';
import { skip } from './playback';
import type { BattleScene } from '../BattleScene';

export function buildHud(scene: BattleScene) {
  const M = MOBILE;
  const bh = H - PANEL_TOP - 6;
  const yc = PANEL_TOP + bh / 2;
  const h = bh - 10;
  // Kräfteanzeige in der Mitte der Leiste
  scene.hudX = M ? [250, 800] : [345, 860];
  scene.hudY = yc + 4;
  const [a, b] = scene.hudX;
  const fs = M ? 16 : 13;
  scene.bars = scene.add.graphics().setDepth(DEPTH_UI + 1);
  icon(scene, 'troops', a + 8, yc - 12, M ? 18 : 15);
  icon(scene, 'troops', b - 8, yc - 12, M ? 18 : 15)
    .setFlipX(true)
    .setTint(0xff9a8a);
  scene.counts = [
    text(scene, a + 20, yc - 4, '', fs, COLOR.text).setOrigin(0, 1),
    text(scene, b - 20, yc - 4, '', fs, COLOR.text).setOrigin(1, 1),
  ];
  const sw = M ? 64 : 52;
  const s0 = M ? 848 : 900;
  [1, 2, 4].forEach((s, i) => {
    const btn = button(
      scene,
      s0 + i * (sw + 6),
      yc,
      sw,
      h,
      `${s}×`,
      () => {
        scene.speed = s;
        scene.refreshSpeed();
      },
      { size: M ? 20 : 16 },
    );
    scene.speedBtns.push(btn);
  });
  scene.refreshSpeed();
  const sx = s0 + 2 * (sw + 6) + sw / 2 + 10;
  button(scene, (sx + W - 12) / 2, yc, W - 12 - sx, h, t('battle.skip'), () => skip(scene), { size: M ? 20 : 16 });
}

export function unitScreen(scene: BattleScene, i: number) {
  const r = scene.res!;
  const n = r.units.length;
  const f0 = Math.floor(scene.simTick);
  const f1 = Math.min(f0 + 1, r.ticks);
  const a = scene.simTick - f0;
  const b0 = (f0 * n + i) * 3;
  const b1 = (f1 * n + i) * 3;
  const p = milliToScreen(r.frames[b0] + (r.frames[b1] - r.frames[b0]) * a, r.frames[b0 + 1] + (r.frames[b1 + 1] - r.frames[b0 + 1]) * a);
  p.x += scene.shiftX[i] + scene.spread.ox[i];
  p.y += scene.spread.oy[i];
  return p;
}

/** Lebende Einheit unter dem Mauszeiger (oder -1). */
export function unitAt(scene: BattleScene, x: number, y: number): number {
  const r = scene.res;
  if (!r) return -1;
  let best = -1;
  let bestD = 16 * 16;
  for (let i = 0; i < r.units.length; i++) {
    if (scene.dead[i] || scene.hidden[i]) continue;
    const s = scene.sprites[i];
    const dx = s.x - x;
    const dy = s.y - 8 - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export function selectSquad(scene: BattleScene, q: number) {
  scene.selSquad = q;
  scene.selPanel.forEach((o) => o.destroy());
  scene.selPanel = [];
  scene.selText = null;
  if (q < 0 || !scene.res) {
    scene.selG.clear();
    return;
  }
  const sq = scene.res.squads[q];
  const D = DEPTH_UI + 6;
  const x = W - 6 - 360 - 72; // über der feindlichen Zone
  const y = 12;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    scene.selPanel.push(o);
    return o;
  };
  add(panel(scene, x, y, 360, 110, 0.95)).setDepth(D);
  const enemy = sq.side === 1;
  const icon = add(
    scene.add
      .image(x + 32, y + 56, ensureUnitTexture(scene, scene.factionOf(sq.side), sq.unit))
      .setOrigin(0.5, 1)
      .setDepth(D + 1)
      .setFlipX(enemy),
  );
  icon.setScale(Math.min(0.8, 44 / icon.height, 50 / icon.width));
  add(title(scene, x + 64, y + 10, unitName(sq.unit, scene.factionOf(sq.side)), 16, enemy ? '#d0483a' : COLOR.gold).setDepth(D + 1));
  add(
    text(
      scene,
      x + 64,
      y + 34,
      enemy ? t('battle.enemy') : t('battle.order', { order: ordersShort(sq.orders ?? DEFAULT_ORDERS) }),
      13,
      COLOR.dim,
    ).setDepth(D + 1),
  );
  scene.selText = add(text(scene, x + 16, y + 64, '', 14, COLOR.text, { lineSpacing: 2 }).setDepth(D + 1));
  add(button(scene, x + 360 - 20, y + 20, 24, 24, '×', () => selectSquad(scene, -1), { size: 14 }).container).setDepth(D + 2);
  if (MOBILE) {
    // Handy: vergrößert unten links über der Knopfleiste
    const k = MOBILE_PANEL_SCALE;
    scene.selPanel.push(wrapScaled(scene, scene.selPanel, x, y, k, W - 10 - 360 * k, 8).box);
  }
}

/** Markiert den ausgewählten Trupp und aktualisiert seine Werte. */
export function drawSelection(scene: BattleScene) {
  const g = scene.selG;
  g.clear();
  const r = scene.res;
  if (!r || scene.selSquad < 0) return;
  const sq = r.squads[scene.selSquad];
  const n = r.units.length;
  const f0 = Math.floor(scene.simTick);
  let alive = 0;
  let hp = 0;
  let maxHp = 0;
  let melee = 0;
  const col = sq.side === 0 ? 0xfff2c8 : 0xff8a70;
  for (let i = 0; i < n; i++) {
    if (r.units[i].squad !== scene.selSquad) continue;
    maxHp += r.units[i].maxHp;
    if (scene.dead[i]) continue;
    alive++;
    hp += Math.max(0, r.frames[(f0 * n + i) * 3 + 2]);
    if (scene.meleeMode[i]) melee++;
    const s = scene.sprites[i];
    g.lineStyle(2, col, 1).strokeEllipse(s.x, s.y, 22, 10);
  }
  if (!scene.selText) return;
  const d = unitDef(sq.unit);
  const weapon = sq.unit.ranged
    ? melee > 0
      ? t('battle.meleeWith', { weapon: weaponName(sq.unit.weapon) })
      : t('battle.rangedWith', { weapon: weaponName(sq.unit.ranged) })
    : d.melee && melee > 0
      ? t('battle.meleeCrew')
      : weaponName(sq.unit.weapon);
  scene.selText.setText([t('battle.figures', { alive, size: sq.size, hp, maxHp }), t('battle.weapon', { weapon })].join('\n'));
}

/** Kleiner Lebensbalken über jedem verwundeten Trupp. */
export function drawSquadHp(scene: BattleScene) {
  const r = scene.res!;
  const g = scene.hpG;
  g.clear();
  const nq = r.squads.length;
  const n = r.units.length;
  const f0 = Math.floor(scene.simTick);
  const hp = new Float64Array(nq);
  const max = new Float64Array(nq);
  const sx = new Float64Array(nq);
  const top = new Float64Array(nq).fill(1e9);
  const cnt = new Int32Array(nq);
  for (let i = 0; i < n; i++) {
    const q = r.units[i].squad;
    max[q] += r.units[i].maxHp;
    if (scene.dead[i] || scene.hidden[i]) continue;
    hp[q] += Math.max(0, r.frames[(f0 * n + i) * 3 + 2]);
    const s = scene.sprites[i];
    sx[q] += s.x;
    top[q] = Math.min(top[q], s.y);
    cnt[q]++;
  }
  drawBannerGlow(scene, f0);
  const fg = scene.flagG;
  fg.clear();
  for (let q = 0; q < nq; q++) {
    if (!cnt[q]) continue;
    const sq = r.squads[q];
    const mx = sx[q] / cnt[q];
    const lead = sq.side === 0 ? sq.id === scene.leaderId && scene.leaderId >= 0 : sq.id === 999;
    const flagH = sq.unit.base === 'fuss' ? 30 : 38;
    if (sq.banner) {
      // Umkreis des Banners (Weltkreis um die Truppmitte) und die Fahne selbst
      let wx = 0;
      let wy = 0;
      let k = 0;
      for (let i = 0; i < n; i++)
        if (r.units[i].squad === q && !scene.dead[i]) {
          wx += r.frames[(f0 * n + i) * 3];
          wy += r.frames[(f0 * n + i) * 3 + 1];
          k++;
        }
      if (k) {
        wx /= k;
        wy /= k;
        const pts: Phaser.Math.Vector2[] = [];
        for (let a = 0; a < 24; a++) {
          const p = milliToScreen(
            wx + Math.cos((a / 24) * Math.PI * 2) * BANNER_RADIUS,
            wy + Math.sin((a / 24) * Math.PI * 2) * BANNER_RADIUS,
          );
          pts.push(new Phaser.Math.Vector2(p.x, p.y));
        }
        fg.lineStyle(1.5, BANNERS[sq.banner].color, 0.45).strokePoints(pts, true);
      }
      drawFlag(fg, mx + 10, top[q] - 4, BANNERS[sq.banner].color, flagH, sq.side === 1, scene.time.now + q * 300);
    }
    if (lead) drawCrown(fg, mx, top[q] - flagH - 2, sq.side === 1 ? 0xd0483a : 0xe0c27a);
  }
  for (let q = 0; q < nq; q++) {
    if (!cnt[q] || hp[q] >= max[q]) continue;
    const x = sx[q] / cnt[q] - 13;
    const y = top[q] - (r.squads[q].unit.base === 'fuss' ? 30 : 36);
    const f = hp[q] / max[q];
    g.fillStyle(0x0a0808, 0.85).fillRect(x - 1, y - 1, 28, 5);
    g.fillStyle(r.squads[q].side === 0 ? 0xd8b45a : 0xc0392b, 1).fillRect(x, y, 26 * f, 3);
  }
}

/**
 * Nur Darstellung: Leuchten in Bannerfarbe unter jeder Figur, die gerade ein eigenes Banner stärkt
 * (gleiche Regel wie in `computeMods`: Truppmitten im Umkreis `BANNER_RADIUS`, Banner einer Truppart nur für diese).
 */
function drawBannerGlow(scene: BattleScene, f0: number) {
  const r = scene.res!;
  const g = scene.buffG;
  g.clear();
  const nq = r.squads.length;
  const n = r.units.length;
  const wx = new Float64Array(nq);
  const wy = new Float64Array(nq);
  const k = new Int32Array(nq);
  for (let i = 0; i < n; i++) {
    if (scene.dead[i] || scene.hidden[i]) continue;
    const q = r.units[i].squad;
    wx[q] += r.frames[(f0 * n + i) * 3];
    wy[q] += r.frames[(f0 * n + i) * 3 + 1];
    k[q]++;
  }
  const glow = new Array<number>(nq).fill(-1);
  const R2 = BANNER_RADIUS * BANNER_RADIUS;
  for (let c = 0; c < nq; c++) {
    const b = r.squads[c].banner;
    if (!b || !k[c]) continue;
    for (let q = 0; q < nq; q++) {
      if (!k[q] || glow[q] >= 0 || r.squads[q].side !== r.squads[c].side) continue;
      const dx = wx[q] / k[q] - wx[c] / k[c];
      const dy = wy[q] / k[q] - wy[c] / k[c];
      if (dx * dx + dy * dy > R2 || !bannerFits(b, [archetypeOf(r.squads[q].unit)?.id ?? ''])) continue;
      glow[q] = glowColor(BANNERS[b].color);
    }
  }
  const pulse = 0.75 + 0.25 * Math.sin(scene.time.now / 380);
  for (let i = 0; i < n; i++) {
    const col = glow[r.units[i].squad];
    if (col < 0 || scene.dead[i] || scene.hidden[i]) continue;
    const s = scene.sprites[i];
    const w = r.units[i].unit.base === 'fuss' ? 26 : 36;
    g.fillStyle(col, 0.3 * pulse).fillEllipse(s.x, s.y, w * 1.6, w * 0.68);
    g.fillStyle(col, 0.5 * pulse).fillEllipse(s.x, s.y, w * 1.05, w * 0.44);
    g.lineStyle(1.5, col, 0.85 * pulse).strokeEllipse(s.x, s.y, w * 1.6, w * 0.68);
  }
}

export function drawBars(scene: BattleScene, alive: [number, number]) {
  const g = scene.bars;
  g.clear();
  const [a, b] = scene.hudX;
  const bw = Math.floor((b - a - 30) / 2);
  const x0 = a;
  const x1 = b - bw;
  const y = scene.hudY;
  g.fillStyle(0x221a18, 1).fillRect(x0, y, bw, 10).fillRect(x1, y, bw, 10);
  const f0 = scene.totals[0] ? alive[0] / scene.totals[0] : 0;
  const f1 = scene.totals[1] ? alive[1] / scene.totals[1] : 0;
  g.fillStyle(0xb89a5a, 1).fillRect(x0, y, bw * f0, 10);
  g.fillStyle(0xa3231a, 1).fillRect(x1 + bw * (1 - f1), y, bw * f1, 10);
  g.lineStyle(1, COLOR.panelEdge, 1).strokeRect(x0, y, bw, 10).strokeRect(x1, y, bw, 10);
  scene.counts?.[0].setText(`${factionName(scene.run.faction)}  ${alive[0]} / ${scene.totals[0]}`);
  scene.counts?.[1].setText(`${alive[1]} / ${scene.totals[1]}  ${factionName(scene.run.enemyFaction)}`);
}
