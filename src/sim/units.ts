import { ARCH_STATS, type ArchAttack, type ArchStats } from './archStats';
// Einheiten = Grundtyp + Waffe + Rüstung. Alle Werte sind Ganzzahlen.
// Distanzen in Milli-Feldern (1000 = 1 Feld), Zeiten in Ticks (20 Ticks = 1 Sekunde),
// Tempo in Milli-Feldern pro Tick.

export type Faction = 'menschen' | 'orks';
export type BaseType = 'fuss' | 'reiter' | 'geraet';
/** Rolle: steuert Aufstellung und Zielwahl. */
export type Role = 'nahkampf' | 'fernkampf' | 'kavallerie' | 'schwer';
export type Projectile = 'none' | 'arrow' | 'bolt' | 'spear' | 'stone' | 'boulder' | 'ballbolt';

export type WeaponId =
  // Fußtruppen, Nahkampf
  | 'schwert'
  | 'axt'
  | 'speer'
  // Fußtruppen, Fernkampf
  | 'schleuder'
  | 'langbogen'
  | 'armbrust'
  // Reiter
  | 'lanze'
  | 'saebel'
  | 'reiterbogen'
  | 'reiterarmbrust'
  // Kriegsgerät
  | 'steinschleuder'
  | 'speerschleuder'
  | 'kriegswagen'
  | 'streitwagen';

export type ArmorId = 'leicht' | 'mittel' | 'schwer';

/**
 * Ausrüstung eines Trupps. Fußtruppen und Reiter tragen immer eine Nahkampfwaffe (`weapon`) und
 * optional eine Fernkampfwaffe (`ranged`). Beim Kriegsgerät ist `weapon` die Maschine.
 */
export interface Loadout {
  base: BaseType;
  weapon: WeaponId;
  ranged?: WeaponId;
  armor: ArmorId;
  /** Schild (nur mit einhändiger Nahkampfwaffe und ohne zweihändige Fernkampfwaffe): +1 Rüstung, −25 % Fernkampfschaden. */
  shield?: boolean;
  /** Zweitwaffe (nur ohne Schild, einhändig): jeder Nahkampftreffer +50 % ihres Schadens. */
  offhand?: WeaponId;
}

export const FACTION_NAMES: Record<Faction, string> = { menschen: 'Menschen', orks: 'Orks' };

export function otherFaction(f: Faction): Faction {
  return f === 'menschen' ? 'orks' : 'menschen';
}

// ---------------- Grundtypen ----------------
export interface BaseDef {
  id: BaseType;
  name: string;
  desc: string;
  squadSize: number;
  hp: number;
  speed: number;
  radius: number;
  cost: number;
  defaultWeapon: WeaponId;
}

export const BASES: Record<BaseType, BaseDef> = {
  fuss: {
    id: 'fuss',
    name: 'Fußtrupp',
    desc: '9 Krieger zu Fuß. Billig, vielseitig, das Rückgrat jedes Heeres.',
    squadSize: 9,
    hp: 90,
    speed: 60,
    radius: 300,
    cost: 60,
    defaultWeapon: 'schwert',
  },
  reiter: {
    id: 'reiter',
    name: 'Reiter',
    desc: '3 Reiter: schnell und wuchtig, aber teuer.',
    squadSize: 3,
    hp: 270,
    speed: 130,
    radius: 420,
    cost: 75,
    defaultWeapon: 'saebel',
  },
  geraet: {
    id: 'geraet',
    name: 'Kriegsgerät',
    desc: 'Eine Kriegsmaschine samt Bedienmannschaft.',
    squadSize: 1,
    hp: 0,
    speed: 0,
    radius: 550,
    cost: 0,
    defaultWeapon: 'steinschleuder',
  },
};

export const BASE_ORDER: BaseType[] = ['fuss', 'reiter', 'geraet'];

