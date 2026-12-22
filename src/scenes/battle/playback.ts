// Schlacht: vorberechnetes Ergebnis abspielen, Geschosse bewegen, Überspringen, Ausgang speichern.
import Phaser from 'phaser';
import { DEPTH_DECAL, DEPTH_FX } from '../../gfx/field';
import { milliToScreen } from '../../gfx/iso';
import { rankShift, RING_DEPTH, teamRing, unitImage } from '../../gfx/units';
import { ensureUnitTexture } from '../../gfx/unitArt';
import { EV_STRIDE, type BattleResult } from '../../core/types';
import { unitDef, type Loadout } from '../../core/units';
import { applyWaveWin } from '../../core/waves';
import { clearRun, loadProfile, saveProfile, saveRun } from '../../platform/save';
import { applyCampaignResult, bankFame } from '../../core/campaign';
import { raiseBest } from '../../core/profile';
import { recordBattle } from '../../core/achievements';
import { unlockAchievement } from '../../platform/steam';
import { crash, impale } from './effects';
import { playIntro, endIntro } from './intro';
import { unitScreen } from './hud';
import { createSpread } from './spread';
import type { BattleScene } from '../BattleScene';

// Ergebnis sofort speichern, damit ein Neuladen eine Niederlage nicht ungeschehen macht.
export function persistOutcome(scene: BattleScene, r: BattleResult) {
  const run = scene.run;
  if (run.campaign) {
    scene.outcome = applyCampaignResult(run, r);
    scene.winGold = scene.outcome.gold;
    if (scene.outcome.win && !scene.outcome.campaignWon) saveRun(run);
    else {
      bankFame(run);
      clearRun();
    }
    const profile = loadProfile();
    scene.newAchievements = recordBattle(profile, { win: scene.outcome.win, r, run, outcome: scene.outcome });
    saveProfile(profile);
    for (const id of scene.newAchievements) unlockAchievement(id);
    return;
  }
  const profile = loadProfile();
  scene.newRecord = raiseBest(profile, run.faction, run.wave);
  const win = r.winner === 0;
  scene.newAchievements = recordBattle(profile, { win, r, run, ...(win ? { waveWon: run.wave } : {}) });
  if (win) {
    const w = applyWaveWin(run);
    scene.winGold = w.gold;
    saveRun(run);
  } else {
    profile.campaigns++;
    clearRun();
  }
  saveProfile(profile);
  for (const id of scene.newAchievements) unlockAchievement(id);
}

