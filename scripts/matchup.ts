import { simulate } from '../src/sim/simulate';
import { NO_MODS, type SquadPlacement } from '../src/sim/types';
import { FACTION_UNITS, UNITS, type UnitKind } from '../src/sim/units';
const BUDGET = 700;
function army(kind: UnitKind, side: 0 | 1): SquadPlacement[] {
  const n = Math.floor(BUDGET / UNITS[kind].cost);
  const out: SquadPlacement[] = [];
  for (let i = 0; i < n; i++) out.push({ kind, cx: 4 + (i % 6), cy: side === 0 ? 8 + Math.floor(i / 6) : 5 - Math.floor(i / 6), mods: NO_MODS });
  return out;
}
const H = FACTION_UNITS.menschen, O = FACTION_UNITS.orks;
console.log('Zeile Menschen vs Spalte Orks: Siege Menschen von 10 Seeds');
console.log('            ' + O.map(o => o.padEnd(10)).join(''));
for (const h of H) {
  let row = h.padEnd(12);
  for (const o of O) {
    let w = 0;
    for (let s = 0; s < 10; s++) { const r = simulate({ seed: s, sides: [army(h, 0), army(o, 1)] }); if (r.winner === 0) w++; }
    row += String(w).padEnd(10);
  }
  console.log(row);
}
// gemischte Armeen
const mix = (k: UnitKind[], side: 0|1): SquadPlacement[] => k.map((kind, i) => ({ kind, cx: 3 + (i % 8), cy: side === 0 ? 8 + Math.floor(i/8)*2 + (UNITS[kind].role==='fernkampf'||UNITS[kind].role==='schwer'?1:0) : 5 - Math.floor(i/8)*2 - (UNITS[kind].role==='fernkampf'||UNITS[kind].role==='schwer'?1:0), mods: NO_MODS }));
let w = 0;
for (let s = 0; s < 20; s++) { const r = simulate({ seed: s, sides: [mix(['h_halberd','h_halberd','h_halberd','h_xbow','h_xbow','h_knight','h_mortar'],0), mix(['o_warrior','o_warrior','o_warrior','o_thrower','o_thrower','o_wolf','o_troll'],1)] }); if (r.winner===0) w++; }
console.log('Gemischt gleiche Kosten: Menschen gewinnen', w, 'von 20');
