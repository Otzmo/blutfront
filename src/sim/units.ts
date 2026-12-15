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
  | 'kurzschwert' | 'axt' | 'schwert' | 'speer' | 'hellebarde' | 'pike' | 'zweihaender' | 'hammer'
  // Fußtruppen, Fernkampf
  | 'schleuder' | 'kurzbogen' | 'langbogen' | 'armbrust' | 'schwere_armbrust' | 'wurfspeer'
  // Reiter
  | 'lanze' | 'saebel' | 'reiterbogen' | 'reiterarmbrust'
  // Kriegsgerät
  | 'steinschleuder' | 'speerschleuder' | 'kriegswagen' | 'streitwagen';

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
    id: 'fuss', name: 'Fußtrupp', desc: '8 Krieger zu Fuß. Billig, vielseitig, das Rückgrat jedes Heeres.',
    squadSize: 8, hp: 90, speed: 60, radius: 300, cost: 60, defaultWeapon: 'kurzschwert',
  },
  reiter: {
    id: 'reiter', name: 'Reiter', desc: '3 Reiter. Schnell und wuchtig, aber teuer.',
    squadSize: 3, hp: 220, speed: 130, radius: 420, cost: 110, defaultWeapon: 'saebel',
  },
  geraet: {
    id: 'geraet', name: 'Kriegsgerät', desc: 'Eine Kriegsmaschine samt Bedienmannschaft.',
    squadSize: 1, hp: 0, speed: 0, radius: 550, cost: 0, defaultWeapon: 'steinschleuder',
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
  /** Zusätzliche Rüstung (Schild). */
  shield: number;
  /** Pike: Angreifer erhalten keinen Ansturm-Bonus. */
  antiCharge?: boolean;
  /** Durchschlag: Bolzen trifft alles auf einer Linie dieser Länge ab dem Ziel. */
  pierce?: number;
  /** Streitwagen: Ansturm trifft alle Gegner in diesem Umkreis. */
  breakthrough?: number;
  /** Berittene Schützen: weichen Nahkämpfern aus. */
  kite?: boolean;
  /** Jagt bevorzugt Schützen und Kriegsgerät. */
  hunter?: boolean;
  /** Nur Kriegsgerät: eigene Lebenspunkte, Tempo, Grundrüstung, Radius. */
  hp?: number;
  speed?: number;
  armor?: number;
  radius?: number;
  role: Role;
}