// ---------------- Waffen ----------------
export interface WeaponDef {
  id: WeaponId;
  base: BaseType;
  name: string;
  desc: string;
  cost: number;
  damage: number;
  cooldown: number;
  range: number;
  minRange: number;
  speedPct: number;
  projectile: Projectile;
  projSpeed: number;
  splash: number;
  /** Ansturm: Prozent-Schaden beim ersten Treffer nach Anlauf (0 = keiner). */
  charge: number;
  /** Bonus in Prozent gegen Grundtypen. */
  bonusVs: Partial<Record<BaseType, number>>;
  /** Zweihändig: kein Schild, keine Zweitwaffe (Bogen und Armbrüste schließen den Schild aus). */
  twoHanded?: boolean;
  /** Durchschlag: Bolzen trifft alles auf einer Linie dieser Länge ab dem Ziel. */
  pierce?: number;
  /** Streitwagen: Ansturm trifft alle Gegner in diesem Umkreis. */
  breakthrough?: number;
  /** Berittene Schützen: wie sie sich im Kampf bewegen (Text fürs Profil). */
  move?: string;
  /** Berittene Schützen: weichen Nahkämpfern aus. */
  kite?: boolean;
  /** Nur Kriegsgerät: eigene Lebenspunkte, Tempo, Grundrüstung, Radius. */
  hp?: number;
  speed?: number;
  armor?: number;
  radius?: number;
  role: Role;
}

type WeaponInput = Partial<WeaponDef> &
  Pick<WeaponDef, 'id' | 'base' | 'name' | 'desc' | 'cost' | 'damage' | 'cooldown' | 'range' | 'role'>;
const W = (d: WeaponInput): WeaponDef => ({
  minRange: 0,
  speedPct: 100,
  projectile: 'none',
  projSpeed: 0,
  splash: 0,
  charge: 0,
  bonusVs: {},
  ...d,
});

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  // ---- Fußtruppen, Nahkampf ----
  axt: W({
    id: 'axt',
    base: 'fuss',
    name: 'Axt',
    desc: 'Wuchtige Hiebe. Bonus gegen Fußtruppen.',
    cost: 25,
    damage: 17,
    cooldown: 20,
    range: 200,
    bonusVs: { fuss: 125 },
    role: 'nahkampf',
  }),
  schwert: W({
    id: 'schwert',
    base: 'fuss',
    name: 'Schwert',
    desc: 'Standardwaffe ohne Bonus.',
    cost: 0,
    damage: 13,
    cooldown: 20,
    range: 200,
    role: 'nahkampf',
  }),
  speer: W({
    id: 'speer',
    base: 'fuss',
    name: 'Speer',
    desc: 'Hält Reiter auf Abstand.',
    cost: 10,
    damage: 13,
    cooldown: 20,
    range: 320,
    bonusVs: { reiter: 125 },
    role: 'nahkampf',
  }),
  // ---- Fußtruppen, Fernkampf ----
  schleuder: W({
    id: 'schleuder',
    base: 'fuss',
    name: 'Schleuder',
    desc: 'Sehr billig. Steinhagel gegen leicht gerüstete Ziele.',
    cost: 10,
    damage: 9,
    cooldown: 28,
    range: 5200,
    projectile: 'stone',
    projSpeed: 380,
    role: 'fernkampf',
  }),
  langbogen: W({
    id: 'langbogen',
    base: 'fuss',
    name: 'Bogen',
    desc: 'Größte Reichweite der Schützen. Pfeilhagel gegen Fußvolk.',
    cost: 45,
    damage: 14,
    cooldown: 30,
    range: 8500,
    projectile: 'arrow',
    projSpeed: 440,
    bonusVs: { fuss: 125 },
    twoHanded: true,
    role: 'fernkampf',
  }),
  armbrust: W({
    id: 'armbrust',
    base: 'fuss',
    name: 'Armbrust',
    desc: 'Harte Einzelschüsse: Rüstung bremst sie weniger als viele leichte Treffer.',
    cost: 40,
    damage: 26,
    cooldown: 46,
    range: 7000,
    projectile: 'bolt',
    projSpeed: 480,
    bonusVs: { reiter: 125 },
    twoHanded: true,
    role: 'fernkampf',
  }),
  // ---- Reiter ----
  saebel: W({
    id: 'saebel',
    base: 'reiter',
    name: 'Säbel',
    desc: 'Leichter, schneller Ansturm.',
    cost: 0,
    damage: 21,
    cooldown: 20,
    range: 200,
    charge: 160,
    speedPct: 108,
    role: 'kavallerie',
  }),
  lanze: W({
    id: 'lanze',
    base: 'reiter',
    name: 'Lanze',
    desc: 'Schwere Stöße mit viel mehr Schaden als der Säbel.',
    cost: 25,
    damage: 29,
    cooldown: 20,
    range: 300,
    role: 'kavallerie',
  }),
  reiterbogen: W({
    id: 'reiterbogen',
    base: 'reiter',
    name: 'Reiterbogen',
    desc: 'Schießt aus der Bewegung und weicht Nahkämpfern aus.',
    cost: 45,
    damage: 36,
    cooldown: 30,
    range: 6000,
    projectile: 'arrow',
    projSpeed: 420,
    kite: true,
    twoHanded: true,
    move: 'weicht Nahkämpfern aus und schießt im Zurückreiten weiter',
    role: 'kavallerie',
  }),
  reiterarmbrust: W({
    id: 'reiterarmbrust',
    base: 'reiter',
    name: 'Reiterarmbrust',
    desc: 'Harte Schüsse vom Sattel, hält Abstand zu Nahkämpfern.',
    cost: 40,
    damage: 92,
    cooldown: 46,
    range: 6500,
    projectile: 'bolt',
    projSpeed: 480,
    twoHanded: true,
    move: 'reitet auf Schussweite heran und bleibt dann stehen',
    role: 'kavallerie',
  }),
  // ---- Kriegsgerät ----
  steinschleuder: W({
    id: 'steinschleuder',
    base: 'geraet',
    name: 'Steinschleuder',
    desc: 'Größte Reichweite. Felsbrocken mit großem Flächenschaden, trifft aber keine nahen Ziele.',
    cost: 130,
    damage: 75,
    cooldown: 110,
    range: 13000,
    minRange: 3500,
    projectile: 'boulder',
    projSpeed: 260,
    splash: 1300,
    hp: 260,
    speed: 25,
    armor: 1,
    radius: 520,
    role: 'schwer',
  }),
  speerschleuder: W({
    id: 'speerschleuder',
    base: 'geraet',
    name: 'Speerschleuder',
    desc: 'Riesige Bolzen, die eine ganze Reihe durchschlagen.',
    cost: 120,
    damage: 55,
    cooldown: 70,
    range: 10000,
    minRange: 1500,
    projectile: 'ballbolt',
    projSpeed: 560,
    pierce: 4500,
    hp: 230,
    speed: 30,
    armor: 1,
    radius: 480,
    role: 'schwer',
  }),
  kriegswagen: W({
    id: 'kriegswagen',
    base: 'geraet',
    name: 'Kriegswagen',
    desc: 'Rollende Festung mit viel Leben. Schützen feuern Salven von der Brüstung, die mehrere Gegner treffen.',
    cost: 140,
    damage: 45,
    cooldown: 20,
    range: 5500,
    projectile: 'bolt',
    projSpeed: 460,
    splash: 600,
    hp: 900,
    speed: 30,
    armor: 3,
    radius: 650,
    role: 'nahkampf',
  }),
  streitwagen: W({
    id: 'streitwagen',
    base: 'geraet',
    name: 'Streitwagen',
    desc: 'Schneller Wagen mit Sicheln. Jeder Angriff trifft mehrere Gegner, der Ansturm alle im Umkreis.',
    cost: 130,
    damage: 35,
    cooldown: 22,
    range: 300,
    splash: 600,
    charge: 250,
    breakthrough: 900,
    hp: 650,
    speed: 140,
    armor: 2,
    radius: 600,
    role: 'kavallerie',
  }),
};

