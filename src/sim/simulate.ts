// Deterministische Kampfsimulation.
// Regeln für Determinismus: nur Ganzzahlen, kein Math.random, keine trigonometrischen
// Funktionen, feste Verarbeitungsreihenfolge, eigener Zufallsgenerator mit Seed.

import { formation } from './formation';
import { Rng } from './rng';
import {
  EV_BOLT, EV_CLEAVE, EV_FIRE, EV_HEX, EV_MELEE, EV_SHELL, EV_SPEAR, EV_STRIDE, FIELD, MAX_TICKS, SCALE,
  type BattleResult, type BattleSetup, type Side, type SquadStats, type UnitMeta,
} from './types';
import { UNITS, type UnitDef } from './units';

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

interface Pending {
  arrive: number;
  attacker: number;
  target: number; // -1 bei Flächenschaden auf Punkt
  x: number;
  y: number;
  dmg: number;
  splash: number;
  side: Side;
}

export function simulate(setup: BattleSetup): BattleResult {
  const rng = new Rng(setup.seed);

  // ---------- Aufbau ----------
  const metas: UnitMeta[] = [];
  const defs: UnitDef[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  const hps: number[] = [];
  const maxHps: number[] = [];
  const dmgs: number[] = [];
  const armors: number[] = [];
  const speeds: number[] = [];
  const sides: Side[] = [];
  const values: number[] = [];
  const ranges: number[] = [];
  const charges: number[] = [];
  const squadOf: number[] = [];
  const squadInfo: SquadStats[] = [];

  let squadIndex = 0;
  // Trupps beider Seiten abwechselnd anlegen, damit keine Seite systematisch zuerst handelt.
  const maxSquads = Math.max(setup.sides[0].length, setup.sides[1].length);
  for (let s = 0; s < maxSquads; s++) {
    for (const side of [0, 1] as Side[]) {
      const sq = setup.sides[side][s];
      if (!sq) continue;
      const def = UNITS[sq.kind];
      const n = def.squadSize + sq.mods.extra;
      const hp = idiv(def.hp * sq.mods.hpPct, 100);
      const pos = formation(n, sq.cx, sq.cy);
      squadInfo.push({ side, kind: sq.kind, size: n, lost: 0, dealt: 0, taken: 0, kills: 0 });
      for (let m = 0; m < n; m++) {
        metas.push({ kind: sq.kind, side, maxHp: hp, squad: squadIndex });
        defs.push(def);
        xs.push(pos[m][0]);
        ys.push(pos[m][1]);
        hps.push(hp);
        maxHps.push(hp);
        dmgs.push(idiv(def.damage * sq.mods.dmgPct, 100));
        armors.push(def.armor + sq.mods.armor);
        speeds.push(idiv(def.speed * sq.mods.speedPct, 100));
        sides.push(side);
        values.push(idiv(def.cost * 1000, def.squadSize));
        ranges.push(def.projectile === 'none' ? def.range : idiv(def.range * (sq.mods.rangePct ?? 100), 100));
        charges.push(def.charge > 0 ? def.charge + (sq.mods.chargePct ?? 0) : 0);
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

  const computeDamage = (attacker: number, victim: number, base: number): number => {
    const vdef = defs[victim];
    const bonus = defs[attacker].bonusVs[vdef.armorClass] ?? 100;
    const variance = 90 + rng.int(21);
    const raw = idiv(idiv(base * bonus, 100) * variance, 100);
    return Math.max(idiv(raw, 5) + 1, raw - armors[victim] * 2);
  };

  const findTarget = (i: number) => {
    const def = defs[i];
    let best = -1;
    let bestD = Infinity;
    let bestFar = -1;
    let bestFarD = Infinity;
    const minR2 = def.minRange * def.minRange;
    for (let j = 0; j < n; j++) {
      if (!alive[j] || sides[j] === sides[i]) continue;
      const dx = xs[j] - xs[i];
      const dy = ys[j] - ys[i];
      let d2 = dx * dx + dy * dy;
      // Reiterei jagt bevorzugt Schützen und Geschütze.
      if (def.role === 'kavallerie' && (defs[j].role === 'fernkampf' || defs[j].armorClass === 'geraet')) d2 = idiv(d2 * 35, 100);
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
      if (def.regen > 0 && t % 5 === 0 && hps[i] < maxHps[i]) {
        hps[i] = Math.min(maxHps[i], hps[i] + def.regen);
      }
      retarget[i]--;
      if (target[i] < 0 || !alive[target[i]] || retarget[i] <= 0) findTarget(i);
      const tg = target[i];
      if (tg < 0) continue;

      const dx = xs[tg] - xs[i];
      const dy = ys[tg] - ys[i];
      const dist = isqrt(dx * dx + dy * dy);
      const reach = def.projectile === 'none'
        ? ranges[i] + def.radius + defs[tg].radius
        : ranges[i] + defs[tg].radius;

      if (dist <= reach && dist >= def.minRange) {
        if (cd[i] === 0) {
          cd[i] = def.cooldown;
          let base = dmgs[i];
          if (charges[i] > 0 && moveTicks[i] >= CHARGE_TICKS) base = idiv(base * charges[i], 100);
          moveTicks[i] = 0;
          if (def.projectile === 'none') {
            if (def.splash > 0) {
              events.push(t, i, EV_CLEAVE, xs[tg], ys[tg], t);
              pending.push({ arrive: t, attacker: i, target: -1, x: xs[tg], y: ys[tg], dmg: base, splash: def.splash, side: sides[i] });
            } else {
              events.push(t, i, EV_MELEE, xs[tg], ys[tg], t);
              hit(i, tg, computeDamage(i, tg, base));
            }
          } else {
            const flight = Math.max(1, Math.ceil(dist / def.projSpeed));
            const type = def.projectile === 'bolt' ? EV_BOLT : def.projectile === 'spear' ? EV_SPEAR : def.projectile === 'fire' ? EV_FIRE : def.projectile === 'hex' ? EV_HEX : EV_SHELL;
            if (def.splash > 0) {
              events.push(t, i, type, xs[tg], ys[tg], t + flight);
              pending.push({ arrive: t + flight, attacker: i, target: -1, x: xs[tg], y: ys[tg], dmg: base, splash: def.splash, side: sides[i] });
            } else {
              events.push(t, i, type, tg, -1, t + flight);
              pending.push({ arrive: t + flight, attacker: i, target: tg, x: 0, y: 0, dmg: base, splash: 0, side: sides[i] });
            }
          }
        }
      } else if (dist > 0) {
        let step: number;
        if (dist < def.minRange) {
          step = -Math.min(speeds[i], def.minRange - dist);
        } else {
          step = Math.min(speeds[i], dist - reach + 1);
          moveTicks[i]++;
        }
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
        if (alive[pr.target]) hit(pr.attacker, pr.target, computeDamage(pr.attacker, pr.target, pr.dmg));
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
          hit(pr.attacker, j, computeDamage(pr.attacker, j, base));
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
