import { ARCH_STATS, type ArchAttack, type ArchStats } from '../content/archetypes';
// Einheiten: Grundtyp + Waffe + Rüstung beschreiben Aussehen; die Werte kommen aus den Archetypen. Alle Werte sind Ganzzahlen.
// Distanzen in Milli-Feldern (1000 = 1 Feld), Zeiten in Ticks (20 Ticks = 1 Sekunde),
// Tempo in Milli-Feldern pro Tick.

export type { ArmorId, BaseType, Faction, Loadout, Role, WeaponId } from '../content/ids';
import type { BaseType, Faction, Loadout, Role, WeaponId } from '../content/ids';
export type Projectile = 'none' | 'arrow' | 'bolt' | 'spear' | 'stone' | 'boulder' | 'ballbolt';

export function otherFaction(f: Faction): Faction {
  return f === 'menschen' ? 'orks' : 'menschen';
}

// ---------------- Grundtypen ----------------
export interface BaseDef {
  id: BaseType;
  squadSize: number;
  radius: number;
  /** Standard-Nahkampfwaffe (alte Spielstände: Schützen bekamen sie neben der Fernkampfwaffe). */
  defaultWeapon: WeaponId;
}

export const BASES: Record<BaseType, BaseDef> = {
  fuss: { id: 'fuss', squadSize: 9, radius: 300, defaultWeapon: 'schwert' },
  reiter: { id: 'reiter', squadSize: 3, radius: 420, defaultWeapon: 'saebel' },
  geraet: { id: 'geraet', squadSize: 1, radius: 550, defaultWeapon: 'steinschleuder' },
};

export const BASE_ORDER: BaseType[] = ['fuss', 'reiter', 'geraet'];

// ---------------- Waffen ----------------
// Die Waffen bestimmen nur noch Aussehen, Geschoss und Sonderregeln. Alle Kampfwerte und Preise kommen aus den
// Archetypen (`src/content/archetypes.ts`, Tabelle des Projektinhabers).
export interface WeaponDef {
  id: WeaponId;
  base: BaseType;
  role: Role;
  projectile: Projectile;
  projSpeed: number;
  /** Zweihändig (Bogen, Armbrust): Bild ohne Schild. */
  twoHanded?: boolean;
  /** Durchschlag: Bolzen trifft alles auf einer Linie dieser Länge ab dem Ziel. */
  pierce?: number;
  /** Streitwagen: Ansturm trifft alle Gegner in diesem Umkreis. */
  breakthrough?: number;
  /** Berittene Schützen: haben eine eigene Bewegung (Text fürs Profil: i18n `weapon.<id>.move`). */
  move?: boolean;
  /** Berittene Schützen: weichen Nahkämpfern aus. */
  kite?: boolean;
  /** Nur Kriegsgerät: eigener Radius. */
  radius?: number;
}

