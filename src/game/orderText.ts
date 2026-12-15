// Namen und Erklärungen der Befehle (Feldlager, Schlacht, Hilfe).
import type { MoveOrder, Orders, TargetOrder } from '../sim/types';

export const TARGET_LABEL: Record<TargetOrder, [string, string]> = {
  naechster: ['Nächster', 'Nächster Feind: greift immer den nächstgelegenen Feind an.'],
  fuss: ['Fußtruppen', 'Fußtruppen zuerst: sucht feindliche Fußtruppen.'],
  reiter: ['Reiter', 'Reiter zuerst: sucht feindliche Reiter und Streitwagen.'],
  geraet: ['Kriegsgerät', 'Kriegsgerät zuerst: sucht feindliche Schleudern und Kriegswagen.'],
  schuetzen: ['Schützen', 'Schützen zuerst: sucht alle Feinde mit Fernkampf, also Schützen, berittene Schützen und Schleudern.'],
  verwundet: ['Verwundete', 'Verwundete zuerst: greift den Feind mit den wenigsten Lebenspunkten in Reichweite an, um ihn schnell auszuschalten. Ist keiner in Reichweite, den nächsten.'],
};
export const STRICT_TEXT = 'Streng: nur passende Feinde angreifen, solange welche leben. Andere werden ignoriert, auch wenn sie direkt angreifen. Bei „Verwundete“: schwächster Feind auf dem ganzen Feld.';
export const PREFER_TEXT = 'Bevorzugt: passende Feinde zählen wie halb so weit entfernt. Steht ein anderer Feind direkt vor dem Trupp, wehrt er sich trotzdem.';
export const MOVE_LABEL: Record<MoveOrder, [string, string]> = {
  vorruecken: ['Vorrücken', 'Vorrücken: läuft direkt auf das Ziel zu und greift an, sobald es in Reichweite ist.'],
  halten: ['Halten', 'Halten: bleibt den ganzen Kampf stehen und greift nur an, was in Reichweite kommt.'],
  warten: ['Warten', 'Warten, dann vorrücken: bleibt die gewählten Sekunden stehen (greift aber an, was in Reichweite ist) und rückt danach vor.'],
  hinterhalt: ['Hinterhalt', 'Hinterhalt: bleibt stehen, bis ein Feind näher als etwa 4 Felder kommt oder der Trupp Schaden nimmt. Dann rückt der ganze Trupp vor.'],
  abstand: ['Abstand', 'Abstand halten: Schützen rücken nur bis zur eigenen Reichweite vor und weichen Nahkämpfern aus. Nahkämpfer rücken normal vor.'],
  flanke: ['Flanke', 'Flanke: weicht erst seitlich zum näheren Kartenrand aus, rückt am Rand vor und greift dann von der Seite an. Kommt vorher ein Feind nah, wird sofort gekämpft.'],
  stellung: ['Stellung', 'Stellung halten: kämpft gegen Feinde in der Nähe, verfolgt aber nicht. Entfernt sich das Ziel, kehrt der Trupp an seinen Platz zurück.'],
};

/** Kurzbeschreibung der Befehle eines Trupps. */
export function ordersText(o: Orders): string {
  const tgt = TARGET_LABEL[o.target][1] + (o.target === 'naechster' ? '' : ` (${o.strict ? 'streng' : 'bevorzugt'})`);
  const mv = MOVE_LABEL[o.move][1].replace('die gewählten Sekunden', `${o.wait} Sekunden`);
  return `${tgt}\n${mv}`;
}

/** Kurzer Name der Befehle, z. B. „Reiter (streng) · Halten“. */
export function ordersShort(o: Orders): string {
  const t = TARGET_LABEL[o.target][0] + (o.target === 'naechster' ? '' : o.strict ? ' (streng)' : ' (bevorzugt)');
  const m = o.move === 'warten' ? `Warten ${o.wait} s` : MOVE_LABEL[o.move][0];
  return `${t} · ${m}`;
}
