// Deterministische Kampfsimulation: berechnet eine Schlacht vollständig im Voraus; die Darstellung spielt sie danach ab.
// Regeln für Determinismus: nur Ganzzahlen, kein Math.random, keine trigonometrischen Funktionen, feste
// Reihenfolge der Figuren, eigener Zufallsgenerator mit Seed. Schon eine andere Reihenfolge von Zufallszahlen
// ändert jede Schlacht; `tests/unit/simGolden.test.ts` bemerkt das.
//
// Aufteilung:
//   simState.ts      Figuren, Trupps, Geschosse und ihr Aufbau aus der Aufstellung
//   simField.ts      Gelände, Sperren und Wege durch ihre Lücken
//   simModifiers.ts  Banner, Held, Relikte und Wetter
//   simFigure.ts     eine Figur in einem Tick: Ziel wählen, angreifen
//   simMove.ts       Bewegung und Gedränge
//   simDamage.ts     Treffer, Geschosse, Feuer, Verluste
//   simEnd.ts        Siegprüfung und Ergebnis
import { idiv } from './intMath';
import { applyDamage, burnFigures, resolveProjectiles, reviveSquads } from './simDamage';
import { battleResult, checkVictory, decideByValue, recordFrame } from './simEnd';
import { actFigure } from './simFigure';
import { updateModifiers } from './simModifiers';
import { leaveBarriers, separateFigures } from './simMove';
import { createBattle, type Battle, type BattleSquad } from './simState';
import { MAX_TICKS, NEAR_START, TICK_RATE, type BattleResult, type BattleSetup } from './types';

/** Banner des Feldschers: Promille des vollen Lebens je Sekunde. */
const HEAL_PERMILLE = 50;

function startFigures(battle: Battle): void {
  for (const f of battle.figures) {
    f.pendingDamage = 0;
    f.prevX = f.x;
    f.prevY = f.y;
    if (f.squad.arrive === battle.tick) f.alive = true;
  }
}

function updateSquad(squad: BattleSquad): void {
  // Kein Feind mehr näher als 1 Feld: Der Trupp greift wieder zur Fernkampfwaffe.
  if (!squad.engaged) squad.inMelee = false;
  squad.engaged = false;
  let x = 0;
  let y = 0;
  squad.present = 0;
  for (const f of squad.figures) {
    if (!f.alive) continue;
    x += f.x;
    y += f.y;
    squad.present++;
  }
  squad.centerX = squad.present ? idiv(x, squad.present) : 0;
  squad.centerY = squad.present ? idiv(y, squad.present) : 0;
}

/** Startzeit „Feind nah“: Kommt ein Feind nah genug an die Truppmitte, geht der ganze Trupp los und wartet nie wieder. */
function wakeSquad(battle: Battle, squad: BattleSquad): void {
  if (!squad.waitsForEnemy || !squad.present) return;
  squad.waitsForEnemy = !battle.sides[squad.side === 0 ? 1 : 0].some((e) => {
    const dx = e.x - squad.centerX;
    const dy = e.y - squad.centerY;
    return e.alive && dx * dx + dy * dy <= NEAR_START * NEAR_START;
  });
}

function healFigures(battle: Battle): void {
  if (battle.tick % TICK_RATE !== 0) return;
  for (const f of battle.figures) {
    if (!f.alive || !f.squad.modifiers.heals) continue;
    f.hp = Math.min(f.maxHp, f.hp + Math.max(1, idiv(f.maxHp * HEAL_PERMILLE, 1000)));
  }
}

function runTick(battle: Battle): void {
  startFigures(battle);
  reviveSquads(battle);
  for (const squad of battle.squads) updateSquad(squad);
  for (const squad of battle.squads) wakeSquad(battle, squad);
  updateModifiers(battle);
  healFigures(battle);
  for (const f of battle.figures) if (f.alive) actFigure(battle, f);
  resolveProjectiles(battle);
  burnFigures(battle);
  applyDamage(battle);
  separateFigures(battle);
  leaveBarriers(battle);
  recordFrame(battle);
}

export function simulate(setup: BattleSetup): BattleResult {
  const battle = createBattle(setup);
  recordFrame(battle);
  while (battle.tick < MAX_TICKS) {
    battle.tick++;
    runTick(battle);
    if (checkVictory(battle)) return battleResult(battle, false);
  }
  decideByValue(battle);
  return battleResult(battle, true);
}