type WeaponInput = Partial<WeaponDef> & Pick<WeaponDef, 'id' | 'base' | 'name' | 'desc' | 'cost' | 'damage' | 'cooldown' | 'range' | 'role'>;
const W = (d: WeaponInput): WeaponDef => ({
  minRange: 0, speedPct: 100, projectile: 'none', projSpeed: 0, splash: 0, charge: 0, bonusVs: {}, shield: 0, ...d,
});

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  // ---- Fußtruppen, Nahkampf ----
  kurzschwert: W({ id: 'kurzschwert', base: 'fuss', name: 'Kurzschwert', desc: 'Billig und schnell. Viele kleine Hiebe.', cost: 0, damage: 10, cooldown: 16, range: 200, speedPct: 110, role: 'nahkampf' }),
  axt: W({ id: 'axt', base: 'fuss', name: 'Axt', desc: 'Wuchtige Hiebe ohne Spezialisierung.', cost: 25, damage: 17, cooldown: 20, range: 200, role: 'nahkampf' }),
  schwert: W({ id: 'schwert', base: 'fuss', name: 'Schwert & Schild', desc: 'Allrounder. Schild gibt +1 Rüstung. Bonus gegen Fußtruppen.', cost: 30, damage: 13, cooldown: 20, range: 200, shield: 1, bonusVs: { fuss: 125 }, role: 'nahkampf' }),
  speer: W({ id: 'speer', base: 'fuss', name: 'Speer & Schild', desc: 'Hält Reiter auf Abstand. Schild gibt +1 Rüstung.', cost: 25, damage: 11, cooldown: 20, range: 320, shield: 1, bonusVs: { reiter: 175 }, role: 'nahkampf' }),
  hellebarde: W({ id: 'hellebarde', base: 'fuss', name: 'Hellebarde', desc: 'Stangenwaffe mit Wucht. Stark gegen Reiter.', cost: 35, damage: 15, cooldown: 22, range: 320, speedPct: 95, bonusVs: { reiter: 175 }, role: 'nahkampf' }),
  pike: W({ id: 'pike', base: 'fuss', name: 'Pike', desc: 'Sehr lang. Reiter verlieren ihren Ansturm und erleiden mehr als doppelten Schaden.', cost: 35, damage: 10, cooldown: 24, range: 480, speedPct: 85, bonusVs: { reiter: 225 }, antiCharge: true, role: 'nahkampf' }),
  zweihaender: W({ id: 'zweihaender', base: 'fuss', name: 'Zweihänder', desc: 'Langsame, gewaltige Hiebe, die mehrere Gegner treffen.', cost: 50, damage: 28, cooldown: 32, range: 260, speedPct: 90, splash: 550, bonusVs: { fuss: 120 }, role: 'nahkampf' }),
  hammer: W({ id: 'hammer', base: 'fuss', name: 'Kriegshammer', desc: 'Zerschlägt Kriegsgerät (mehr als doppelter Schaden).', cost: 40, damage: 22, cooldown: 26, range: 200, speedPct: 92, bonusVs: { geraet: 225 }, role: 'nahkampf' }),
  // ---- Fußtruppen, Fernkampf ----
  schleuder: W({ id: 'schleuder', base: 'fuss', name: 'Schleuder', desc: 'Sehr billig. Steinhagel gegen leicht gerüstete Ziele.', cost: 10, damage: 9, cooldown: 28, range: 5200, projectile: 'stone', projSpeed: 380, role: 'fernkampf' }),
  kurzbogen: W({ id: 'kurzbogen', base: 'fuss', name: 'Kurzbogen', desc: 'Schnelle Pfeile auf mittlere Distanz.', cost: 25, damage: 11, cooldown: 24, range: 6000, projectile: 'arrow', projSpeed: 420, role: 'fernkampf' }),
  langbogen: W({ id: 'langbogen', base: 'fuss', name: 'Langbogen', desc: 'Größte Reichweite der Schützen. Pfeilhagel gegen Fußvolk.', cost: 45, damage: 14, cooldown: 30, range: 8500, projectile: 'arrow', projSpeed: 440, bonusVs: { fuss: 120 }, role: 'fernkampf' }),
  armbrust: W({ id: 'armbrust', base: 'fuss', name: 'Armbrust', desc: 'Harte Einzelschüsse, gut gegen hohe Rüstung. In schwerer Rüstung mit Pavese.', cost: 40, damage: 26, cooldown: 46, range: 7000, projectile: 'bolt', projSpeed: 480, role: 'fernkampf' }),
  schwere_armbrust: W({ id: 'schwere_armbrust', base: 'fuss', name: 'Schwere Armbrust', desc: 'Sehr langsam, sehr hart. Holt Reiter aus dem Sattel. In schwerer Rüstung mit Pavese.', cost: 55, damage: 40, cooldown: 64, range: 7500, speedPct: 90, projectile: 'bolt', projSpeed: 520, bonusVs: { reiter: 140 }, role: 'fernkampf' }),
  wurfspeer: W({ id: 'wurfspeer', base: 'fuss', name: 'Wurfspeer', desc: 'Kurze Reichweite, schwere Speere. Gut gegen Reiter.', cost: 30, damage: 22, cooldown: 40, range: 3600, speedPct: 108, projectile: 'spear', projSpeed: 340, bonusVs: { reiter: 140 }, role: 'fernkampf' }),
  // ---- Reiter ----
  saebel: W({ id: 'saebel', base: 'reiter', name: 'Säbel', desc: 'Leichter Ansturm. Jagt Schützen und Kriegsgerät hinter der Front.', cost: 20, damage: 19, cooldown: 18, range: 200, charge: 160, speedPct: 108, hunter: true, role: 'kavallerie' }),
  lanze: W({ id: 'lanze', base: 'reiter', name: 'Lanze', desc: 'Verheerender Ansturm, bricht Linien.', cost: 30, damage: 24, cooldown: 26, range: 300, charge: 280, role: 'kavallerie' }),
  reiterbogen: W({ id: 'reiterbogen', base: 'reiter', name: 'Reiterbogen', desc: 'Schießt aus der Bewegung und weicht Nahkämpfern aus.', cost: 35, damage: 12, cooldown: 26, range: 6000, projectile: 'arrow', projSpeed: 420, kite: true, role: 'kavallerie' }),
  reiterarmbrust: W({ id: 'reiterarmbrust', base: 'reiter', name: 'Reiterarmbrust', desc: 'Harte Schüsse vom Sattel, hält Abstand zu Nahkämpfern.', cost: 45, damage: 22, cooldown: 42, range: 6500, projectile: 'bolt', projSpeed: 480, kite: true, role: 'kavallerie' }),
  // ---- Kriegsgerät ----
  steinschleuder: W({
    id: 'steinschleuder', base: 'geraet', name: 'Steinschleuder', desc: 'Größte Reichweite. Felsbrocken mit großem Flächenschaden, trifft aber keine nahen Ziele.',
    cost: 190, damage: 75, cooldown: 110, range: 13000, minRange: 3500, projectile: 'boulder', projSpeed: 260, splash: 1300,
    hp: 260, speed: 25, armor: 1, radius: 520, role: 'schwer',
  }),
  speerschleuder: W({
    id: 'speerschleuder', base: 'geraet', name: 'Speerschleuder', desc: 'Riesige Bolzen, die eine ganze Reihe durchschlagen.',
    cost: 170, damage: 55, cooldown: 70, range: 10000, minRange: 1500, projectile: 'ballbolt', projSpeed: 560, pierce: 4500,
    hp: 230, speed: 30, armor: 1, radius: 480, role: 'schwer',
  }),
  kriegswagen: W({
    id: 'kriegswagen', base: 'geraet', name: 'Kriegswagen', desc: 'Rollende Festung mit viel Leben. Schützen feuern von der Brüstung.',
    cost: 200, damage: 15, cooldown: 14, range: 5500, projectile: 'bolt', projSpeed: 460,
    hp: 900, speed: 30, armor: 3, radius: 650, role: 'nahkampf',
  }),
  streitwagen: W({
    id: 'streitwagen', base: 'geraet', name: 'Streitwagen', desc: 'Schneller Wagen mit Sicheln. Sein Ansturm trifft alle Gegner im Umkreis.',
    cost: 190, damage: 30, cooldown: 22, range: 300, charge: 250, breakthrough: 900,
    hp: 520, speed: 140, armor: 2, radius: 600, role: 'kavallerie',
  }),
};

