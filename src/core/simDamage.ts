// Schaden: Berechnung eines Treffers, Geschosse und Flächenschaden, Feuer, Verluste.
import { idiv, isqrt } from './intMath';
import { coveringWall, damageWall, terrainAt } from './simField';
import { triggerRevenge } from './simModifiers';
import type { Battle, Figure, Projectile } from './simState';
import { FIRE_PCT, groundOn, T_FIRE } from './terrain';
import { EV_WALL, TICK_RATE } from './types';

/** Halbe Breite der Durchschlagslinie. */
const PIERCE_WIDTH = 420;
/** Der Durchschlag beginnt so weit vor dem Zielpunkt. */
const PIERCE_LEAD = 300;
/** Relikte: So lange bleibt ein getroffener Feind langsamer; so lange liegt ein Trupp, bevor er wieder aufsteht. */
const SLOW_TICKS = 3 * TICK_RATE;
const REVIVE_TICKS = 2 * TICK_RATE;

/**
 * Schaden eines Treffers. Rüstung ist reine Verteidigung: Jeder Treffer verliert 2 je Rüstungspunkt, mindestens ein
 * Fünftel bleibt. Ein Reiterhieb zählt wie drei Fußhiebe (3 Reiter, 9 Krieger), daher bremst Rüstung ihn mit 3 je Punkt.
 */
export function computeDamage(battle: Battle, attacker: Figure, victim: Figure, base: number, ranged: boolean): number {
  const { field, rng } = battle;
  const weapon = !ranged && attacker.def.melee ? attacker.def.melee : attacker.def;
  const victimMods = victim.squad.modifiers;
  let bonusPct = weapon.bonusVs[victim.def.base] ?? 100;
  if (victim.def.base === 'reiter') bonusPct += attacker.squad.modifiers.damageVsRiders;
  const luckPct = 90 + rng.int(21);
  const raw = idiv(idiv(base * bonusPct, 100) * luckPct, 100);
  const armor = Math.max(0, victim.def.armor + victimMods.armor);
  let damage = Math.max(idiv(raw, 5) + 1, raw - armor * (attacker.def.base === 'reiter' ? 3 : 2));
  const ground = groundOn(terrainAt(field, victim.x, victim.y), victim.def);
  if (ranged) {
    damage = idiv(damage * ground.rangedTaken, 100);
    damage = idiv(damage * victim.def.rangedTakenPct, 100);
    damage = idiv(damage * Math.max(0, victimMods.rangedTaken), 100);
    if (coveringWall(field, attacker, victim) >= 0) damage = idiv(damage, 2);
  }
  if (victim.def.base === 'reiter') damage = idiv(damage * groundOn(terrainAt(field, attacker.x, attacker.y), attacker.def).vsRiders, 100);
  damage = idiv(damage * victimMods.taken, 100);
  return Math.max(1, damage);
}

/** Fähigkeiten durch Relikte, die bei einem Treffer wirken. */
function applyHitPerks(battle: Battle, attacker: Figure, victim: Figure, damage: number, ranged: boolean): void {
  const { slow, lifesteal } = attacker.squad.perks;
  if (slow) {
    victim.slowUntil = battle.tick + SLOW_TICKS;
    victim.slowPct = slow;
  }
  if (ranged) return;
  if (lifesteal) attacker.hp = Math.min(attacker.maxHp, attacker.hp + idiv(damage * lifesteal, 100));
  const { thorns } = victim.squad.perks;
  if (!thorns) return;
  const back = Math.max(1, idiv(damage * thorns, 100));
  attacker.pendingDamage += back;
  attacker.lastAttacker = victim;
  victim.squad.stats.dealt += back;
  attacker.squad.stats.taken += back;
}

/** Trifft eine Figur: Der Schaden wird gesammelt und am Ende des Ticks angewendet (`applyDamage`). */
export function hit(battle: Battle, attacker: Figure, victim: Figure, base: number, ranged: boolean): void {
  const damage = computeDamage(battle, attacker, victim, base, ranged);
  victim.pendingDamage += damage;
  victim.lastAttacker = attacker;
  attacker.squad.stats.dealt += damage;
  victim.squad.stats.taken += damage;
  applyHitPerks(battle, attacker, victim, damage, ranged);
  // Wird ein Teil des Trupps im Nahkampf angegriffen, wechselt der ganze Trupp auf die Nahkampfwaffe.
  if (!ranged && victim.def.melee) {
    victim.squad.inMelee = true;
    victim.squad.engaged = true;
  }
}

/** Lebende Gegner einer Figur. */
const enemiesOf = (battle: Battle, figure: Figure) => battle.sides[figure.side === 0 ? 1 : 0].filter((f) => f.alive);