/** Nahkampfwaffen je Grundtyp (beim Kriegsgerät: die Maschinen). */
export const WEAPON_ORDER: Record<BaseType, WeaponId[]> = {
  fuss: ['schwert', 'axt', 'speer'],
  reiter: ['saebel', 'lanze'],
  geraet: ['steinschleuder', 'speerschleuder', 'kriegswagen', 'streitwagen'],
};

/** Zusätzliche Fernkampfwaffen je Grundtyp. */
export const RANGED_ORDER: Record<BaseType, WeaponId[]> = {
  fuss: ['schleuder', 'langbogen', 'armbrust'],
  reiter: ['reiterbogen', 'reiterarmbrust'],
  geraet: [],
};

export function isRangedWeapon(w: WeaponId): boolean {
  return WEAPONS[w].projectile !== 'none';
}

/** Die Bedienmannschaft eines Kriegsgeräts wehrt sich mit Messern und Beilen. */
const CREW: WeaponDef = W({
  id: 'schwert',
  base: 'geraet',
  name: 'Mannschaft',
  desc: 'Die Bedienmannschaft wehrt sich mit Messern und Beilen.',
  cost: 0,
  damage: 12,
  cooldown: 20,
  range: 250,
  role: 'nahkampf',
});

/** Abstand (Rand zu Rand), ab dem Fernkämpfer auf die Nahkampfwaffe wechseln: 1 Feld. */
export const MELEE_SWITCH = 1000;

