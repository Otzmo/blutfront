// Feldlager: Trupps auf dem Feld zeichnen, verschieben, Wege zeichnen, Feindpläne und Reichweiten.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DEPTH_UI } from '../../gfx/field';
import { cellCenter, cellCorners, FIELD_BOTTOM, RX, RY, toScreen, toWorld, W } from '../../gfx/iso';
import { text } from '../../gfx/ui';
import { MOBILE } from '../../gfx/mobile';
import { RING_DEPTH, squadImages } from '../../gfx/units';
import { glowColor } from '../../gfx/campaignMarks';
import { drawFlag, squadMarks } from '../../gfx/campaignMarks';
import { missingPermille, rankOf } from '../../core/campaign';
import { BANNER_RADIUS, BANNERS, bannerFits } from '../../content/effects';
import { archetypeOf } from '../../core/archetypes';
import { orderBadge } from '../../gfx/orderIcons';
import { DEFAULT_ORDERS, FIELD, PATH_MAX_POINTS, GRID } from '../../core/types';
import { type TerrainId } from '../../core/terrain';
import { type UnitDef } from '../../core/units';
import { isPlayerCell, setOrders, squadOrders, type Squad } from '../../core/run';
import { saveRun } from '../../platform/save';
import { moveName, ordersShort } from '../../gfx/orderText';
import { t } from '../../i18n';
import type { DeployScene } from '../DeployScene';
import { renderSelection } from './selection';
import { refreshCamp } from './camp';

export function terrainAt(scene: DeployScene, cx: number, cy: number): TerrainId {
  return scene.wave.terrain[cy * GRID + cx];
}

/** Mehrere Trupps gemeinsam um (dx, dy) Felder verschieben; belegte Ziele tauschen in die frei werdenden Felder. */
export function moveGroup(scene: DeployScene, group: Squad[], dx: number, dy: number): boolean {
  if (dx === 0 && dy === 0) return false;
  const targets = group.map((q) => ({ q, cx: q.cx! + dx, cy: q.cy! + dy }));
  if (targets.some((t) => !isPlayerCell(t.cx, t.cy))) return false;
  const key = (cx: number, cy: number) => cy * GRID + cx;
  const to = new Set(targets.map((t) => key(t.cx, t.cy)));
  const freed = group.filter((q) => !to.has(key(q.cx!, q.cy!))).map((q) => ({ cx: q.cx!, cy: q.cy! }));
  const displaced = scene.run.squads.filter((q) => !group.includes(q) && q.cx !== null && to.has(key(q.cx, q.cy!)));
  displaced.forEach((q, i) => {
    q.cx = freed[i].cx;
    q.cy = freed[i].cy;
  });
  for (const t of targets) {
    t.q.cx = t.cx;
    t.q.cy = t.cy;
  }
  return true;
}

