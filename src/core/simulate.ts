// Deterministische Kampfsimulation.
// Regeln für Determinismus: nur Ganzzahlen, kein Math.random, keine trigonometrischen
// Funktionen, feste Verarbeitungsreihenfolge, eigener Zufallsgenerator mit Seed.

import { formation } from './formation';
import { Rng } from './rng';
import { BANNER_IDS, BANNER_RADIUS, BANNERS, type BannerId } from '../content/effects';
import { archetypeOf } from './archetypes';
import { FIRE_PCT, isBlocked, isWall, PALISADE_HP, speedPctOn, TERRAIN, T_FIRE, T_PLAIN, type TerrainId } from './terrain';
import {
  CELL,
  EV_CLEAVE,
  EV_LOB,
  EV_MELEE,
  EV_SHOT,
  EV_STRIDE,
  EV_WALL,
  type SquadPlacement,
  FIELD,
  GRID,
  MAX_TICKS,
  MOVE_ORDERS,
  PATH_MAX_POINTS,
  PROJ_CODES,
  SCALE,
  type BattleResult,
  type BattleSetup,
  type Side,
  type SquadStats,
  type UnitMeta,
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

// Befehlscodes (Index in MOVE_ORDERS).
const MO_ADVANCE = 0,
  MO_HOLD = 1,
  MO_WAIT = 2,
  MO_DISTANCE = 3,
  MO_FLANK = 4;
/** Flanke: so nah am Rand gilt die Seitwärtsbewegung als beendet. */
const FLANK_EDGE = 1200;
/** Flanke: Feinde so nah unterbrechen das Umgehen sofort. */
const FLANK_ABORT = 3500;
/** Flanke: Höchstdauer des Umgehens in Ticks (15 s). */
const FLANK_MAX = 300;
/** Gezeichneter Flankenweg: Höchstdauer in Ticks (30 s). */
const PATH_MAX = 600;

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
  /** Palisadenzelle, auf die der Wurf zielt (-1 = keine). */
  wall?: number;
}

/** Feste Boni eines Trupps (Anführer, Rivale) in die Werte einrechnen. */
function modDef(d: UnitDef, sq: SquadPlacement): UnitDef {
  if (!sq.armorAdd && !sq.speedPct && !sq.rangeAdd && !sq.cdPct && !sq.chargePct && !sq.splashPct) return d;
  const ranged = d.projectile !== 'none';
  return {
    ...d,
    armor: d.armor + (sq.armorAdd ?? 0),
    speed: idiv(d.speed * (100 + (sq.speedPct ?? 0)), 100),
    range: ranged ? d.range + (sq.rangeAdd ?? 0) : d.range,
    cooldown: Math.max(1, idiv(d.cooldown * (100 - (sq.cdPct ?? 0)), 100)),
    charge: d.charge ? idiv(d.charge * (100 + (sq.chargePct ?? 0)), 100) : 0,
    splash: idiv(d.splash * (100 + (sq.splashPct ?? 0)), 100),
  };
}

const B = (id: BannerId) => BANNER_IDS.indexOf(id);
const BN_WOLKE = B('wolkenschild'),
  BN_EISEN = B('eiserne_linie'),
  BN_PFAHL = B('pfahlwall'),
  BN_FALKE = B('falkenauge');
const BN_STURM = B('sturmbanner'),
  BN_BLUT = B('blutbanner'),
  BN_RABE = B('rabenbanner'),
  BN_WETTER = B('wetterfahne');
const BN_TROMMEL = B('kriegstrommel'),
  BN_SCHRECK = B('schreckensbanner'),
  BN_RACHE = B('rache'),
  BN_FELDSCHER = B('feldscher');
const BN_ROST = B('rostbanner'),
  BN_WOLF = B('wolfsbanner'),
  BN_MAUER = B('mauerbanner'),
  BN_FLUCH = B('fluchbanner');
const BN_BOLLWERK = B('bollwerk'),
  BN_HACKBEIL = B('hackbeil'),
  BN_SPEERWALD = B('speerwald'),
  BN_LANGBOGEN = B('langbogen'),
  BN_BOLZEN = B('bolzenbanner');
const BN_JAGD = B('jagdbanner'),
  BN_LANZE = B('lanzenbanner'),
  BN_STEPPE = B('steppenbanner'),
  BN_BELAGERUNG = B('belagerungsbanner');
/** Truppart, für die ein Banner gilt (Index in BANNER_IDS → Archetyp-Kennung oder leer). */
const BANNER_ARCH = BANNER_IDS.map((id) => BANNERS[id].arch ?? '');

