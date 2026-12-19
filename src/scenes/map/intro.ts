// Weltkarte: Kapitelbeginn mit Erzähltext und Kameraflug.
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DEPTH_UI } from '../../gfx/field';
import { H, W } from '../../gfx/iso';
import { MOBILE } from '../../gfx/mobile';
import { COLOR, text, title } from '../../gfx/ui';
import { BOSS_STAGE } from '../../core/campaign';
import { CONDITIONS } from '../../content/effects';
import { t } from '../../i18n';
import { registerFocus } from '../../gfx/focus';
import { condName } from '../../gfx/names';
import { bossName, regionLand, regionName } from '../../gfx/campaignText';
import { getSettings, updateSettings } from '../../platform/save';
import type { MapScene } from '../MapScene';
import { MAP_TOP, MAP_BOTTOM, ROMAN, story } from './shared';
import { drawRoads, pos } from './region';

// ---------- Kapitelbeginn ----------
export function needsIntro(scene: MapScene): boolean {
  const c = scene.run.campaign!;
  if (c.stage >= 0 || scene.view !== c.region) return false;
  return getSettings().chapterSeen !== `${scene.run.seed}:${c.region}`;
}

export function intro(scene: MapScene) {
  const c = scene.run.campaign!;
  const r = c.region;
  const RR = scene.regions[r];
  updateSettings({ chapterSeen: `${scene.run.seed}:${r}` });
  scene.busy = true;
  scene.roadLimit = pos(scene, r, -1, 0, 1).x + 10;
  drawRoads(scene);
  const D = DEPTH_UI + 30;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const bg = scene.add.rectangle(0, 0, W, H, 0x050303, 1).setOrigin(0).setDepth(D).setInteractive();
  objs.push(bg);
  // gemalte Landschaft der Region schimmert dunkel durch und zieht langsam heran
  const landKey = `mapland_${scene.run.seed}_${scene.run.faction}_${r}`;
  if (scene.textures.exists(landKey)) {
    const f = scene.textures.getFrame(landKey);
    const k = Math.max(W / f.width, H / f.height) * 1.08;
    const land = scene.add
      .image(W / 2, H / 2, landKey)
      .setScale(k)
      .setDepth(D + 0.2)
      .setTint(0x8a7a6a)
      .setAlpha(0);
    scene.tweens.add({ targets: land, alpha: 0.42, duration: 1400 });
    scene.tweens.add({ targets: land, scale: k * 1.08, duration: 26000, ease: 'Sine.easeInOut' });
    objs.push(land);
    if (scene.textures.exists('vignette'))
      objs.push(
        scene.add
          .image(0, 0, 'vignette')
          .setOrigin(0)
          .setDepth(D + 0.3),
      );
    // ruhige Fläche hinter dem Text
    if (!scene.textures.exists('intro_calm')) {
      const tex = scene.textures.createCanvas('intro_calm', 1000, 440)!;
      const c = tex.getContext();
      c.save();
      c.translate(500, 220);
      c.scale(1, 0.44);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 500);
      g.addColorStop(0, 'rgba(5,3,3,0.8)');
      g.addColorStop(0.6, 'rgba(5,3,3,0.6)');
      g.addColorStop(1, 'rgba(5,3,3,0)');
      c.fillStyle = g;
      c.fillRect(-500, -500, 1000, 1000);
      c.restore();
      tex.refresh();
    }
    objs.push(scene.add.image(W / 2, 330, 'intro_calm').setDepth(D + 0.4));
  }
  const lines: Phaser.GameObjects.Text[] = [
    title(scene, W / 2, 160, t('map.chapter', { n: ROMAN[r] }), 22, '#8a7050').setOrigin(0.5),
    title(scene, W / 2, 222, regionName(scene.run, r), 54, COLOR.gold).setOrigin(0.5),
    text(scene, W / 2, 278, regionLand(scene.run, r), 20, COLOR.dim, { fontStyle: 'italic' }).setOrigin(0.5),
    text(scene, W / 2, 330, story(scene.run, r), 22, COLOR.text, { align: 'center', wordWrap: { width: 780 } }).setOrigin(0.5, 0),
    text(
      scene,
      W / 2,
      452,
      t('map.areaWeather', { list: RR.conds.map((k) => `${CONDITIONS[k].icon} ${condName(k)}`).join('   ') }),
      17,
      '#a8d8f0',
    ).setOrigin(0.5),
    text(scene, W / 2, 488, t('map.bossAwaits', { name: bossName(scene.run.faction, r) }), 17, '#e0a090').setOrigin(0.5),
    text(scene, W / 2, 590, t(MOBILE ? 'map.tapContinue' : 'map.clickContinue'), 14, COLOR.dim, {
      fontStyle: 'italic',
    }).setOrigin(0.5),
  ];
  const deco = scene.add
    .graphics()
    .setDepth(D + 1)
    .setAlpha(0);
  deco
    .lineStyle(1.5, 0xc9a45c, 0.7)
    .lineBetween(W / 2 - 300, 258, W / 2 - 40, 258)
    .lineBetween(W / 2 + 40, 258, W / 2 + 300, 258);
  deco
    .fillStyle(0xc9a45c, 1)
    .fillPoints(
      [
        new Phaser.Math.Vector2(W / 2, 252),
        new Phaser.Math.Vector2(W / 2 + 7, 258),
        new Phaser.Math.Vector2(W / 2, 264),
        new Phaser.Math.Vector2(W / 2 - 7, 258),
      ],
      true,
    );
  objs.push(deco);
  lines.forEach((o, k) => {
    o.setDepth(D + 1).setAlpha(0);
    objs.push(o);
    scene.tweens.add({ targets: o, alpha: 1, duration: 900, delay: 300 + k * 320 });
  });
  scene.tweens.add({ targets: deco, alpha: 1, duration: 900, delay: 700 });
  sfx.play('horn');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    scene.tweens.add({ targets: objs, alpha: 0, duration: 900, onComplete: () => objs.forEach((o) => o.destroy()) });
    flyover(scene);
  };
  bg.on('pointerup', finish);
  registerFocus(scene, { view: bg, hit: bg, close: true, enabled: () => !done, activate: finish });
  scene.time.delayedCall(7500, finish);
}

