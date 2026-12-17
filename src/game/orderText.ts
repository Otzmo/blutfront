// Namen und Erklärungen der Befehle (Feldlager, Schlacht, Hilfe).
import type { MoveOrder, Orders } from '../sim/types';

export const MOVE_LABEL: Record<MoveOrder, [string, string]> = {
  vorruecken: ['Vorrücken', 'Vorrücken: läuft direkt auf den nächsten Feind zu und greift an, sobald er in Reichweite ist.'],
  halten: ['Halten', 'Halten: bleibt den ganzen Kampf stehen und greift nur an, was in Reichweite kommt.'],
  warten: ['Abwarten', 'Abwarten, dann vorrücken: bleibt die gewählten Sekunden stehen (greift aber an, was in Reichweite ist) und rückt danach vor.'],
  abstand: ['Auf Reichweite', 'Auf Reichweite bleiben: rückt nur bis zur eigenen Reichweite vor und weicht Nahkämpfern aus. Nur für Trupps mit Fernkampf.'],
  flanke: ['Flanke', 'Flanke: weicht erst seitlich zum näheren Kartenrand aus, rückt am Rand vor und greift dann von der Seite an. Kommt vorher ein Feind nah, wird sofort gekämpft. Den Weg kannst du auch selbst zeichnen und festlegen, dass der Trupp am Ende hält.'],
};

export const PATH_TEXT = 'Eigener Weg: klicke „Selbst zeichnen“ und ziehe dann auf dem Feld den Weg, den der Trupp nehmen soll (Startpunkt ist der Trupp). Wird der Trupp verschoben, wandert der Weg mit.';
export const PATH_ATTACK_TEXT = 'Am Ende angreifen: der Trupp folgt dem Weg, bis ein Feind näher als knapp 2 Felder ist, er in Reichweite kommt oder 30 Sekunden vorbei sind, und greift dann an.';
export const PATH_HOLD_TEXT = 'Am Ende halten: der Trupp läuft den ganzen Weg ab (kämpft unterwegs, was in Reichweite ist) und bleibt dann am Endpunkt stehen. Dort greift er nur an, was in Reichweite kommt.';

/** Bewegungsbefehle in der Reihenfolge des Feldlagers. */
export const MOVE_CHOICES: readonly MoveOrder[] = ['vorruecken', 'halten', 'warten', 'flanke', 'abstand'];

/** Kurzbeschreibung der Befehle eines Trupps. */
export function ordersText(o: Orders): string {
  if (o.move === 'flanke' && o.path?.length) return o.pathHold ? 'Flanke auf eigenem Weg, hält am Ende: läuft den gezeichneten Weg ab und bleibt dort stehen.' : 'Flanke auf eigenem Weg: folgt dem gezeichneten Weg, bis ein Feind nah ist, dann Angriff.';
  return MOVE_LABEL[o.move][1].replace('die gewählten Sekunden', `${o.wait} Sekunden`);
}

/** Kurzer Name der Befehle, z. B. „Abwarten 10 s“. */
export function ordersShort(o: Orders): string {
  if (o.move === 'warten') return `Abwarten ${o.wait} s`;
  if (o.move === 'flanke' && o.path?.length) return o.pathHold ? 'Eigener Weg, hält' : 'Flanke (eigener Weg)';
  return MOVE_LABEL[o.move][0];
}

export const GUARD_TEXT = 'Leibwache: Der Trupp bleibt vor seinem Schützling und greift alles an, was ihn angreift.';