type WeaponInput = Partial<WeaponDef> & Pick<WeaponDef, 'id' | 'base' | 'role'>;
const W = (d: WeaponInput): WeaponDef => ({ projectile: 'none', projSpeed: 0, ...d });

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  // ---- Fußtruppen, Nahkampf ----
  axt: W({
    id: 'axt',
    base: 'fuss',
    role: 'nahkampf',
  }),
  schwert: W({
    id: 'schwert',
    base: 'fuss',
    role: 'nahkampf',
  }),
  speer: W({
    id: 'speer',
    base: 'fuss',
    role: 'nahkampf',
  }),
  // ---- Fußtruppen, Fernkampf ----
  schleuder: W({
    id: 'schleuder',
    base: 'fuss',
    projectile: 'stone',
    projSpeed: 380,
    role: 'fernkampf',
  }),
  langbogen: W({
    id: 'langbogen',
    base: 'fuss',
    projectile: 'arrow',
    projSpeed: 440,
    twoHanded: true,
    role: 'fernkampf',
  }),
  armbrust: W({
    id: 'armbrust',
    base: 'fuss',
    projectile: 'bolt',
    projSpeed: 480,
    twoHanded: true,
    role: 'fernkampf',
  }),
  // ---- Reiter ----
  saebel: W({
    id: 'saebel',
    base: 'reiter',
    role: 'kavallerie',
  }),
  lanze: W({
    id: 'lanze',
    base: 'reiter',
    role: 'kavallerie',
  }),
  reiterbogen: W({
    id: 'reiterbogen',
    base: 'reiter',
    projectile: 'arrow',
    projSpeed: 420,
    kite: true,
    twoHanded: true,
    move: true,
    role: 'kavallerie',
  }),
  reiterarmbrust: W({
    id: 'reiterarmbrust',
    base: 'reiter',
    projectile: 'bolt',
    projSpeed: 480,
    twoHanded: true,
    move: true,
    role: 'kavallerie',
  }),
  // ---- Kriegsgerät ----
  steinschleuder: W({
    id: 'steinschleuder',
    base: 'geraet',
    projectile: 'boulder',
    projSpeed: 260,
    radius: 520,
    role: 'schwer',
  }),
  speerschleuder: W({
    id: 'speerschleuder',
    base: 'geraet',
    projectile: 'ballbolt',
    projSpeed: 560,
    pierce: 4500,
    radius: 480,
    role: 'schwer',
  }),
  kriegswagen: W({
    id: 'kriegswagen',
    base: 'geraet',
    projectile: 'bolt',
    projSpeed: 460,
    radius: 650,
    role: 'nahkampf',
  }),
  streitwagen: W({
    id: 'streitwagen',
    base: 'geraet',
    breakthrough: 900,
    radius: 600,
    role: 'kavallerie',
  }),
};

/** Abstand (Rand zu Rand), ab dem Fernkämpfer auf die Nahkampfwaffe wechseln: 1 Feld. */
export const MELEE_SWITCH = 1000;
/** Prozent des Fernkampfschadens, der beim Schildträger ankommt. */
export const SHIELD_RANGED_PCT = 75;

/** Angriffswerte einer Waffe. */
export interface Attack {
  weapon: WeaponDef;
  damage: number;
  cooldown: number;
  range: number;
  minRange: number;
  projectile: Projectile;
  projSpeed: number;
  splash: number;
  charge: number;
  bonusVs: Partial<Record<BaseType, number>>;
}

// ---------------- Berechnete Werte ----------------
export interface UnitDef {
  base: BaseType;
  /** Hauptwaffe: die Fernkampfwaffe, falls vorhanden, sonst die Nahkampfwaffe bzw. Maschine. */
  weapon: WeaponDef;
  /** Nahkampfwaffe, auf die gewechselt wird, wenn ein Feind näher als 1 Feld ist (nur bei Fernkampf-Hauptwaffe). */
  melee: Attack | null;
  role: Role;
  squadSize: number;
  cost: number;
  hp: number;
  armor: number;
  damage: number;
  cooldown: number;
  range: number;
  minRange: number;
  speed: number;
  radius: number;
  projectile: Projectile;
  projSpeed: number;
  splash: number;
  charge: number;
  bonusVs: Partial<Record<BaseType, number>>;
  /** Prozent des Fernkampfschadens, der ankommt (Schild). */
  rangedTakenPct: number;
}

export function loadoutKey(l: Loadout): string {
  const extra = l.shield ? '+schild' : l.offhand ? `+${l.offhand}` : '';
  return `${l.base}:${l.weapon}${extra}${l.ranged ? `+${l.ranged}` : ''}_${l.armor}`;
}

const ARCH_BY_KEY = new Map(ARCH_STATS.map((a) => [loadoutKey(a.unit), a]));

/** Feste Werte eines Archetyps, falls die Ausrüstung einer ist. */
export function archStatsOf(l: Loadout): ArchStats | undefined {
  return ARCH_BY_KEY.get(loadoutKey(l));
}

