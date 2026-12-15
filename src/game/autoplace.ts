import { GRID, PLAYER_ROWS } from '../sim/types';
import { UNITS, type Role } from '../sim/units';
import type { RunState } from './run';

// Spielerreihen von vorne (Zeile 8) nach hinten (Zeile 13).
const FRONT_TO_BACK = [...PLAYER_ROWS];

const ROW_PREF: Record<Role, number[]> = {
  nahkampf: [0, 1, 2, 3, 4, 5],
  kavallerie: [1, 0, 2, 3, 4, 5],
  fernkampf: [2, 3, 1, 4, 5, 0],
  schwer: [4, 5, 3, 2, 1, 0],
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
  if (all) for (const s of run.squads) { s.cx = null; s.cy = null; }
  const used = new Set(run.squads.filter((s) => s.cx !== null).map((s) => `${s.cx},${s.cy}`));
  const cols = centerColumns();
  const todo = run.squads
    .filter((s) => s.cx === null)
    .sort((a, b) => ORDER.indexOf(UNITS[a.kind].role) - ORDER.indexOf(UNITS[b.kind].role));
  for (const s of todo) {
    const role = UNITS[s.kind].role;
    // Mörser hinten, Troll vorne.
    const prefs = s.kind === 'o_troll' ? ROW_PREF.nahkampf : ROW_PREF[role];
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