export function simulate(setup: BattleSetup): BattleResult {
  const rng = new Rng(setup.seed);
  const terrain: TerrainId[] | undefined = setup.terrain ? [...setup.terrain] : undefined;
  const cond = setup.condition;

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
  const ordMove: number[] = [];
  const waitTicks: number[] = [];
  const flankEdge: number[] = [];
  /** Gezeichneter Flankenweg je Trupp (Versatz in Milli-Feldern) oder null. */
  const sqPath: (number[] | null)[] = [];
  /** Am Ende des gezeichneten Wegs stehen bleiben und halten. */
  const sqPathHold: number[] = [];
  const sqSide: Side[] = [];
  /** Anführer je Trupp: 0 = nein, 1 = darf nicht fallen, 2 = flieht bei halbem Leben. */
  const sqLeader: number[] = [];
  /** Getragenes Banner je Trupp (Index in BANNER_IDS, -1 = keins). */
  const sqBanner: number[] = [];
  const sqAura: number[] = [];
  const sqDef: UnitDef[] = [];
  /** Archetyp-Kennung je Trupp (für Banner einzelner Trupparten). */
  const sqArch: string[] = [];
  const sqHeavy: number[] = [];
  const arriveT: number[] = [];

  let squadIndex = 0;
  // Trupps beider Seiten abwechselnd anlegen, damit keine Seite systematisch zuerst handelt.
  const maxSquads = Math.max(setup.sides[0].length, setup.sides[1].length);
  for (let s = 0; s < maxSquads; s++) {
    for (const side of [0, 1] as Side[]) {
      const sq = setup.sides[side][s];
      if (!sq) continue;
      const def = modDef(unitDef(sq.unit), sq);
      const full = def.squadSize;
      const n = sq.hp ? Math.min(full, sq.hp.length) : full;
      if (n <= 0) continue;
      const vet = 100 + (sq.vet ?? 0);
      const dvet = vet + (sq.dmgPct ?? 0);
      const hp = idiv(def.hp * (vet + (sq.hpPct ?? 0)), 100);
      const pos = formation(n, sq.cx, sq.cy);
      squadInfo.push({
        side,
        unit: sq.unit,
        size: n,
        lost: 0,
        dealt: 0,
        taken: 0,
        kills: 0,
        ...(sq.id !== undefined ? { id: sq.id } : {}),
        ...(sq.banner ? { banner: sq.banner } : {}),
        ...(sq.arrive ? { arrive: sq.arrive } : {}),
        ...(sq.orders ? { orders: sq.orders } : {}),
      });
      sqSide.push(side);
      {
        const p = sq.orders?.move === 'flanke' ? sq.orders.path : undefined;
        const len = p ? Math.min(p.length, PATH_MAX_POINTS * 2) & ~1 : 0;
        sqPath.push(len >= 2 ? p!.slice(0, len).map((v) => Math.max(-FIELD_MAX, Math.min(FIELD_MAX, Math.trunc(v) || 0))) : null);
        sqPathHold.push(len >= 2 && sq.orders?.pathHold ? 1 : 0);
      }
      sqLeader.push(sq.leader === 'hold' ? 1 : sq.leader === 'flee' ? 2 : 0);
      sqBanner.push(sq.banner ? BANNER_IDS.indexOf(sq.banner) : -1);
      sqAura.push(Math.max(0, Math.trunc(sq.auraDmgPct ?? 0)));
      sqDef.push(def);
      sqArch.push(archetypeOf(sq.unit)?.id ?? '');
      sqHeavy.push(sq.unit.armor === 'schwer' ? 1 : 0);
      const o = sq.orders;
      const oM = o ? Math.max(0, MOVE_ORDERS.indexOf(o.move)) : MO_ADVANCE;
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
        ordMove.push(oM);
        waitTicks.push(oW);
        flankEdge.push(edge);
        arriveT.push(sq.arrive ?? 0);
      }
      squadIndex++;
    }
  }

  const n = metas.length;
  const nSq = squadIndex;
  const sqCx = new Int32Array(nSq);
  const sqCy = new Int32Array(nSq);
  const sqCnt = new Int32Array(nSq);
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
  const pathIdx = new Int32Array(n);
  const flankTicks = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (arriveT[i] > 0) alive[i] = 0;
    retarget[i] = 0;
    cd[i] = rng.int(Math.max(1, defs[i].cooldown >> 1)); // leicht versetzte erste Angriffe
  }

  const frames = new Int32Array((MAX_TICKS + 1) * n * 3);

  // ---------- Bedingungen und Banner: Werte je Trupp, jeden Tick neu ----------
  const mDmg = new Int32Array(nSq);
  const mDmgR = new Int32Array(nSq);
  const mDmgM = new Int32Array(nSq);
  const mTaken = new Int32Array(nSq).fill(100);
  const mRTaken = new Int32Array(nSq).fill(100);
  const mArmor = new Int32Array(nSq);
  const mSpeed = new Int32Array(nSq).fill(100);
  const mRange = new Int32Array(nSq);
  const mRangeCap = new Int32Array(nSq);
  const mCd = new Int32Array(nSq).fill(100);
  const mCharge = new Int32Array(nSq);
  const mVsR = new Int32Array(nSq);
  const mNoCharge = new Uint8Array(nSq);
  const mHeal = new Uint8Array(nSq);
  const noCond = new Uint8Array(nSq);
  const racheOn = new Uint8Array(nSq);
  const carriers: number[] = [];
  for (let q = 0; q < nSq; q++) if (sqBanner[q] >= 0) carriers.push(q);
  const auraSq: number[] = [];
  for (let q = 0; q < nSq; q++) if (sqAura[q] > 0) auraSq.push(q);
  const sqAliveN = new Int32Array(nSq);
  for (let i = 0; i < n; i++) sqAliveN[squadOf[i]]++;
  const anyArrive = arriveT.some((v) => v > 0);
  const R2 = BANNER_RADIUS * BANNER_RADIUS;
  const near = (a: number, b: number) => {
    const dx = sqCx[a] - sqCx[b];
    const dy = sqCy[a] - sqCy[b];
    return dx * dx + dy * dy <= R2;
  };

  // ---------- Sperren: Fluss und Palisade ----------
  const colOf = (x: number) => Math.min(GRID - 1, Math.max(0, idiv(x, CELL_MILLI)));
  const rowOf = (y: number) => Math.min(GRID - 1, Math.max(0, idiv(y, CELL_MILLI)));
  const blockedAt = (x: number, y: number) => terrain !== undefined && isBlocked(terrain[rowOf(y) * GRID + colOf(x)]);
  const barrierRows: number[] = [];
  const palRows: number[] = [];
  if (terrain) {
    for (let r = 0; r < GRID; r++) {
      let b = false;
      let p = false;
      for (let x = 0; x < GRID; x++) {
        const tt = terrain[r * GRID + x];
        if (isBlocked(tt)) b = true;
        if (isWall(tt)) p = true;
      }
      if (b) barrierRows.push(r);
      if (p) palRows.push(r);
    }
  }
  const wallHp = new Int32Array(GRID * GRID).fill(PALISADE_HP);
  const hasFire = !!terrain && terrain.includes(T_FIRE);
  /** Steht `v` für den Schützen `a` hinter einer heilen Palisade? Gibt die Zelle zurück, sonst -1. */
  const covered = (a: number, v: number): number => {
    for (const r of palRows) {
      if (rowOf(ys[v]) < r && rowOf(ys[a]) > r) {
        const c = r * GRID + colOf(xs[v]);
        if (isWall(terrain![c])) return c;
      }
    }
    return -1;
  };
  /** Wegpunkt durch die nächste Lücke, wenn der gerade Weg (noch `need` weit) eine Sperre kreuzt; sonst null. */
  const route = (x: number, y: number, tx: number, ty: number, need: number, dist: number): [number, number] | null => {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const r of barrierRows) {
      const top = r * CELL_MILLI;
      const bot = top + CELL_MILLI;
      const before = y < top ? -1 : y >= bot ? 1 : 0;
      let after = ty < top ? -1 : ty >= bot ? 1 : 0;
      if (after === 0) after = -before;
      if (before === after || after === 0) continue;
      const rowD = before === 0 ? 0 : Math.abs((before < 0 ? top : bot) - y);
      if (rowD >= bestD) continue;
      if (before !== 0) {
        // Kommt der Trupp gar nicht bis an die Sperre (Schützen), braucht er keinen Umweg.
        const edgeDist = idiv(dist * rowD, Math.max(1, Math.abs(ty - y)));
        if (need < edgeDist) continue;
        // Kreuzt der gerade Weg die Reihe in einer Lücke, geht er direkt.
        const mid = top + (CELL_MILLI >> 1);
        const xc = x + idiv((tx - x) * (mid - y), ty - y || 1);
        if (!blockedAt(xc - 350, mid) && !blockedAt(xc + 350, mid) && !blockedAt(xc, mid)) continue;
      }
      // beste Lücke: kurzer Weg vom Trupp über die Lücke zum Ziel
      let gx = -1;
      let gScore = Infinity;
      for (let c = 0; c < GRID; c++) {
        if (isBlocked(terrain![r * GRID + c])) continue;
        const cx = c * CELL_MILLI + (CELL_MILLI >> 1);
        const sc = Math.abs(cx - x) + Math.abs(cx - tx);
        if (sc < gScore) {
          gScore = sc;
          gx = cx;
        }
      }
      if (gx < 0) continue;
      const beyond = after < 0 ? top - 700 : bot + 700;
      const approach = before < 0 ? top - 700 : bot + 700;
      best = before === 0 || Math.abs(x - gx) <= 450 ? [gx, beyond] : [gx, approach];
      bestD = rowD;
    }
    return best;
  };
  const prevX = new Int32Array(n);
  const prevY = new Int32Array(n);

  const computeMods = () => {
    for (let q = 0; q < nSq; q++) {
      mDmg[q] = racheOn[q] ? 35 : 0;
      mDmgR[q] = 0;
      mDmgM[q] = 0;
      mTaken[q] = 100;
      mRTaken[q] = 100;
      mArmor[q] = 0;
      mSpeed[q] = 100;
      mRange[q] = 0;
      mRangeCap[q] = 0;
      mCd[q] = 100;
      mCharge[q] = 0;
      mVsR[q] = 0;
      mNoCharge[q] = 0;
      mHeal[q] = 0;
      noCond[q] = 0;
    }
    // Heldentrupp mit Nähe-Bonus: eigene Trupps im Umkreis machen mehr Schaden
    for (const c of auraSq) {
      if (!sqCnt[c]) continue;
      for (let q = 0; q < nSq; q++) if (sqCnt[q] && sqSide[q] === sqSide[c] && near(q, c)) mDmg[q] += sqAura[c];
    }
    for (const c of carriers) {
      if (!sqCnt[c]) continue;
      const b = sqBanner[c];
      for (let q = 0; q < nSq; q++) {
        if (!sqCnt[q] || !near(q, c)) continue;
        if (sqSide[q] !== sqSide[c]) {
          if (b === BN_RABE) mDmg[q] -= 30;
          else if (b === BN_SCHRECK) {
            mSpeed[q] -= 30;
            mCd[q] += 15;
          } else if (b === BN_ROST) mArmor[q] -= 2;
          else if (b === BN_FLUCH) mTaken[q] += 20;
          continue;
        }
        if (BANNER_ARCH[b] && BANNER_ARCH[b] !== sqArch[q]) continue;
        switch (b) {
          case BN_WOLKE:
            mRTaken[q] -= 35;
            break;
          case BN_EISEN:
            mArmor[q] += 2;
            break;
          case BN_PFAHL:
            mVsR[q] += 75;
            break;
          case BN_FALKE:
            if (sqDef[q].projectile !== 'none') mRange[q] += 1500;
            mDmg[q] += 10;
            break;
          case BN_STURM:
            mSpeed[q] += 20;
            mDmgM[q] += 10;
            break;
          case BN_BLUT:
            mDmg[q] += 20;
            break;
          case BN_WETTER:
            noCond[q] = 1;
            break;
          case BN_TROMMEL:
            mCd[q] -= 20;
            break;
          case BN_FELDSCHER:
            mHeal[q] = 1;
            break;
          case BN_WOLF:
            if (sqDef[q].base === 'reiter') {
              mSpeed[q] += 25;
              mDmg[q] += 15;
            }
            break;
          case BN_MAUER:
            if (sqDef[q].base === 'fuss') {
              mArmor[q] += 3;
              mSpeed[q] -= 10;
            }
            break;
          // Banner einzelner Trupparten (Prüfung der Truppart oben)
          case BN_BOLLWERK:
            mArmor[q] += 3;
            mRTaken[q] -= 25;
            break;
          case BN_HACKBEIL:
            mDmg[q] += 30;
            mSpeed[q] += 10;
            break;
          case BN_SPEERWALD:
            mVsR[q] += 100;
            mArmor[q] += 1;
            break;
          case BN_LANGBOGEN:
            mRange[q] += 2000;
            mDmg[q] += 15;
            break;
          case BN_BOLZEN:
            mCd[q] -= 30;
            break;
          case BN_JAGD:
            mSpeed[q] += 30;
            mDmg[q] += 20;
            break;
          case BN_LANZE:
            mDmg[q] += 25;
            mArmor[q] += 2;
            break;
          case BN_STEPPE:
            mSpeed[q] += 20;
            mRange[q] += 1500;
            break;
          case BN_BELAGERUNG:
            mDmg[q] += 25;
            mCd[q] -= 20;
            break;
          default:
            break;
        }
      }
    }
    if (!cond) return;
    for (let q = 0; q < nSq; q++) {
      if (!sqCnt[q] || noCond[q]) continue;
      const d = sqDef[q];
      const foot = d.base === 'fuss';
      const rider = d.base === 'reiter';
      const ranged = d.projectile !== 'none';
      switch (cond) {
        case 'regen':
          mDmgR[q] -= 25;
          break;
        case 'nebel':
          if (ranged) mRangeCap[q] = 4000;
          break;
        case 'nacht':
          if (ranged) mRange[q] -= 2000;
          break;
        case 'glutsommer':
          if (foot) mSpeed[q] -= sqHeavy[q] ? 25 : 15;
          break;
        case 'frost':
          if (foot) {
            mSpeed[q] -= 15;
            mDmg[q] -= 10;
          }
          break;
        case 'schlamm':
          if (rider) {
            mSpeed[q] -= 30;
            mNoCharge[q] = 1;
          }
          break;
        case 'glatteis':
          if (rider || d.base === 'geraet') mNoCharge[q] = 1;
          if (rider) mDmgM[q] -= 15;
          break;
        case 'staubsturm':
          // Sand in den Augen: Schützen treffen schlechter und sehen nicht so weit.
          if (ranged) {
            mDmgR[q] -= 15;
            mRange[q] -= 1000;
          }
          break;
      }
    }
  };
  /** Reichweite eines Schützen mit Gelände, Bannern und Bedingung. */
  const rangeOf = (q: number, r: number, pct: number, minR: number): number => {
    let v = Math.max(1000, idiv((r + mRange[q]) * pct, 100));
    if (mRangeCap[q]) v = Math.min(v, Math.max(mRangeCap[q], minR + 1500));
    return v;
  };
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
    if (melee && defs[victim].melee) {
      sqMelee[squadOf[victim]] = 1;
      sqEngaged[squadOf[victim]] = 1;
    }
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

  /** Rüstung ist reine Verteidigung: jeder Treffer verliert 2 je Rüstungspunkt, mindestens ein Fünftel bleibt.
   *  Ein Reiterhieb zählt wie drei Fußhiebe (3 Reiter = 9 Krieger), daher bremst Rüstung ihn dreifach. */
  const computeDamage = (attacker: number, victim: number, base: number, ranged: boolean): number => {
    const vdef = defs[victim];
    const adef = defs[attacker];
    const aq = squadOf[attacker];
    const vq = squadOf[victim];
    let bonus = (!ranged && adef.melee ? adef.melee.bonusVs : adef.bonusVs)[vdef.base] ?? 100;
    if (vdef.base === 'reiter') bonus += mVsR[aq];
    const variance = 90 + rng.int(21);
    const raw = idiv(idiv(base * bonus, 100) * variance, 100);
    let dmg = Math.max(idiv(raw, 5) + 1, raw - Math.max(0, vdef.armor + mArmor[vq]) * (adef.base === 'reiter' ? 3 : 2));
    const tv = TERRAIN[terrainAt(xs[victim], ys[victim])];
    if (ranged) {
      dmg = idiv(idiv(idiv(dmg * tv.rangedTaken, 100) * vdef.rangedTakenPct, 100) * mRTaken[vq], 100);
      if (palRows.length && covered(attacker, victim) >= 0) dmg = idiv(dmg, 2);
    } else dmg = idiv(dmg * tv.meleeTaken, 100);
    if (mTaken[vq] !== 100) dmg = idiv(dmg * mTaken[vq], 100);
    return Math.max(1, dmg);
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
        if (d2 < bestD) {
          bestD = d2;
          best = j;
        }
      }
      target[i] = best;
      retarget[i] = 6 + (i % 4);
      return;
    }
    let best = -1;
    let bestD = Infinity;
    let bestFar = -1;
    let bestFarD = Infinity;
    const minR2 = def.minRange * def.minRange;
    for (let j = 0; j < n; j++) {
      if (!alive[j] || sides[j] === sides[i]) continue;
      const dx = xs[j] - xs[i];
      const dy = ys[j] - ys[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = j;
      }
      if (minR2 > 0 && d2 >= minR2 && d2 < bestFarD) {
        bestFarD = d2;
        bestFar = j;
      }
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
  let leaderEnd: BattleResult['leaderEnd'];
  const hasLeader = sqLeader.some((v) => v > 0);
  const sqUnits: number[][] = Array.from({ length: nSq }, () => []);
  for (let i = 0; i < n; i++) sqUnits[squadOf[i]].push(i);
  const leaderStart = sqUnits.map((us) => us.reduce((sum, i) => sum + hps[i], 0));

  for (t = 1; t <= MAX_TICKS; t++) {
    dmgAcc.fill(0);
    if (anyArrive)
      for (let i = 0; i < n; i++)
        if (arriveT[i] === t) {
          alive[i] = 1;
          retarget[i] = 0;
        }
    if (barrierRows.length)
      for (let i = 0; i < n; i++) {
        prevX[i] = xs[i];
        prevY[i] = ys[i];
      }
    // Kein Feind mehr näher als 1 Feld: Trupp greift wieder zur Fernkampfwaffe.
    for (let q = 0; q < squadIndex; q++) {
      if (!sqEngaged[q]) sqMelee[q] = 0;
      sqEngaged[q] = 0;
    }

    // Schwerpunkte der Trupps
    sqCx.fill(0);
    sqCy.fill(0);
    sqCnt.fill(0);
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const q = squadOf[i];
      sqCx[q] += xs[i];
      sqCy[q] += ys[i];
      sqCnt[q]++;
    }
    for (let q = 0; q < nSq; q++) {
      if (!sqCnt[q]) continue;
      sqCx[q] = idiv(sqCx[q], sqCnt[q]);
      sqCy[q] = idiv(sqCy[q], sqCnt[q]);
    }
    computeMods();
    if (t % 20 === 0) {
      for (let i = 0; i < n; i++) {
        if (alive[i] && mHeal[squadOf[i]] && hps[i] < maxHps[i])
          hps[i] = Math.min(maxHps[i], hps[i] + Math.max(1, idiv(maxHps[i] * 50, 1000)));
      }
    }

    // ---------- Phase A: Ziele, Bewegung, Angriffe einplanen ----------
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const def = defs[i];
      if (cd[i] > 0) cd[i]--;
      retarget[i]--;
      const close = def.melee !== null && sqMelee[squadOf[i]] === 1;
      if (close !== (wasClose[i] === 1)) {
        wasClose[i] = close ? 1 : 0;
        retarget[i] = 0;
      }
      const myQ = squadOf[i];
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
        ? rangeOf(myQ, atk.range, here.rangePct, def.minRange) + defs[tg].radius
        : atk.range + def.radius + defs[tg].radius;
      const minRange = close ? 0 : def.minRange;
      const inRange = dist <= reach && dist >= minRange;

      if (inRange && cd[i] === 0) {
        cd[i] = Math.max(1, idiv(atk.cooldown * mCd[myQ], 100));
        let base = close ? idiv(atk.damage * vets[i], 100) : dmgs[i];
        const charged = atk.charge > 0 && moveTicks[i] >= CHARGE_TICKS && !here.noCharge && !mNoCharge[myQ];
        if (charged) base = idiv(base * idiv(atk.charge * (100 + mCharge[myQ]), 100), 100);
        const pct = 100 + mDmg[myQ] + (ranged ? mDmgR[myQ] : mDmgM[myQ]);
        if (pct !== 100) base = Math.max(1, idiv(base * pct, 100));
        moveTicks[i] = 0;
        if (!ranged) {
          const area = charged && atk.weapon.breakthrough ? atk.weapon.breakthrough : atk.splash;
          if (area > 0) {
            events.push(t, i, EV_CLEAVE, xs[tg], ys[tg], t);
            pending.push({
              arrive: t,
              attacker: i,
              target: -1,
              x: xs[tg],
              y: ys[tg],
              dmg: base,
              splash: area,
              pierce: 0,
              dx: 0,
              dy: 0,
              len: 1,
              side: sides[i],
              ranged: false,
            });
          } else {
            events.push(t, i, EV_MELEE, xs[tg], ys[tg], t);
            hit(i, tg, computeDamage(i, tg, base, false), true);
          }
        } else {
          const flight = Math.max(1, Math.ceil(dist / def.projSpeed));
          const code = PROJ_CODES.indexOf(def.projectile);
          const pierce = def.weapon.pierce ?? 0;
          if (def.splash > 0 || pierce > 0) {
            // Steinschleudern zielen auf die Palisade, hinter der ihr Ziel Deckung hat.
            let px = xs[tg];
            let py = ys[tg];
            let wall = -1;
            if (def.splash > 0 && def.base === 'geraet' && palRows.length) {
              wall = covered(i, tg);
              if (wall >= 0) {
                px = (wall % GRID) * CELL_MILLI + (CELL_MILLI >> 1);
                py = idiv(wall, GRID) * CELL_MILLI + (CELL_MILLI >> 1);
              }
            }
            events.push(t, i, EV_LOB + code, px, py, t + flight);
            pending.push({
              arrive: t + flight,
              attacker: i,
              target: -1,
              x: px,
              y: py,
              dmg: base,
              splash: def.splash,
              pierce,
              dx,
              dy,
              len: Math.max(1, dist),
              side: sides[i],
              ranged: true,
              wall,
            });
          } else {
            events.push(t, i, EV_SHOT + code, tg, -1, t + flight);
            pending.push({
              arrive: t + flight,
              attacker: i,
              target: tg,
              x: 0,
              y: 0,
              dmg: base,
              splash: 0,
              pierce: 0,
              dx: 0,
              dy: 0,
              len: 1,
              side: sides[i],
              ranged: true,
            });
          }
        }
      }

      // Bewegung
      const terrPct = speedPctOn(terrainAt(xs[i], ys[i]), def.base);
      const speed = Math.max(1, idiv(idiv(def.speed * terrPct, 100) * mSpeed[myQ], 100));
      let mv = close ? MO_ADVANCE : ordMove[i];
      if (mv === MO_WAIT && t > waitTicks[i]) mv = MO_ADVANCE;
      const pth = mv === MO_FLANK ? sqPath[myQ] : null;
      if (pth) {
        // Gezeichneter Weg: Wegpunkt für Wegpunkt, versetzt um den eigenen Startplatz (Formation bleibt).
        if (pathIdx[i] < pth.length) {
          flankTicks[i]++;
          // Mit „Am Ende halten“ läuft der Trupp den Weg zu Ende (schießt bzw. schlägt unterwegs), sonst bricht er bei Feindnähe ab.
          if (flankTicks[i] > PATH_MAX || (!sqPathHold[myQ] && (dist < FLANK_ABORT || inRange))) pathIdx[i] = pth.length;
          else {
            const wx = Math.max(0, Math.min(FIELD_MAX - 1, homeX[i] + pth[pathIdx[i]]));
            const wy = Math.max(0, Math.min(FIELD_MAX - 1, homeY[i] + pth[pathIdx[i] + 1]));
            const ex = wx - xs[i];
            const ey = wy - ys[i];
            const ed = isqrt(ex * ex + ey * ey);
            if (ed <= speed) {
              xs[i] = wx;
              ys[i] = wy;
              pathIdx[i] += 2;
              moveTicks[i]++;
              continue;
            }
            const nx = xs[i] + idiv(ex * speed, ed);
            const ny = ys[i] + idiv(ey * speed, ed);
            if (barrierRows.length && blockedAt(nx, ny)) pathIdx[i] = pth.length;
            else {
              xs[i] = nx;
              ys[i] = ny;
              moveTicks[i]++;
              continue;
            }
          }
        }
        mv = sqPathHold[myQ] ? MO_HOLD : MO_ADVANCE;
      }
      if (mv === MO_FLANK) {
        if (flankPhase[i] < 2) {
          flankTicks[i]++;
          if (dist < FLANK_ABORT || inRange || flankTicks[i] > FLANK_MAX) flankPhase[i] = 2;
        }
        if (flankPhase[i] === 0) {
          const ex = flankEdge[i] - xs[i];
          if (Math.abs(ex) <= speed) {
            xs[i] = flankEdge[i];
            flankPhase[i] = 1;
          } else xs[i] += ex > 0 ? speed : -speed;
          continue;
        }
        if (flankPhase[i] === 1) {
          // Am Rand nach vorn, bis das Ziel etwa auf gleicher Höhe ist.
          if (Math.abs(dy) < 2500 || (barrierRows.length && blockedAt(xs[i], ys[i] + (dy > 0 ? 1200 : -1200)))) flankPhase[i] = 2;
          else {
            ys[i] += dy > 0 ? speed : -speed;
            moveTicks[i]++;
            continue;
          }
        }
        mv = MO_ADVANCE;
      }
      if (mv === MO_HOLD || mv === MO_WAIT) continue;
      const kite = !close && (def.weapon.kite === true || (mv === MO_DISTANCE && ranged));
      let step = 0;
      if (kite && defs[tg].projectile === 'none' && dist < KITE_DIST) {
        step = -speed; // zurückweichen
      } else if (!inRange && dist > 0) {
        if (dist < minRange) {
          step = -Math.min(speed, minRange - dist);
        } else {
          step = Math.min(speed, dist - reach + 1);
          moveTicks[i]++;
        }
      }
      if (step !== 0 && dist > 0) {
        const wp = step > 0 && barrierRows.length ? route(xs[i], ys[i], xs[tg], ys[tg], dist - reach, dist) : null;
        if (wp) {
          const wx = wp[0] - xs[i];
          const wy = wp[1] - ys[i];
          const wd = isqrt(wx * wx + wy * wy);
          if (wd > 0) {
            const st = Math.min(speed, wd);
            xs[i] += idiv(wx * st, wd);
            ys[i] += idiv(wy * st, wd);
          }
        } else {
          xs[i] += idiv(dx * step, dist);
          ys[i] += idiv(dy * step, dist);
        }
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
        if (pr.wall !== undefined && pr.wall >= 0 && terrain && isWall(terrain[pr.wall])) {
          wallHp[pr.wall] -= pr.dmg;
          if (wallHp[pr.wall] <= 0) {
            terrain[pr.wall] = T_PLAIN;
            events.push(t, pr.attacker, EV_WALL, pr.wall, 0, t);
          }
        }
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

    // Brennender Boden: jede Sekunde ein Teil des vollen Lebens.
    if (hasFire && t % 20 === 0)
      for (let i = 0; i < n; i++)
        if (alive[i] && terrainAt(xs[i], ys[i]) === T_FIRE) {
          const f = Math.max(1, idiv(maxHps[i] * FIRE_PCT, 100));
          dmgAcc[i] += f;
          squadInfo[squadOf[i]].taken += f;
        }

    // Schaden gleichzeitig anwenden, damit keine Seite durch die Reihenfolge bevorzugt wird.
    for (let i = 0; i < n; i++) {
      if (!alive[i] || dmgAcc[i] === 0) continue;
      hps[i] -= dmgAcc[i];
      if (hps[i] <= 0) {
        hps[i] = 0;
        alive[i] = 0;
        const dq = squadOf[i];
        squadInfo[dq].lost++;
        if (lastHit[i] >= 0) squadInfo[squadOf[lastHit[i]]].kills++;
        if (--sqAliveN[dq] === 0) {
          // Banner der Rache: fällt ein Trupp im Umkreis, kämpfen die übrigen im Umkreis stärker.
          for (const c of carriers) {
            if (sqBanner[c] !== BN_RACHE || c === dq || sqSide[c] !== sqSide[dq] || sqAliveN[c] <= 0 || !near(dq, c)) continue;
            for (let p = 0; p < nSq; p++) if (sqSide[p] === sqSide[c] && sqCnt[p] && near(p, c)) racheOn[p] = 1;
          }
        }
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
    // Niemand betritt Fluss oder Palisade.
    if (barrierRows.length) {
      for (let i = 0; i < n; i++) {
        if (!alive[i] || !blockedAt(xs[i], ys[i])) continue;
        if (!blockedAt(xs[i], prevY[i])) ys[i] = prevY[i];
        else if (!blockedAt(prevX[i], ys[i])) xs[i] = prevX[i];
        else {
          xs[i] = prevX[i];
          ys[i] = prevY[i];
        }
      }
    }

    record(t);

    // ---------- Siegprüfung ----------
    let a0 = 0;
    let a1 = 0;
    for (let i = 0; i < n; i++) {
      if (!alive[i] && !(arriveT[i] > t)) continue;
      if (sides[i] === 0) a0++;
      else a1++;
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
  for (let q = 0; q < nSq; q++)
    squadInfo[q].endHp = sqUnits[q].map((i) => (alive[i] && hps[i] > 0 ? Math.max(1, idiv(hps[i] * 1000, maxHps[i])) : 0));

  const outFrames = frames.slice(0, (ticks + 1) * n * 3);
  const outEvents = Int32Array.from(events);

  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h = Math.imul(h ^ (v | 0), 0x01000193);
  };
  for (let k = 0; k < outFrames.length; k++) mix(outFrames[k]);
  for (let k = 0; k < outEvents.length; k++) mix(outEvents[k]);
  mix(winner);

  return {
    winner,
    timeout,
    ticks,
    units: metas,
    frames: outFrames,
    events: outEvents,
    survivors,
    squads: squadInfo,
    ...(leaderEnd ? { leaderEnd } : {}),
    checksum: h >>> 0,
  };
}

export { EV_STRIDE };
