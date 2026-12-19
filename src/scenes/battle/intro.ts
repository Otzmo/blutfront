// Schlacht: Vorspann, Wetteranzeige und Schlussbild.
import Phaser from 'phaser';
import { DEPTH_UI } from '../../gfx/field';
import { H, PANEL_TOP, W } from '../../gfx/iso';
import { text, title } from '../../gfx/ui';
import { CONDITIONS, type ConditionId } from '../../content/effects';
import { MOBILE } from '../../gfx/mobile';
import { condName, condText } from '../../gfx/names';
import { t } from '../../i18n';
import { sfx } from '../../audio/sfx';
import { ensureWarBanner } from '../../gfx/battleFx';
import { addWeather } from '../../gfx/atmosphere';
import type { BattleScene } from '../BattleScene';

/** Vorspann: Balken wie im Kino, Ort, Gegner und Wetter, dann das Horn. */
export function playIntro(scene: BattleScene) {
  const D = DEPTH_UI + 9;
  const dur = 2300;
  scene.introUntil = scene.time.now + dur;
  const barH = 64;
  const top = scene.add.rectangle(0, -barH, W, barH, 0x000000, 1).setOrigin(0).setDepth(D);
  const bot = scene.add.rectangle(0, PANEL_TOP, W, barH, 0x000000, 1).setOrigin(0).setDepth(D);
  scene.tweens.add({ targets: top, y: 0, duration: 380, ease: 'Quad.easeOut' });
  scene.tweens.add({ targets: bot, y: PANEL_TOP - barH, duration: 380, ease: 'Quad.easeOut' });
  const band = scene.add
    .image(W / 2, H / 2 - 50, 'fx_ray')
    .setDepth(D)
    .setAngle(90)
    .setScale(1.6, 2.6)
    .setAlpha(0)
    .setTint(0x000000);
  const shade = scene.add
    .rectangle(W / 2, H / 2 - 50, W, 150, 0x000000, 0.55)
    .setDepth(D)
    .setAlpha(0);
  const place = title(scene, W / 2, H / 2 - 78, scene.introInfo.place, MOBILE ? 44 : 40, '#e0c27a')
    .setOrigin(0.5)
    .setDepth(D + 1)
    .setAlpha(0)
    .setScale(1.15);
  const foe = text(scene, W / 2, H / 2 - 34, scene.introInfo.foe, MOBILE ? 22 : 19, '#d8c8b0', { fontStyle: 'italic' })
    .setOrigin(0.5)
    .setDepth(D + 1)
    .setAlpha(0);
  const weather = text(scene, W / 2, H / 2 - 6, scene.introInfo.weather, MOBILE ? 20 : 18, '#cfeaff')
    .setOrigin(0.5)
    .setShadow(0, 2, '#000', 6, true, true)
    .setDepth(D + 1)
    .setAlpha(0);
  const rule = scene.add
    .graphics()
    .setDepth(D + 1)
    .setAlpha(0);
  rule.lineStyle(1.5, 0xc9a45c, 0.8).lineBetween(W / 2 - 220, H / 2 - 54, W / 2 + 220, H / 2 - 54);
  rule
    .fillStyle(0xc9a45c, 1)
    .fillCircle(W / 2 - 224, H / 2 - 54, 2.5)
    .fillCircle(W / 2 + 224, H / 2 - 54, 2.5);
  scene.introObjs = [top, bot, band, shade, place, foe, weather, rule];
  scene.tweens.add({ targets: shade, alpha: 1, duration: 300 });
  scene.tweens.add({ targets: place, alpha: 1, scale: 1, duration: 600, delay: 150, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: [foe, rule], alpha: 1, duration: 500, delay: 550 });
  scene.tweens.add({ targets: weather, alpha: 1, duration: 500, delay: 850 });
  scene.time.delayedCall(250, () => sfx.play('horn'));
  scene.time.delayedCall(dur - 450, () => endIntro(scene));
  scene.input.once('pointerdown', () => endIntro(scene));
}

export function endIntro(scene: BattleScene) {
  if (!scene.introObjs.length) return;
  const objs = scene.introObjs;
  scene.introObjs = [];
  scene.introUntil = 0;
  scene.tweens.add({
    targets: objs,
    alpha: 0,
    duration: 380,
    onComplete: () => objs.forEach((o) => o.destroy()),
  });
  const [top, bot] = objs as Phaser.GameObjects.Rectangle[];
  scene.tweens.add({ targets: top, y: -top.height, duration: 420 });
  scene.tweens.add({ targets: bot, y: PANEL_TOP, duration: 420 });
  if (scene.skipping) return;
  const banner = title(scene, W / 2, H / 2 - 40, t('battle.charge'), 52, '#c9a45c')
    .setOrigin(0.5)
    .setAlpha(0)
    .setScale(1.4)
    .setDepth(DEPTH_UI + 9);
  scene.tweens.add({ targets: banner, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: banner, alpha: 0, duration: 300, delay: 900, onComplete: () => banner.destroy() });
  sfx.play('horn');
}