/** Kameraflug vom Aufbruch zur Festung, die Wege rollen sich dabei aus; dann zurück zur ganzen Karte. */
export function flyover(scene: MapScene) {
  const r = scene.run.campaign!.region;
  const a = pos(scene, r, -1, 0, 1);
  const b = pos(scene, r, BOSS_STAGE, 0, 1);
  const cx = W / 2,
    cy = (MAP_TOP + MAP_BOTTOM) / 2;
  const Z = 1.7;
  const set = (px: number, py: number, s: number) => scene.layer.setScale(s).setPosition(cx - px * s, cy - py * s);
  set(a.x, a.y, Z);
  const f = { t: 0 };
  scene.tweens.add({
    targets: f,
    t: 1,
    duration: 3400,
    ease: 'Sine.InOut',
    delay: 300,
    onUpdate: () => {
      const x = a.x + (b.x - a.x) * f.t;
      set(x, a.y + (b.y - a.y) * f.t, Z);
      scene.roadLimit = x + 260;
      drawRoads(scene);
    },
    onComplete: () => {
      scene.roadLimit = Infinity;
      drawRoads(scene);
      const z = { t: 0 };
      scene.tweens.add({
        targets: z,
        t: 1,
        duration: 1300,
        ease: 'Sine.InOut',
        delay: 250,
        onUpdate: () => set(b.x + (cx - b.x) * z.t, b.y + (cy - b.y) * z.t, Z + (1 - Z) * z.t),
        onComplete: () => {
          set(cx, cy, 1);
          scene.busy = false;
        },
      });
    },
  });
}
