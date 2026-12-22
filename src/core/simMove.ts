// Bewegung der Figuren: Befehle (vorrücken, halten, abwarten, Flanke, auf Reichweite), Umwege um Sperren, Gedränge.
import { clamp, distance, idiv, isqrt } from './intMath';
import { FIELD_MAX, isBlockedAt, routeAround, terrainAt } from './simField';
import { FlankPhase, type Battle, type Figure, type Situation } from './simState';
import { speedPctOn } from './terrain';

/** Schützen, die Abstand halten, weichen Nahkämpfern aus, die näher als das sind. */
const KITE_DIST = 2600;
/** Flanke: Feinde so nah unterbrechen das Umgehen sofort. */
const FLANK_ABORT = 3500;
/** Flanke: Höchstdauer in Ticks (15 s), mit gezeichnetem Weg 30 s. */
const FLANK_MAX = 300;
const PATH_MAX = 600;
/** Flanke am Rand: Vorrücken endet, wenn das Ziel auf dieser Höhe ist. */
const FLANK_LEVEL = 2500;

/** Kantenlänge der Kästen, mit denen Gedränge gesucht wird (nur Nachbarkästen werden verglichen). */
const BUCKET = 1500;
const BUCKETS = Math.ceil(FIELD_MAX / BUCKET) + 1;

function currentSpeed(battle: Battle, f: Figure): number {
  const groundPct = speedPctOn(terrainAt(battle.field, f.x, f.y), f.def.base);
  const slowed = f.slowUntil > battle.tick ? 100 - f.slowPct : 100;
  return Math.max(1, idiv(idiv(idiv(f.def.speed * groundPct, 100) * f.squad.modifiers.speed, 100) * slowed, 100));
}

/** Gezeichneter Weg, Wegpunkt für Wegpunkt, versetzt um den eigenen Startplatz. Gibt an, ob die Figur ihm noch folgt. */
function followPath(battle: Battle, f: Figure, s: Situation, speed: number, path: number[]): boolean {
  if (f.pathIndex >= path.length) return false;
  f.flankTicks++;
  // Mit „Am Ende halten“ läuft der Trupp den Weg zu Ende (und kämpft unterwegs), sonst bricht er bei Feindnähe ab.
  const enemyClose = !f.squad.holdAfterPath && (s.dist < FLANK_ABORT || s.inRange);
  if (f.flankTicks > PATH_MAX || enemyClose) {
    f.pathIndex = path.length;
    return false;
  }
  const goalX = clamp(f.homeX + path[f.pathIndex], 0, FIELD_MAX - 1);
  const goalY = clamp(f.homeY + path[f.pathIndex + 1], 0, FIELD_MAX - 1);
  const dx = goalX - f.x;
  const dy = goalY - f.y;
  const dist = distance(dx, dy);
  if (dist <= speed) {
    f.x = goalX;
    f.y = goalY;
    f.pathIndex += 2;
  } else {
    const x = f.x + idiv(dx * speed, dist);
    const y = f.y + idiv(dy * speed, dist);
    if (isBlockedAt(battle.field, x, y)) {
      f.pathIndex = path.length;
      return false;
    }
    f.x = x;
    f.y = y;
  }
  f.moveTicks++;
  return true;
}

/** Flanke ohne gezeichneten Weg: erst zum Rand, dann daran entlang. Gibt an, ob die Figur noch umgeht. */
function goAround(battle: Battle, f: Figure, s: Situation, speed: number): boolean {
  if (f.flankPhase === FlankPhase.Done) return false;
  f.flankTicks++;
  if (s.dist < FLANK_ABORT || s.inRange || f.flankTicks > FLANK_MAX) {
    f.flankPhase = FlankPhase.Done;
    return false;
  }
  if (f.flankPhase === FlankPhase.Sideways) {
    const dx = f.squad.flankX - f.x;
    if (Math.abs(dx) <= speed) {
      f.x = f.squad.flankX;
      f.flankPhase = FlankPhase.Forward;
    } else f.x += dx > 0 ? speed : -speed;
    return true;
  }
  const blockedAhead = isBlockedAt(battle.field, f.x, f.y + (s.dy > 0 ? 1200 : -1200));
  if (Math.abs(s.dy) < FLANK_LEVEL || blockedAhead) {
    f.flankPhase = FlankPhase.Done;
    return false;
  }
  f.y += s.dy > 0 ? speed : -speed;
  f.moveTicks++;
  return true;
}

