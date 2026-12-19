import { GRID, PLAYER_ROWS } from '../sim/types';
import { unitDef, type Role } from '../sim/units';
import type { RunState } from './run';

// Spielerreihen von vorne nach hinten.
const FRONT_TO_BACK = [...PLAYER_ROWS];

const ROW_PREF: Record<Role, number[]> = {
  nahkampf: [0, 1, 2],
  kavallerie: [0, 1, 2],
  fernkampf: [1, 2, 0],
  schwer: [2, 1, 0],
};

const ORDER: Role[] = ['nahkampf', 'schwer', 'fernkampf', 'kavallerie'];

function centerColumns(): number[] {
  const out: number[] = [];
  for (let d = 0; out.length < GRID; d++) {
    for (const c of [GRID / 2 - 1 - d, GRID / 2 + d]) {
      if (c >= 0 && c < GRID && !out.includes(c)) out.push(c);
    }
  }
  return out;
}

/** Stellt nur noch nicht platzierte Trupps auf (oder alle, wenn all = true). */
export function autoPlace(run: RunState, all = false) {
  if (all)
    for (const s of run.squads) {
      s.cx = null;
      s.cy = null;
    }
  const used = new Set(run.squads.filter((s) => s.cx !== null).map((s) => `${s.cx},${s.cy}`));
  const cols = centerColumns();
  const todo = run.squads
    .filter((s) => s.cx === null)
    .sort((a, b) => Number(!!b.leader) - Number(!!a.leader) || ORDER.indexOf(unitDef(a.unit).role) - ORDER.indexOf(unitDef(b.unit).role));
  for (const s of todo) {
    const role = unitDef(s.unit).role;
    // Kampagne: der Anführer steht hinten in der Mitte.
    const prefs = s.leader ? [2, 1, 0] : ROW_PREF[role];
    const colOrder = role === 'kavallerie' ? [...cols].reverse() : cols;
    let done = false;
    for (const ri of prefs) {
      const row = FRONT_TO_BACK[ri];
      for (const c of colOrder) {
        const key = `${c},${row}`;
        if (used.has(key)) continue;
        used.add(key);
        s.cx = c;
        s.cy = row;
        done = true;
        break;
      }
      if (done) break;
    }
  }
}
