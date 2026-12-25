// Feldlager: Maße der Fenster, Hilfsfunktionen und das ausführliche Profil.
import Phaser from 'phaser';
import { toScreen } from '../../gfx/iso';
import { COLOR, fpx } from '../../gfx/ui';
import { CELL, ENEMY_ROWS, FIELD, type SquadPlacement } from '../../core/types';
import { BASE_ORDER, WEAPONS, loadoutCost, unitDef, type BaseType, type Loadout, type WeaponId } from '../../core/units';
import { type Squad } from '../../core/run';
import { num, t } from '../../i18n';
import { fmtFields, meleeName, weaponMove, weaponName } from '../../gfx/names';

export const baseLabel = (b: BaseType) => t(`deploy.basePlural.${b}`);

/** Eine Zeile des ausführlichen Profils. */
export interface DetailLine {
  t: string;
  head?: boolean;
  color?: string;
}
export type StatMods = Pick<SquadPlacement, 'armorAdd' | 'dmgPct' | 'hpPct' | 'speedPct' | 'splashPct' | 'cdPct' | 'rangeAdd'>;
export const secs = (ticks: number) => t('deploy.seconds', { n: num(ticks / 20) });

/** Ausführliches Profil: alle Werte je Waffe, Rüstungswirkung und alle Boni. Leben und Schaden mit Veteranenbonus. */
export function profileDetail(l: Loadout, vet: number, mods: StatMods, extra: DetailLine[]): DetailLine[] {
  const d = unitDef(l);
  const k = 100 + vet;
  const out: DetailLine[] = [];
  const hp = Math.trunc((d.hp * k) / 100);
  const armor = d.armor + (mods.armorAdd ?? 0);
  out.push({ t: t('profile.base'), head: true });
  out.push({ t: t('profile.figures', { n: d.squadSize, hp, total: hp * d.squadSize }) });
  out.push({
    t: armor ? t('profile.armor', { n: armor, foot: armor * 2, ride: armor * 3 }) : t('profile.noArmor'),
  });
  out.push({ t: t('profile.speed', { n: num((d.speed * 20) / 1000) }) });
  if (d.rangedTakenPct < 100) out.push({ t: t('profile.shield', { pct: 100 - d.rangedTakenPct }) });
  out.push({ t: t('profile.value', { n: loadoutCost(l) }), color: COLOR.dim });
  const vsText = (bv: Partial<Record<BaseType, number>>) =>
    BASE_ORDER.filter((b) => (bv[b] ?? 100) !== 100).map((b) =>
      t('profile.vs', { pct: `${bv[b]! > 100 ? '+' : ''}${bv[b]! - 100}`, base: baseLabel(b) }),
    );
  const weapon = (
    label: string,
    name: string,
    a: {
      damage: number;
      cooldown: number;
      range: number;
      minRange: number;
      splash: number;
      bonusVs: Partial<Record<BaseType, number>>;
    },
    wid?: WeaponId,
  ) => {
    const w = wid ? WEAPONS[wid] : undefined;
    const dmg = (a.damage * k) / 100;
    out.push({ t: `${label}: ${name}`, head: true });
    out.push({ t: t('profile.damage', { dmg: num(dmg), cd: secs(a.cooldown), dps: num((dmg * 20) / a.cooldown) }) });
    out.push({
      t:
        a.minRange > 0
          ? t('profile.rangeMin', { min: fmtFields(a.minRange), max: fmtFields(a.range) })
          : t('profile.range', { n: fmtFields(a.range) }),
    });
    if (a.splash) out.push({ t: t('profile.splash', { n: fmtFields(a.splash) }) });
    if (w?.pierce) out.push({ t: t('profile.pierce', { n: fmtFields(w.pierce) }) });
    const b = vsText(a.bonusVs);
    out.push(
      b.length ? { t: t('profile.bonus', { list: b.join(', ') }), color: '#9fd27a' } : { t: t('profile.noBonus'), color: COLOR.dim },
    );
    if (w?.move && wid) out.push({ t: t('profile.move', { text: weaponMove(wid) }) });
  };
  if (l.base === 'geraet') {
    weapon(t('profile.machine'), weaponName(l.weapon), d, l.weapon);
    if (d.melee) weapon(t('profile.melee'), t('profile.crew'), d.melee);
  } else {
    const m = l.ranged && d.melee ? d.melee : d;
    weapon(t('profile.melee'), meleeName(l), m, l.weapon);
    if (l.ranged) weapon(t('profile.ranged'), weaponName(l.ranged), d, l.ranged);
    if (l.ranged) out.push({ t: t('profile.switch'), color: COLOR.dim });
  }
  const bon: string[] = [];
  if (vet) bon.push(t('profile.mod.vet', { n: vet }));
  if (mods.armorAdd) bon.push(t('profile.mod.armor', { n: mods.armorAdd }));
  if (mods.dmgPct) bon.push(t('profile.mod.dmg', { n: mods.dmgPct }));
  if (mods.hpPct) bon.push(t('profile.mod.hp', { n: mods.hpPct }));
  if (mods.speedPct) bon.push(t('profile.mod.speed', { n: mods.speedPct }));
  if (mods.splashPct) bon.push(t('profile.mod.splash', { n: mods.splashPct }));
  if (mods.cdPct) bon.push(t('profile.mod.cd', { n: mods.cdPct }));
  if (mods.rangeAdd) bon.push(t('profile.mod.range', { n: fmtFields(mods.rangeAdd) }));
  if (bon.length || extra.length) {
    out.push({ t: t('profile.bonuses'), head: true });
    for (const b of bon) out.push({ t: b, color: '#9fd27a' });
    out.push(...extra);
  }
  return out;
}

export interface Sel {
  side: 0 | 1;
  squad?: Squad;
  enemy?: SquadPlacement;
}

/** Fenster liegen genau über der Aufstellungszone des Gegners (rechter Rand) und nicht darüber hinaus. */
export const ZONE_X0 = Math.round(toScreen(0, (ENEMY_ROWS[ENEMY_ROWS.length - 1] + 1) * CELL).x);
export const ZONE_X1 = Math.round(toScreen(0, 0).x);
/** Breite aller Feldlager-Fenster: so breit wie die feindliche Zone. */
export const PW = ZONE_X1 - ZONE_X0;
/** Innenrand und nutzbare Breite. */
export const M = 12;
export const IW = PW - 2 * M;
/** Oben und unten der feindlichen Zone: jedes Fenster deckt genau die Zone ab. */
export const ZONE_Y0 = Math.round(toScreen(0, 0).y);
export const ZONE_Y1 = Math.round(toScreen(FIELD, 0).y);
export const PANEL_Y = ZONE_Y0;
export function sidePanelX(_right: boolean, w: number): number {
  return ZONE_X1 - w;
}
/** Text höchstens `w` breit: schrumpft lange Zeilen statt sie überlaufen zu lassen. */
export function fitW<T extends Phaser.GameObjects.Text>(t: T, w: number): T {
  if (t.width > w) t.setScale(w / t.width);
  return t;
}
/** Erklärtext unten im Trupp-Fenster: Die Schrift schrumpft, bis er über dem unteren Rand der Zone endet. */
export function setExplain(t: Phaser.GameObjects.Text, s: string): void {
  t.setText(s);
  for (let fs = 13; fs >= 8; fs--) {
    t.setFontSize(fpx(fs));
    if (t.y + t.height <= ZONE_Y1 - 6) return;
  }
}