export function startPlayback(scene: BattleScene, r: BattleResult) {
  scene.res = r;
  const n = r.units.length;
  scene.lastHp = new Int32Array(n);
  scene.dead = new Uint8Array(n);
  scene.prevX = new Float32Array(n);
  scene.flashUntil = new Float64Array(n);
  scene.flashImg = new Array(n).fill(null);
  scene.blowTick = new Float64Array(n).fill(-1e9);
  scene.blow = new Array(n).fill(null);
  scene.spread = createSpread(n);
  for (let i = 0; i < n; i++) scene.spread.size[i] = r.units[i].unit.base === 'fuss' ? 1 : r.units[i].unit.base === 'reiter' ? 1.5 : 2;
  scene.lungeDX = new Float32Array(n);
  scene.lungeDY = new Float32Array(n);
  scene.meleeMode = new Uint8Array(n);
  scene.totals = [0, 0];
  scene.hidden = new Uint8Array(n);
  scene.shiftX = new Float32Array(n);
  const member = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const u = r.units[i];
    if (r.squads[u.squad].arrive) scene.hidden[i] = 1;
    const m = member.get(u.squad) ?? 0;
    member.set(u.squad, m + 1);
    scene.shiftX[i] = rankShift(r.squads[u.squad].size, m);
    const p = milliToScreen(r.frames[i * 3], r.frames[i * 3 + 1]);
    p.x += scene.shiftX[i];
    const key = ensureUnitTexture(scene, scene.factionOf(u.side), u.unit, i);
    // Nahkampfbild der Schützen schon jetzt malen, sonst stockt die Schlacht beim ersten Waffenwechsel
    if (u.unit.ranged && unitDef(u.unit).melee)
      ensureUnitTexture(scene, scene.factionOf(u.side), { base: u.unit.base, weapon: u.unit.weapon, armor: u.unit.armor }, i);
    scene.rings.push(teamRing(scene, u.unit, p.x, p.y, u.side));
    scene.sprites.push(unitImage(scene, scene.factionOf(u.side), u.unit, p.x, p.y, u.side, 1, i).setTexture(`${key}_anim`, 'idle'));
    scene.lastHp[i] = r.frames[i * 3 + 2];
    scene.prevX[i] = p.x;
    scene.totals[u.side]++;
    if (scene.hidden[i]) {
      scene.sprites[i].setVisible(false);
      scene.rings[i].setVisible(false);
    }
    // Anführer (eigener) und Rivale leuchten
    const sid = r.squads[u.squad].id;
    const lead = (u.side === 0 && sid === scene.leaderId && scene.leaderId >= 0) || (u.side === 1 && sid === 999);
    if (lead) {
      const g = scene.add
        .image(p.x, p.y, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.32)
        .setScale(0.8)
        .setTint(u.side === 0 ? 0xffd890 : 0xff7050)
        .setDepth(RING_DEPTH + p.y + 0.5)
        .setVisible(!scene.hidden[i]);
      scene.tweens.add({ targets: g, alpha: 0.14, scale: 0.95, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      scene.glows.push(g);
      scene.leaderAlive.set(u.squad, (scene.leaderAlive.get(u.squad) ?? 0) + 1);
    } else scene.glows.push(null);
  }
  scene.charged = new Uint8Array(n);
  scene.hitUntil = new Float64Array(n);
  // Bei Nacht und Nebel trägt jede vierte Figur eine Fackel
  const dark = scene.cond === 'nacht' || scene.cond === 'nebel';
  for (let i = 0; i < n; i++) {
    const u = r.units[i];
    if (!dark || u.unit.base === 'geraet' || (i * 7 + u.squad) % 4 !== 0) {
      scene.torches.push(null);
      continue;
    }
    const s = scene.sprites[i];
    const light = scene.add
      .image(s.x, s.y - 14, 'fx_glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffa040)
      .setScale(1.5)
      .setAlpha(scene.cond === 'nacht' ? 0.42 : 0.3)
      .setDepth(DEPTH_FX + 3)
      .setVisible(s.visible);
    const flame = scene.add
      .image(s.x, s.y - 22, 'fire')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.32)
      .setDepth(DEPTH_FX + 3)
      .setVisible(s.visible);
    scene.tweens.add({ targets: flame, scaleY: 0.42, scaleX: 0.26, duration: 110 + (i % 5) * 20, yoyo: true, repeat: -1 });
    const stick = scene.add
      .image(s.x, s.y - 20, 'fx_torch')
      .setOrigin(0.5, 0)
      .setDepth(DEPTH_FX + 2.5)
      .setVisible(s.visible)
      .setTint(0x8a7060);
    scene.torches.push([light, flame, stick]);
  }
  // Tick des letzten Todes: dort läuft der Schluss in Zeitlupe
  if (r.winner !== -1 && !r.timeout) {
    for (let i = 0; i < n; i++) {
      if (r.frames[(r.ticks * n + i) * 3 + 2] > 0) continue;
      let lo = 0;
      let hi = r.ticks;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (r.frames[(m * n + i) * 3 + 2] <= 0) hi = m;
        else lo = m + 1;
      }
      scene.finalTick = Math.max(scene.finalTick, lo);
    }
  }
  playIntro(scene);
}

export function skip(scene: BattleScene) {
  if (!scene.res || scene.ended) return;
  scene.simTick = scene.res.ticks;
  scene.skipping = true;
  endIntro(scene);
  scene.slowUntil = 0;
  for (const p of scene.projs) {
    p.img.destroy();
    p.shadow?.destroy();
  }
  scene.projs = [];
  scene.evIdx = scene.blowIdx = scene.res.events.length / EV_STRIDE;
}

