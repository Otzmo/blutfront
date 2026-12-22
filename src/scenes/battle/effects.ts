// Schlacht: Ereignisse der Wiedergabe als Effekte (Treffer, Tod, Aufprall, Splitter, Anführer).
import Phaser from 'phaser';
import { DEPTH_CORPSE, DEPTH_DECAL, DEPTH_FX, DEPTH_UI } from '../../gfx/field';
import { H, milliToScreen, W } from '../../gfx/iso';
import { breakWall } from '../../gfx/terrainView';
import { CELL as CELL_F, GRID as GRID_N, SCALE as SCALE_M } from '../../core/types';
import { EV_CLEAVE, EV_LOB, EV_MELEE, EV_SHOT, EV_STRIDE, EV_WALL, PROJ_CODES, type Side } from '../../core/types';
import { t } from '../../i18n';
import { droppedWeapon } from '../../gfx/battleFx';
import { setMeleeMode } from './playback';
import type { BattleScene } from '../BattleScene';
import { PROJ_KEY, PROJ_ARC } from './shared';
import { blowStyle, MAX_LEAD, SHOT } from './blowMath';
import { teamRing, unitImage, unitLight } from '../../gfx/units';
import { unitScreen } from './hud';

export function createEmitters(scene: BattleScene) {
  const base = { emitting: false } as const;
  scene.emit = {
    blood: scene.add.particles(0, 0, 'blooddrop', {
      ...base,
      lifespan: { min: 250, max: 500 },
      speed: { min: 30, max: 110 },
      angle: { min: 200, max: 340 },
      gravityY: 320,
      scale: { min: 0.5, max: 1.1 },
    }),
    spark: scene.add.particles(0, 0, 'spark', {
      ...base,
      lifespan: 180,
      speed: { min: 20, max: 90 },
      scale: { start: 0.6, end: 0 },
      blendMode: 'ADD',
    }),
    fire: scene.add.particles(0, 0, 'fire', {
      ...base,
      lifespan: { min: 300, max: 700 },
      speed: { min: 20, max: 110 },
      scale: { start: 1.3, end: 0 },
      blendMode: 'ADD',
      gravityY: -40,
    }),
    clod: scene.add.particles(0, 0, 'fx_clod', {
      ...base,
      lifespan: { min: 420, max: 760 },
      speed: { min: 60, max: 170 },
      angle: { min: 215, max: 325 },
      gravityY: 420,
      rotate: { min: 0, max: 360 },
      scale: { min: 0.5, max: 1.2 },
    }),
    smoke: scene.add.particles(0, 0, 'smoke', {
      ...base,
      lifespan: { min: 1000, max: 2000 },
      speed: { min: 8, max: 40 },
      scale: { start: 0.6, end: 2.2 },
      alpha: { start: 0.7, end: 0 },
      gravityY: -25,
    }),
    dust: scene.add.particles(0, 0, 'dust', {
      ...base,
      lifespan: 600,
      speed: { min: 30, max: 90 },
      scale: { start: 0.5, end: 1.6 },
      alpha: { start: 0.6, end: 0 },
    }),
  };
  for (const e of Object.values(scene.emit)) e.setDepth(DEPTH_FX);
  scene.emit.smoke.setDepth(DEPTH_FX - 1);
  scene.splinter = scene.add
    .particles(0, 0, 'fx_splinter', {
      emitting: false,
      lifespan: { min: 380, max: 700 },
      speed: { min: 40, max: 130 },
      angle: { min: 200, max: 340 },
      gravityY: 380,
      rotate: { min: 0, max: 360 },
      scale: { min: 0.5, max: 1 },
    })
    .setDepth(DEPTH_FX);
}

/** Dauer des hellen Abdrucks bei einem Treffer. */
export const FLASH_MS = 110;

