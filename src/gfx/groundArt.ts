// Gemalter Boden des Schlachtfelds: ein Bild für das ganze Feld, Gelände weich eingeblendet,
// Hügel mit echtem Relief, Niemandsland zertrampelt. Nur Darstellung, keine Spielregeln.
import Phaser from 'phaser';
import { CELL, ENEMY_ROWS, FIELD, GRID, PLAYER_ROWS } from '../core/types';
import {
  T_BARROW,
  T_CLIFF,
  T_FIRE,
  T_FORD,
  T_FOREST,
  T_HILL,
  T_PALISADE,
  T_RIVER,
  T_RUINS,
  T_SWAMP,
  T_WAGON,
  type TerrainId,
} from '../core/terrain';
import { isAsh, isWet, styleOfRegion, type RegionStyle } from './regionStyle';
import { PX, PY } from './iso';
import { makeNoise } from './mapArt';
import { Rng } from '../core/rng';
import { regionsOf } from '../core/campaign';
import { waveRegion } from '../core/regions';
import type { RunState } from '../core/run';

type Ctx = CanvasRenderingContext2D;
export const GW = FIELD * PX;
export const GH = FIELD * PY;
const NML0 = (Math.max(...ENEMY_ROWS) + 1) * CELL;
const NML1 = Math.min(...PLAYER_ROWS) * CELL;

/** Bodenstil: 0 Grenzmark (Gras), 1 Moor, 2 Asche, 3 Schlachtfeld in der Dämmerung (ohne Spielstand), 4–8 weitere Regionen
 *  (`src/gfx/regionStyle.ts`). */
export type GroundStyle = RegionStyle;

const PAL: Record<GroundStyle, { ground: [number, number][]; mud: number; grass: string[]; litter: number }> = {
  0: {
    ground: [
      [0.2, 0x2a3018],
      [0.45, 0x3c4422],
      [0.65, 0x4e5228],
      [0.85, 0x5e5a32],
    ],
    mud: 0x3a2c1c,
    grass: ['#5e7230', '#76843a', '#4a5c28'],
    litter: 0x22281a,
  },
  1: {
    ground: [
      [0.2, 0x1c2218],
      [0.45, 0x283022],
      [0.65, 0x343a26],
      [0.85, 0x404226],
    ],
    mud: 0x262418,
    grass: ['#3a4628', '#4a5430', '#2e3a22'],
    litter: 0x1a2016,
  },
  2: {
    ground: [
      [0.2, 0x221a16],
      [0.45, 0x30261e],
      [0.65, 0x3e3228],
      [0.85, 0x4c4034],
    ],
    mud: 0x2a1e16,
    grass: ['#4a4030', '#3a3226', '#5a4a34'],
    litter: 0x1e1814,
  },
  3: {
    ground: [
      [0.2, 0x262016],
      [0.45, 0x342c1e],
      [0.65, 0x433826],
      [0.85, 0x52462e],
    ],
    mud: 0x2e2216,
    grass: ['#76703c', '#8a7c42', '#605a32'],
    litter: 0x241e16,
  },
  // Frosthang: gefrorener Boden, Schnee wird darübergelegt
  4: {
    ground: [
      [0.2, 0x2c343a],
      [0.45, 0x3c464c],
      [0.65, 0x4e585c],
      [0.85, 0x60686a],
    ],
    mud: 0x34302a,
    grass: ['#6a7468', '#7a8478', '#58625a'],
    litter: 0x262c30,
  },
  // Totenfelder: grau, ausgelaugt
  5: {
    ground: [
      [0.2, 0x24221c],
      [0.45, 0x332f26],
      [0.65, 0x423d31],
      [0.85, 0x4e4a3c],
    ],
    mud: 0x2a2620,
    grass: ['#5a5a3e', '#6a6648', '#4a4a34'],
    litter: 0x201e18,
  },
  // Sengende Ebene: trockenes, gelbes Gras
  6: {
    ground: [
      [0.2, 0x4a3c1e],
      [0.45, 0x5e4c26],
      [0.65, 0x725e30],
      [0.85, 0x84703a],
    ],
    mud: 0x4a3620,
    grass: ['#b09a50', '#c8ae5a', '#8a7a40'],
    litter: 0x3a2e18,
  },
  // Flussland: sattes Grün
  7: {
    ground: [
      [0.2, 0x1e3018],
      [0.45, 0x2c4220],
      [0.65, 0x3a5228],
      [0.85, 0x4a5e30],
    ],
    mud: 0x302a1a,
    grass: ['#5a8a34', '#6e9a3e', '#46702a'],
    litter: 0x1a2414,
  },
  // Brennender Forst: Asche und Holzkohle
  8: {
    ground: [
      [0.2, 0x1a1410],
      [0.45, 0x261d16],
      [0.65, 0x33281e],
      [0.85, 0x403226],
    ],
    mud: 0x201812,
    grass: ['#4a3a22', '#3a2e1c', '#5a4628'],
    litter: 0x16100c,
  },
};

/** Helligkeit und Farbkraft des Bodens (das Feld soll klar lesbar sein, nicht matschig dunkel). */
const LIFT = 1.3;
const SAT = 1.15;
/** Waldboden: Moos und Laub, deutlich grüner als die Wiese ringsum. */
const FOREST_FLOOR = [34, 50, 22];

const hex = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function ramp(stops: [number, number][], h: number): number[] {
  if (h <= stops[0][0]) return hex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (h <= stops[i][0]) {
      const [h0, c0] = stops[i - 1];
      const [h1, c1] = stops[i];
      return mix(hex(c0), hex(c1), (h - h0) / (h1 - h0));
    }
  }
  return hex(stops[stops.length - 1][1]);
}