function archOrThrow(l: Loadout): ArchStats {
  const a = archStatsOf(l);
  if (!a) throw new Error(`Keine Truppart: ${loadoutKey(l)}`);
  return a;
}

/** Preis eines Trupps (nur Archetypen). */
export function loadoutCost(l: Loadout): number {
  return archOrThrow(l).price;
}

const cache = new Map<string, UnitDef>();

/** Werte eines Trupps: Kampfwerte aus dem Archetyp, Aussehen, Geschoss und Größe aus Waffe und Grundtyp. */
export function unitDef(l: Loadout): UnitDef {
  const key = loadoutKey(l);
  const hit = cache.get(key);
  if (hit) return hit;
  const a = archOrThrow(l);
  const b = BASES[l.base];
  const m = WEAPONS[l.weapon];
  const w = l.ranged ? WEAPONS[l.ranged] : m;
  const atk = (x: ArchAttack) => ({
    damage: x.damage,
    cooldown: x.cooldown,
    range: x.range,
    minRange: x.minRange ?? 0,
    splash: x.splash ?? 0,
    bonusVs: x.bonusVs ?? {},
  });
  const main = atk(a.ranged ?? a.melee);
  // Schützen und Fernkampf-Maschinen wechseln im Nahkampf auf ihre Nahkampfwaffe (Maschinen: die Mannschaft).
  const meleeWeapon = l.base === 'geraet' ? WEAPONS.schwert : m;
  const melee: Attack | null = a.ranged ? { weapon: meleeWeapon, ...atk(a.melee), projectile: 'none', projSpeed: 0, charge: 0 } : null;
  const def: UnitDef = {
    base: l.base,
    weapon: w,
    melee,
    role: w.role,
    squadSize: b.squadSize,
    cost: a.price,
    hp: a.hp,
    armor: a.armor,
    ...main,
    speed: a.speed,
    radius: m.radius ?? b.radius,
    projectile: w.projectile,
    projSpeed: w.projSpeed,
    charge: 0,
    rangedTakenPct: l.shield ? SHIELD_RANGED_PCT : 100,
  };
  cache.set(key, def);
  return def;
}

/** Gültig ist nur, was eine der Trupparten ist. */
export function isValidLoadout(l: Loadout | undefined | null): l is Loadout {
  return !!l && l.base in BASES && !!archStatsOf(l);
}

/** Gestrichene Waffen: Ersatz und Rückerstattung des Preisunterschieds in Gold. */
const REMOVED: Record<string, [WeaponId, number]> = {
  hellebarde: ['speer', 10],
  hammer: ['axt', 15],
  schwere_armbrust: ['armbrust', 15],
  kurzbogen: ['langbogen', 0],
  kurzschwert: ['schwert', 0],
  wurfspeer: ['schleuder', 20],
  pike: ['speer', 10],
  zweihaender: ['axt', 25],
};

/** Gold, das beim Umstellen gestrichener Waffen erstattet wird. */
export function removedRefund(l: Loadout): number {
  return (REMOVED[l.weapon]?.[1] ?? 0) + (l.ranged ? (REMOVED[l.ranged]?.[1] ?? 0) : 0);
}

/**
 * Alte Spielstände: eine Fernkampfwaffe im Feld `weapon` wird zur Zweitwaffe neben der Standard-Nahkampfwaffe,
 * gestrichene Waffen werden durch ihren Ersatz getauscht.
 */
export function migrateLoadout(l: Loadout): Loadout {
  if (!l) return l;
  const swap = (w: WeaponId) => REMOVED[w]?.[0] ?? w;
  l = { ...l, weapon: swap(l.weapon), ...(l.ranged ? { ranged: swap(l.ranged) } : {}), ...(l.offhand ? { offhand: swap(l.offhand) } : {}) };
  if (l.base !== 'geraet' && l.weapon in WEAPONS && WEAPONS[l.weapon].projectile !== 'none') {
    return { base: l.base, weapon: BASES[l.base].defaultWeapon, ranged: l.weapon, armor: l.armor };
  }
  return l;
}
