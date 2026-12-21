// Weltkarte: Landschaft, Wege, Orte, Heerfigur und Übersicht zeichnen.
import Phaser from 'phaser';
import { isAsh, isWet } from '../../gfx/regionStyle';
import { sfx } from '../../audio/sfx';
import { drawCrown, drawFlag } from '../../gfx/campaignMarks';
import { W } from '../../gfx/iso';
import { drawRegionIcon, paintLand } from '../../gfx/mapArt';
import { COLOR, text, title } from '../../gfx/ui';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { hashInts } from '../../core/rng';
import { BOSS_STAGE, isBattle, reachable, taskOf } from '../../core/campaign';
import { BANNERS, CONDITIONS } from '../../content/effects';
import { t } from '../../i18n';
import { registerFocus } from '../../gfx/focus';
import { condName, taskName } from '../../gfx/names';
import { bossName, nodeName, regionLand, regionName, terrainName } from '../../gfx/campaignText';
import type { MapScene } from '../MapScene';
import {
  styleOf,
  STYLE_COLOR,
  MAP_TOP,
  HERO_FLAG,
  MAP_BOTTOM,
  MX,
  MW,
  MH,
  ROMAN,
  TOK,
  Pt,
  Curve,
  dashed,
  STAGES_LAST,
  skulls,
} from './shared';
import { showNode, closePop } from './panels';

export function pos(scene: MapScene, r: number, stage: number, i: number, n: number): Pt {
  const x = stage < 0 ? 96 : stage >= BOSS_STAGE ? 1160 : 230 + stage * 148;
  const mid = (MAP_TOP + 40 + MAP_BOTTOM) / 2;
  const gap = n >= 4 ? 112 : 128;
  const y = mid + (i - (n - 1) / 2) * gap;
  if (stage < 0 || stage >= BOSS_STAGE) return { x, y: mid };
  const h = hashInts(scene.run.seed, r, stage * 16 + i, 0x9e3);
  return { x: x + (((h & 0xff) / 255) * 2 - 1) * 20, y: y + ((((h >>> 8) & 0xff) / 255) * 2 - 1) * 18 };
}

export function curve(scene: MapScene, a: Pt, b: Pt, salt: number): Curve {
  const h = hashInts(scene.run.seed, salt, 0xc0e);
  const off = (((h & 0xff) / 255) * 2 - 1) * 0.18;
  const mx = (a.x + b.x) / 2 - (b.y - a.y) * off;
  const my = (a.y + b.y) / 2 + (b.x - a.x) * off;
  return (t) => {
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
  };
}

export function sample(cv: Curve, n = 26): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k <= n; k++) out.push(cv(k / n));
  return out;
}

