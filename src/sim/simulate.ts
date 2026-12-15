// Deterministische Kampfsimulation.
// Regeln für Determinismus: nur Ganzzahlen, kein Math.random, keine trigonometrischen
// Funktionen, feste Verarbeitungsreihenfolge, eigener Zufallsgenerator mit Seed.

import { formation } from './formation';
import { Rng } from './rng';
import { speedPctOn, TERRAIN, T_PLAIN, type TerrainId } from './terrain';
import {
  CELL, EV_CLEAVE, EV_LOB, EV_MELEE, EV_SHOT, EV_STRIDE, FIELD, GRID, MAX_TICKS, PROJ_CODES, SCALE,
  type BattleResult, type BattleSetup, type Side, type SquadStats, type UnitMeta,
} from './types';
import { unitDef, type UnitDef } from './units';

export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let x = Math.floor(Math.sqrt(n)); // nur Startwert, wird exakt korrigiert
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}

function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

const FIELD_MAX = FIELD * SCALE;
const BUCKET = 1500;
const BUCKETS = Math.ceil(FIELD_MAX / BUCKET) + 1;
const CHARGE_TICKS = 15;
const CELL_MILLI = CELL * SCALE;
/** Berittene Schützen weichen Nahkämpfern aus, die näher als das sind. */
const KITE_DIST = 2600;
/** Breite der Durchschlagslinie. */
const PIERCE_WIDTH = 420;

interface Pending {
  arrive: number;
  attacker: number;
  target: number; // -1 bei Flächenschaden auf Punkt
  x: number;
  y: number;
  dmg: number;
  splash: number;
  /** Durchschlag: Länge der Linie ab dem Zielpunkt, Richtung (dx, dy) mit Länge len. */
  pierce: number;
  dx: number;
  dy: number;
  len: number;
  side: Side;
  ranged: boolean;
}