/** Schützen zeigen im Nahkampf ihre Nahkampfwaffe. */
export function setMeleeMode(scene: BattleScene, i: number, on: boolean) {
  const u = scene.res!.units[i];
  if (scene.dead[i] || (scene.meleeMode[i] === 1) === on || !unitDef(u.unit).melee) return;
  scene.meleeMode[i] = on ? 1 : 0;
  if (!u.unit.ranged) return; // Kriegsgerät: Mannschaft, gleiche Grafik
  const l: Loadout = on ? { base: u.unit.base, weapon: u.unit.weapon, armor: u.unit.armor } : u.unit;
  const s = scene.sprites[i];
  const frame = s.frame.name;
  s.setTexture(`${ensureUnitTexture(scene, scene.factionOf(u.side), l, i)}_anim`, frame);
}

export function updateProjectiles(scene: BattleScene) {
  scene.trailG.clear();
  for (let k = scene.projs.length - 1; k >= 0; k--) {
    const p = scene.projs[k];
    const prog = (scene.simTick - p.start) / (p.arrive - p.start);
    const end = p.target >= 0 ? unitScreen(scene, p.target) : milliToScreen(p.tx, p.ty);
    const ex = end.x;
    const ey = end.y + (p.target >= 0 ? -12 : 0);
    if (prog >= 1) {
      p.img.destroy();
      p.shadow?.destroy();
      scene.projs.splice(k, 1);
      if (p.kind === 'boulder') crash(scene, ex, ey);
      else if (p.kind === 'ballbolt') impale(scene, ex, ey);
      else if (p.kind === 'stone') scene.emit.dust.explode(1, ex, ey);
      else {
        scene.emit.spark.explode(1, ex, ey);
        // Pfeile und Bolzen bleiben stecken: Salven im Boden, Fehlschüsse neben dem Ziel
        const ground = p.target < 0 || Math.random() < 0.22;
        if (ground && p.kind !== 'spear' && scene.stuck < 320 && !scene.skipping) {
          scene.stuck++;
          const gx = ex + (p.target < 0 ? 0 : Phaser.Math.Between(-9, 9));
          const gy = (p.target < 0 ? ey : ey + 12) + Phaser.Math.Between(-2, 3);
          scene.add
            .image(gx, gy, p.kind === 'bolt' ? 'fx_stuck_bolt' : 'fx_stuck_arrow')
            .setOrigin(0.4, 0.9)
            .setDepth(DEPTH_DECAL + 5000 + gy)
            .setFlipX(p.sx > ex);
        } else if (p.target >= 0 && Math.random() < 0.3 && !scene.skipping) scene.splinter.explode(2, ex, ey);
      }
      continue;
    }
    const t = Math.max(0, prog);
    const x = p.sx + (ex - p.sx) * t;
    const y = p.sy + (ey - p.sy) * t - Math.sin(Math.PI * t) * p.arc;
    const t2 = Math.min(1, t + 0.02);
    const x2 = p.sx + (ex - p.sx) * t2;
    const y2 = p.sy + (ey - p.sy) * t2 - Math.sin(Math.PI * t2) * p.arc;
    p.img.setPosition(x, y).setRotation(Math.atan2(y2 - y, x2 - x));
    if (p.shadow) {
      // Schatten folgt dem Geschoss am Boden; je höher, desto blasser
      const gy = p.sy + 12 + (ey + (p.target >= 0 ? 12 : 0) - p.sy - 12) * t;
      const h = Math.sin(Math.PI * t) * p.arc;
      p.shadow.setPosition(x, gy).setAlpha(0.5 * Math.max(0.25, 1 - h / 160));
    }
    if (p.kind !== 'stone' && p.kind !== 'boulder') {
      // kurzer Schweif hinter Pfeilen, Bolzen und Speeren
      const t0 = Math.max(0, t - 0.12);
      const x0 = p.sx + (ex - p.sx) * t0;
      const y0 = p.sy + (ey - p.sy) * t0 - Math.sin(Math.PI * t0) * p.arc;
      scene.trailG.lineStyle(1.2, 0xe8dcc0, 0.35).lineBetween(x0, y0, x, y);
    }
  }
}