// ---------------- Rüstung ----------------
export interface ArmorDef {
  id: ArmorId;
  name: string;
  armor: number;
  speedPct: number;
  /** Kosten je Grundtyp. */
  cost: Record<BaseType, number>;
}

export const ARMORS: Record<ArmorId, ArmorDef> = {
  leicht: { id: 'leicht', name: 'Leicht', armor: 0, speedPct: 105, cost: { fuss: 0, reiter: 0, geraet: 0 } },
  mittel: { id: 'mittel', name: 'Mittel', armor: 2, speedPct: 95, cost: { fuss: 10, reiter: 15, geraet: 0 } },
  schwer: { id: 'schwer', name: 'Schwer', armor: 4, speedPct: 85, cost: { fuss: 45, reiter: 65, geraet: 40 } },
};

export function armorsFor(base: BaseType): ArmorId[] {
  return base === 'geraet' ? ['leicht', 'schwer'] : ['leicht', 'mittel', 'schwer'];
}

export function armorLabel(base: BaseType, a: ArmorId): string {
  if (base === 'geraet') return a === 'schwer' ? 'Beschlagen' : 'Holz';
  return ARMORS[a].name;
}

// ---------------- Schild und Zweitwaffe ----------------
/** Schildpreis je Grundtyp (Kriegsgerät: keiner). */
export const SHIELD_COST: Record<BaseType, number> = { fuss: 15, reiter: 20, geraet: 0 };
/** Aufpreis der Zweitwaffe zusätzlich zu ihrem Waffenpreis. */
export const OFFHAND_EXTRA = 30;
/** Anteil des Zweitwaffen-Schadens, der zu jedem Nahkampftreffer kommt (Prozent). */
export const OFFHAND_PCT = 50;
/** Prozent des Fernkampfschadens, der beim Schildträger ankommt. */
export const SHIELD_RANGED_PCT = 75;
/** Nahkampfschaden von Fußschützen in Prozent. */
export const ARCHER_MELEE_PCT = 50;

/** Einhändige Nahkampfwaffe (Schild oder Zweitwaffe möglich). */
export function isOneHanded(w: WeaponId): boolean {
  const d = WEAPONS[w];
  return d.base !== 'geraet' && d.projectile === 'none' && !d.twoHanded;
}

/** Darf dieser Trupp einen Schild tragen? (`ranged` = geplante Fernkampfwaffe) */
export function canShield(base: BaseType, weapon: WeaponId, ranged?: WeaponId): boolean {
  return base !== 'geraet' && isOneHanded(weapon) && !(ranged && WEAPONS[ranged].twoHanded);
}

/** Mögliche Zweitwaffen bei dieser Hauptwaffe. */
export function offhandsFor(base: BaseType, weapon: WeaponId): WeaponId[] {
  if (base === 'geraet' || !isOneHanded(weapon)) return [];
  return WEAPON_ORDER[base].filter(isOneHanded);
}

/** Entfernt Schild bzw. Zweitwaffe, wenn sie zur Ausrüstung nicht mehr passen. */
export function fitExtras(l: Loadout): Loadout {
  const out: Loadout = { ...l };
  if (out.shield && !canShield(out.base, out.weapon, out.ranged)) delete out.shield;
  if (!out.shield) delete out.shield;
  if (out.offhand && (out.shield || !offhandsFor(out.base, out.weapon).includes(out.offhand))) delete out.offhand;
  return out;
}

export function shieldCost(l: Loadout): number {
  return l.shield ? SHIELD_COST[l.base] : 0;
}

export function offhandCost(w: WeaponId | undefined): number {
  return w ? WEAPONS[w].cost + OFFHAND_EXTRA : 0;
}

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

/** Boni von Haupt- und Zweitwaffe addieren sich (zwei Äxte: +25 % und +25 % = +50 % gegen Fußtruppen). */
function addBonus(a: Partial<Record<BaseType, number>>, b: Partial<Record<BaseType, number>>): Partial<Record<BaseType, number>> {
  const out: Partial<Record<BaseType, number>> = {};
  for (const k of BASE_ORDER) {
    const v = (a[k] ?? 100) + (b[k] ?? 100) - 100;
    if (v !== 100) out[k] = v;
  }
  return out;
}