/** Treffer: Die Figur leuchtet kurz hell auf (Abdruck in ihrer Form, blendet aus). */
export function flashHit(scene: BattleScene, i: number) {
  if (scene.skipping) return;
  const s = scene.sprites[i];
  let f = scene.flashImg[i];
  if (!f) {
    f = scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(s.originX, s.originY).setTintFill(0xfff2dc);
    scene.flashImg[i] = f;
  }
  if (f.texture !== s.texture) f.setTexture(s.texture.key, s.frame.name);
  f.setScale(s.scaleX).setAlpha(0).setVisible(true);
}

/** Hiebe und Schüsse beginnen so früh, dass Schwung und Schaden zusammenfallen (Blick voraus in die Ereignisse). */
export function startBlows(scene: BattleScene) {
  const r = scene.res!;
  const ev = r.events;
  const count = ev.length / EV_STRIDE;
  while (scene.blowIdx < count && ev[scene.blowIdx * EV_STRIDE] - MAX_LEAD <= scene.simTick) {
    const o = scene.blowIdx++ * EV_STRIDE;
    const att = ev[o + 1];
    const type = ev[o + 2];
    if (type === EV_WALL) continue;
    const melee = type === EV_MELEE || type === EV_CLEAVE;
    const u = r.units[att].unit;
    scene.blow[att] = melee ? blowStyle(u.weapon, u.base) : SHOT;
    scene.blowTick[att] = ev[o];
    setMeleeMode(scene, att, melee);
    const from = unitScreen(scene, att);
    // Ziel: beim Hieb und beim Bogenschuss in Milli-Feldern bzw. als Figur
    const tp = !melee && type < EV_LOB ? unitScreen(scene, ev[o + 3]) : milliToScreen(ev[o + 3], ev[o + 4]);
    const d = Math.hypot(tp.x - from.x, tp.y - from.y) || 1;
    scene.lungeDX[att] = (tp.x - from.x) / d;
    scene.lungeDY[att] = (tp.y - from.y) / d;
  }
}

/** Spur der Waffe beim Treffer: Bogen bei Schwert, Säbel und Axt, Strich bei Speer und Lanze. */
function weaponTrail(scene: BattleScene, att: number, x: number, y: number) {
  const kind = scene.blow[att]?.trail ?? 'none';
  if (kind === 'none' || scene.skipping || scene.trails > 60) return;
  const dir = scene.lungeDX[att] < 0 ? -1 : 1;
  const thrust = kind === 'thrust';
  const big = kind === 'bigarc';
  const img = scene.add
    .image(x + dir * (thrust ? 9 : 6), y - 13, thrust ? 'fx_thrust' : 'fx_slash')
    .setDepth(y + 1)
    .setFlipX(dir < 0)
    .setScale(big ? 0.85 : 0.65)
    .setAlpha(0.85);
  if (thrust) img.setRotation(Math.atan2(scene.lungeDY[att], Math.abs(scene.lungeDX[att])) * dir * 0.6);
  scene.trails++;
  scene.tweens.add({
    targets: img,
    alpha: 0,
    scale: big ? 1.15 : 0.85,
    x: img.x + dir * (thrust ? 8 : 3),
    duration: big ? 190 : 130,
    onComplete: () => {
      scene.trails--;
      img.destroy();
    },
  });
}