/** Bolzen trifft alles auf einer Linie vom Aufschlagpunkt (etwas davor) bis `pierce` dahinter. */
function resolvePierce(battle: Battle, p: Projectile & { kind: 'pierce' }): void {
  const startX = p.x - idiv(p.dx * PIERCE_LEAD, p.len);
  const startY = p.y - idiv(p.dy * PIERCE_LEAD, p.len);
  const lineX = idiv(p.dx * (p.pierce + PIERCE_LEAD), p.len);
  const lineY = idiv(p.dy * (p.pierce + PIERCE_LEAD), p.len);
  const length2 = lineX * lineX + lineY * lineY;
  const length = Math.max(1, isqrt(length2));
  for (const victim of enemiesOf(battle, p.attacker)) {
    const vx = victim.x - startX;
    const vy = victim.y - startY;
    const along = vx * lineX + vy * lineY;
    if (along < 0 || along > length2) continue;
    const across = idiv(Math.abs(vx * lineY - vy * lineX), length);
    if (across <= PIERCE_WIDTH + victim.def.radius) hit(battle, p.attacker, victim, p.damage, true);
  }
}

/** Flächenschaden: voll bis zum halben Radius, dahinter die Hälfte. */
function resolveArea(battle: Battle, p: Projectile & { kind: 'area' }): void {
  if (p.wall >= 0 && damageWall(battle.field, p.wall, p.damage))
    battle.events.push(battle.tick, p.attacker.index, EV_WALL, p.wall, 0, battle.tick);
  const radius2 = p.radius * p.radius;
  const inner2 = idiv(radius2, 4);
  for (const victim of enemiesOf(battle, p.attacker)) {
    const dx = victim.x - p.x;
    const dy = victim.y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= radius2) hit(battle, p.attacker, victim, d2 <= inner2 ? p.damage : idiv(p.damage, 2), p.ranged);
  }
}

/** Löst alle Geschosse und Rundumschläge auf, die in diesem Tick ankommen (neueste zuerst). */
export function resolveProjectiles(battle: Battle): void {
  const { projectiles } = battle;
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (p.arrive > battle.tick) continue;
    projectiles.splice(i, 1);
    if (p.kind === 'pierce') resolvePierce(battle, p);
    else if (p.kind === 'area') resolveArea(battle, p);
    else if (p.target.alive) hit(battle, p.attacker, p.target, p.damage, true);
  }
}

/** Brennender Boden: jede Sekunde ein Teil des vollen Lebens. */
export function burnFigures(battle: Battle): void {
  if (!battle.field.hasFire || battle.tick % TICK_RATE !== 0) return;
  for (const f of battle.figures) {
    if (!f.alive || terrainAt(battle.field, f.x, f.y) !== T_FIRE) continue;
    const damage = Math.max(1, idiv(f.maxHp * FIRE_PCT, 100));
    f.pendingDamage += damage;
    f.squad.stats.taken += damage;
  }
}

/** Gesammelten Schaden für alle gleichzeitig anwenden, damit keine Seite durch die Reihenfolge bevorzugt wird. */
export function applyDamage(battle: Battle): void {
  for (const f of battle.figures) {
    if (!f.alive || f.pendingDamage === 0) continue;
    f.hp = Math.max(0, f.hp - f.pendingDamage);
    if (f.hp > 0) continue;
    f.alive = false;
    f.squad.stats.lost++;
    if (f.lastAttacker) f.lastAttacker.squad.stats.kills++;
    f.squad.remaining--;
    if (f.squad.remaining > 0) continue;
    triggerRevenge(battle, f.squad);
    if (f.squad.perks.revive && !f.squad.leader && !battle.reviveUsed[f.side]) {
      battle.reviveUsed[f.side] = true;
      f.squad.reviveAt = battle.tick + REVIVE_TICKS;
    }
  }
}

/** Relikt: Der gefallene Trupp steht an Ort und Stelle wieder auf. */
export function reviveSquads(battle: Battle): void {
  for (const squad of battle.squads) {
    if (!squad.reviveAt || squad.reviveAt !== battle.tick) continue;
    for (const f of squad.figures) {
      f.hp = Math.max(1, idiv(f.maxHp * (squad.perks.revive ?? 0), 100));
      f.alive = true;
      f.target = null;
      f.retargetIn = 0;
      f.cooldown = f.def.cooldown;
      f.moveTicks = 0;
      f.lastAttacker = null;
    }
    squad.remaining = squad.figures.length;
    squad.stats.lost -= squad.figures.length;
  }
}