/** Nahkampfwaffen je Grundtyp (beim Kriegsgerät: die Maschinen). */
export const WEAPON_ORDER: Record<BaseType, WeaponId[]> = {
  fuss: ['kurzschwert', 'axt', 'schwert', 'speer', 'hellebarde', 'pike', 'zweihaender', 'hammer'],
  reiter: ['saebel', 'lanze'],
  geraet: ['steinschleuder', 'speerschleuder', 'kriegswagen', 'streitwagen'],
};

/** Zusätzliche Fernkampfwaffen je Grundtyp. */
export const RANGED_ORDER: Record<BaseType, WeaponId[]> = {
  fuss: ['schleuder', 'kurzbogen', 'langbogen', 'armbrust', 'schwere_armbrust', 'wurfspeer'],
  reiter: ['reiterbogen', 'reiterarmbrust'],
  geraet: [],
};

export function isRangedWeapon(w: WeaponId): boolean {
  return WEAPONS[w].projectile !== 'none';
}

/** Die Bedienmannschaft eines Kriegsgeräts wehrt sich mit Messern und Beilen. */
const CREW: WeaponDef = W({
  id: 'kurzschwert', base: 'geraet', name: 'Mannschaft', desc: 'Die Bedienmannschaft wehrt sich mit Messern und Beilen.',
  cost: 0, damage: 12, cooldown: 20, range: 250, role: 'nahkampf',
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
  mittel: { id: 'mittel', name: 'Mittel', armor: 2, speedPct: 95, cost: { fuss: 20, reiter: 30, geraet: 0 } },
  schwer: { id: 'schwer', name: 'Schwer', armor: 4, speedPct: 85, cost: { fuss: 45, reiter: 65, geraet: 40 } },
};

export function armorsFor(base: BaseType): ArmorId[] {
  return base === 'geraet' ? ['leicht', 'schwer'] : ['leicht', 'mittel', 'schwer'];
}

export function armorLabel(base: BaseType, a: ArmorId): string {
  if (base === 'geraet') return a === 'schwer' ? 'Beschlagen' : 'Holz';
  return ARMORS[a].name;
}

/** Pavese: Armbrustschützen in schwerer Rüstung stehen hinter großen Standschilden. */
export function hasPavise(l: Loadout): boolean {
  return l.base === 'fuss' && l.armor === 'schwer' && (l.ranged === 'armbrust' || l.ranged === 'schwere_armbrust');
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

function attackOf(w: WeaponDef): Attack {
  return {
    weapon: w, damage: w.damage, cooldown: w.cooldown, range: w.range, minRange: w.minRange,
    projectile: w.projectile, projSpeed: w.projSpeed, splash: w.splash, charge: w.charge, bonusVs: w.bonusVs,
  };
}

// ---------------- Berechnete Werte ----------------
export interface UnitDef {
  base: BaseType;
  /** Hauptwaffe: die Fernkampfwaffe, falls vorhanden, sonst die Nahkampfwaffe bzw. Maschine. */
  weapon: WeaponDef;
  /** Nahkampfwaffe, auf die gewechselt wird, wenn ein Feind näher als 1 Feld ist (nur bei Fernkampf-Hauptwaffe). */
  melee: Attack | null;
  /** Pike in der Hand: Angreifer bekommen keinen Ansturm. */
  antiCharge: boolean;
  /** Jagt bevorzugt Schützen und Kriegsgerät (Säbel). */
  hunter: boolean;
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
  /** Prozent des Fernkampfschadens, der ankommt (Pavese). */
  rangedTakenPct: number;
}

export function loadoutCost(l: Loadout): number {
  return BASES[l.base].cost + WEAPONS[l.weapon].cost + (l.ranged ? WEAPONS[l.ranged].cost : 0) + ARMORS[l.armor].cost[l.base];
}

export function loadoutKey(l: Loadout): string {
  return l.ranged ? `${l.weapon}+${l.ranged}_${l.armor}` : `${l.weapon}_${l.armor}`;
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
  const armor = (m.armor ?? 0) + m.shield + (l.base === 'geraet' ? (l.armor === 'schwer' ? 3 : 0) : a.armor);
  const speedPct = r ? Math.min(m.speedPct, r.speedPct) : m.speedPct;
  // Nahkampf-Ausweichwaffe: bei Schützen die Nahkampfwaffe, bei Fernkampf-Maschinen die Mannschaft.
  const melee = r ? attackOf(m) : l.base === 'geraet' && m.projectile !== 'none' ? attackOf(CREW) : null;
  const def: UnitDef = {
    base: l.base,
    weapon: w,
    melee,
    antiCharge: m.antiCharge === true,
    hunter: m.hunter === true,
    role: w.role,
    squadSize: b.squadSize,
    cost: loadoutCost(l),
    hp: w.hp ?? b.hp,
    armor,
    damage: w.damage,
    cooldown: w.cooldown,
    range: w.range,
    minRange: w.minRange,
    speed: Math.trunc((Math.trunc((baseSpeed * speedPct) / 100) * a.speedPct) / 100),
    radius: m.radius ?? b.radius,
    projectile: w.projectile,
    projSpeed: w.projSpeed,
    splash: w.splash,
    charge: w.charge,
    bonusVs: w.bonusVs,
    rangedTakenPct: hasPavise(l) ? 55 : 100,
  };
  cache.set(key, def);
  return def;
}

export function isValidLoadout(l: Loadout | undefined | null): l is Loadout {
  return !!l && l.base in BASES && WEAPON_ORDER[l.base].includes(l.weapon) && armorsFor(l.base).includes(l.armor)
    && (l.ranged === undefined || RANGED_ORDER[l.base].includes(l.ranged));
}

/** Alte Spielstände: eine Fernkampfwaffe im Feld `weapon` wird zur Zweitwaffe neben der Standard-Nahkampfwaffe. */
export function migrateLoadout(l: Loadout): Loadout {
  if (l && l.base !== 'geraet' && l.weapon in WEAPONS && isRangedWeapon(l.weapon)) {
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
        if (!full && weapon !== BASES[base].defaultWeapon) continue;
        for (const ranged of RANGED_ORDER[base]) out.push({ base, weapon, ranged, armor });
      }
    }
  }
  return out;
}

/** Waffenname, z. B. „Langbogen + Axt“ oder „Pike“. */
export function weaponsName(l: Loadout): string {
  return l.ranged ? `${WEAPONS[l.ranged].name} + ${WEAPONS[l.weapon].name}` : WEAPONS[l.weapon].name;
}

/** Kurzer Name, z. B. „Pike · Mittel“. */
export function loadoutName(l: Loadout): string {
  return `${weaponsName(l)} · ${armorLabel(l.base, l.armor)}`;
}

/** Name mit Grundtyp, z. B. „Fußtrupp: Pike · Mittel“. */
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
