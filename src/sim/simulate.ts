// Deterministische Kampfsimulation.
// Regeln für Determinismus: nur Ganzzahlen, kein Math.random, keine trigonometrischen
// Funktionen, feste Verarbeitungsreihenfolge, eigener Zufallsgenerator mit Seed.

import { formation } from './formation';
import { Rng } from './rng';
import { speedPctOn, TERRAIN, T_PLAIN, type TerrainId } from './terrain';
import {
  CELL, EV_CLEAVE, EV_LOB, EV_MELEE, EV_SHOT, EV_STRIDE, FIELD, GRID, MAX_TICKS, MOVE_ORDERS, PROJ_CODES, SCALE,
  TARGET_ORDERS,
  type BattleResult, type BattleSetup, type Side, type SquadStats, type UnitMeta,
} from './types';
import { MELEE_SWITCH, unitDef, type UnitDef } from './units';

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

// Befehlscodes (Index in TARGET_ORDERS bzw. MOVE_ORDERS).
const TO_NEAREST = 0, TO_FUSS = 1, TO_REITER = 2, TO_GERAET = 3, TO_SCHUETZEN = 4, TO_VERWUNDET = 5;
const MO_ADVANCE = 0, MO_HOLD = 1, MO_WAIT = 2, MO_AMBUSH = 3, MO_DISTANCE = 4, MO_FLANK = 5, MO_POSITION = 6;
/** Hinterhalt löst aus, sobald ein Feind näher als etwa vier Felder ist. */
const AMBUSH_DIST = 4 * CELL * SCALE;
/** Flanke: so nah am Rand gilt die Seitwärtsbewegung als beendet. */
const FLANK_EDGE = 1200;
/** Flanke: Feinde so nah unterbrechen das Umgehen sofort. */
const FLANK_ABORT = 3500;
/** Flanke: Höchstdauer des Umgehens in Ticks (15 s). */
const FLANK_MAX = 300;
/** Stellung halten: Feinde so weit außerhalb der eigenen Reichweite werden nicht verfolgt. */
const LEASH = 2500;
/** Leibwache: so weit darf sie sich vom Schützling entfernen, ohne Angriff auf ihn. */
const GUARD_DIST = 1800;
/** Geschlossen vorrücken: so weit darf ein Trupp dem hintersten vorauslaufen. */
const CLOSED_GAP = 1000;
/** Höchstzahl an Verbänden je Seite (Index = Seite * 8 + Nummer). */
const GKEYS = 16;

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
  const vets: number[] = [];
  const dmgs: number[] = [];
  const squadOf: number[] = [];
  const squadInfo: SquadStats[] = [];
  const ordT: number[] = [];
  const ordStrict: number[] = [];
  const ordMove: number[] = [];
  const waitTicks: number[] = [];
  const flankEdge: number[] = [];
  // Verbände und Leibwache (je Trupp)
  const sqGrp: number[] = [];
  const sqGuardId: number[] = [];
  const sqSide: Side[] = [];
  /** Anführer je Trupp: 0 = nein, 1 = darf nicht fallen, 2 = flieht bei halbem Leben. */
  const sqLeader: number[] = [];
  const idToSquad = new Map<string, number>();
  const gBeistand = new Uint8Array(GKEYS);
  const gGeschl = new Uint8Array(GKEYS);
  const gZiel = new Uint8Array(GKEYS);
  const gAusl = new Uint8Array(GKEYS);
  const grpMinSpeed = new Int32Array(GKEYS).fill(1 << 30);

  let squadIndex = 0;
  // Trupps beider Seiten abwechselnd anlegen, damit keine Seite systematisch zuerst handelt.
  const maxSquads = Math.max(setup.sides[0].length, setup.sides[1].length);
  for (let s = 0; s < maxSquads; s++) {
    for (const side of [0, 1] as Side[]) {
      const sq = setup.sides[side][s];
      if (!sq) continue;
      const def0 = unitDef(sq.unit);
      const def = sq.armorAdd ? { ...def0, armor: def0.armor + sq.armorAdd } : def0;
      const full = def.squadSize;
      const n = sq.hp ? Math.min(full, sq.hp.length) : full;
      if (n <= 0) continue;
      const vet = 100 + (sq.vet ?? 0);
      const dvet = vet + (sq.dmgPct ?? 0);
      const hp = idiv(def.hp * vet, 100);
      const pos = formation(n, sq.cx, sq.cy);
      const gk = sq.group && sq.group >= 1 && sq.group <= 7 ? side * 8 + sq.group : -1;
      squadInfo.push({
        side, unit: sq.unit, size: n, lost: 0, dealt: 0, taken: 0, kills: 0,
        ...(sq.id !== undefined ? { id: sq.id } : {}),
        ...(sq.orders ? { orders: sq.orders } : {}),
        ...(gk >= 0 ? { group: sq.group, ...(sq.groupOrders ? { groupOrders: sq.groupOrders } : {}) } : {}),
      });
      sqGrp.push(gk);
      sqSide.push(side);
      sqGuardId.push(sq.guard ?? -1);
      sqLeader.push(sq.leader === 'hold' ? 1 : sq.leader === 'flee' ? 2 : 0);
      if (sq.id !== undefined) idToSquad.set(`${side}:${sq.id}`, squadIndex);
      if (gk >= 0) {
        const go = sq.groupOrders;
        if (go) {
          if (go.beistand) gBeistand[gk] = 1;
          if (go.geschlossen) gGeschl[gk] = 1;
          if (go.ziel) gZiel[gk] = 1;
        }
        gAusl[gk] = 1; // gemeinsamer Auslöser gilt in jedem Verband
        grpMinSpeed[gk] = Math.min(grpMinSpeed[gk], def.speed);
      }
      const o = sq.orders;
      const oT = o ? Math.max(0, TARGET_ORDERS.indexOf(o.target)) : TO_NEAREST;
      const oM = o ? Math.max(0, MOVE_ORDERS.indexOf(o.move)) : MO_ADVANCE;
      const oS = o && o.strict && oT !== TO_NEAREST ? 1 : 0;
      const oW = o ? Math.min(15, Math.max(0, o.wait | 0)) * 20 : 0;
      // Flanke: zum näheren Seitenrand ausweichen.
      const edge = sq.cx * 2 + 1 < GRID ? FLANK_EDGE : FIELD_MAX - FLANK_EDGE;
      for (let m = 0; m < n; m++) {
        metas.push({ unit: sq.unit, side, maxHp: hp, squad: squadIndex });
        defs.push(def);
        xs.push(pos[m][0]);
        ys.push(pos[m][1]);
        hps.push(sq.hp ? Math.max(1, Math.min(hp, idiv(hp * sq.hp[m], 1000))) : hp);
        maxHps.push(hp);
        dmgs.push(idiv(def.damage * dvet, 100));
        vets.push(dvet);
        sides.push(side);
        values.push(idiv(def.cost * 1000, def.squadSize));
        squadOf.push(squadIndex);
        ordT.push(oT);
        ordStrict.push(oS);
        ordMove.push(oM);
        waitTicks.push(oW);
        flankEdge.push(edge);
      }
      squadIndex++;
    }
  }

  const n = metas.length;
  const nSq = squadIndex;
  // Leibwache auflösen: Kennung -> Trupp-Index der gleichen Seite
  const sqGuard = new Int32Array(nSq).fill(-1);
  const guardersOf: number[][] = Array.from({ length: nSq }, () => []);
  for (let q = 0; q < nSq; q++) {
    if (sqGuardId[q] < 0) continue;
    const p = idToSquad.get(`${sqSide[q]}:${sqGuardId[q]}`);
    if (p === undefined || p === q) continue;
    sqGuard[q] = p;
    guardersOf[p].push(q);
    squadInfo[q].guards = p;
  }
  const grpFocus = new Int32Array(GKEYS).fill(-1);
  const grpTarget = new Int32Array(GKEYS).fill(-1);
  /** Verband hatte Feindkontakt (angegriffen oder selbst angegriffen). */
  const grpContact = new Uint8Array(GKEYS);
  const guardFocus = new Int32Array(nSq).fill(-1);
  const sqCx = new Int32Array(nSq);
  const sqCy = new Int32Array(nSq);
  const sqCnt = new Int32Array(nSq);
  const sqProg = new Int32Array(nSq);
  const grpMinProg = new Int32Array(GKEYS);
  const grpCx = new Float64Array(GKEYS);
  const grpCy = new Float64Array(GKEYS);
  const grpCnt = new Int32Array(GKEYS);
  const target = new Int32Array(n).fill(-1);
  const retarget = new Int32Array(n);
  const cd = new Int32Array(n);
  const moveTicks = new Int32Array(n);
  const alive = new Uint8Array(n).fill(1);
  /** Trupps mit Zweitwaffe, die gerade mit der Nahkampfwaffe kämpfen. */
  const sqMelee = new Uint8Array(squadIndex);
  /** Trupp hatte in diesem Tick Feindkontakt (Feind näher als 1 Feld oder im Nahkampf getroffen). */
  const sqEngaged = new Uint8Array(squadIndex);
  /** Figur kämpfte im letzten Tick mit der Nahkampfwaffe (für sofortige Zielwahl beim Wechsel). */
  const wasClose = new Uint8Array(n);
  const homeX = Int32Array.from(xs);
  const homeY = Int32Array.from(ys);
  /** Flanke: 0 = seitwärts, 1 = am Rand vorrücken, 2 = normal angreifen. */
  const flankPhase = new Uint8Array(n);
  const flankTicks = new Int32Array(n);
  /** Hinterhalt ausgelöst (je Trupp). */
  const awake = new Uint8Array(squadIndex);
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

  const hit = (attacker: number, victim: number, dmg: number, melee = false) => {
    dmgAcc[victim] += dmg;
    // Wird ein Teil des Trupps im Nahkampf angegriffen, wechselt der ganze Trupp auf die Nahkampfwaffe.
    if (melee && defs[victim].melee) { sqMelee[squadOf[victim]] = 1; sqEngaged[squadOf[victim]] = 1; }
    squadInfo[squadOf[attacker]].dealt += dmg;
    const vq = squadOf[victim];
    const vg = sqGrp[vq];
    if (vg >= 0) {
      grpContact[vg] = 1;
      if (gBeistand[vg] && (grpFocus[vg] < 0 || !alive[grpFocus[vg]])) grpFocus[vg] = attacker;
    }
    const ag = sqGrp[squadOf[attacker]];
    if (ag >= 0) grpContact[ag] = 1;
    for (const gq of guardersOf[vq]) if (guardFocus[gq] < 0 || !alive[guardFocus[gq]]) guardFocus[gq] = attacker;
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
    const adef = defs[attacker];
    const bonus = (!ranged && adef.melee ? adef.melee.bonusVs : adef.bonusVs)[vdef.base] ?? 100;
    const variance = 90 + rng.int(21);
    const raw = idiv(idiv(base * bonus, 100) * variance, 100);
    let dmg = Math.max(idiv(raw, 5) + 1, raw - vdef.armor * 2);
    const tv = TERRAIN[terrainAt(xs[victim], ys[victim])];
    if (ranged) dmg = idiv(idiv(dmg * tv.rangedTaken, 100) * vdef.rangedTakenPct, 100);
    else dmg = idiv(dmg * tv.meleeTaken, 100);
    return Math.max(1, dmg);
  };

  const matches = (order: number, j: number): boolean => {
    const d = defs[j];
    switch (order) {
      case TO_FUSS: return d.base === 'fuss';
      case TO_REITER: return d.base === 'reiter';
      case TO_GERAET: return d.base === 'geraet';
      case TO_SCHUETZEN: return d.projectile !== 'none';
      default: return true;
    }
  };

  const findTarget = (i: number) => {
    const def = defs[i];
    if (def.melee && sqMelee[squadOf[i]]) {
      // Nahkampf: nächster Feind, ohne Zielbefehl.
      let best = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (!alive[j] || sides[j] === sides[i]) continue;
        const dx = xs[j] - xs[i];
        const dy = ys[j] - ys[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = j; }
      }
      target[i] = best;
      retarget[i] = 6 + (i % 4);
      return;
    }
    // Leibwache und Verband geben das Ziel vor, wenn es erreichbar ist.
    const fixed = (j: number): boolean => {
      if (j < 0 || !alive[j]) return false;
      if (def.minRange > 0) {
        const dx = xs[j] - xs[i];
        const dy = ys[j] - ys[i];
        if (dx * dx + dy * dy < def.minRange * def.minRange) return false;
      }
      target[i] = j;
      retarget[i] = 8 + (i % 5);
      return true;
    };
    const q = squadOf[i];
    const g = sqGrp[q];
    if (fixed(guardFocus[q])) return;
    if (g >= 0 && gBeistand[g] && fixed(grpFocus[g])) return;
    if (g >= 0 && gZiel[g] && fixed(grpTarget[g])) return;
    const order = ordT[i];
    let onlyMatch = false;
    if (ordStrict[i] && order !== TO_VERWUNDET) {
      for (let j = 0; j < n; j++) {
        if (alive[j] && sides[j] !== sides[i] && matches(order, j)) { onlyMatch = true; break; }
      }
    }
    let best = -1;
    let bestD = Infinity;
    let bestFar = -1;
    let bestFarD = Infinity;
    // Verwundete zuerst: Feind mit den wenigsten Lebenspunkten (bevorzugt: nur in Reichweite, streng: überall).
    let weak = -1;
    let weakHp = Infinity;
    let weakD = Infinity;
    const ranged = def.projectile !== 'none';
    const reachApprox = (ranged ? def.range : def.range + def.radius * 2) + 500;
    const reach2 = reachApprox * reachApprox;
    const minR2 = def.minRange * def.minRange;
    const hunter = def.hunter;
    for (let j = 0; j < n; j++) {
      if (!alive[j] || sides[j] === sides[i]) continue;
      if (onlyMatch && !matches(order, j)) continue;
      const dx = xs[j] - xs[i];
      const dy = ys[j] - ys[i];
      let d2 = dx * dx + dy * dy;
      if (order === TO_VERWUNDET && (ordStrict[i] || d2 <= reach2) && (minR2 === 0 || d2 >= minR2)) {
        if (hps[j] < weakHp || (hps[j] === weakHp && d2 < weakD)) { weak = j; weakHp = hps[j]; weakD = d2; }
      }
      // Jäger (leichte Reiter) suchen bevorzugt Schützen und Kriegsgerät.
      if (hunter && (defs[j].role === 'fernkampf' || defs[j].base === 'geraet')) d2 = idiv(d2 * 30, 100);
      // Bevorzugtes Ziel zählt wie halbe Entfernung.
      if (!onlyMatch && order !== TO_NEAREST && order !== TO_VERWUNDET && matches(order, j)) d2 = idiv(d2, 4);
      if (d2 < bestD) { bestD = d2; best = j; }
      if (minR2 > 0 && d2 >= minR2 && d2 < bestFarD) { bestFarD = d2; bestFar = j; }
    }
    target[i] = weak >= 0 ? weak : minR2 > 0 && bestFar >= 0 ? bestFar : best;
    retarget[i] = 8 + (i % 5);
  };

  const buckets: number[][] = Array.from({ length: BUCKETS * BUCKETS }, () => []);
  const pushX = new Int32Array(n);
  const pushY = new Int32Array(n);

  let t = 0;
  let winner: -1 | 0 | 1 = -1;
  let timeout = false;
  let leaderEnd: BattleResult['leaderEnd'];
  const hasLeader = sqLeader.some((v) => v > 0);
  const sqUnits: number[][] = Array.from({ length: nSq }, () => []);
  for (let i = 0; i < n; i++) sqUnits[squadOf[i]].push(i);
  const leaderStart = sqUnits.map((us) => us.reduce((sum, i) => sum + hps[i], 0));

  for (t = 1; t <= MAX_TICKS; t++) {
    dmgAcc.fill(0);
    // Kein Feind mehr näher als 1 Feld: Trupp greift wieder zur Fernkampfwaffe.
    for (let q = 0; q < squadIndex; q++) {
      if (!sqEngaged[q]) sqMelee[q] = 0;
      sqEngaged[q] = 0;
    }

    // Schwerpunkte und Fortschritt der Trupps, Verbandsdaten
    sqCx.fill(0); sqCy.fill(0); sqCnt.fill(0); sqProg.fill(0);
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const q = squadOf[i];
      sqCx[q] += xs[i]; sqCy[q] += ys[i]; sqCnt[q]++;
      sqProg[q] += sides[i] === 0 ? homeY[i] - ys[i] : ys[i] - homeY[i];
    }
    grpMinProg.fill(1 << 30); grpCx.fill(0); grpCy.fill(0); grpCnt.fill(0);
    for (let q = 0; q < nSq; q++) {
      if (!sqCnt[q]) continue;
      sqProg[q] = idiv(sqProg[q], sqCnt[q]);
      const g = sqGrp[q];
      sqCx[q] = idiv(sqCx[q], sqCnt[q]);
      sqCy[q] = idiv(sqCy[q], sqCnt[q]);
      if (guardFocus[q] >= 0 && !alive[guardFocus[q]]) guardFocus[q] = -1;
      if (g < 0) continue;
      grpMinProg[g] = Math.min(grpMinProg[g], sqProg[q]);
      grpCx[g] += sqCx[q] * sqCnt[q]; grpCy[g] += sqCy[q] * sqCnt[q]; grpCnt[g] += sqCnt[q];
    }
    for (let g = 0; g < GKEYS; g++) {
      if (grpFocus[g] >= 0 && !alive[grpFocus[g]]) grpFocus[g] = -1;
      if (!gZiel[g] || !grpCnt[g]) continue;
      if (grpTarget[g] >= 0 && alive[grpTarget[g]] && t % 10 !== 1) continue;
      const cx = idiv(grpCx[g], grpCnt[g]);
      const cy = idiv(grpCy[g], grpCnt[g]);
      const side = g >= 8 ? 1 : 0;
      let best = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (!alive[j] || sides[j] === side) continue;
        const dx = xs[j] - cx;
        const dy = ys[j] - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = j; }
      }
      grpTarget[g] = best;
    }

    // ---------- Phase A: Ziele, Bewegung, Angriffe einplanen ----------
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const def = defs[i];
      if (cd[i] > 0) cd[i]--;
      retarget[i]--;
      const close = def.melee !== null && sqMelee[squadOf[i]] === 1;
      if (close !== (wasClose[i] === 1)) { wasClose[i] = close ? 1 : 0; retarget[i] = 0; }
      const myQ = squadOf[i];
      const myG = sqGrp[myQ];
      // Neuer Angreifer auf Verband oder Schützling: sofort umschwenken.
      if (!close) {
        const gf = guardFocus[myQ];
        const bf = myG >= 0 && gBeistand[myG] ? grpFocus[myG] : -1;
        const want = gf >= 0 ? gf : bf;
        if (want >= 0 && target[i] !== want && alive[want]) retarget[i] = 0;
      }
      if (target[i] < 0 || !alive[target[i]] || retarget[i] <= 0) findTarget(i);
      const tg = target[i];
      if (tg < 0) continue;
      if (close) {
        const ax = xs[tg] - xs[i];
        const ay = ys[tg] - ys[i];
        if (isqrt(ax * ax + ay * ay) - def.radius - defs[tg].radius <= MELEE_SWITCH) sqEngaged[squadOf[i]] = 1;
      }
      const atk = close ? def.melee! : def;

      const here = TERRAIN[terrainAt(xs[i], ys[i])];
      const ranged = atk.projectile !== 'none';
      const dx = xs[tg] - xs[i];
      const dy = ys[tg] - ys[i];
      const dist = isqrt(dx * dx + dy * dy);
      const reach = ranged
        ? idiv(atk.range * here.rangePct, 100) + defs[tg].radius
        : atk.range + def.radius + defs[tg].radius;
      const minRange = close ? 0 : def.minRange;
      const inRange = dist <= reach && dist >= minRange;

      if (inRange && cd[i] === 0) {
        cd[i] = atk.cooldown;
        if (myG >= 0) grpContact[myG] = 1;
        let base = close ? idiv(atk.damage * vets[i], 100) : dmgs[i];
        const charged = atk.charge > 0 && moveTicks[i] >= CHARGE_TICKS && !here.noCharge;
        if (charged) base = idiv(base * atk.charge, 100);
        moveTicks[i] = 0;
        if (!ranged) {
          const area = charged && atk.weapon.breakthrough ? atk.weapon.breakthrough : atk.splash;
          if (area > 0) {
            events.push(t, i, EV_CLEAVE, xs[tg], ys[tg], t);
            pending.push({ arrive: t, attacker: i, target: -1, x: xs[tg], y: ys[tg], dmg: base, splash: area, pierce: 0, dx: 0, dy: 0, len: 1, side: sides[i], ranged: false });
          } else {
            events.push(t, i, EV_MELEE, xs[tg], ys[tg], t);
            hit(i, tg, computeDamage(i, tg, base, false), true);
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
      const terrPct = speedPctOn(terrainAt(xs[i], ys[i]), def.base);
      const closed = myG >= 0 && gGeschl[myG] === 1 && !grpContact[myG] && !close;
      const speed = Math.max(1, idiv((closed ? Math.min(def.speed, grpMinSpeed[myG]) : def.speed) * terrPct, 100));
      const sq = myQ;
      let mv = close ? MO_ADVANCE : ordMove[i];
      if (myG >= 0 && grpContact[myG]) {
        // Beistand: eigene Befehle wie Halten, Warten oder Hinterhalt ruhen, sobald der Verband kämpft.
        if (gBeistand[myG] && mv !== MO_DISTANCE) mv = MO_ADVANCE;
        // Gemeinsamer Auslöser: Warten und Hinterhalt enden für alle.
        if (gAusl[myG] && (mv === MO_WAIT || mv === MO_AMBUSH)) mv = MO_ADVANCE;
      }
      // Leibwache: beim Schützling bleiben, solange er nicht angegriffen wird.
      const ward = sqGuard[sq];
      if (!close && ward >= 0 && sqCnt[ward] > 0 && guardFocus[sq] < 0 && !inRange) {
        const fx = sqCx[ward];
        const fy = sqCy[ward] + (sides[i] === 0 ? -1200 : 1200);
        const gx = fx - xs[i];
        const gy = fy - ys[i];
        const gd = isqrt(gx * gx + gy * gy);
        if (gd > GUARD_DIST) {
          const st = Math.min(speed, gd - GUARD_DIST + 1);
          xs[i] += idiv(gx * st, gd);
          ys[i] += idiv(gy * st, gd);
        }
        moveTicks[i] = 0;
        continue;
      }
      if (mv === MO_WAIT && t > waitTicks[i]) mv = MO_ADVANCE;
      if (mv === MO_AMBUSH) {
        if (!awake[sq] && (dist < AMBUSH_DIST || squadInfo[sq].taken > 0)) {
          awake[sq] = 1;
          if (myG >= 0 && gAusl[myG]) grpContact[myG] = 1;
        }
        if (awake[sq]) mv = MO_ADVANCE;
      }
      if (mv === MO_FLANK) {
        if (flankPhase[i] < 2) {
          flankTicks[i]++;
          if (dist < FLANK_ABORT || inRange || flankTicks[i] > FLANK_MAX) flankPhase[i] = 2;
        }
        if (flankPhase[i] === 0) {
          const ex = flankEdge[i] - xs[i];
          if (Math.abs(ex) <= speed) { xs[i] = flankEdge[i]; flankPhase[i] = 1; }
          else xs[i] += ex > 0 ? speed : -speed;
          continue;
        }
        if (flankPhase[i] === 1) {
          // Am Rand nach vorn, bis das Ziel etwa auf gleicher Höhe ist.
          if (Math.abs(dy) < 2500) flankPhase[i] = 2;
          else { ys[i] += dy > 0 ? speed : -speed; moveTicks[i]++; continue; }
        }
        mv = MO_ADVANCE;
      }
      if (mv === MO_HOLD || mv === MO_WAIT || mv === MO_AMBUSH) continue;
      if (mv === MO_POSITION) {
        const hx = xs[tg] - homeX[i];
        const hy = ys[tg] - homeY[i];
        if (isqrt(hx * hx + hy * hy) > reach + LEASH) {
          // Ziel zu weit weg: zurück auf den Ausgangspunkt.
          const bx = homeX[i] - xs[i];
          const by = homeY[i] - ys[i];
          const bd = isqrt(bx * bx + by * by);
          if (bd > 0) {
            const st = Math.min(speed, bd);
            xs[i] += idiv(bx * st, bd);
            ys[i] += idiv(by * st, bd);
          }
          moveTicks[i] = 0;
          continue;
        }
      }
      const kite = !close && (def.weapon.kite === true || (mv === MO_DISTANCE && ranged));
      let step = 0;
      if (kite && defs[tg].projectile === 'none' && dist < KITE_DIST) {
        step = -speed; // zurückweichen
      } else if (!inRange && dist > 0) {
        if (dist < minRange) {
          step = -Math.min(speed, minRange - dist);
        } else if (closed && sqProg[sq] > grpMinProg[myG] + CLOSED_GAP) {
          step = 0; // auf die Nachzügler des Verbands warten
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
          hit(pr.attacker, j, computeDamage(pr.attacker, j, base, pr.ranged), !pr.ranged);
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
    // Anführer: gefallen oder geflohen entscheidet die Schlacht.
    if (hasLeader) {
      const lost = [false, false];
      for (let q = 0; q < nSq; q++) {
        if (!sqLeader[q]) continue;
        let cur = 0;
        for (const i of sqUnits[q]) if (alive[i]) cur += hps[i];
        if (sqLeader[q] === 1 ? cur <= 0 : cur * 2 <= leaderStart[q]) {
          lost[sqSide[q]] = true;
          leaderEnd = { side: sqSide[q], how: sqLeader[q] === 1 ? 'fallen' : 'fled' };
        }
      }
      if (lost[0] || lost[1]) {
        winner = lost[0] && lost[1] ? -1 : lost[0] ? 1 : 0;
        if (lost[0]) leaderEnd = { side: 0, how: 'fallen' };
        break;
      }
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
  for (let q = 0; q < nSq; q++) squadInfo[q].endHp = sqUnits[q].map((i) => (alive[i] && hps[i] > 0 ? Math.max(1, idiv(hps[i] * 1000, maxHps[i])) : 0));

  const outFrames = frames.slice(0, (ticks + 1) * n * 3);
  const outEvents = Int32Array.from(events);

  let h = 0x811c9dc5;
  const mix = (v: number) => { h = Math.imul(h ^ (v | 0), 0x01000193); };
  for (let k = 0; k < outFrames.length; k++) mix(outFrames[k]);
  for (let k = 0; k < outEvents.length; k++) mix(outEvents[k]);
  mix(winner);

  return {
    winner, timeout, ticks, units: metas, frames: outFrames, events: outEvents,
    survivors, squads: squadInfo, ...(leaderEnd ? { leaderEnd } : {}), checksum: h >>> 0,
  };
}

export { EV_STRIDE };