/** Bedingung der Schlacht: Anzeige oben und ein Schleier über dem Feld. */
export function showCondition(scene: BattleScene, id: ConditionId) {
  const c = CONDITIONS[id];
  addWeather(scene, id);
  const lbl = text(scene, W / 2, 10, `${c.icon} ${condName(id)}: ${condText(id)}`, MOBILE ? 18 : 15, '#a8d8f0', {
    backgroundColor: '#0a0c10cc',
    padding: { x: 10, y: 4 },
  })
    .setOrigin(0.5, 0)
    .setDepth(DEPTH_UI + 4);
  void lbl;
}

/** Schlussbild hinter der Tafel: Sieg mit Lichtstrahlen und goldenen Funken, Niederlage mit glühendem Feld und Asche; Banner links und rechts. */
export function endBackdrop(scene: BattleScene, win: boolean, top: number) {
  const D = DEPTH_UI + 10.5;
  if (win) {
    for (let k = 0; k < 9; k++) {
      const ray = scene.add
        .image(W / 2, H / 2 + 40, 'fx_ray')
        .setOrigin(0.5, 1)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAngle(-80 + k * 20)
        .setScale(2.4, 1.4)
        .setAlpha(0)
        .setDepth(D);
      scene.tweens.add({ targets: ray, alpha: 0.18 + (k % 2) * 0.08, duration: 900, delay: k * 40 });
      scene.tweens.add({ targets: ray, angle: ray.angle + 6, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: W / 2 - 420, max: W / 2 + 420 },
        y: H + 10,
        lifespan: 4200,
        speedY: { min: -120, max: -60 },
        speedX: { min: -15, max: 15 },
        scale: { start: 1.4, end: 0.2 },
        alpha: { start: 0.9, end: 0 },
        frequency: 70,
        tint: 0xffe0a0,
        blendMode: 'ADD',
      })
      .setDepth(D);
  } else {
    const burn = scene.add
      .image(W / 2, H / 2, 'fx_burn')
      .setDisplaySize(W, H)
      .setAlpha(0)
      .setDepth(D);
    scene.tweens.add({ targets: burn, alpha: 1, duration: 900 });
    scene.tweens.add({ targets: burn, alpha: 0.75, duration: 1400, yoyo: true, repeat: -1, delay: 900, ease: 'Sine.easeInOut' });
    scene.add
      .particles(0, 0, 'ember', {
        x: { min: 0, max: W },
        y: H + 10,
        lifespan: 5000,
        speedY: { min: -90, max: -30 },
        speedX: { min: -30, max: 30 },
        scale: { start: 1.2, end: 0.3 },
        alpha: { start: 0.9, end: 0 },
        frequency: 50,
        blendMode: 'ADD',
      })
      .setDepth(D);
    scene.add
      .particles(0, 0, 'smoke', {
        x: { min: 0, max: W },
        y: H + 30,
        lifespan: 6000,
        speedY: { min: -50, max: -20 },
        scale: { start: 2, end: 5 },
        alpha: { start: 0.35, end: 0 },
        frequency: 220,
        tint: 0x201010,
      })
      .setDepth(D);
  }
  if (MOBILE) return; // auf dem Handy füllt die Tafel fast den Schirm
  // Banner: Sieger aufrecht, Verlierer zerrissen
  const f = win ? scene.run.faction : scene.run.enemyFaction;
  const key = ensureWarBanner(scene, f);
  const lose = ensureWarBanner(scene, win ? scene.run.enemyFaction : scene.run.faction, true);
  for (const [x, k, flip] of [
    [W / 2 - 440, key, false],
    [W / 2 + 440, key, true],
  ] as const) {
    const b = scene.add
      .image(x, top - 20, k)
      .setOrigin(0.5, 0)
      .setDepth(D + 0.2)
      .setFlipX(flip)
      .setScale(1.25)
      .setAlpha(0);
    b.y -= 60;
    scene.tweens.add({ targets: b, y: top - 20, alpha: 1, duration: 700, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: b, angle: flip ? -1.5 : 1.5, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  const torn = scene.add
    .image(W / 2 + (win ? 540 : -540), top + 300, lose)
    .setOrigin(0.5, 0)
    .setDepth(D + 0.1)
    .setAngle(win ? 12 : -12)
    .setScale(0.9)
    .setAlpha(0)
    .setTint(0x8a7a70);
  // nicht über die Leiste unten hängen
  torn.y = Math.min(torn.y, PANEL_TOP - 16 - torn.displayHeight);
  scene.tweens.add({ targets: torn, alpha: 0.85, duration: 900, delay: 300 });
}