/** Bodenstil zum Spielstand: Region der Kampagne oder der Welle, ohne Spielstand Schlachtfeld in der Dämmerung. */
export function groundStyleFor(run: RunState | null | undefined): GroundStyle {
  if (!run) return 3;
  const c = run.campaign;
  if (!c) return styleOfRegion(waveRegion(run.seed, run.wave));
  const R = regionsOf(run)[c.region];
  return R ? styleOfRegion(R) : 3;
}

/** Bildpunkt im Bodenbild -> Welt (Felder). */
const toWorld = (px: number, py: number) => ({ wx: py / PY, wy: FIELD - px / PX });
/** Welt (Felder) -> Bildpunkt im Bodenbild. */
const toPix = (wx: number, wy: number) => ({ x: (FIELD - wy) * PX, y: wx * PY });

/** Schlüssel der gemalten Böden, älteste zuerst. */
const painted: string[] = [];

/** Malt das Bodenbild und gibt seinen Schlüssel zurück (Zwischenspeicher je Stil und Gelände). */
export function paintGround(scene: Phaser.Scene, style: GroundStyle, terrain: TerrainId[] | undefined, seed = 7): string {
  const tkey = terrain ? terrain.join('') : 'none';
  let th = 2166136261;
  for (let i = 0; i < tkey.length; i++) th = Math.imul(th ^ tkey.charCodeAt(i), 16777619);
  const key = `ground_${style}_${(th >>> 0).toString(36)}_${seed}`;
  if (scene.textures.exists(key)) return key;
  // nur die letzten Böden behalten (je Bild bis 10 MB)
  painted.push(key);
  while (painted.length > 3) {
    const old = painted.shift()!;
    if (scene.textures.exists(old)) scene.textures.remove(old);
  }
  const tex = scene.textures.createCanvas(key, GW, GH)!;
  const ctx = tex.getContext();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paint(ctx, style, terrain, seed);
  tex.refresh();
  return key;
}

/** Feines Korn (Erde, Sand) in voller Auflösung über dem weich gemalten Grund: So bleibt der Boden beim Vergrößern scharf. */
function grain(ctx: Ctx, seed: number) {
  const N = 256;
  const tile = document.createElement('canvas');
  tile.width = tile.height = N;
  const c = tile.getContext('2d')!;
  const rng = new Rng(seed * 13 + 1);
  const fl = () => rng.next() / 4294967296;
  for (let k = 0; k < 9000; k++) {
    const light = k % 2 === 0;
    const s = 0.5 + fl() * fl() * 1.3;
    c.fillStyle = light ? `rgba(255,236,200,${0.02 + fl() * 0.06})` : `rgba(0,0,0,${0.03 + fl() * 0.08})`;
    c.beginPath();
    c.ellipse(fl() * N, fl() * N, s * 1.3, s * 0.7, fl() * 3, 0, Math.PI * 2);
    c.fill();
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  // Muster in echten Bildpunkten legen, nicht mitvergrößern
  const k = ctx.getTransform().a;
  ctx.scale(1 / k, 1 / k);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, GW * k, GH * k);
  ctx.restore();
}