/** Schritt auf das Ziel zu (positiv) oder von ihm weg (negativ), durch Lücken um Sperren herum. */
function stepToTarget(battle: Battle, f: Figure, s: Situation, step: number, speed: number): void {
  const waypoint = step > 0 ? routeAround(battle.field, f, s.target, s.dist - s.reach, s.dist) : null;
  if (!waypoint) {
    f.x += idiv(s.dx * step, s.dist);
    f.y += idiv(s.dy * step, s.dist);
    return;
  }
  const dx = waypoint[0] - f.x;
  const dy = waypoint[1] - f.y;
  const dist = distance(dx, dy);
  if (dist === 0) return;
  const length = Math.min(speed, dist);
  f.x += idiv(dx * length, dist);
  f.y += idiv(dy * length, dist);
}

export function moveFigure(battle: Battle, f: Figure, s: Situation): void {
  const { squad } = f;
  const speed = currentSpeed(battle, f);
  // Schützen im Nahkampf greifen immer an, gleich welcher Befehl gilt.
  let order = s.inMelee ? 'vorruecken' : squad.move;
  if (order === 'warten' && battle.tick > squad.waitUntil) order = 'vorruecken';
  if (order === 'flanke') {
    if (squad.path ? followPath(battle, f, s, speed, squad.path) : goAround(battle, f, s, speed)) return;
    order = squad.holdAfterPath ? 'halten' : 'vorruecken';
  }
  if (order === 'halten' || order === 'warten' || s.dist <= 0) return;

  const keepsAway = !s.inMelee && (f.def.weapon.kite === true || (order === 'abstand' && s.ranged));
  if (keepsAway && s.target.def.projectile === 'none' && s.dist < KITE_DIST) stepToTarget(battle, f, s, -speed, speed);
  else if (s.dist < s.minRange) stepToTarget(battle, f, s, -Math.min(speed, s.minRange - s.dist), speed);
  else if (!s.inRange) {
    f.moveTicks++;
    stepToTarget(battle, f, s, Math.min(speed, s.dist - s.reach + 1), speed);
  }
}

/** Schiebt zwei überlappende Figuren auseinander, die leichtere weiter. */
function pushApart(a: Figure, b: Figure): void {
  const minDist = a.def.radius + b.def.radius;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist) return;
  if (d2 === 0) {
    // Genau übereinander: feste, aber für jedes Paar andere Richtung.
    dx = ((a.index * 7919 + b.index * 104729) % 2001) - 1000;
    dy = ((a.index * 104729 + b.index * 7919) % 2001) - 1000;
    if (dx === 0 && dy === 0) dx = 1;
    d2 = dx * dx + dy * dy;
  }
  const dist = isqrt(d2) || 1;
  const overlap = minDist - dist;
  const massA = a.def.radius * a.def.radius;
  const massB = b.def.radius * b.def.radius;
  const pushA = idiv(overlap * massB, (massA + massB) * 2);
  const pushB = idiv(overlap * massA, (massA + massB) * 2);
  a.pushX -= idiv(dx * pushA, dist);
  a.pushY -= idiv(dy * pushA, dist);
  b.pushX += idiv(dx * pushB, dist);
  b.pushY += idiv(dy * pushB, dist);
}

const bucketIndex = (v: number) => clamp(idiv(v, BUCKET), 0, BUCKETS - 1);

/** Figuren überlappen nicht: Wer sich zu nahe kommt, wird auseinandergeschoben. */
export function separateFigures(battle: Battle): void {
  const alive = battle.figures.filter((f) => f.alive);
  const buckets: Figure[][] = Array.from({ length: BUCKETS * BUCKETS }, () => []);
  for (const f of alive) {
    f.pushX = 0;
    f.pushY = 0;
    buckets[bucketIndex(f.y) * BUCKETS + bucketIndex(f.x)].push(f);
  }
  for (const f of alive) {
    const col = bucketIndex(f.x);
    const row = bucketIndex(f.y);
    for (let r = Math.max(0, row - 1); r <= Math.min(BUCKETS - 1, row + 1); r++)
      for (let c = Math.max(0, col - 1); c <= Math.min(BUCKETS - 1, col + 1); c++)
        for (const other of buckets[r * BUCKETS + c]) if (other.index > f.index) pushApart(f, other);
  }
  for (const f of alive) {
    const { radius } = f.def;
    f.x = clamp(f.x + f.pushX, radius, FIELD_MAX - radius);
    f.y = clamp(f.y + f.pushY, radius, FIELD_MAX - radius);
  }
}

/** Niemand betritt Fluss, Schlucht oder Palisade: Wer hineingeraten ist, geht den kleinsten nötigen Schritt zurück. */
export function leaveBarriers(battle: Battle): void {
  const { field } = battle;
  if (!field.barrierRows.length) return;
  for (const f of battle.figures) {
    if (!f.alive || !isBlockedAt(field, f.x, f.y)) continue;
    if (!isBlockedAt(field, f.x, f.prevY)) f.y = f.prevY;
    else if (!isBlockedAt(field, f.prevX, f.y)) f.x = f.prevX;
    else {
      f.x = f.prevX;
      f.y = f.prevY;
    }
  }
}
