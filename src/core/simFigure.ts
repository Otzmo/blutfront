// Was eine Figur in einem Tick tut: Ziel wählen, angreifen, sich bewegen.
import { distance, idiv } from './intMath';
import { hit } from './simDamage';
import { cellCenter, coveringWall, terrainAt } from './simField';
import { moveFigure } from './simMove';
import type { Battle, Figure, Situation } from './simState';
import { TERRAIN } from './terrain';
import { EV_CLEAVE, EV_LOB, EV_MELEE, EV_SHOT, PROJ_CODES } from './types';
import { MELEE_SWITCH } from './units';

/** So viele Ticks Anlauf braucht ein Ansturm. */
const CHARGE_TICKS = 15;

/** Nächster lebender Feind; Waffen mit Mindestabstand nehmen den nächsten außerhalb davon, wenn es einen gibt. */
function chooseTarget(battle: Battle, f: Figure, inMelee: boolean): void {
  const minRange2 = inMelee ? 0 : f.def.minRange * f.def.minRange;
  let nearest: Figure | null = null;
  let nearestD2 = Infinity;
  let reachable: Figure | null = null;
  let reachableD2 = Infinity;
  for (const enemy of battle.sides[f.side === 0 ? 1 : 0]) {
    if (!enemy.alive) continue;
    const dx = enemy.x - f.x;
    const dy = enemy.y - f.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < nearestD2) {
      nearestD2 = d2;
      nearest = enemy;
    }
    if (minRange2 > 0 && d2 >= minRange2 && d2 < reachableD2) {
      reachableD2 = d2;
      reachable = enemy;
    }
  }
  f.target = reachable ?? nearest;
  // Nicht alle Figuren wählen im selben Tick neu.
  f.retargetIn = inMelee ? 6 + (f.index % 4) : 8 + (f.index % 5);
}

/** Reichweite eines Schützen mit Gelände, Bannern und Wetter. */
function shootingRange(f: Figure, weaponRange: number, groundPct: number): number {
  const { range, maxRange } = f.squad.modifiers;
  const full = Math.max(1000, idiv((weaponRange + range) * groundPct, 100));
  return maxRange ? Math.min(full, Math.max(maxRange, f.def.minRange + 1500)) : full;
}

function assess(battle: Battle, f: Figure, target: Figure, inMelee: boolean): Situation {
  const weapon = inMelee ? f.def.melee! : f.def;
  const ranged = weapon.projectile !== 'none';
  const ground = TERRAIN[terrainAt(battle.field, f.x, f.y)];
  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const dist = distance(dx, dy);
  const reach = (ranged ? shootingRange(f, weapon.range, ground.rangePct) : weapon.range + f.def.radius) + target.def.radius;
  const minRange = inMelee ? 0 : f.def.minRange;
  return { target, dx, dy, dist, inMelee, weapon, ranged, reach, minRange, inRange: dist <= reach && dist >= minRange, ground };
}

/** Hieb: trifft das Ziel oder als Rundumschlag alle in der Nähe. */
function strike(battle: Battle, f: Figure, s: Situation, damage: number, charging: boolean): void {
  const { tick, events, projectiles } = battle;
  const { x, y } = s.target;
  const radius = (charging && s.weapon.weapon.breakthrough) || s.weapon.splash;
  if (radius > 0) {
    events.push(tick, f.index, EV_CLEAVE, x, y, tick);
    projectiles.push({ kind: 'area', arrive: tick, attacker: f, damage, x, y, radius, ranged: false, wall: -1 });
  } else {
    events.push(tick, f.index, EV_MELEE, x, y, tick);
    hit(battle, f, s.target, damage, false);
  }
}

/** Schuss oder Wurf: Der Schaden wirkt erst, wenn das Geschoss ankommt. */
function shoot(battle: Battle, f: Figure, s: Situation, damage: number): void {
  const { tick, events, projectiles } = battle;
  const { def } = f;
  const arrive = tick + Math.max(1, Math.ceil(s.dist / def.projSpeed));
  const code = PROJ_CODES.indexOf(def.projectile);
  const pierce = def.weapon.pierce ?? 0;
  if (def.splash <= 0 && pierce <= 0) {
    events.push(tick, f.index, EV_SHOT + code, s.target.index, -1, arrive);
    projectiles.push({ kind: 'single', arrive, attacker: f, damage, target: s.target });
    return;
  }
  // Steinschleudern zielen auf die Palisade, hinter der ihr Ziel Deckung hat.
  const wall = def.splash > 0 && def.base === 'geraet' ? coveringWall(battle.field, f, s.target) : -1;
  const [x, y] = wall >= 0 ? cellCenter(wall) : [s.target.x, s.target.y];
  events.push(tick, f.index, EV_LOB + code, x, y, arrive);
  if (pierce > 0)
    projectiles.push({ kind: 'pierce', arrive, attacker: f, damage, x, y, dx: s.dx, dy: s.dy, len: Math.max(1, s.dist), pierce });
  else projectiles.push({ kind: 'area', arrive, attacker: f, damage, x, y, radius: def.splash, ranged: true, wall });
}

function attack(battle: Battle, f: Figure, s: Situation): void {
  const mods = f.squad.modifiers;
  const { weapon } = s;
  f.cooldown = Math.max(1, idiv(weapon.cooldown * mods.cooldown, 100));
  const charging = weapon.charge > 0 && f.moveTicks >= CHARGE_TICKS && !s.ground.noCharge && !mods.noCharge;
  f.moveTicks = 0;
  let damage = idiv(weapon.damage * f.damagePct, 100);
  if (charging) damage = idiv(damage * idiv(weapon.charge * (100 + mods.charge), 100), 100);
  const pct = 100 + mods.damage + (s.ranged ? mods.rangedDamage : mods.meleeDamage);
  const first = f.hasStruck ? 0 : (f.squad.perks.firstStrike ?? 0);
  f.hasStruck = true;
  if (first) damage = idiv(damage * (100 + first), 100);
  if (pct !== 100) damage = Math.max(1, idiv(damage * pct, 100));
  if (s.ranged) shoot(battle, f, s, damage);
  else strike(battle, f, s, damage, charging);
}

/** Ein Tick einer Figur. Schaden wird nur gesammelt, damit die Reihenfolge der Figuren keine Seite bevorzugt. */
export function actFigure(battle: Battle, f: Figure): void {
  if (f.cooldown > 0) f.cooldown--;
  f.retargetIn--;
  const inMelee = f.def.melee !== null && f.squad.inMelee;
  if (inMelee !== f.wasInMelee) {
    f.wasInMelee = inMelee;
    f.retargetIn = 0; // Waffe gewechselt: sofort neu zielen
  }
  if (!f.target?.alive || f.retargetIn <= 0) chooseTarget(battle, f, inMelee);
  if (!f.target) return;
  const s = assess(battle, f, f.target, inMelee);
  if (inMelee && s.dist - f.def.radius - s.target.def.radius <= MELEE_SWITCH) f.squad.engaged = true;
  if (s.inRange && f.cooldown === 0) attack(battle, f, s);
  moveFigure(battle, f, s);
}