function paint(ctx: Ctx, style: GroundStyle, terrain: TerrainId[] | undefined, seed: number) {
  const P = PAL[style];
  const hN = makeNoise(seed * 31 + style);
  const dN = makeNoise(seed * 17 + 5);
  const jN = makeNoise(seed * 7 + 99);
  const at = (cx: number, cy: number) => (terrain && cx >= 0 && cy >= 0 && cx < GRID && cy < GRID ? terrain[cy * GRID + cx] : -1);
  const has = (t: number) => !!terrain && terrain.includes(t as TerrainId);
  /** Weicher Anteil einer Geländeart an einer Stelle (Zellen bilinear, Ränder verrauscht). */
  const weight = (t: number, wx: number, wy: number, jit = 1.05, lo = 0.4, hi = 0.56) => {
    // zwei Wellenlängen: große Buchten und kleine Zacken, damit nirgends eine gerade Zellkante stehen bleibt
    const u = wx / CELL - 0.5 + ((jN(wx / 2.4, wy / 2.4, 2) - 0.5) * 1.5 + (jN(wx * 1.4 + 20, wy * 1.4, 2) - 0.5) * 0.5) * jit;
    const v = wy / CELL - 0.5 + ((jN(wx / 2.4 + 40, wy / 2.4, 2) - 0.5) * 1.5 + (jN(wx * 1.4 + 60, wy * 1.4, 2) - 0.5) * 0.5) * jit;
    const x0 = Math.floor(u),
      y0 = Math.floor(v);
    const fx = u - x0,
      fy = v - y0;
    const I = (cx: number, cy: number) => (at(Math.max(0, Math.min(GRID - 1, cx)), Math.max(0, Math.min(GRID - 1, cy))) === t ? 1 : 0);
    const val =
      I(x0, y0) * (1 - fx) * (1 - fy) + I(x0 + 1, y0) * fx * (1 - fy) + I(x0, y0 + 1) * (1 - fx) * fy + I(x0 + 1, y0 + 1) * fx * fy;
    return sstep(lo, hi, val);
  };
  /** Anteil einer Geländeart ohne harte Schwelle (0…1), Zellen bilinear. */
  const soft = (t: number, wx: number, wy: number) => weight(t, wx, wy, 0.3, 0, 1);
  /** Wasserlauf: Fluss und Furt zusammen, mit leicht geschwungenen Ufern. */
  const stream = (wx: number, wy: number) => {
    const u = wx / CELL - 0.5;
    const v = wy / CELL - 0.5 + (jN(wx / 2.2, wy / 6, 2) - 0.5) * 0.55 + (jN(wx * 1.2, wy, 2) - 0.5) * 0.16;
    const x0 = Math.floor(u),
      y0 = Math.floor(v);
    const fx = u - x0,
      fy = v - y0;
    const I = (cx: number, cy: number) => {
      const q = at(Math.max(0, Math.min(GRID - 1, cx)), Math.max(0, Math.min(GRID - 1, cy)));
      return q === T_RIVER || q === T_FORD ? 1 : 0;
    };
    return I(x0, y0) * (1 - fx) * (1 - fy) + I(x0 + 1, y0) * fx * (1 - fy) + I(x0, y0 + 1) * (1 - fx) * fy + I(x0 + 1, y0 + 1) * fx * fy;
  };
  // Hügel: Mittelpunkt und Größe je zusammenhängendem Block (auf Festungskarten gibt es mehrere)
  const hills: { cx: number; cy: number; r: number }[] = [];
  const seen = new Set<number>();
  for (let c0 = 0; c0 < GRID * GRID; c0++) {
    if (terrain?.[c0] !== T_HILL || seen.has(c0)) continue;
    const todo = [c0];
    seen.add(c0);
    let x0 = GRID,
      y0 = GRID,
      x1 = -1,
      y1 = -1;
    while (todo.length) {
      const c = todo.pop()!;
      const cx = c % GRID,
        cy = Math.floor(c / GRID);
      x0 = Math.min(x0, cx);
      y0 = Math.min(y0, cy);
      x1 = Math.max(x1, cx);
      y1 = Math.max(y1, cy);
      for (const [nx, ny] of [
        [cx - 1, cy],
        [cx + 1, cy],
        [cx, cy - 1],
        [cx, cy + 1],
      ]) {
        const k = ny * GRID + nx;
        if (at(nx, ny) !== T_HILL || seen.has(k)) continue;
        seen.add(k);
        todo.push(k);
      }
    }
    hills.push({ cx: ((x0 + x1 + 1) * CELL) / 2, cy: ((y0 + y1 + 1) * CELL) / 2, r: (Math.max(x1 - x0, y1 - y0) + 1) * CELL * 0.55 });
  }
  /** Der Hügel, in dessen Bereich die Stelle liegt. */
  const hillAt = (wx: number, wy: number) => hills.find((q) => Math.hypot(wx - q.cx, wy - q.cy) < q.r * 1.7);
  const height = (wx: number, wy: number) => {
    let h = hN(wx / 7, wy / 7, 4) * 0.6;
    const hill = hillAt(wx, wy);
    if (hill) {
      // Kuppe: weicher Fuß, steiler Hang, flache Höhe; der Rand folgt dem Rauschen statt einem Kreis
      const d = Math.hypot((wx - hill.cx) / hill.r, (wy - hill.cy) / hill.r) + (jN(wx / 2, wy / 2, 3) - 0.5) * 0.35;
      h += (1 - sstep(0.3, 1.12, d)) * 1.15 + (hN(wx / 1.6, wy / 1.6, 3) - 0.5) * 0.22 * (1 - sstep(0.6, 1.1, d));
    }
    return h;
  };

  // 1. Grundfarbe mit Hangschatten in halber Auflösung (feines Korn kommt darüber, siehe unten)
  const S = 2;
  const sw = Math.ceil(GW / S),
    sh = Math.ceil(GH / S);
  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d')!;
  const img = sctx.createImageData(sw, sh);
  const mud = hex(P.mud);
  const litter = hex(P.litter);
  const deep = [14, 30, 40];
  const ford = [34, 52, 52];
  const earth = [60, 44, 28];
  const ash = isAsh(style);
  const snow = style === 4;
  for (let py = 0; py < sh; py++) {
    for (let px = 0; px < sw; px++) {
      const { wx, wy } = toWorld(px * S, py * S);
      const h = height(wx, wy);
      const e = 0.08;
      // Licht von oben links (hinten auf der Spielerseite), wie bei den Figuren: Hänge nach unten rechts liegen im Schatten
      let shade = (height(wx + e, wy - e) - height(wx - e, wy + e)) * 3.4;
      const hill = hillAt(wx, wy);
      if (hill) {
        // Hang des Hügels deutlich hell bzw. dunkel, damit er als Erhebung zu lesen ist
        const rx = (wx - hill.cx) / hill.r,
          ry = (wy - hill.cy) / hill.r;
        const d = Math.hypot(rx, ry) || 1;
        const band = sstep(0.25, 0.7, d) * (1 - sstep(0.85, 1.15, d + (jN(wx / 2, wy / 2, 3) - 0.5) * 0.35));
        shade += ((ry - rx) / d) * 0.71 * band * 0.34;
      }
      let c = ramp(P.ground, hN(wx / 5 + 9, wy / 5, 3) * 0.6 + h * 0.4);
      // Niemandsland: zertrampelte Erde
      const band = sstep(NML0 - 1.2, NML0 + 0.8, wy) * (1 - sstep(NML1 - 0.8, NML1 + 1.2, wy));
      const trample = band * sstep(0.35, 0.7, dN(wx / 2.5, wy / 2.5, 3) * 0.7 + 0.35);
      c = mix(c, mud, trample * 0.75);
      // Gelände weich einblenden
      if (terrain) {
        const wf = has(T_FOREST) ? weight(T_FOREST, wx, wy) : 0;
        if (wf) c = mix(c, mix(mix(litter, FOREST_FLOOR, 0.6), [44, 34, 20], dN(wx * 2, wy * 2, 2) * 0.5), wf * 0.9);
        const ws = has(T_SWAMP) ? weight(T_SWAMP, wx, wy) : 0;
        if (ws) {
          // nasser, dunkler Saum, dann Morast mit Grasinseln und trüben Tümpeln
          const pool = sstep(0.46, 0.55, dN(wx * 1.3 + 20, wy * 1.3, 3)) * sstep(0.35, 0.9, ws);
          const shore = sstep(0.4, 0.46, dN(wx * 1.3 + 20, wy * 1.3, 3)) * (1 - pool);
          c = mix(c, mix(mix([42, 48, 30], [26, 26, 18], shore * 0.7), [34, 42, 34], pool), ws * 0.95);
        }
        const wr = has(T_RUINS) ? weight(T_RUINS, wx, wy) : 0;
        if (wr) {
          const sx = (wy * 3.1) % 1,
            sy = (wx * 2.4 + (Math.floor(wy * 3.1) % 2) * 0.5) % 1;
          const mortar = sx < 0.1 || sy < 0.12 ? 1 : 0;
          // zum Rand hin fehlen immer mehr Platten, dort wächst Gras durch
          const missing = dN(wx * 1.7, wy * 1.7 + 50, 2) < 0.36 + (1 - weight(T_RUINS, wx, wy, 1.05, 0.45, 0.95)) * 0.3 ? 1 : 0;
          const stone = mix([88, 84, 76], [66, 62, 58], dN(Math.floor(wx * 2.4), Math.floor(wy * 3.1), 1));
          c = mix(c, missing ? mix(c, [52, 46, 36], 0.4) : mortar ? mix(c, [30, 26, 22], 0.7) : mix(c, stone, 0.82), wr);
        }
        const wet = has(T_RIVER) || has(T_FORD) ? stream(wx, wy) : 0;
        if (wet > 0.05) {
          // Fluss und Furt sind ein Gewässer; an der Furt wird es allmählich flach und kiesig
          const flat = has(T_FORD) ? sstep(0.2, 0.75, soft(T_FORD, wx, wy)) : 0;
          const inWater = sstep(0.42, 0.56, wet);
          const wv = inWater * (1 - flat);
          const wd = inWater * flat;
          const flow = dN(wx * 0.6, wy * 3, 2);
          const deepC = mix(deep, [30, 60, 70], sstep(0.55, 0.75, flow) * 0.6);
          c = mix(c, deepC, wv);
          c = mix(c, mix(ford, [74, 74, 62], sstep(0.45, 0.65, dN(wx * 3, wy * 3, 3)) * 0.8), wd);
          // nasse, dunkle Ufer
          const bank = sstep(0.18, 0.4, wet) * (1 - inWater);
          c = mix(c, [22, 20, 14], bank * 0.7);
        }
        const wp = has(T_PALISADE) || has(T_WAGON) ? Math.max(weight(T_PALISADE, wx, wy, 0.15), weight(T_WAGON, wx, wy, 0.15)) : 0;
        if (wp) c = mix(c, mix(earth, [40, 30, 20], dN(wx * 3, wy * 3, 2)), wp * 0.8);
        // Felswand der Schlucht: grauer Fels mit dunklen Spalten
        const wc = has(T_CLIFF) ? weight(T_CLIFF, wx, wy, 0.22, 0.3, 0.55) : 0;
        if (wc) {
          const rock = mix([96, 94, 90], [58, 56, 54], dN(wx * 2.2, wy * 2.2, 3));
          const crack = sstep(0.62, 0.68, dN(wx * 3.5 + 11, wy * 3.5, 2));
          c = mix(c, mix(rock, [20, 18, 16], crack * 0.7), wc);
        }
        // Grabhügel: grasbewachsene Erdhügel
        const wb = has(T_BARROW) ? weight(T_BARROW, wx, wy, 0.12, 0.2, 0.75) : 0;
        if (wb) {
          // gewölbt: oben links hell, unten rechts dunkel, dazu Grasflecken
          const u = (wx / CELL) % 1,
            v = (wy / CELL) % 1;
          const lit = Math.max(-1, Math.min(1, (0.5 - u + (v - 0.5)) * 1.6));
          const base = mix([78, 72, 46], [60, 70, 38], dN(wx * 3, wy * 3, 2));
          const rim = sstep(0.2, 0.45, wb) * (1 - sstep(0.45, 0.7, wb));
          c = mix(c, mix(base, lit > 0 ? [116, 108, 74] : [34, 30, 20], Math.abs(lit) * 0.5), wb * 0.9);
          c = mix(c, [26, 22, 16], rim * 0.35);
        }
        // Brennender Boden: Holzkohle mit Glutnestern
        const wfi = has(T_FIRE) ? weight(T_FIRE, wx, wy, 0.25, 0.3, 0.6) : 0;
        if (wfi) {
          const glow = sstep(0.58, 0.7, dN(wx * 2.5 + 30, wy * 2.5, 2));
          c = mix(c, mix([24, 16, 12], [230, 90, 20], glow), wfi);
        }
      }
      if (hill) {
        const d = Math.hypot((wx - hill.cx) / hill.r, (wy - hill.cy) / hill.r);
        const top = 1 - sstep(0.25, 0.95, d);
        c = mix(c, ash ? [100, 86, 70] : snow ? [170, 180, 190] : style === 6 ? [140, 120, 70] : [96, 98, 54], top * 0.42);
        // Schlagschatten am Fuß, unten rechts
        const ds = Math.hypot((wx - hill.cx - hill.r * 0.2) / hill.r, (wy - hill.cy + hill.r * 0.2) / hill.r);
        c = mix(c, [16, 14, 12], (1 - sstep(0.75, 1.15, ds)) * sstep(0.85, 1.1, d) * 0.45);
      }
      if (snow) {
        // Schneedecke in Flecken, im zertrampelten Niemandsland dünner, auf dem Wasser keine
        const cover =
          sstep(0.4, 0.56, hN(wx / 2 + 13, wy / 2, 3)) *
          (1 - band * 0.6) *
          (1 - (terrain && has(T_CLIFF) ? weight(T_CLIFF, wx, wy) : 0) * 0.5) *
          (1 - (has(T_RUINS) ? weight(T_RUINS, wx, wy) : 0) * 0.65) *
          (1 - (has(T_RIVER) ? sstep(0.3, 0.5, stream(wx, wy)) : 0));
        c = mix(c, [168, 178, 190], cover * 0.85);
      }
      if (ash) {
        const crack = sstep(0.495, 0.5, dN(wx * 0.9, wy * 0.9, 3)) * (1 - sstep(0.5, 0.506, dN(wx * 0.9, wy * 0.9, 3)));
        c = mix(c, style === 8 ? [190, 80, 20] : [150, 50, 14], crack * 0.6 * (1 - band * 0.5));
      }
      const grain = (dN(wx * 6, wy * 6, 2) - 0.5) * 0.22;
      const k = Math.max(0.55, Math.min(1.45, 1 + shade + grain)) * LIFT;
      // etwas kräftigere Farben, damit Geländearten sich abheben
      const avg = (c[0] + c[1] + c[2]) / 3;
      c = [avg + (c[0] - avg) * SAT, avg + (c[1] - avg) * SAT, avg + (c[2] - avg) * SAT];
      const o = (py * sw + px) * 4;
      img.data[o] = Math.max(0, Math.min(255, c[0] * k));
      img.data[o + 1] = Math.max(0, Math.min(255, c[1] * k));
      img.data[o + 2] = Math.max(0, Math.min(255, c[2] * k));
      img.data[o + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, 0, 0, GW, GH);
  grain(ctx, seed);

  // 2. Kleinkram in voller Auflösung
  const rng = new Rng(seed * 101 + style);
  const fl = () => rng.next() / 4294967296;
  const R = (n: number) => rng.int(n);
  const wAt = (t: number, x: number, y: number) => {
    const { wx, wy } = toWorld(x, y);
    return terrain && has(t) ? weight(t, wx, wy) : 0;
  };
  const inBand = (x: number) => {
    const wy = toWorld(x, 0).wy;
    return wy >= NML0 - 0.5 && wy < NML1 + 0.5;
  };
  const blocked = (x: number, y: number) =>
    wAt(T_RIVER, x, y) > 0.3 ||
    wAt(T_FORD, x, y) > 0.3 ||
    wAt(T_SWAMP, x, y) > 0.5 ||
    wAt(T_RUINS, x, y) > 0.5 ||
    wAt(T_CLIFF, x, y) > 0.3 ||
    wAt(T_FIRE, x, y) > 0.3;

  // Fahrspuren und Hufabdrücke im Niemandsland (quer über das Feld, in der Tiefe)
  for (let k = 0; k < 5; k++) {
    let y = 20 + R(GH - 40);
    const x0 = toPix(0, NML1 + 1).x,
      x1 = toPix(0, NML0 - 1).x;
    ctx.strokeStyle = 'rgba(14,10,6,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    for (let x = x0; x <= x1; x += 20) {
      y += (fl() - 0.5) * 8;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,100,70,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (let k = 0; k < 260; k++) {
    const x = R(GW),
      y = R(GH);
    if (!inBand(x) || blocked(x, y)) continue;
    ctx.fillStyle = 'rgba(12,8,6,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, 2.2, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pfützen
  for (let k = 0; k < (isWet(style) ? 40 : style === 6 ? 0 : 14); k++) {
    const x = R(GW),
      y = R(GH);
    if (blocked(x, y)) continue;
    const w = 6 + R(16);
    ctx.fillStyle = 'rgba(14,20,22,0.75)';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,170,170,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x - w * 0.2, y - 1, w * 0.5, w * 0.12, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  // Grasbüschel (dünner im Niemandsland, keine im Wasser)
  for (let k = 0; k < 5200; k++) {
    const x = R(GW),
      y = R(GH);
    if (blocked(x, y)) continue;
    const { wx, wy } = toWorld(x, y);
    const dens = hN(wx / 3 + 70, wy / 3, 2);
    if (dens < (inBand(x) ? 0.62 : style === 6 ? 0.3 : 0.42)) continue;
    const col = P.grass[k % P.grass.length];
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    const n = 2 + R(3);
    for (let j = 0; j < n; j++) {
      ctx.beginPath();
      ctx.moveTo(x + j * 1.5, y);
      ctx.lineTo(x + j * 1.5 + (fl() - 0.5) * 4, y - 3 - fl() * 5);
      ctx.stroke();
    }
  }
  // Steinchen
  for (let k = 0; k < 900; k++) {
    const x = R(GW),
      y = R(GH);
    if (blocked(x, y)) continue;
    const s = 0.8 + fl() * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 0.6, y + 0.6, s, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${90 + R(40)},${84 + R(30)},${74 + R(20)},0.7)`;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Waldboden: Laub und Farne
  if (has(T_FOREST)) {
    for (let k = 0; k < 4000; k++) {
      const x = R(GW),
        y = R(GH);
      const w = wAt(T_FOREST, x, y);
      if (w < 0.5) continue;
      if (k % 5 === 0) {
        ctx.strokeStyle = isAsh(style) ? '#2a2018' : '#2e4020';
        ctx.lineWidth = 1;
        for (let j = -2; j <= 2; j++) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + j * 2.5, y - 4 + Math.abs(j));
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = [`rgba(90,50,20,0.6)`, `rgba(110,70,26,0.5)`, `rgba(50,40,20,0.6)`][k % 3];
        ctx.fillRect(x, y, 2, 1.2);
      }
    }
  }
  // Moor: Seerosen und Glanz
  if (has(T_SWAMP)) {
    for (let k = 0; k < 900; k++) {
      const x = R(GW),
        y = R(GH);
      if (wAt(T_SWAMP, x, y) < 0.6) continue;
      const { wx, wy } = toWorld(x, y);
      const pool = dN(wx * 1.3 + 20, wy * 1.3, 3) > 0.52;
      if (pool && k % 4 === 0) {
        ctx.fillStyle = 'rgba(60,90,44,0.85)';
        ctx.beginPath();
        ctx.ellipse(x, y, 3, 1.6, 0, 0.3, Math.PI * 2);
        ctx.lineTo(x, y);
        ctx.fill();
      } else if (pool) {
        ctx.strokeStyle = 'rgba(160,190,180,0.15)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 5 + R(6), y);
        ctx.stroke();
      } else if (k % 3 === 0) {
        ctx.strokeStyle = '#3e4a2a';
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.moveTo(x + j * 1.5, y);
          ctx.lineTo(x + j * 1.5 + (j - 1), y - 5 - R(4));
          ctx.stroke();
        }
      }
    }
  }
  // Fluss: Strömung und Schaum an den Ufern
  if (has(T_RIVER)) {
    for (let k = 0; k < 1400; k++) {
      const x = R(GW),
        y = R(GH);
      const w = wAt(T_RIVER, x, y);
      if (w > 0.85) {
        ctx.strokeStyle = 'rgba(140,180,190,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 1, y + 5, x, y + 10 + R(8));
        ctx.stroke();
      } else if (w > 0.25 && w < 0.6) {
        ctx.fillStyle = 'rgba(200,220,220,0.35)';
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }
  if (has(T_FORD)) {
    for (let k = 0; k < 500; k++) {
      const x = R(GW),
        y = R(GH);
      if (wAt(T_FORD, x, y) < 0.7) continue;
      const s = 2 + fl() * 3;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(x + 1, y + 1, s, s * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${96 + R(30)},${100 + R(20)},${96},0.85)`;
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,230,230,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, s + 2, s * 0.6 + 1, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  // Schutt der Ruinen
  if (has(T_RUINS)) {
    for (let k = 0; k < 500; k++) {
      const x = R(GW),
        y = R(GH);
      if (wAt(T_RUINS, x, y) < 0.4) continue;
      if (k % 3 === 0) {
        ctx.strokeStyle = 'rgba(70,90,40,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3 + R(4), y + (fl() - 0.5) * 3);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(x + 1, y + 1, 3 + R(3), 2);
        ctx.fillStyle = `rgba(${90 + R(30)},${86 + R(20)},${78},0.9)`;
        ctx.fillRect(x, y, 3 + R(3), 2);
      }
    }
  }
  // Überbleibsel früherer Kämpfe im Niemandsland: zerbrochene Pfeile, Schilde, Knochen
  for (let k = 0; k < 70; k++) {
    const x = R(GW),
      y = R(GH);
    if (!inBand(x) || blocked(x, y)) continue;
    const kind = k % 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(fl() * Math.PI);
    if (kind < 3) {
      ctx.strokeStyle = 'rgba(80,58,34,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(140,40,30,0.8)';
      ctx.fillRect(-6, -1, 2, 2);
    } else if (kind === 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(1, 1, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,60,36,0.9)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,120,80,0.9)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.4, 1, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(200,190,160,0.7)';
      ctx.fillRect(-3, -0.6, 6, 1.2);
      ctx.beginPath();
      ctx.arc(-3, 0, 1.1, 0, Math.PI * 2);
      ctx.arc(3, 0, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Totenfelder: Knochen, Schädel und rostige Klingen überall
  if (style === 5) {
    for (let k = 0; k < 160; k++) {
      const x = R(GW),
        y = R(GH);
      if (blocked(x, y)) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(fl() * Math.PI);
      if (k % 4 === 0) {
        // Schädel
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(1, 1, 3, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(214,204,176,0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(30,24,18,0.8)';
        ctx.fillRect(-1.6, -0.6, 1.1, 1.1);
        ctx.fillRect(0.5, -0.6, 1.1, 1.1);
      } else if (k % 4 === 1) {
        // rostige Klinge
        ctx.strokeStyle = 'rgba(110,64,36,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(50,36,24,0.9)';
        ctx.beginPath();
        ctx.moveTo(-6, -2);
        ctx.lineTo(-6, 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(206,196,168,0.75)';
        ctx.fillRect(-3, -0.6, 6, 1.2);
        ctx.beginPath();
        ctx.arc(-3, 0, 1.1, 0, Math.PI * 2);
        ctx.arc(3, 0, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  // Frosthang: Schneeglitzern; Brennender Forst: Glutnester
  if (style === 4 || style === 8) {
    for (let k = 0; k < 700; k++) {
      const x = R(GW),
        y = R(GH);
      if (blocked(x, y)) continue;
      ctx.fillStyle = style === 4 ? `rgba(240,248,255,${0.25 + fl() * 0.4})` : `rgba(255,${90 + R(60)},20,${0.15 + fl() * 0.35})`;
      ctx.fillRect(x, y, 1 + R(2), 1);
    }
  }
  // Grabhügel: Steinkranz um den Fuß
  if (has(T_BARROW)) {
    for (let k = 0; k < 900; k++) {
      const x = R(GW),
        y = R(GH);
      const w = wAt(T_BARROW, x, y);
      if (w < 0.2 || w > 0.45) continue;
      const sz = 1.5 + fl() * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + 0.8, y + 0.8, sz, sz * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${120 + R(30)},${116 + R(20)},${104},0.9)`;
      ctx.beginPath();
      ctx.ellipse(x, y, sz, sz * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rand: Gras-Lippe oben und weicher Schatten nach innen
  const edge = ctx.createLinearGradient(0, 0, 0, 14);
  edge.addColorStop(0, 'rgba(0,0,0,0.5)');
  edge.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, GW, 14);
  for (const [x0, dir] of [
    [0, 1],
    [GW, -1],
  ] as const) {
    const g = ctx.createLinearGradient(x0, 0, x0 + dir * 18, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(dir > 0 ? 0 : GW - 18, 0, 18, GH);
  }
}

/** Felswand unter der Platte: Erdschichten, Steine, Wurzeln, Graskante. */
export function paintCliff(scene: Phaser.Scene, style: GroundStyle): string {
  const key = `cliff_${style}`;
  if (scene.textures.exists(key)) return key;
  const D = 34;
  const tex = scene.textures.createCanvas(key, GW, D)!;
  const ctx = tex.getContext();
  const rng = new Rng(77 + style);
  const R = (n: number) => rng.int(n);
  const g = ctx.createLinearGradient(0, 0, 0, D);
  g.addColorStop(0, isAsh(style) ? '#3a2c24' : style === 4 ? '#3a3c40' : '#3a2c1e');
  g.addColorStop(0.5, '#2a2018');
  g.addColorStop(1, '#120e0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, GW, D);
  for (const [y, a] of [
    [9, 0.5],
    [18, 0.4],
    [26, 0.35],
  ] as const) {
    ctx.strokeStyle = `rgba(8,6,4,${a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= GW; x += 24) ctx.lineTo(x, y + (R(5) - 2));
    ctx.stroke();
  }
  for (let k = 0; k < 220; k++) {
    const x = R(GW),
      y = 4 + R(D - 8);
    const s = 2 + R(5);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 1, s, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${70 + R(30)},${60 + R(24)},${50 + R(18)},0.9)`;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.12)';
    ctx.beginPath();
    ctx.ellipse(x - s * 0.3, y - s * 0.25, s * 0.5, s * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wurzeln
  ctx.strokeStyle = 'rgba(30,20,12,0.9)';
  for (let k = 0; k < 40; k++) {
    const x = R(GW);
    ctx.lineWidth = 1 + R(2);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + R(10) - 5, 6, x + R(14) - 7, 10, x + R(16) - 8, 8 + R(14));
    ctx.stroke();
  }
  // Graskante
  const lip: string =
    ({ 1: '#3a4628', 2: '#4a3e30', 4: '#b8c4d0', 5: '#4a4836', 6: '#8a7a40', 7: '#3e6428', 8: '#2a2018' } as Record<number, string>)[
      style
    ] ?? '#4a5428';
  ctx.fillStyle = lip;
  ctx.fillRect(0, 0, GW, 3);
  ctx.strokeStyle = lip;
  ctx.lineWidth = 1;
  for (let x = 0; x < GW; x += 2) {
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.lineTo(x + R(3) - 1, 4 + R(5));
    ctx.stroke();
  }
  tex.refresh();
  return key;
}

/** Bäume je Stil: Laubbaum, Tanne, toter Baum. */
export function ensureTrees(scene: Phaser.Scene) {
  const mk = (key: string, w: number, h: number, draw: (ctx: Ctx) => void) => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h)!;
    const c = t.getContext();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    draw(c);
    t.refresh();
  };
  const leaf = (key: string, seed: number, cols: string[]) =>
    mk(key, 56, 70, (ctx) => {
      const rng = new Rng(seed);
      const fl = () => rng.next() / 4294967296;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(30, 66, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const tg = ctx.createLinearGradient(24, 0, 32, 0);
      tg.addColorStop(0, '#4a3420');
      tg.addColorStop(1, '#1e140c');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(25, 67);
      ctx.lineTo(27, 36);
      ctx.lineTo(31, 36);
      ctx.lineTo(33, 67);
      ctx.closePath();
      ctx.fill();
      const blobs: [number, number, number][] = [];
      for (let i = 0; i < 9; i++) blobs.push([28 + (fl() - 0.5) * 30, 24 + (fl() - 0.5) * 26, 8 + fl() * 7]);
      blobs.sort((a, b) => a[1] - b[1]);
      for (const [x, y, r] of blobs) {
        ctx.fillStyle = '#0c0a06';
        ctx.beginPath();
        ctx.arc(x, y, r + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [x, y, r] of blobs) {
        const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r);
        g.addColorStop(0, cols[0]);
        g.addColorStop(0.6, cols[1]);
        g.addColorStop(1, cols[2]);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  leaf('tree_leaf0', 3, ['#5a7034', '#33461e', '#1a2410']);
  leaf('tree_leaf1', 9, ['#64743a', '#3a4a22', '#1c2612']);
  leaf('tree_autumn0', 5, ['#a0642a', '#6a3a1a', '#2e1a0c']);
  leaf('tree_autumn1', 11, ['#8a7030', '#5a4218', '#2a1e0c']);
  const pine = (key: string, h: number, snowy = false) =>
    mk(key, 40, h, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(21, h - 4, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(18, h - 14, 4, 12);
      for (let k = 0; k < 4; k++) {
        const y0 = h - 12 - (k * (h - 18)) / 4.2;
        const w = 17 - k * 3.4;
        ctx.fillStyle = '#0a0c08';
        ctx.beginPath();
        ctx.moveTo(20 - w - 1, y0 + 1);
        ctx.lineTo(20, y0 - (h - 18) / 2.6 - 1);
        ctx.lineTo(20 + w + 1, y0 + 1);
        ctx.closePath();
        ctx.fill();
        const g = ctx.createLinearGradient(20 - w, 0, 20 + w, 0);
        g.addColorStop(0, '#3a5230');
        g.addColorStop(0.5, '#22341c');
        g.addColorStop(1, '#121c0e');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(20 - w, y0);
        ctx.lineTo(20, y0 - (h - 18) / 2.6);
        ctx.lineTo(20 + w, y0);
        ctx.closePath();
        ctx.fill();
        if (snowy) {
          // Schnee auf den Zweigen: helle Kappe auf der Lichtseite
          ctx.fillStyle = 'rgba(232,240,250,0.92)';
          ctx.beginPath();
          ctx.moveTo(20 - w * 0.85, y0 - 2);
          ctx.lineTo(20, y0 - (h - 18) / 2.6 + 1);
          ctx.lineTo(20 + w * 0.2, y0 - (h - 18) / 4);
          ctx.lineTo(20 - w * 0.3, y0 - 3);
          ctx.closePath();
          ctx.fill();
        }
      }
    });
  pine('tree_pine0', 70);
  pine('tree_pine1', 60);
  pine('tree_snow0', 72, true);
  pine('tree_snow1', 58, true);
  const dead = (key: string, seed: number, h: number, moss: boolean, ember: boolean) =>
    mk(key, 50, h, (ctx) => {
      const rng = new Rng(seed);
      const fl = () => rng.next() / 4294967296;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(25, h - 3, 12, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const br = (x0: number, y0: number, a: number, l: number, d: number) => {
        const x1 = x0 + Math.cos(a) * l,
          y1 = y0 + Math.sin(a) * l;
        ctx.strokeStyle = '#08060a';
        ctx.lineWidth = d * 1.5 + 1.6;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = ember ? '#2a1a14' : '#3a2c22';
        ctx.lineWidth = d * 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        if (moss && d > 1) {
          ctx.strokeStyle = 'rgba(80,100,50,0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x0 - 1, y0);
          ctx.lineTo(x1 - 1, y1);
          ctx.stroke();
        }
        if (ember && d === 3) {
          ctx.strokeStyle = 'rgba(255,110,30,0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x0 + 1, y0);
          ctx.lineTo(x0 + 1, y0 - 6);
          ctx.stroke();
        }
        if (d <= 0) return;
        br(x1, y1, a - 0.35 - fl() * 0.4, l * 0.68, d - 1);
        br(x1, y1, a + 0.3 + fl() * 0.4, l * 0.62, d - 1);
      };
      br(25, h - 3, -Math.PI / 2 + (fl() - 0.5) * 0.2, h * 0.36, 3);
    });
  dead('tree_dead0', 7, 64, false, false);
  dead('tree_dead1', 19, 56, false, false);
  dead('tree_moss0', 23, 62, true, false);
  dead('tree_moss1', 29, 54, true, false);
  dead('tree_char0', 31, 58, false, true);
  dead('tree_char1', 37, 50, false, true);
  mk('bush0', 26, 16, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(13, 14, 11, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, r] of [
      [8, 9, 5],
      [16, 8, 6],
      [12, 6, 5],
    ] as const) {
      ctx.fillStyle = '#0c0a06';
      ctx.beginPath();
      ctx.arc(x, y, r + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [x, y, r] of [
      [8, 9, 5],
      [16, 8, 6],
      [12, 6, 5],
    ] as const) {
      const g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, r);
      g.addColorStop(0, '#4a5a2a');
      g.addColorStop(1, '#1e2812');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Baumarten je Bodenstil. */
export function treeKeys(style: GroundStyle): string[] {
  const keys: Record<RegionStyle, string[]> = {
    0: ['tree_leaf0', 'tree_pine0', 'tree_leaf1', 'tree_pine1'],
    1: ['tree_moss0', 'tree_pine1', 'tree_moss1', 'tree_dead0'],
    2: ['tree_char0', 'tree_char1', 'tree_dead1', 'tree_char0'],
    3: ['tree_autumn0', 'tree_dead0', 'tree_autumn1', 'tree_leaf1'],
    4: ['tree_snow0', 'tree_snow1', 'tree_snow0', 'tree_dead1'],
    5: ['tree_dead0', 'tree_dead1', 'tree_moss1', 'tree_dead0'],
    6: ['tree_autumn1', 'tree_dead1', 'tree_autumn0', 'tree_dead1'],
    7: ['tree_leaf0', 'tree_leaf1', 'tree_moss0', 'tree_pine0'],
    8: ['tree_char0', 'tree_char1', 'tree_char0', 'tree_dead1'],
  };
  return keys[style];
}
