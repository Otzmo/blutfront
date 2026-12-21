// Sichtbare Namen und Texte zu Kennungen der Spieldaten (aus den Sprachdateien).
import { BANNERS, type BannerId, type ConditionId } from '../content/effects';
import type { ArmorId, BaseType, Faction, Loadout, WeaponId } from '../content/ids';
import type { UnitDef } from '../core/units';
import { archetypeOf } from '../core/archetypes';
import { SPEC_BY_ID, SPEC_KEYS } from '../content/specs';
import { num, t, tList } from '../i18n';

export const factionName = (f: Faction) => t(`faction.${f}`);
export const baseName = (b: BaseType) => t(`base.${b}.name`);
export const baseDesc = (b: BaseType) => t(`base.${b}.desc`);
export const weaponName = (w: WeaponId) => t(`weapon.${w}.name`);
export const weaponDesc = (w: WeaponId) => t(`weapon.${w}.desc`);
export const weaponMove = (w: WeaponId) => t(`weapon.${w}.move`);
export const archName = (id: string, f: Faction) => t(`arch.${id}.name.${f}`);
export const archDesc = (id: string) => t(`arch.${id}.desc`);
export const archStrong = (id: string) => t(`arch.${id}.strong`);
export const archWeak = (id: string) => t(`arch.${id}.weak`);
export const bannerName = (id: BannerId) => t(`banner.${id}.name`);
/** Wirkung eines Banners; bei Bannern einer Truppart steht ihr Name beider Fraktionen darin. */
export const bannerText = (id: BannerId) => {
  const a = BANNERS[id].arch;
  return t(`banner.${id}.text`, a ? { arch: `${archName(a, 'menschen')}/${archName(a, 'orks')}` } : {});
};
export const condName = (id: ConditionId) => t(`cond.${id}.name`);
export const condText = (id: ConditionId) => t(`cond.${id}.text`);
export const doctrineName = (id: string) => t(`doctrine.${id}.name`);
export const doctrineText = (id: string) => t(`doctrine.${id}.text`);
export const taskName = (id: string) => t(`task.${id}.name`);
export const taskText = (id: string) => t(`task.${id}.text`);
export const bonusText = (id: string) => t(`bonus.${id}`);
export const rankName = (r: number) => t(`rank.${r}`);
export const heroNames = (f: Faction) => tList(`heroNames.${f}`);

export function armorLabel(base: BaseType, a: ArmorId): string {
  if (base === 'geraet') return t(a === 'schwer' ? 'unit.machineArmor.schwer' : 'unit.machineArmor.leicht');
  return t(`armor.${a}`);
}

/** Nahkampfteil, z. B. „Schwert & Schild“, „Axt & Schwert“ oder „Zwei Äxte“. */
export function meleeName(l: Loadout): string {
  const m = weaponName(l.weapon);
  if (l.shield) return t('unit.withShield', { weapon: m });
  if (l.offhand)
    return l.offhand === l.weapon
      ? t('unit.twoOf', { weapons: t(`weapon.${l.weapon}.plural`) })
      : t('unit.withOffhand', { weapon: m, offhand: weaponName(l.offhand) });
  return m;
}

/** Waffenname, z. B. „Bogen + Axt“ oder „Schwert & Schild“. */
export function weaponsName(l: Loadout): string {
  return l.ranged ? `${weaponName(l.ranged)} + ${meleeName(l)}` : meleeName(l);
}

/** Kurzer Name, z. B. „Speer · Mittel“. */
export function loadoutName(l: Loadout): string {
  return `${weaponsName(l)} · ${armorLabel(l.base, l.armor)}`;
}

/** Name mit Grundtyp, z. B. „Fußtrupp: Speer · Mittel“. */
export function loadoutLongName(l: Loadout): string {
  if (l.base === 'geraet') return l.armor === 'schwer' ? t('unit.machineShod', { name: weaponName(l.weapon) }) : weaponName(l.weapon);
  return `${baseName(l.base)}: ${loadoutName(l)}`;
}

/** Entfernung in Feldern mit einer Nachkommastelle, im Zahlenformat der Sprache. */
export function fmtFields(v: number): string {
  return num(v / 1000);
}

export function rangeText(d: UnitDef, rangePct = 100): string {
  if (d.projectile === 'none') return t('unit.melee');
  const r = Math.trunc((d.range * rangePct) / 100);
  return d.minRange > 0 ? t('unit.fieldsRange', { min: fmtFields(d.minRange), max: fmtFields(r) }) : t('unit.fields', { n: fmtFields(r) });
}

/** Name eines Trupps: der Name seiner Truppart in der Sprache seiner Fraktion (sonst die Ausrüstung). */
export function unitName(l: Loadout, f: Faction): string {
  const a = archetypeOf(l);
  return a ? archName(a.id, f) : loadoutLongName(l);
}

/** Name und Wirkung eines Relikts. */
export const relicName = (id: string) => t(`relic.${id}.name`);
export const relicText = (id: string) => t(`relic.${id}.text`);

/** Name einer Spezialisierung („Richtung“). */
export const specName = (id: string) => t(`spec.${id}.name`);
/** Wirkung einer Richtung als Text, mit Faktor (1 = Veteran, 2 = Elite). */
export function specText(id: string, k = 1): string {
  const s = SPEC_BY_ID.get(id);
  if (!s) return '';
  const parts: string[] = [];
  for (const key of SPEC_KEYS) {
    const v = s[key];
    if (!v) continue;
    const n = key === 'rangeAdd' ? (v * k) / 1000 : v * k;
    parts.push(t(`spec.fx.${key}`, { n: (n > 0 ? '+' : '−') + num(Math.abs(n)) }));
  }
  return parts.join(', ');
}