function attackOf(w: WeaponDef, off?: WeaponDef): Attack {
  return {
    weapon: w,
    damage: w.damage + (off ? Math.trunc((off.damage * OFFHAND_PCT) / 100) : 0),
    cooldown: w.cooldown,
    range: w.range,
    minRange: w.minRange,
    projectile: w.projectile,
    projSpeed: w.projSpeed,
    splash: w.splash,
    charge: w.charge,
    bonusVs: off ? addBonus(w.bonusVs, off.bonusVs) : w.bonusVs,
  };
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

export function loadoutCost(l: Loadout): number {
  const a = archStatsOf(l);
  if (a) return a.price;
  return (
    BASES[l.base].cost +
    WEAPONS[l.weapon].cost +
    (l.ranged ? WEAPONS[l.ranged].cost : 0) +
    ARMORS[l.armor].cost[l.base] +
    shieldCost(l) +
    offhandCost(l.offhand)
  );
}

export function loadoutKey(l: Loadout): string {
  const extra = l.shield ? '+schild' : l.offhand ? `+${l.offhand}` : '';
  return `${l.weapon}${extra}${l.ranged ? `+${l.ranged}` : ''}_${l.armor}`;
}

const cache = new Map<string, UnitDef>();

export function unitDef(l: Loadout): UnitDef {
  const key = loadoutKey(l);
  const hit = cache.get(key);
  if (hit) return hit;
  const b = BASES[l.base];
  const m = WEAPONS[l.weapon];
  const r = l.ranged ? WEAPONS[l.ranged] : null;
  const w = r ?? m;
  const a = ARMORS[l.armor];
  const baseSpeed = m.speed ?? b.speed;
  // Kriegsgerät: „schwer“ heißt beschlagen (+3 Rüstung, langsamer).
  const armor = (m.armor ?? 0) + (l.shield ? 1 : 0) + (l.base === 'geraet' ? (l.armor === 'schwer' ? 3 : 0) : a.armor);
  const speedPct = r ? Math.min(m.speedPct, r.speedPct) : m.speedPct;
  // Nahkampf-Ausweichwaffe: bei Schützen die Nahkampfwaffe, bei Fernkampf-Maschinen die Mannschaft.
  const off = l.offhand ? WEAPONS[l.offhand] : undefined;
  const mAtk = attackOf(m, off);
  // Fußschützen kämpfen im Nahkampf nur mit halbem Schaden (berittene Schützen voll).
  const melee = r
    ? l.base === 'fuss'
      ? { ...mAtk, damage: Math.trunc((mAtk.damage * ARCHER_MELEE_PCT) / 100) }
      : mAtk
    : l.base === 'geraet' && m.projectile !== 'none'
      ? attackOf(CREW)
      : null;
  const def: UnitDef = {
    base: l.base,
    weapon: w,
    melee,
    role: w.role,
    squadSize: b.squadSize,
    cost: loadoutCost(l),
    hp: w.hp ?? b.hp,
    armor,
    damage: r ? r.damage : mAtk.damage,
    cooldown: w.cooldown,
    range: w.range,
    minRange: w.minRange,
    speed: Math.trunc((Math.trunc((baseSpeed * speedPct) / 100) * a.speedPct) / 100),
    radius: m.radius ?? b.radius,
    projectile: w.projectile,
    projSpeed: w.projSpeed,
    splash: w.splash,
    charge: w.charge,
    bonusVs: r ? r.bonusVs : mAtk.bonusVs,
    rangedTakenPct: l.shield ? SHIELD_RANGED_PCT : 100,
  };
  const arch = ARCH_BY_KEY.get(archKey(l));
  if (arch) applyArch(def, arch);
  cache.set(key, def);
  return def;
}

/** Archetypen haben feste Werte aus der Tabelle des Nutzers (`archStats.ts`), unabhängig von den Waffenwerten. */
const archKey = (l: Loadout) => `${l.base}:${loadoutKey(l)}`;
const ARCH_BY_KEY = new Map(ARCH_STATS.map((a) => [archKey(a.unit), a]));

function applyArch(def: UnitDef, a: ArchStats) {
  def.hp = a.hp;
  def.armor = a.armor;
  def.speed = a.speed;
  def.cost = a.price;
  def.charge = 0;
  const atk = (x: ArchAttack) => ({
    damage: x.damage,
    cooldown: x.cooldown,
    range: x.range,
    minRange: x.minRange ?? 0,
    splash: x.splash ?? 0,
    bonusVs: x.bonusVs ?? {},
  });
  const main = atk(a.ranged ?? a.melee);
  Object.assign(def, main);
  if (a.ranged && def.melee) def.melee = { ...def.melee, ...atk(a.melee), charge: 0 };
}

/** Feste Werte eines Archetyps, falls die Ausrüstung einer ist. */
export function archStatsOf(l: Loadout): ArchStats | undefined {
  return ARCH_BY_KEY.get(archKey(l));
}

export function isValidLoadout(l: Loadout | undefined | null): l is Loadout {
  return (
    !!l &&
    l.base in BASES &&
    WEAPON_ORDER[l.base].includes(l.weapon) &&
    armorsFor(l.base).includes(l.armor) &&
    (l.ranged === undefined || RANGED_ORDER[l.base].includes(l.ranged)) &&
    (!l.shield || canShield(l.base, l.weapon, l.ranged)) &&
    (l.offhand === undefined || (!l.shield && offhandsFor(l.base, l.weapon).includes(l.offhand)))
  );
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
  if (l.base !== 'geraet' && l.weapon in WEAPONS && isRangedWeapon(l.weapon)) {
    return { base: l.base, weapon: BASES[l.base].defaultWeapon, ranged: l.weapon, armor: l.armor };
  }
  return l;
}

export function defaultLoadout(base: BaseType): Loadout {
  return { base, weapon: BASES[base].defaultWeapon, armor: 'leicht' };
}

/**
 * Gültige Kombinationen. Ohne `full` tragen Schützen nur die Standard-Nahkampfwaffe
 * (so wählt die Gegner-KI, damit Schützen nicht überwiegen).
 */
export function allLoadouts(full = false): Loadout[] {
  const out: Loadout[] = [];
  for (const base of BASE_ORDER) {
    for (const armor of armorsFor(base)) {
      for (const weapon of WEAPON_ORDER[base]) {
        out.push({ base, weapon, armor });
        if (canShield(base, weapon)) out.push({ base, weapon, armor, shield: true });
        for (const offhand of offhandsFor(base, weapon)) if (full || offhand === weapon) out.push({ base, weapon, offhand, armor });
        if (!full && weapon !== BASES[base].defaultWeapon) continue;
        for (const ranged of RANGED_ORDER[base]) out.push({ base, weapon, ranged, armor });
      }
    }
  }
  return out;
}

const PLURAL: Partial<Record<WeaponId, string>> = {
  axt: 'Äxte',
  schwert: 'Schwerter',
  speer: 'Speere',
  saebel: 'Säbel',
  lanze: 'Lanzen',
};

/** Nahkampfteil, z. B. „Schwert & Schild“, „Axt & Schwert“ oder „Zwei Äxte“. */
export function meleeName(l: Loadout): string {
  const m = WEAPONS[l.weapon].name;
  if (l.shield) return `${m} & Schild`;
  if (l.offhand) return l.offhand === l.weapon ? `Zwei ${PLURAL[l.weapon] ?? m}` : `${m} & ${WEAPONS[l.offhand].name}`;
  return m;
}

/** Waffenname, z. B. „Bogen + Axt“ oder „Schwert & Schild“. */
export function weaponsName(l: Loadout): string {
  return l.ranged ? `${WEAPONS[l.ranged].name} + ${meleeName(l)}` : meleeName(l);
}

/** Kurzer Name, z. B. „Speer · Mittel“. */
export function loadoutName(l: Loadout): string {
  return `${weaponsName(l)} · ${armorLabel(l.base, l.armor)}`;
}

/** Name mit Grundtyp, z. B. „Fußtrupp: Speer · Mittel“. */
export function loadoutLongName(l: Loadout): string {
  if (l.base === 'geraet') return `${WEAPONS[l.weapon].name}${l.armor === 'schwer' ? ' (beschlagen)' : ''}`;
  return `${BASES[l.base].name}: ${loadoutName(l)}`;
}

export function fmtFields(v: number): string {
  return (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 });
}

export function rangeText(d: UnitDef, rangePct = 100): string {
  if (d.projectile === 'none') return 'Nahkampf';
  const r = Math.trunc((d.range * rangePct) / 100);
  return d.minRange > 0 ? `${fmtFields(d.minRange)}–${fmtFields(r)} Felder` : `${fmtFields(r)} Felder`;
}