export function spawnEvent(scene: BattleScene, o: number) {
  const ev = scene.res!.events;
  const tick = ev[o];
  const att = ev[o + 1];
  const type = ev[o + 2];
  const tx = ev[o + 3];
  const ty = ev[o + 4];
  const arrive = ev[o + 5];
  if (type === EV_WALL) {
    breakWall(scene, tx);
    const c = milliToScreen(
      (tx % GRID_N) * CELL_F * SCALE_M + (CELL_F * SCALE_M) / 2,
      Math.floor(tx / GRID_N) * CELL_F * SCALE_M + (CELL_F * SCALE_M) / 2,
    );
    scene.emit.dust.explode(14, c.x, c.y - 6);
    if (!scene.skipping) {
      scene.splinter.explode(16, c.x, c.y - 10);
      scene.emit.smoke.explode(3, c.x, c.y - 8);
      scene.shake(140, 0.004);
    }
    scene.sfxAt('thud', c.x, 1);
    return;
  }
  const from = unitScreen(scene, att);
  const heightOff = -12;

  if (type === EV_MELEE || type === EV_CLEAVE) {
    setMeleeMode(scene, att, true);
    const tp = milliToScreen(tx, ty);
    weaponTrail(scene, att, from.x, from.y);
    if (!scene.skipping) {
      const base = scene.res!.units[att].unit.base;
      if (!scene.firstClash) {
        // Erster Zusammenprall: kurz Zeitlupe, Staubring, Beben
        scene.firstClash = true;
        scene.slowMo(650, 0.35);
        scene.shake(220, 0.005);
        const ring = scene.add
          .image(tp.x, tp.y, 'ring')
          .setDepth(DEPTH_FX - 2)
          .setScale(0.4)
          .setAlpha(0.9)
          .setTint(0xb8a080);
        scene.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        scene.emit.dust.explode(16, tp.x, tp.y);
        scene.sfxAt('thud', tp.x, 1);
      } else if (base !== 'fuss' && !scene.charged[att]) {
        // Aufprall von Reitern und Streitwagen beim ersten Treffer
        scene.charged[att] = 1;
        scene.emit.dust.explode(9, tp.x, tp.y);
        scene.emit.spark.explode(3, tp.x, tp.y - 10);
        const ring = scene.add
          .image(tp.x, tp.y, 'ring')
          .setDepth(DEPTH_FX - 2)
          .setScale(0.3)
          .setAlpha(0.8)
          .setTint(0xb8a080);
        scene.tweens.add({ targets: ring, scale: 1.8, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
        scene.shake(110, 0.003);
        scene.sfxAt('thud', tp.x, 0.8);
      }
    }
    if (type === EV_MELEE) {
      if ((att + tick) % 3 === 0) scene.emit.spark.explode(2, (from.x + tp.x) / 2, (from.y + tp.y) / 2 + heightOff);
      if ((att + tick) % 2 === 0) scene.sfxAt('clash', from.x, 0.55);
    } else {
      scene.sfxAt('thud', tp.x, 0.8);
      const ring = scene.add
        .image(tp.x, tp.y, 'ring')
        .setDepth(DEPTH_FX - 2)
        .setScale(0.3)
        .setAlpha(0.9);
      scene.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      scene.emit.dust.explode(6, tp.x, tp.y);
      scene.shake(90, 0.002);
    }
    return;
  }

  setMeleeMode(scene, att, false);
  const lob = type >= EV_LOB;
  const kind = PROJ_CODES[type - (lob ? EV_LOB : EV_SHOT)] ?? 'stone';
  const img = scene.add.image(from.x, from.y + heightOff, PROJ_KEY[kind]).setDepth(DEPTH_FX - 3);
  const shadow = scene.skipping
    ? null
    : scene.add
        .image(from.x, from.y, 'fx_shadow')
        .setDepth(DEPTH_DECAL + 9000)
        .setAlpha(0.5)
        .setScale(kind === 'boulder' ? 2.2 : kind === 'ballbolt' ? 1.4 : 0.8);
  if (kind === 'boulder') {
    scene.emit.dust.explode(3, from.x, from.y - 6);
    scene.sfxAt('thud', from.x, 0.55);
  } else if (kind === 'ballbolt') {
    scene.sfxAt('thud', from.x, 0.4);
    scene.sfxAt('whoosh', from.x, 0.6);
  } else if (kind === 'arrow' || kind === 'bolt') {
    if ((att + tick) % 2 === 0) scene.sfxAt('bow', from.x, kind === 'bolt' ? 0.55 : 0.4);
  } else if ((att + tick) % 2 === 0) {
    scene.sfxAt('whoosh', from.x, kind === 'spear' ? 0.5 : 0.3);
  }
  scene.projs.push({
    img,
    kind,
    start: tick,
    arrive: Math.max(arrive, tick + 1),
    sx: from.x,
    sy: from.y + heightOff,
    target: lob ? -1 : tx,
    tx,
    ty,
    arc: PROJ_ARC[kind],
    shadow,
  });
  void EV_SHOT;
}

/** Felsbrocken der Steinschleuder schlägt ein. */
export function crash(scene: BattleScene, x: number, y: number) {
  // Stein auf Erde: Staubwolke, Erdbrocken und Splitter, kein Feuer
  scene.emit.dust.explode(18, x, y - 4);
  const ring = scene.add
    .image(x, y, 'ring')
    .setDepth(DEPTH_FX - 2)
    .setScale(0.3)
    .setAlpha(0.8);
  scene.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 480, onComplete: () => ring.destroy() });
  if (!scene.skipping) {
    scene.emit.clod.explode(16, x, y - 4);
    // aufsteigende Staubwolke, erdfarben
    for (let k = 0; k < 3; k++) {
      const c = scene.add
        .image(x + Phaser.Math.Between(-10, 10), y - 6, 'dust')
        .setDepth(DEPTH_FX - 1)
        .setTint(0xd8c0a0)
        .setScale(0.8)
        .setAlpha(0.9);
      scene.tweens.add({
        targets: c,
        y: y - Phaser.Math.Between(20, 38),
        x: c.x + Phaser.Math.Between(-12, 12),
        scale: Phaser.Math.FloatBetween(2, 2.8),
        alpha: 0,
        duration: Phaser.Math.Between(700, 1000),
        ease: 'Quad.easeOut',
        onComplete: () => c.destroy(),
      });
    }
  }
  scene.add
    .image(x, y + 1, 'fx_crater')
    .setDepth(DEPTH_DECAL + y + 1)
    .setScale(Phaser.Math.FloatBetween(0.75, 1))
    .setFlipX(Math.random() < 0.5);
  if (!scene.skipping) {
    for (let k = 0; k < 8; k++) {
      const d = scene.add
        .image(x, y - 4, 'debris')
        .setDepth(DEPTH_FX - 1)
        .setRotation(Math.random() * 3);
      scene.tweens.add({
        targets: d,
        x: x + Phaser.Math.Between(-26, 26),
        y: y + Phaser.Math.Between(-4, 8),
        angle: 360,
        duration: 450,
        ease: 'Quad.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  }
  scene.shake(180, 0.006);
  scene.sfxAt('boom', x, 0.8);
}

/** Der große Bolzen der Speerschleuder bohrt sich in den Boden. */
export function impale(scene: BattleScene, x: number, y: number) {
  scene.emit.dust.explode(5, x, y);
  scene.emit.spark.explode(2, x, y - 4);
  if (!scene.skipping) scene.splinter.explode(5, x, y - 4);
  if (scene.stuck < 320) {
    scene.stuck++;
    scene.add
      .image(x, y + 10, 'fx_stuck_bolt')
      .setOrigin(0.4, 0.9)
      .setScale(1.8)
      .setDepth(DEPTH_DECAL + 5000 + y);
  }
  scene.sfxAt('thud', x, 0.6);
}

export function kill(scene: BattleScene, i: number, x: number, y: number) {
  scene.dead[i] = 1;
  scene.rings[i].destroy();
  const s = scene.sprites[i];
  const u = scene.res!.units[i];
  const mech = u.unit.base === 'geraet';
  scene.flashImg[i]?.destroy();
  scene.flashImg[i] = null;
  const g = scene.glows[i];
  if (g) {
    scene.tweens.killTweensOf(g);
    scene.tweens.add({ targets: g, alpha: 0, scale: 2, duration: 500, onComplete: () => g.destroy() });
    scene.glows[i] = null;
    const left = (scene.leaderAlive.get(u.squad) ?? 1) - 1;
    scene.leaderAlive.set(u.squad, left);
    if (left === 0 && !scene.skipping) leaderFell(scene, u.side, x, y);
  }
  if (mech) {
    if (!scene.skipping) {
      scene.emit.fire.explode(10, x, y - 10);
      scene.emit.smoke.explode(6, x, y - 10);
      scene.splinter.explode(14, x, y - 12);
      scene.shake(140, 0.003);
      scene.sfxAt('boom', x, 0.5);
      // Rauchsäule über dem Wrack
      scene.time.addEvent({ delay: 260, repeat: 14, callback: () => scene.emit.smoke.explode(1, x + Phaser.Math.Between(-4, 4), y - 14) });
    }
    scene.add
      .image(x, y + 2, 'fx_wreck')
      .setDepth(DEPTH_DECAL + y + 1)
      .setFlipX(Math.random() < 0.5);
    scene.add
      .image(x, y, 'scorch')
      .setDepth(DEPTH_DECAL + y)
      .setScale(0.7)
      .setAlpha(0.5);
  } else {
    // Waffe fällt neben den Gefallenen
    const w = droppedWeapon(u.unit);
    if (w) {
      const dir = s.flipX ? -1 : 1;
      scene.add
        .image(x + dir * Phaser.Math.Between(6, 12), y + Phaser.Math.Between(-1, 4), w)
        .setDepth(DEPTH_DECAL + 2000 + y)
        .setRotation((Math.random() - 0.5) * 0.9)
        .setFlipX(dir < 0)
        .setAlpha(0.95);
    }
    if (u.unit.shield && Math.random() < 0.5) {
      scene.add
        .image(x - (s.flipX ? -1 : 1) * 7, y + 3, 'fx_drop_shield')
        .setDepth(DEPTH_DECAL + 2000 + y)
        .setAlpha(0.95);
    }
    if (!scene.skipping) scene.emit.blood.explode(4, x, y - 10);
    scene.add
      .image(x, y, 'blood')
      .setDepth(DEPTH_DECAL + y)
      .setScale(Phaser.Math.FloatBetween(0.45, 0.75))
      .setFlipX(Math.random() < 0.5)
      .setAlpha(0.7);
  }
  if (!mech && i % 3 === 0) scene.sfxAt('death', x, 0.5);
  if (!scene.skipping && scene.finalTick >= 0 && Math.abs(scene.simTick - scene.finalTick) < 1.5) {
    // der letzte Tod: Blitz und Beben
    const fl = scene.add
      .rectangle(W / 2, H / 2, W, H, 0xfff0d0, 0.35)
      .setDepth(DEPTH_UI - 1)
      .setScrollFactor(0);
    scene.tweens.add({ targets: fl, alpha: 0, duration: 450, onComplete: () => fl.destroy() });
    scene.shake(260, 0.006);
    scene.sfxAt('thud', x, 1);
  }
  const torch = scene.torches[i];
  if (torch) {
    scene.torches[i] = null;
    // die Fackel fällt und glimmt am Boden aus
    scene.tweens.add({ targets: [torch[1], torch[2]], y: y - 2, duration: 250 });
    scene.tweens.add({ targets: torch[2], angle: 80, duration: 250 });
    scene.tweens.add({ targets: torch, alpha: 0, duration: 2500, delay: 400, onComplete: () => torch.forEach((o) => o.destroy()) });
  }
  s.setFrame('idle').setDepth(DEPTH_CORPSE + y);
  s.scaleY = s.scaleX;
  // fällt nach hinten (vom Gegner weg)
  const back = s.flipX ? 1 : -1;
  const fall = mech ? 0 : back * -84;
  const dark = mech ? 0x3a3030 : 0x5c4c48;
  if (scene.simTick >= scene.res!.ticks || scene.skipping) {
    s.setAngle(mech ? 4 : fall)
      .setAlpha(0.75)
      .setTint(dark)
      .setPosition(x, y + 2);
  } else {
    s.setTint(unitLight(scene));
    scene.tweens.chain({
      targets: s,
      tweens: [
        { x: x + back * 4, y: y - 5, angle: fall * 0.15, duration: 110, ease: 'Quad.easeOut' },
        { x: x + back * 7, y: y + 2, angle: mech ? 6 : fall, duration: 240, ease: 'Quad.easeIn' },
        { angle: mech ? 4 : fall * 0.94, duration: 90, yoyo: true, ease: 'Sine.easeOut' },
      ],
    });
    scene.tweens.add({ targets: s, alpha: 0.75, duration: 700, delay: 300, onStart: () => s.setTint(dark) });
  }
}

/** Relikt: Gefallene stehen wieder auf (in den Bildern der Simulation haben sie wieder Leben). */
export function raiseDead(scene: BattleScene, f0: number) {
  const r = scene.res!;
  const n = r.units.length;
  let first = -1;
  for (let i = 0; i < n; i++) {
    const at = (f0 * n + i) * 3;
    if (!scene.dead[i] || r.frames[at + 2] <= 0) continue;
    if (first < 0) first = i;
    const u = r.units[i];
    const old = scene.sprites[i];
    const p = milliToScreen(r.frames[at], r.frames[at + 1]);
    p.x += scene.shiftX[i];
    scene.tweens.killTweensOf(old);
    const s = unitImage(scene, scene.factionOf(u.side), u.unit, p.x, p.y, u.side, 1, i).setTexture(old.texture.key, 'idle').setAlpha(0);
    old.destroy();
    scene.tweens.add({ targets: s, alpha: 1, duration: 350 });
    scene.sprites[i] = s;
    scene.rings[i] = teamRing(scene, u.unit, p.x, p.y, u.side);
    scene.dead[i] = 0;
    scene.blow[i] = null;
    scene.lastHp[i] = r.frames[at + 2];
    scene.prevX[i] = p.x;
    scene.spread.ox[i] = scene.spread.oy[i] = 0;
    if (!scene.skipping) scene.emit.spark.explode(4, p.x, p.y - 12);
  }
  if (first < 0 || scene.skipping) return;
  const { x, y } = scene.sprites[first];
  const ray = scene.add
    .image(x, y + 4, 'fx_ray')
    .setOrigin(0.5, 1)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xc8e8b0)
    .setScale(0.6, 0.35)
    .setAlpha(0)
    .setDepth(DEPTH_FX - 1);
  scene.tweens.add({ targets: ray, alpha: 0.8, duration: 250, yoyo: true, hold: 500, onComplete: () => ray.destroy() });
  scene.announce(t('battle.revived'), '#c8e8b0');
}

/** Der Anführer einer Seite ist gefallen: Lichtsäule, Zeitlupe, Meldung. */
export function leaderFell(scene: BattleScene, side: Side, x: number, y: number) {
  const c = scene.run.campaign;
  const name = side === 0 ? t('battle.ownLeaderFell') : c ? t('battle.rivalFell', { name: c.rival.name }) : t('battle.enemyLeaderFell');
  scene.slowMo(1000, 0.3);
  const ray = scene.add
    .image(x, y + 4, 'fx_ray')
    .setOrigin(0.5, 1)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(side === 0 ? 0xff6040 : 0xffd890)
    .setScale(0.6, 0.35)
    .setAlpha(0)
    .setDepth(DEPTH_FX - 1);
  scene.tweens.add({ targets: ray, alpha: 0.9, duration: 250, yoyo: true, hold: 600, onComplete: () => ray.destroy() });
  scene.shake(200, 0.004);
  scene.announce(name, side === 0 ? '#e0705f' : '#e0c27a');
}