/** Zeichnet die Absichten aller Gegner (Bewegung) aufs Feld, solange „Feindpläne“ an ist. */
export function renderPlans(scene: DeployScene) {
  scene.planG.clear();
  scene.planObjs.forEach((o) => o.destroy());
  scene.planObjs = [];
  scene.plansBtn.setActive(scene.showPlans);
  if (!scene.showPlans) return;
  for (const e of scene.wave.squads) {
    // Pfeile nur für besondere Befehle, nicht für sofortiges Vorrücken.
    if (e.orders && (e.orders.move !== 'vorruecken' || e.orders.start !== 0)) scene.drawIntent(e, 1, scene.planG, null);
  }
  // Zusammenfassung, damit der Knopf auch ohne besondere Pläne etwas zeigt
  const count = new Map<string, number>();
  const inc = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
  for (const e of scene.wave.squads) {
    inc(ordersShort(e.orders ?? DEFAULT_ORDERS));
  }
  const parts = [...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}× ${k}`);
  const plain = count.size === 1 && count.has(moveName('vorruecken'));
  const msg = plain ? t('deploy.plansPlain') : t('deploy.plans', { list: parts.join(' · ') });
  const by = FIELD_BOTTOM + 3;
  scene.planObjs.push(
    text(scene, W / 2, by, msg, MOBILE ? 19 : 14, '#e0a090', { fontStyle: 'italic', stroke: '#140e0c', strokeThickness: 4 })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_UI + 2),
  );
}

export function drawRange(scene: DeployScene, d: UnitDef, cx: number, cy: number, side: 0 | 1, rangePct: number) {
  const g = scene.selG;
  const c = cellCenter(cx, cy);
  const col = side === 0 ? 0xe0c27a : 0xd0483a;
  g.fillStyle(col, 0.22).fillPoints(cellCorners(cx, cy), true);
  g.lineStyle(2, col, 0.95).strokePoints(cellCorners(cx, cy), true);
  const ring = (rMilli: number, color: number, alpha: number, fill = 0) => {
    const r = rMilli / 1000;
    const hw = r * RX;
    const hh = r * RY;
    if (fill) g.fillStyle(color, fill).fillEllipse(c.x, c.y, hw * 2, hh * 2);
    g.lineStyle(2, color, alpha).strokeEllipse(c.x, c.y, hw * 2, hh * 2);
  };
  // Reichweite ab dem Rand des Trupps (Formation ≈ 1 Feld Radius)
  const reach = Math.trunc((d.range * (d.projectile === 'none' ? 100 : rangePct)) / 100) + d.radius;
  ring(reach + 1000, col, 0.9, 0.07);
  if (d.minRange) ring(d.minRange, 0xd0483a, 0.7);
}

export function renderSquads(scene: DeployScene) {
  for (const imgs of scene.squadGfx.values()) imgs.forEach((i) => i.destroy());
  scene.squadGfx.clear();
  for (const s of scene.run.squads) {
    if (s.cx === null || s.cy === null) continue;
    const imgs: Phaser.GameObjects.GameObject[] = squadImages(scene, scene.run.faction, s.unit, s.cx, s.cy, 0, s.hp?.length);
    const d = scene.drag?.squad;
    const moving = d === s || (d !== undefined && scene.multi.length >= 2 && scene.multi.includes(d) && scene.multi.includes(s));
    if (moving) (imgs as Phaser.GameObjects.Image[]).forEach((i) => i.setAlpha(0.35));
    const c = cellCenter(s.cx, s.cy);
    const badge = orderBadge(scene, c.x, c.y - 30, s.orders);
    if (badge) imgs.push(badge);
    // Krone, Rang und Richtung in beiden Modi; Kraftbalken nur in der Kampagne
    imgs.push(
      ...squadMarks(scene, c.x - 22, c.y - 34, {
        leader: s.leader,
        rank: rankOf(s),
        spec: !!s.spec,
        strength: scene.run.campaign && s.hp ? 1000 - missingPermille(s) : undefined,
      }),
    );
    if (s.banner) {
      const fg = scene.add.graphics().setDepth(9000 + c.y / 10);
      drawFlag(fg, c.x + 8, c.y - 20, BANNERS[s.banner].color, 30);
      imgs.push(fg);
    }
    scene.squadGfx.set(s.id, imgs);
  }
  drawBannerGlow(scene);
}

/**
 * Leuchten in Bannerfarbe unter jedem eigenen Trupp, den ein getragenes Banner stärkt (gleiche Regel wie im Kampf:
 * Truppmitten höchstens `BANNER_RADIUS` entfernt, Banner einer Truppart nur für diese). Zeigt schon vor der Schlacht,
 * wen ein Banner erreicht.
 */
function drawBannerGlow(scene: DeployScene) {
  const g = (scene.bannerG ??= scene.add.graphics().setDepth(RING_DEPTH - 40));
  g.clear();
  const placed = scene.run.squads.filter((q) => q.cx !== null && q.cy !== null);
  const R = BANNER_RADIUS / 2000; // Felder: eine Zelle misst 2000 Milli-Felder
  const done = new Set<Squad>();
  for (const c of placed) {
    if (!c.banner) continue;
    for (const q of placed) {
      if (done.has(q) || (q.cx! - c.cx!) ** 2 + (q.cy! - c.cy!) ** 2 > R * R) continue;
      if (!bannerFits(c.banner, [archetypeOf(q.unit)?.id ?? ''])) continue;
      done.add(q);
      const p = cellCenter(q.cx!, q.cy!);
      const col = glowColor(BANNERS[c.banner].color);
      g.fillStyle(col, 0.22).fillEllipse(p.x, p.y + 4, 100, 46);
      g.fillStyle(col, 0.32).fillEllipse(p.x, p.y + 4, 72, 30);
      g.lineStyle(2, col, 0.8).strokeEllipse(p.x, p.y + 4, 100, 46);
    }
  }
}

export function squadAt(scene: DeployScene, cx: number, cy: number): Squad | undefined {
  return scene.run.squads.find((s) => s.cx === cx && s.cy === cy);
}

/** Punkt des gezeichneten Flankenwegs hinzufügen (Bildschirm → Weltfelder) und die Linie zeigen. */
export function addPathPoint(scene: DeployScene, sx: number, sy: number) {
  const pd = scene.pathDraw;
  if (!pd?.pts) return;
  const wpt = toWorld(sx, sy);
  const pt = { x: Math.max(0.3, Math.min(FIELD - 0.3, wpt.x)), y: Math.max(0.3, Math.min(FIELD - 0.3, wpt.y)) };
  const last = pd.pts[pd.pts.length - 1];
  if (pd.pts.length > 1 && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.4) return;
  pd.pts.push(pt);
  const g = scene.boxG;
  g.clear();
  g.lineStyle(3, 0xe0c27a, 0.9);
  for (let k = 1; k < pd.pts.length; k++) {
    const a = toScreen(pd.pts[k - 1].x, pd.pts[k - 1].y);
    const b = toScreen(pd.pts[k].x, pd.pts[k].y);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
}

/** Gezeichneten Weg auf höchstens PATH_MAX_POINTS Wegpunkte ausdünnen und als Befehl übernehmen. */
export function finishPath(scene: DeployScene) {
  const pd = scene.pathDraw!;
  const pts = pd.pts!;
  scene.pathDraw = null;
  scene.boxG.clear();
  const seg: number[] = [0];
  for (let k = 1; k < pts.length; k++) seg.push(seg[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
  const len = seg[seg.length - 1];
  if (len < 1.5) {
    scene.ordersNote = t('deploy.pathShort');
    renderSelection(scene);
    return;
  }
  // Gleichmäßig verteilte Wegpunkte, etwa alle 3 Felder, Ende immer dabei.
  const count = Math.max(1, Math.min(PATH_MAX_POINTS, Math.round(len / 3)));
  const out: { x: number; y: number }[] = [];
  let k = 1;
  for (let i = 1; i <= count; i++) {
    const at = (len * i) / count;
    while (k < seg.length - 1 && seg[k] < at) k++;
    const t = seg[k] === seg[k - 1] ? 1 : (at - seg[k - 1]) / (seg[k] - seg[k - 1]);
    out.push({ x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t });
  }
  const o0 = pts[0];
  const path: number[] = [];
  for (const q of out) path.push(Math.round((q.x - o0.x) * 1000), Math.round((q.y - o0.y) * 1000));
  for (const q of pd.members) setOrders(scene.run, q, { ...squadOrders(q), move: 'flanke', path }, 'one');
  scene.ordersNote = t('deploy.pathDone');
  sfx.play('pick');
  scene.record();
  refreshCamp(scene);
  saveRun(scene.run);
  renderSquads(scene);
  renderSelection(scene);
}

/** Trupp (bzw. die Mehrfachauswahl, zu der er gehört) auf ein Feld setzen; ein Trupp dort tauscht den Platz. */
export function dropSquad(scene: DeployScene, squad: Squad, cell: { cx: number; cy: number } | null) {
  if (scene.multi.length >= 2 && scene.multi.includes(squad)) {
    if (cell && moveGroup(scene, scene.multi, cell.cx - squad.cx!, cell.cy - squad.cy!)) sfx.play('pick');
    scene.changed();
    return;
  }
  if (cell && isPlayerCell(cell.cx, cell.cy)) {
    const other = squadAt(scene, cell.cx, cell.cy);
    if (other && other !== squad) {
      other.cx = squad.cx;
      other.cy = squad.cy;
    }
    squad.cx = cell.cx;
    squad.cy = cell.cy;
    sfx.play('pick');
  }
  scene.confirmDismiss = false;
  scene.sel = { side: 0, squad };
  scene.changed();
}