export function drawRegion(scene: MapScene) {
  scene.clearMap();
  const c = scene.run.campaign!;
  const r = scene.view;
  const reg = c.map[r];
  const RR = scene.regions[r];
  const st = styleOf(RR);
  const fog = r > c.region;
  const cur = r === c.region;
  const visited = new Set(c.path.filter((p) => p[0] === r).map((p) => `${p[1]}:${p[2]}`));
  const here = cur ? (c.stage < 0 ? 'start' : `${c.stage}:${c.node}`) : '';
  const options = cur ? new Set(reachable(c).map(([s, i]) => `${s}:${i}`)) : new Set<string>();
  drawOverview(scene);

  const start = pos(scene, r, -1, 0, 1);
  const P = reg.map((nodes, s) => nodes.map((_, i) => pos(scene, r, s, i, nodes.length)));
  scene.roads = [];
  reg[0].forEach((_, i) => {
    const cv = curve(scene, start, P[0][i], r * 10000 + 9000 + i);
    scene.roads.push({ pts: sample(cv), walked: visited.has(`0:${i}`), opt: here === 'start' && options.has(`0:${i}`) });
  });
  reg.forEach((nodes, s) =>
    nodes.forEach((nd, i) => {
      const targets = s === STAGES_LAST ? [0] : nd.links;
      for (const j of targets) {
        const ns = s + 1;
        if (ns > BOSS_STAGE) continue;
        const cv = curve(scene, P[s][i], P[ns][j], r * 10000 + s * 100 + i * 10 + j);
        scene.roads.push({
          pts: sample(cv),
          walked: visited.has(`${s}:${i}`) && visited.has(`${ns}:${j}`),
          opt: here === `${s}:${i}` && options.has(`${ns}:${j}`),
        });
      }
    }),
  );

  // Landschaft (einmal gemalt, danach aus dem Speicher)
  const avoid: { x: number; y: number; r: number }[] = [
    { x: start.x - MX, y: start.y - MAP_TOP, r: 34 },
    { x: MW - 64, y: 78, r: 46 },
  ];
  P.forEach((row, s) => row.forEach((p) => avoid.push({ x: p.x - MX, y: p.y - MAP_TOP, r: s === BOSS_STAGE ? 76 : 42 })));
  for (const l of scene.roads) for (let k = 0; k < l.pts.length; k += 2) avoid.push({ x: l.pts[k].x - MX, y: l.pts[k].y - MAP_TOP, r: 9 });
  const landKey = `mapland_${scene.run.seed}_${scene.run.faction}_${r}_${scene.regions[r].id}`;
  const land = paintLand(scene, landKey, st, hashInts(scene.run.seed, r, 0x1a4d), MW, MH, avoid);
  scene.L(scene.add.image(MX, MAP_TOP, landKey).setOrigin(0));

  // Wolkenschatten ziehen über das Land
  for (let k = 0; k < 4; k++) {
    const cl = scene.L(
      scene.add
        .image(0, 0, 'map_cloud')
        .setScale(2 + (k % 3) * 0.6)
        .setAlpha(0.55),
    );
    const speed = 0.006 + k * 0.002;
    const off = k * 420;
    const y = MAP_TOP + 60 + ((k * 151) % (MH - 80));
    scene.ticks.push((t) => cl.setPosition(MX - 400 + ((t * speed + off) % (MW + 800)), y + Math.sin(t / 9000 + k) * 20));
  }
  // Nebel über Moor, Wasser und Gräbern
  if (st === 1 || st === 5 || st === 7) {
    land.mists.slice(0, 10).forEach((p, k) => {
      const f = scene.L(
        scene.add
          .image(MX + p.x, MAP_TOP + p.y, 'map_fog')
          .setScale(0.7)
          .setAlpha(0.3),
      );
      scene.ticks.push((t) => f.setX(MX + p.x + Math.sin(t / 4000 + k) * 30).setAlpha(0.22 + 0.1 * Math.sin(t / 3000 + k * 2)));
    });
  }

  // Wege
  scene.roadG = scene.L(scene.add.graphics());
  scene.roadFog = fog;
  drawRoads(scene);
  const og = scene.L(scene.add.graphics());
  const optLinks = scene.roads.filter((l) => l.opt);
  if (optLinks.length) {
    scene.ticks.push((t) => {
      og.clear();
      if (scene.roadLimit < Infinity) return;
      og.lineStyle(3.5, 0xffe08a, 0.6 + 0.35 * Math.sin(t / 280));
      for (const l of optLinks) dashed(og, l.pts, 10, 8, -t / 45);
    });
  }

  // Aufbruch bzw. Eingang
  scene.L(
    scene.add
      .image(start.x, start.y + 22, 'mn_start')
      .setOrigin(0.5, 80 / 96)
      .setScale(0.75)
      .setAlpha(fog ? 0.5 : 1),
  );
  scene.L(label(scene, start.x, start.y + 26, t(r === 0 ? 'map.start' : 'map.entry'), COLOR.dim));

  // Orte
  const hover = scene.L(label(scene, 0, 0, '', COLOR.gold)).setVisible(false);
  reg.forEach((nodes, s) =>
    nodes.forEach((nd, i) => {
      const p = P[s][i];
      const key = `${s}:${i}`;
      const isOpt = options.has(key);
      const was = visited.has(key);
      const boss = nd.t === 'boss';
      if (fog && !boss) {
        const g = scene.L(scene.add.graphics());
        g.fillStyle(0x000000, 0.45).fillEllipse(p.x, p.y + 14, 44, 16);
        scene.L(text(scene, p.x, p.y, '?', 24, '#8a7a60').setOrigin(0.5));
        return;
      }
      const sc = boss ? 0.95 : 0.8;
      if (isOpt) {
        const ring = scene.L(scene.add.ellipse(p.x, p.y + 22, boss ? 150 : 76, boss ? 36 : 24).setStrokeStyle(3, 0xffe08a, 0.9));
        scene.tweens.add({ targets: ring, alpha: 0.3, scaleX: 1.12, scaleY: 1.12, duration: 800, yoyo: true, repeat: -1 });
      }
      const img = scene.L(
        scene.add
          .image(p.x, p.y + 22, boss ? `mn_boss${r}` : `mn_${nd.t}`)
          .setOrigin(0.5, boss ? 112 / 130 : 80 / 96)
          .setScale(sc),
      );
      if (was) img.setTint(0x8a8274).setAlpha(0.8);
      if (isOpt) scene.tweens.add({ targets: img, y: img.y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      if (!was && !fog) nodeLife(scene, nd.t, p, sc, st);
      if (boss) {
        const fg = scene.L(scene.add.graphics());
        const col = BANNERS[c.rival.banner].color;
        drawFlag(fg, p.x - 6, p.y - 62, col, 34, true);
        drawCrown(fg, p.x + 4, p.y - 104, 0xd0483a);
        scene.L(label(scene, p.x, p.y + 30, bossName(scene.run, r), '#e0a090'));
      }
      if (nd.cond && !was) {
        const bx = p.x + (boss ? 50 : 28),
          by = p.y + (boss ? 6 : 14);
        scene.L(scene.add.circle(bx, by, 11, 0x0c1418, 0.95).setStrokeStyle(1.5, 0x7ab0c8, 1));
        scene.L(text(scene, bx, by, CONDITIONS[nd.cond].icon, 13, '#a8d8f0').setOrigin(0.5));
      }
      const task = taskOf(nd);
      if (task && !was) {
        // Auftrag des Feindheers als Abzeichen links am Ort.
        const bx = p.x - 30,
          by = p.y + 14;
        scene.L(scene.add.circle(bx, by, 11, 0x1a0c0a, 0.95).setStrokeStyle(1.5, 0xc86a50, 1));
        scene.L(text(scene, bx, by, task.icon, 12, '#f0b0a0').setOrigin(0.5));
      }
      if (nd.str && isBattle(nd.t) && !was) {
        scene.L(
          text(scene, boss ? p.x : p.x - 16, p.y - (boss ? 108 : 24), '☠'.repeat(skulls(nd.str)), 13, '#e0503b', {
            stroke: '#000',
            strokeThickness: 3,
          }).setOrigin(boss ? 0.5 : 1, 1),
        );
      }
      const zone = scene.L(
        scene.add.zone(p.x, p.y - (boss ? 20 : 8), boss ? 130 : 74, boss ? 120 : 84).setInteractive({ useHandCursor: true }),
      );
      zone.on('pointerover', () => {
        if (scene.busy) return;
        img.setScale(sc * 1.1);
        if (!boss)
          hover
            .setText(task && !was ? `${nodeName(nd.t)} · ${taskName(task.id)}` : nodeName(nd.t))
            .setPosition(p.x, p.y + 28)
            .setVisible(true);
      });
      zone.on('pointerout', () => {
        img.setScale(sc);
        hover.setVisible(false);
      });
      const pick = () => {
        if (scene.busy) return;
        hover.setVisible(false);
        if (!scene.popObjs.length || !scene.popBlocking) showNode(scene, s, i, isOpt);
      };
      zone.on('pointerup', pick);
      registerFocus(scene, {
        view: zone,
        hit: zone,
        primary: isOpt,
        enabled: () => !scene.busy,
        activate: pick,
        onFocus: (on) => zone.emit(on ? 'pointerover' : 'pointerout'),
      });
    }),
  );

  // Nebel des Unbekannten
  if (fog) {
    for (let k = 0; k < 22; k++) {
      const f = scene.L(
        scene.add
          .image(MX + (k % 6) * 230 + 40, MAP_TOP + Math.floor(k / 6) * 150 + 60, 'map_fog')
          .setScale(1.9)
          .setAlpha(0.75),
      );
      scene.ticks.push((t) => f.setX(MX + (k % 6) * 230 + 40 + Math.sin(t / 5000 + k) * 40));
    }
  } else if (cur) {
    const reach = c.stage + 2;
    for (let s = Math.max(1, reach + 1); s <= BOSS_STAGE; s++) {
      const d = s - reach;
      const x = pos(scene, r, s, 0, 1).x;
      for (let k = 0; k < 4; k++) {
        const f = scene.L(
          scene.add
            .image(x, MAP_TOP + 70 + k * 140, 'map_fog')
            .setScale(1.5)
            .setAlpha(Math.min(0.6, 0.18 + 0.1 * d)),
        );
        const base = f.alpha;
        scene.ticks.push((t) =>
          f
            .setPosition(x + Math.sin(t / 4500 + s + k) * 26, MAP_TOP + 70 + k * 140 + Math.cos(t / 6000 + k) * 12)
            .setAlpha(base + 0.06 * Math.sin(t / 2500 + s * 3 + k)),
        );
      }
    }
  }

  // Krähen
  for (let k = 0; k < (st === 1 ? 3 : 4); k++) {
    const crow = scene.L(scene.add.image(0, 0, 'map_crow').setScale(1.1).setAlpha(0.9));
    const cx = MX + 160 + ((k * 337 + scene.run.seed) % (MW - 320));
    const cy = MAP_TOP + 120 + ((k * 211) % (MH - 220));
    const rr = 40 + k * 14;
    const sp = (k % 2 ? 1 : -1) * (0.0006 + k * 0.0001);
    scene.ticks.push((t) => {
      const a = t * sp + k * 2;
      crow.setPosition(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.5);
      crow.setScale(1.1, 0.5 + 0.6 * Math.abs(Math.sin(t / 110 + k)));
    });
  }

  // Heerfigur
  if (cur) {
    const at = c.stage < 0 ? start : P[c.stage][c.node];
    scene.token = makeToken(scene, at.x + TOK.x, at.y + TOK.y);
  }

  // Glut der Aschberge
  if (isAsh(st) && land.embers.length) {
    const pts = land.embers;
    let n = 0;
    scene.L(
      scene.add.particles(0, 0, 'ember', {
        emitZone: {
          type: 'random',
          source: {
            getRandomPoint: (pt: Phaser.Types.Math.Vector2Like) => {
              const e = pts[n++ % pts.length];
              pt.x = MX + e.x + (Math.random() - 0.5) * 20;
              pt.y = MAP_TOP + e.y;
              return pt;
            },
          },
        } as Phaser.Types.GameObjects.Particles.EmitZoneData,
        speedY: { min: -40, max: -15 },
        speedX: { min: -6, max: 6 },
        lifespan: 2600,
        alpha: { start: 1, end: 0 },
        scale: { start: 1.2, end: 0.4 },
        frequency: 140,
        blendMode: 'ADD',
      }),
    );
  }

  // Rahmen, Titel, Hinweis (außerhalb der Karte, zoomen nicht mit)
  const fr = scene.m(scene.add.graphics().setDepth(5));
  fr.lineStyle(6, 0x1a120a, 1).strokeRect(MX - 3, MAP_TOP - 3, MW + 6, MH + 6);
  fr.lineStyle(2, 0xc9a45c, 0.75).strokeRect(MX - 1, MAP_TOP - 1, MW + 2, MH + 2);
  fr.lineStyle(1, 0xc9a45c, 0.35).strokeRect(MX + 5, MAP_TOP + 5, MW - 10, MH - 10);
  for (const [x, y] of [
    [MX, MAP_TOP],
    [MX + MW, MAP_TOP],
    [MX, MAP_BOTTOM],
    [MX + MW, MAP_BOTTOM],
  ]) {
    fr.fillStyle(0x1a120a, 1).fillCircle(x, y, 9);
    fr.fillStyle(0xc9a45c, 1).fillPoints(
      [
        new Phaser.Math.Vector2(x, y - 7),
        new Phaser.Math.Vector2(x + 7, y),
        new Phaser.Math.Vector2(x, y + 7),
        new Phaser.Math.Vector2(x - 7, y),
      ],
      true,
    );
  }
  const info = t('map.regionInfo', {
    land: regionLand(scene.run, r),
    terrain: [...new Set(RR.terrain)].map((id) => terrainName(id)).join(', '),
    weather: RR.conds.map((k) => condName(k)).join(', '),
  });
  const tt = scene.m(title(scene, MX + 34, MAP_TOP + 14, `${ROMAN[r]} · ${regionName(scene.run, r)}`, 22, COLOR.gold).setDepth(7));
  const ti = scene.m(text(scene, MX + 36, MAP_TOP + 44, info, 13, '#b8a888').setDepth(7));
  const cw = Math.max(tt.width, ti.width) + 44;
  const cg = scene.m(scene.add.graphics().setDepth(6));
  const cy0 = MAP_TOP + 10,
    ch = 56;
  cg.fillStyle(0x000000, 0.4).fillRect(MX + 18, cy0 + 4, cw, ch);
  cg.fillStyle(0x1c140d, 0.92).fillPoints(
    [
      new Phaser.Math.Vector2(MX + 14, cy0),
      new Phaser.Math.Vector2(MX + 14 + cw, cy0),
      new Phaser.Math.Vector2(MX + 4 + cw, cy0 + ch / 2),
      new Phaser.Math.Vector2(MX + 14 + cw, cy0 + ch),
      new Phaser.Math.Vector2(MX + 14, cy0 + ch),
      new Phaser.Math.Vector2(MX + 24, cy0 + ch / 2),
    ],
    true,
  );
  cg.lineStyle(1.5, 0xc9a45c, 0.8).strokePoints(
    [
      new Phaser.Math.Vector2(MX + 14, cy0),
      new Phaser.Math.Vector2(MX + 14 + cw, cy0),
      new Phaser.Math.Vector2(MX + 4 + cw, cy0 + ch / 2),
      new Phaser.Math.Vector2(MX + 14 + cw, cy0 + ch),
      new Phaser.Math.Vector2(MX + 14, cy0 + ch),
      new Phaser.Math.Vector2(MX + 24, cy0 + ch / 2),
    ],
    true,
  );
  const msg = fog ? t('map.fogRegion') : cur && options.size ? t('map.chooseNext') : r < c.region ? t('map.passed') : '';
  if (msg) {
    const ht = scene.m(
      text(scene, W / 2, MAP_BOTTOM - 22, msg, 15, COLOR.text, { fontStyle: 'italic' })
        .setOrigin(0.5)
        .setDepth(7),
    );
    const hg = scene.m(scene.add.graphics().setDepth(6));
    hg.fillStyle(0x0c0806, 0.75).fillRoundedRect(W / 2 - ht.width / 2 - 18, MAP_BOTTOM - 36, ht.width + 36, 28, 14);
    hg.lineStyle(1, 0xc9a45c, 0.5).strokeRoundedRect(W / 2 - ht.width / 2 - 18, MAP_BOTTOM - 36, ht.width + 36, 28, 14);
  }
  sfx.ambience(isAsh(st) ? 'ash' : isWet(st) || st === 5 ? 'moor' : 'wind');
}

/** Beschriftung mit dunklem Schatten, gut lesbar auf der Landschaft. */
export function label(scene: MapScene, x: number, y: number, s: string, color: string) {
  return text(scene, x, y, s, 13, color, { align: 'center', wordWrap: { width: 150 }, stroke: '#0a0604', strokeThickness: 4 }).setOrigin(
    0.5,
    0,
  );
}

/** Wege zeichnen; im Kameraflug nur bis roadLimit (Wege rollen sich aus). */
export function drawRoads(scene: MapScene) {
  const g = scene.roadG;
  if (!g) return;
  g.clear();
  const lim = scene.roadLimit;
  const cut = (pts: Pt[]) => (lim === Infinity ? pts : pts.filter((p) => p.x <= lim));
  const fog = scene.roadFog;
  for (const l of scene.roads) {
    const pts = cut(l.pts);
    if (pts.length < 2) continue;
    g.lineStyle(7, 0x0e0904, fog ? 0.15 : 0.45).strokePoints(pts);
  }
  for (const l of scene.roads) {
    const pts = cut(l.pts);
    if (pts.length < 2) continue;
    if (l.walked) {
      g.lineStyle(4.5, 0xa8281c, 0.95).strokePoints(pts);
      g.lineStyle(1.2, 0xe8805a, 0.6).strokePoints(pts);
    } else {
      g.lineStyle(2.5, 0xd8c090, fog ? 0.2 : 0.75);
      dashed(g, pts, 8, 7, 0);
    }
  }
}

/** Rauch, Feuer und Funken an den Orten. */
export function nodeLife(scene: MapScene, t: string, p: Pt, sc: number, st: number) {
  const gy = p.y + 22;
  if (t === 'dorf') {
    scene.L(
      scene.add.particles(p.x + 6.5 * sc, gy - 46 * sc, 'smoke', {
        speedY: { min: -16, max: -8 },
        speedX: { min: 2, max: 9 },
        scale: { start: 0.2, end: 0.7 },
        alpha: { start: 0.55, end: 0 },
        lifespan: 3200,
        frequency: 420,
      }),
    );
  } else if (t === 'lager' || t === 'schmiede') {
    const fx = t === 'lager' ? p.x : p.x + 18 * sc;
    const fy = t === 'lager' ? gy - 5 * sc : gy - 12 * sc;
    const glow = scene.L(scene.add.image(fx, fy, 'map_glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.9));
    scene.ticks.push((time) => glow.setAlpha(0.55 + 0.3 * Math.sin(time / 90 + p.x) * Math.sin(time / 37 + p.y)));
    scene.L(
      scene.add.particles(fx, fy, t === 'lager' ? 'ember' : 'spark', {
        speedY: { min: -30, max: -10 },
        speedX: { min: -8, max: 8 },
        lifespan: t === 'lager' ? 1400 : 500,
        alpha: { start: 1, end: 0 },
        scale: t === 'lager' ? { start: 1, end: 0.3 } : { start: 0.35, end: 0 },
        frequency: t === 'lager' ? 260 : 900,
        quantity: t === 'lager' ? 1 : 4,
        blendMode: 'ADD',
      }),
    );
    if (t === 'lager') {
      scene.L(
        scene.add.particles(fx, fy - 6, 'smoke', {
          speedY: { min: -14, max: -8 },
          speedX: { min: 1, max: 6 },
          scale: { start: 0.15, end: 0.5 },
          alpha: { start: 0.4, end: 0 },
          lifespan: 2600,
          frequency: 600,
        }),
      );
    }
  } else if (t === 'ereignis') {
    const glow = scene.L(
      scene.add
        .image(p.x + 8 * sc, gy - 46 * sc, 'map_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffc860)
        .setScale(0.5),
    );
    scene.ticks.push((time) => glow.setAlpha(0.5 + 0.3 * Math.sin(time / 130 + p.x) * Math.sin(time / 53)));
  } else if (t === 'relikt') {
    const glow = scene.L(
      scene.add
        .image(p.x, gy - 19 * sc, 'map_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffd870)
        .setScale(0.8),
    );
    scene.ticks.push((time) => glow.setAlpha(0.45 + 0.25 * Math.sin(time / 500 + p.x)));
  } else if (t === 'boss' && isAsh(st)) {
    const glow = scene.L(
      scene.add
        .image(p.x, gy - 30, 'map_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(1.8)
        .setAlpha(0.25),
    );
    scene.ticks.push((time) => glow.setAlpha(0.2 + 0.08 * Math.sin(time / 400)));
  }
}

/** Spielfigur des eigenen Heeres: Anführer mit Banner auf einem Sockel. */
export function makeToken(scene: MapScene, x: number, y: number) {
  const lead = scene.run.squads.find((q) => q.leader) ?? scene.run.squads[0];
  const box = scene.L(scene.add.container(x, y));
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.45).fillEllipse(3, 3, 40, 14);
  g.fillStyle(0x2a1a0e, 1).fillEllipse(0, 0, 36, 13);
  g.lineStyle(2, 0xe0c27a, 1).strokeEllipse(0, 0, 36, 13);
  drawFlag(g, 12, -4, HERO_FLAG, 40);
  box.add(g);
  if (lead) {
    const img = scene.add.image(-2, 2, ensureUnitTexture(scene, scene.run.faction, lead.unit)).setOrigin(0.5, 1);
    img.setScale(Math.min(0.75, 46 / img.height, 40 / img.width));
    box.add(img);
    scene.ticks.push((t) => img.setY(2 - Math.abs(Math.sin(t / 420)) * 2));
  }
  const cg = scene.add.graphics();
  drawCrown(cg, -2, -52, 0xe0c27a);
  box.add(cg);
  return box;
}

/** Kleine Übersicht der drei Regionen oben mit der Reiseroute. */
export function drawOverview(scene: MapScene) {
  const c = scene.run.campaign!;
  const g = scene.m(scene.add.graphics().setDepth(3));
  const xs = [0, 1, 2].map((k) => W / 2 + (k - 1) * 380 - 90);
  const lbls = scene.regions.map((_R, k) =>
    scene.m(
      title(
        scene,
        xs[k] + 30,
        30,
        `${ROMAN[k]}. ${regionName(scene.run, k)}`,
        15,
        k === scene.view ? COLOR.gold : k > c.region ? '#6a6050' : '#a89878',
      )
        .setOrigin(0, 0.5)
        .setDepth(4),
    ),
  );
  for (let k = 0; k < 2; k++) {
    const x0 = xs[k] + 30 + lbls[k].width + 10,
      x1 = xs[k + 1] - 26;
    g.lineStyle(4, 0x0e0904, 1).lineBetween(x0, 30, x1, 30);
    g.lineStyle(2, k < c.region ? 0xa8281c : 0x8a7050, k < c.region ? 1 : 0.6);
    if (k < c.region) g.lineBetween(x0, 30, x1, 30);
    else
      dashed(
        g,
        [
          { x: x0, y: 30 },
          { x: x1, y: 30 },
        ],
        6,
        6,
        0,
      );
  }
  scene.regions.forEach((R, k) => {
    const x = xs[k];
    const done = k < c.region,
      now = k === c.region,
      later = k > c.region;
    g.fillStyle(0x000000, 0.5).fillCircle(x + 2, 32, 21);
    g.fillStyle(STYLE_COLOR[styleOf(R)], 1).fillCircle(x, 30, 20);
    drawRegionIcon(g, x, 31, styleOf(R), later ? 0.4 : 1);
    if (later) g.fillStyle(0x9a9aa0, 0.35).fillCircle(x, 30, 20);
    g.lineStyle(now ? 3 : 2, now ? 0xffe08a : done ? 0xa8281c : 0x5a4630, 1).strokeCircle(x, 30, 20);
    if (done) {
      g.fillStyle(0xa8281c, 1).fillCircle(x + 15, 16, 7);
    }
    if (done)
      scene.m(
        text(scene, x + 15, 16, '✓', 11, '#fff')
          .setOrigin(0.5)
          .setDepth(4),
      );
    if (now) drawFlag(g, x + 12, 22, HERO_FLAG, 22);
    const lbl = lbls[k];
    if (k === scene.view) g.lineStyle(2, 0xc9a45c, 0.9).lineBetween(x + 30, 44, x + 30 + lbl.width, 44);
    const z = scene.m(
      scene.add
        .zone(x + 100, 30, 250, 50)
        .setInteractive({ useHandCursor: true })
        .setDepth(4),
    );
    const pickRegion = () => {
      if (scene.busy || scene.view === k) return;
      scene.view = k;
      closePop(scene);
      sfx.play('click');
      drawRegion(scene);
    };
    z.on('pointerup', pickRegion);
    registerFocus(scene, { view: z, hit: z, enabled: () => !scene.busy && scene.view !== k, activate: pickRegion });
  });
}