export function simulate(setup: BattleSetup): BattleResult {
  const rng = new Rng(setup.seed);
  const terrain: readonly TerrainId[] | undefined = setup.terrain;

  // ---------- Aufbau ----------
  const metas: UnitMeta[] = [];
  const defs: UnitDef[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  const hps: number[] = [];
  const maxHps: number[] = [];
  const sides: Side[] = [];
  const values: number[] = [];
  const dmgs: number[] = [];
  const squadOf: number[] = [];
  const squadInfo: SquadStats[] = [];

  let squadIndex = 0;
  // Trupps beider Seiten abwechselnd anlegen, damit keine Seite systematisch zuerst handelt.
  const maxSquads = Math.max(setup.sides[0].length, setup.sides[1].length);
  for (let s = 0; s < maxSquads; s++) {
    for (const side of [0, 1] as Side[]) {
      const sq = setup.sides[side][s];
      if (!sq) continue;
      const def = unitDef(sq.unit);
      const n = def.squadSize;
      const vet = 100 + (sq.vet ?? 0);
      const hp = idiv(def.hp * vet, 100);
      const pos = formation(n, sq.cx, sq.cy);
      squadInfo.push({ side, unit: sq.unit, size: n, lost: 0, dealt: 0, taken: 0, kills: 0 });
      for (let m = 0; m < n; m++) {
        metas.push({ unit: sq.unit, side, maxHp: hp, squad: squadIndex });
        defs.push(def);
        xs.push(pos[m][0]);
        ys.push(pos[m][1]);
        hps.push(hp);
        maxHps.push(hp);
        dmgs.push(idiv(def.damage * vet, 100));
        sides.push(side);
        values.push(idiv(def.cost * 1000, def.squadSize));
        squadOf.push(squadIndex);
      }
      squadIndex++;
    }
  }

  const n = metas.length;
  const target = new Int32Array(n).fill(-1);
  const retarget = new Int32Array(n);
  const cd = new Int32Array(n);
  const moveTicks = new Int32Array(n);
  const alive = new Uint8Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    retarget[i] = 0;
    cd[i] = rng.int(Math.max(1, defs[i].cooldown >> 1)); // leicht versetzte erste Angriffe
  }

  const frames = new Int32Array((MAX_TICKS + 1) * n * 3);
  const events: number[] = [];
  const pending: Pending[] = [];
  const dmgAcc = new Int32Array(n);
  const lastHit = new Int32Array(n).fill(-1);

  const terrainAt = (x: number, y: number): TerrainId => {
    if (!terrain) return T_PLAIN;
    const cx = Math.min(GRID - 1, Math.max(0, idiv(x, CELL_MILLI)));
    const cy = Math.min(GRID - 1, Math.max(0, idiv(y, CELL_MILLI)));
    return terrain[cy * GRID + cx];
  };

  const hit = (attacker: number, victim: number, dmg: number) => {
    dmgAcc[victim] += dmg;
    squadInfo[squadOf[attacker]].dealt += dmg;
    squadInfo[squadOf[victim]].taken += dmg;
    lastHit[victim] = attacker;
  };

  const record = (t: number) => {
    const base = t * n * 3;
    for (let i = 0; i < n; i++) {
      frames[base + i * 3] = xs[i];
      frames[base + i * 3 + 1] = ys[i];
      frames[base + i * 3 + 2] = hps[i] > 0 ? hps[i] : 0;
    }
  };
  record(0);

  /** Rüstung ist reine Verteidigung: jeder Treffer verliert 2 je Rüstungspunkt, mindestens ein Fünftel bleibt. */
  const computeDamage = (attacker: number, victim: number, base: number, ranged: boolean): number => {
    const vdef = defs[victim];
    const bonus = defs[attacker].bonusVs[vdef.base] ?? 100;
    const variance = 90 + rng.int(21);
    const raw = idiv(idiv(base * bonus, 100) * variance, 100);
    let dmg = Math.max(idiv(raw, 5) + 1, raw - vdef.armor * 2);
    const tv = TERRAIN[terrainAt(xs[victim], ys[victim])];
    if (ranged) dmg = idiv(idiv(dmg * tv.rangedTaken, 100) * vdef.rangedTakenPct, 100);
    else dmg = idiv(dmg * tv.meleeTaken, 100);
    return Math.max(1, dmg);
  };

  const findTarget = (i: number) => {
    const def = defs[i];
    let best = -1;
    let bestD = Infinity;
    let bestFar = -1;
    let bestFarD = Infinity;
    const minR2 = def.minRange * def.minRange;
    const hunter = def.weapon.hunter === true;
    for (let j = 0; j < n; j++) {
      if (!alive[j] || sides[j] === sides[i]) continue;
      const dx = xs[j] - xs[i];
      const dy = ys[j] - ys[i];
      let d2 = dx * dx + dy * dy;
      // Jäger (leichte Reiter) suchen bevorzugt Schützen und Kriegsgerät.
      if (hunter && (defs[j].role === 'fernkampf' || defs[j].base === 'geraet')) d2 = idiv(d2 * 30, 100);
      if (d2 < bestD) { bestD = d2; best = j; }
      if (minR2 > 0 && d2 >= minR2 && d2 < bestFarD) { bestFarD = d2; bestFar = j; }
    }
    target[i] = minR2 > 0 && bestFar >= 0 ? bestFar : best;
    retarget[i] = 8 + (i % 5);
  };

  const buckets: number[][] = Array.from({ length: BUCKETS * BUCKETS }, () => []);
  const pushX = new Int32Array(n);
  const pushY = new Int32Array(n);

  let t = 0;
  let winner: -1 | 0 | 1 = -1;
  let timeout = false;

  for (t = 1; t <= MAX_TICKS; t++) {
    dmgAcc.fill(0);

    // ---------- Phase A: Ziele, Bewegung, Angriffe einplanen ----------
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const def = defs[i];
      if (cd[i] > 0) cd[i]--;
      retarget[i]--;
      if (target[i] < 0 || !alive[target[i]] || retarget[i] <= 0) findTarget(i);
      const tg = target[i];
      if (tg < 0) continue;

      const here = TERRAIN[terrainAt(xs[i], ys[i])];
      const ranged = def.projectile !== 'none';
      const dx = xs[tg] - xs[i];
      const dy = ys[tg] - ys[i];
      const dist = isqrt(dx * dx + dy * dy);
      const reach = ranged
        ? idiv(def.range * here.rangePct, 100) + defs[tg].radius
        : def.range + def.radius + defs[tg].radius;
      const inRange = dist <= reach && dist >= def.minRange;

      if (inRange && cd[i] === 0) {
        cd[i] = def.cooldown;
        let base = dmgs[i];
        const charged = def.charge > 0 && moveTicks[i] >= CHARGE_TICKS && !here.noCharge && !defs[tg].weapon.antiCharge;
        if (charged) base = idiv(base * def.charge, 100);
        moveTicks[i] = 0;
        if (!ranged) {
          const area = charged && def.weapon.breakthrough ? def.weapon.breakthrough : def.splash;
          if (area > 0) {
            events.push(t, i, EV_CLEAVE, xs[tg], ys[tg], t);
            pending.push({ arrive: t, attacker: i, target: -1, x: xs[tg], y: ys[tg], dmg: base, splash: area, pierce: 0, dx: 0, dy: 0, len: 1, side: sides[i], ranged: false });
          } else {
            events.push(t, i, EV_MELEE, xs[tg], ys[tg], t);
            hit(i, tg, computeDamage(i, tg, base, false));
          }
        } else {
          const flight = Math.max(1, Math.ceil(dist / def.projSpeed));
          const code = PROJ_CODES.indexOf(def.projectile);
          const pierce = def.weapon.pierce ?? 0;
          if (def.splash > 0 || pierce > 0) {
            events.push(t, i, EV_LOB + code, xs[tg], ys[tg], t + flight);
            pending.push({ arrive: t + flight, attacker: i, target: -1, x: xs[tg], y: ys[tg], dmg: base, splash: def.splash, pierce, dx, dy, len: Math.max(1, dist), side: sides[i], ranged: true });
          } else {
            events.push(t, i, EV_SHOT + code, tg, -1, t + flight);
            pending.push({ arrive: t + flight, attacker: i, target: tg, x: 0, y: 0, dmg: base, splash: 0, pierce: 0, dx: 0, dy: 0, len: 1, side: sides[i], ranged: true });
          }
        }
      }

      // Bewegung
      const speed = Math.max(1, idiv(def.speed * speedPctOn(terrainAt(xs[i], ys[i]), def.base), 100));
      let step = 0;
      if (def.weapon.kite && defs[tg].projectile === 'none' && dist < KITE_DIST) {
        step = -speed; // zurückweichen
      } else if (!inRange && dist > 0) {
        if (dist < def.minRange) {
          step = -Math.min(speed, def.minRange - dist);
        } else {
          step = Math.min(speed, dist - reach + 1);
          moveTicks[i]++;
        }
      }
      if (step !== 0 && dist > 0) {
        xs[i] += idiv(dx * step, dist);
        ys[i] += idiv(dy * step, dist);
      }
    }

    // ---------- Phase B: Geschosse und Flächenschaden auflösen ----------
    for (let p = pending.length - 1; p >= 0; p--) {
      const pr = pending[p];
      if (pr.arrive > t) continue;
      pending.splice(p, 1);
      if (pr.target >= 0) {
        if (alive[pr.target]) hit(pr.attacker, pr.target, computeDamage(pr.attacker, pr.target, pr.dmg, true));
      } else if (pr.pierce > 0) {
        // Linie vom Aufschlagpunkt (etwas davor) bis pierce dahinter
        const ax = pr.x - idiv(pr.dx * 300, pr.len);
        const ay = pr.y - idiv(pr.dy * 300, pr.len);
        const sx = idiv(pr.dx * (pr.pierce + 300), pr.len);
        const sy = idiv(pr.dy * (pr.pierce + 300), pr.len);
        const slen2 = sx * sx + sy * sy;
        const slen = Math.max(1, isqrt(slen2));
        for (let j = 0; j < n; j++) {
          if (!alive[j] || sides[j] === pr.side) continue;
          const vx = xs[j] - ax;
          const vy = ys[j] - ay;
          const dot = vx * sx + vy * sy;
          if (dot < 0 || dot > slen2) continue;
          const cross = Math.abs(vx * sy - vy * sx);
          if (idiv(cross, slen) > PIERCE_WIDTH + defs[j].radius) continue;
          hit(pr.attacker, j, computeDamage(pr.attacker, j, pr.dmg, true));
        }
      } else {
        const r2 = pr.splash * pr.splash;
        const half2 = idiv(r2, 4);
        for (let j = 0; j < n; j++) {
          if (!alive[j] || sides[j] === pr.side) continue;
          const dx = xs[j] - pr.x;
          const dy = ys[j] - pr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          const base = d2 <= half2 ? pr.dmg : idiv(pr.dmg, 2);
          hit(pr.attacker, j, computeDamage(pr.attacker, j, base, pr.ranged));
        }
      }
    }

    // Schaden gleichzeitig anwenden, damit keine Seite durch die Reihenfolge bevorzugt wird.
    for (let i = 0; i < n; i++) {
      if (!alive[i] || dmgAcc[i] === 0) continue;
      hps[i] -= dmgAcc[i];
      if (hps[i] <= 0) {
        hps[i] = 0;
        alive[i] = 0;
        squadInfo[squadOf[i]].lost++;
        if (lastHit[i] >= 0) squadInfo[squadOf[lastHit[i]]].kills++;
      }
    }

    // ---------- Phase C: Abstoßung (Einheiten überlappen nicht) ----------
    for (const b of buckets) b.length = 0;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const bx = Math.min(BUCKETS - 1, Math.max(0, idiv(xs[i], BUCKET)));
      const by = Math.min(BUCKETS - 1, Math.max(0, idiv(ys[i], BUCKET)));
      buckets[by * BUCKETS + bx].push(i);
    }
    pushX.fill(0);
    pushY.fill(0);
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const bx = Math.min(BUCKETS - 1, Math.max(0, idiv(xs[i], BUCKET)));
      const by = Math.min(BUCKETS - 1, Math.max(0, idiv(ys[i], BUCKET)));
      const ri = defs[i].radius;
      const mi = ri * ri;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = by + oy;
        if (yy < 0 || yy >= BUCKETS) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = bx + ox;
          if (xx < 0 || xx >= BUCKETS) continue;
          for (const j of buckets[yy * BUCKETS + xx]) {
            if (j <= i) continue;
            const rsum = ri + defs[j].radius;
            let dx = xs[j] - xs[i];
            let dy = ys[j] - ys[i];
            let d2 = dx * dx + dy * dy;
            if (d2 >= rsum * rsum) continue;
            if (d2 === 0) {
              dx = ((i * 7919 + j * 104729) % 2001) - 1000;
              dy = ((i * 104729 + j * 7919) % 2001) - 1000;
              if (dx === 0 && dy === 0) dx = 1;
              d2 = dx * dx + dy * dy;
            }
            const dist = isqrt(d2) || 1;
            const overlap = rsum - dist;
            const mj = defs[j].radius * defs[j].radius;
            const pi = idiv(overlap * mj, (mi + mj) * 2);
            const pj = idiv(overlap * mi, (mi + mj) * 2);
            pushX[i] -= idiv(dx * pi, dist);
            pushY[i] -= idiv(dy * pi, dist);
            pushX[j] += idiv(dx * pj, dist);
            pushY[j] += idiv(dy * pj, dist);
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const r = defs[i].radius;
      xs[i] = Math.min(FIELD_MAX - r, Math.max(r, xs[i] + pushX[i]));
      ys[i] = Math.min(FIELD_MAX - r, Math.max(r, ys[i] + pushY[i]));
    }

    record(t);

    // ---------- Siegprüfung ----------
    let a0 = 0;
    let a1 = 0;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      if (sides[i] === 0) a0++; else a1++;
    }
    if (a0 === 0 || a1 === 0) {
      // Ausstehende Geschosse spielen keine Rolle mehr.
      winner = a0 > 0 ? 0 : a1 > 0 ? 1 : -1;
      break;
    }
  }

  let ticks = t;
  if (t > MAX_TICKS) {
    ticks = MAX_TICKS;
    timeout = true;
    const score = [0, 0];
    for (let i = 0; i < n; i++) {
      if (alive[i]) score[sides[i]] += idiv(values[i] * hps[i], maxHps[i]);
    }
    winner = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
  }

  const survivors: [number, number] = [0, 0];
  for (let i = 0; i < n; i++) if (alive[i]) survivors[sides[i]]++;

  const outFrames = frames.slice(0, (ticks + 1) * n * 3);
  const outEvents = Int32Array.from(events);

  let h = 0x811c9dc5;
  const mix = (v: number) => { h = Math.imul(h ^ (v | 0), 0x01000193); };
  for (let k = 0; k < outFrames.length; k++) mix(outFrames[k]);
  for (let k = 0; k < outEvents.length; k++) mix(outEvents[k]);
  mix(winner);

  return {
    winner, timeout, ticks, units: metas, frames: outFrames, events: outEvents,
    survivors, squads: squadInfo, checksum: h >>> 0,
  };
}

export { EV_STRIDE };
