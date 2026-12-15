// Einheiten-Definitionen. Alle Werte sind Ganzzahlen.
// Distanzen in Milli-Feldern (1000 = 1 Feld), Zeiten in Ticks (20 Ticks = 1 Sekunde).

export type Faction = 'menschen' | 'orks';
export type UnitKind =
  | 'h_halberd' | 'h_xbow' | 'h_knight' | 'h_mortar'
  | 'o_warrior' | 'o_thrower' | 'o_wolf' | 'o_troll';
export type Role = 'nahkampf' | 'fernkampf' | 'kavallerie' | 'schwer';
export type ArmorClass = 'leicht' | 'schwer' | 'monster' | 'geraet';
export type Projectile = 'none' | 'bolt' | 'spear' | 'shell';

export interface UnitDef {
  kind: UnitKind;
  faction: Faction;
  name: string;
  desc: string;
  role: Role;
  armorClass: ArmorClass;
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
  charge: number; // Prozent-Multiplikator für den ersten Treffer nach Anlauf, 0 = keiner
  regen: number; // HP pro 5 Ticks
  bonusVs: Partial<Record<ArmorClass, number>>; // Prozent
}

export const UNITS: Record<UnitKind, UnitDef> = {
  h_halberd: {
    kind: 'h_halberd', faction: 'menschen', name: 'Hellebardiere',
    desc: 'Diszipliniertes Fußvolk. Doppelter Schaden gegen Reiter und Monster.',
    role: 'nahkampf', armorClass: 'leicht', squadSize: 8, cost: 100,
    hp: 100, armor: 2, damage: 14, cooldown: 20, range: 200, minRange: 0,
    speed: 60, radius: 300, projectile: 'none', projSpeed: 0, splash: 0,
    charge: 0, regen: 0, bonusVs: { schwer: 200, monster: 180 },
  },
  h_xbow: {
    kind: 'h_xbow', faction: 'menschen', name: 'Armbrustschützen',
    desc: 'Große Reichweite, durchschlagende Bolzen, aber verwundbar im Nahkampf.',
    role: 'fernkampf', armorClass: 'leicht', squadSize: 6, cost: 100,
    hp: 65, armor: 1, damage: 24, cooldown: 40, range: 7000, minRange: 0,
    speed: 55, radius: 300, projectile: 'bolt', projSpeed: 600, splash: 0,
    charge: 0, regen: 0, bonusVs: {},
  },
  h_knight: {
    kind: 'h_knight', faction: 'menschen', name: 'Schwarze Ritter',
    desc: 'Schwer gepanzerte Reiterei. Verheerender Ansturm nach Anlauf.',
    role: 'kavallerie', armorClass: 'schwer', squadSize: 3, cost: 150,
    hp: 260, armor: 5, damage: 30, cooldown: 24, range: 200, minRange: 0,
    speed: 120, radius: 450, projectile: 'none', projSpeed: 0, splash: 0,
    charge: 250, regen: 0, bonusVs: {},
  },
  h_mortar: {
    kind: 'h_mortar', faction: 'menschen', name: 'Höllenmörser',
    desc: 'Feuert Brandgranaten über das Feld. Flächenschaden, aber Mindestreichweite.',
    role: 'schwer', armorClass: 'geraet', squadSize: 1, cost: 175,
    hp: 150, armor: 1, damage: 70, cooldown: 100, range: 12000, minRange: 3000,
    speed: 35, radius: 450, projectile: 'shell', projSpeed: 250, splash: 1300,
    charge: 0, regen: 0, bonusVs: {},
  },
  o_warrior: {
    kind: 'o_warrior', faction: 'orks', name: 'Ork-Krieger',
    desc: 'Eine brüllende Horde mit Äxten. Zäh, zahlreich und billig.',
    role: 'nahkampf', armorClass: 'leicht', squadSize: 10, cost: 100,
    hp: 95, armor: 1, damage: 12, cooldown: 20, range: 200, minRange: 0,
    speed: 65, radius: 300, projectile: 'none', projSpeed: 0, splash: 0,
    charge: 0, regen: 0, bonusVs: {},
  },
  o_thrower: {
    kind: 'o_thrower', faction: 'orks', name: 'Speerschleuderer',
    desc: 'Werfen schwere Wurfspeere. Kürzere Reichweite, dafür wuchtige Treffer.',
    role: 'fernkampf', armorClass: 'leicht', squadSize: 6, cost: 100,
    hp: 75, armor: 1, damage: 26, cooldown: 45, range: 5500, minRange: 0,
    speed: 60, radius: 300, projectile: 'spear', projSpeed: 500, splash: 0,
    charge: 0, regen: 0, bonusVs: { schwer: 125 },
  },
  o_wolf: {
    kind: 'o_wolf', faction: 'orks', name: 'Wolfsreiter',
    desc: 'Schnelle Reiter auf Riesenwölfen. Fallen Schützen in die Flanke.',
    role: 'kavallerie', armorClass: 'schwer', squadSize: 4, cost: 150,
    hp: 210, armor: 2, damage: 24, cooldown: 18, range: 200, minRange: 0,
    speed: 150, radius: 420, projectile: 'none', projSpeed: 0, splash: 0,
    charge: 200, regen: 0, bonusVs: {},
  },
  o_troll: {
    kind: 'o_troll', faction: 'orks', name: 'Höhlentroll',
    desc: 'Ein Berg aus Muskeln. Schlägt mehrere Gegner zugleich und regeneriert.',
    role: 'schwer', armorClass: 'monster', squadSize: 1, cost: 175,
    hp: 950, armor: 4, damage: 48, cooldown: 40, range: 300, minRange: 0,
    speed: 50, radius: 700, projectile: 'none', projSpeed: 0, splash: 1000,
    charge: 0, regen: 2, bonusVs: {},
  },
};

export const FACTION_UNITS: Record<Faction, UnitKind[]> = {
  menschen: ['h_halberd', 'h_xbow', 'h_knight', 'h_mortar'],
  orks: ['o_warrior', 'o_thrower', 'o_wolf', 'o_troll'],
};

export const FACTION_NAMES: Record<Faction, string> = {
  menschen: 'Menschen',
  orks: 'Orks',
};

export function otherFaction(f: Faction): Faction {
  return f === 'menschen' ? 'orks' : 'menschen';
}

export function unitsOfRole(f: Faction, role: Role): UnitKind {
  return FACTION_UNITS[f].find((k) => UNITS[k].role === role)!;
}
