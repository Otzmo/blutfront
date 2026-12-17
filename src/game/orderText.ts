// Namen und Erklärungen der Befehle (Feldlager, Schlacht, Hilfe).
import type { GroupOrders, MoveOrder, Orders, TargetOrder } from '../sim/types';

export const TARGET_LABEL: Record<TargetOrder, [string, string]> = {
  naechster: ['Nächster', 'Nächster Feind: greift immer den nächstgelegenen Feind an.'],
  fuss: ['Fußtruppen', 'Fußtruppen zuerst: sucht feindliche Fußtruppen.'],
  reiter: ['Reiter', 'Reiter zuerst: sucht feindliche Reiter und Streitwagen.'],
  geraet: ['Kriegsgerät', 'Kriegsgerät zuerst: sucht feindliche Schleudern und Kriegswagen.'],
  schuetzen: ['Schützen', 'Schützen zuerst: sucht alle Feinde mit Fernkampf, also Schützen, berittene Schützen und Schleudern.'],
  verwundet: ['Verwundete', 'Verwundete zuerst: greift den Feind mit den wenigsten Lebenspunkten in Reichweite an, um ihn schnell auszuschalten. Ist keiner in Reichweite, den nächsten.'],
};
export const STRICT_TEXT = 'Nur dieses Ziel: greift nur passende Feinde an, solange welche leben. Andere werden ignoriert, auch wenn sie direkt angreifen. Bei „Verwundete“: schwächster Feind auf dem ganzen Feld.';
export const PREFER_TEXT = 'Ohne „Nur dieses Ziel“ werden passende Feinde bevorzugt: sie zählen wie halb so weit entfernt. Steht ein anderer Feind direkt vor dem Trupp, wehrt er sich trotzdem.';
export const MOVE_LABEL: Record<MoveOrder, [string, string]> = {
  vorruecken: ['Vorrücken', 'Vorrücken: läuft direkt auf das Ziel zu und greift an, sobald es in Reichweite ist.'],
  halten: ['Halten', 'Halten: bleibt den ganzen Kampf stehen und greift nur an, was in Reichweite kommt.'],
  stellung: ['Halten, verfolgen', 'Halten mit Verfolgen: kämpft gegen Feinde in der Nähe und verfolgt sie ein Stück. Entfernt sich das Ziel, kehrt der Trupp an seinen Platz zurück.'],
  warten: ['Abwarten', 'Abwarten, dann vorrücken: bleibt die gewählten Sekunden stehen (greift aber an, was in Reichweite ist) und rückt danach vor.'],
  hinterhalt: ['Abwarten bis Feind nah', 'Abwarten bis Feind nah (Hinterhalt): bleibt stehen, bis ein Feind näher als 4 Felder kommt oder der Trupp Schaden nimmt. Dann rückt er vor.'],
  abstand: ['Auf Reichweite', 'Auf Reichweite bleiben: rückt nur bis zur eigenen Reichweite vor und weicht Nahkämpfern aus. Nur für Trupps mit Fernkampf.'],
  flanke: ['Flanke', 'Flanke: weicht erst seitlich zum näheren Kartenrand aus, rückt am Rand vor und greift dann von der Seite an. Kommt vorher ein Feind nah, wird sofort gekämpft. Den Weg kannst du auch selbst zeichnen.'],
};

export const PATH_TEXT = 'Eigener Weg: klicke „Selbst zeichnen“ und ziehe dann auf dem Feld den Weg, den der Trupp nehmen soll (Startpunkt ist der Trupp). Er folgt ihm, bis ein Feind näher als knapp 2 Felder ist, er in Reichweite kommt oder 30 Sekunden vorbei sind, und greift dann an. Wird der Trupp verschoben, wandert der Weg mit.';

/** Bewegungsbefehle, wie das Feldlager sie zeigt: Halten und Abwarten haben eine Unterwahl. */
export type MoveChoice = 'vorruecken' | 'halten' | 'abwarten' | 'flanke' | 'abstand';
export const MOVE_CHOICES: readonly MoveChoice[] = ['vorruecken', 'halten', 'abwarten', 'flanke', 'abstand'];
export const MOVE_CHOICE_LABEL: Record<MoveChoice, [string, string]> = {
  vorruecken: MOVE_LABEL.vorruecken,
  halten: ['Halten', 'Halten: bleibt stehen. Darunter wählst du, ob der Trupp Feinde in der Nähe verfolgt und danach zurückkehrt.'],
  abwarten: ['Abwarten', 'Abwarten, dann vorrücken: darunter wählst du 5, 10 oder 15 Sekunden oder „bis Feind nah“ (Hinterhalt).'],
  flanke: MOVE_LABEL.flanke,
  abstand: MOVE_LABEL.abstand,
};
export function moveChoice(m: MoveOrder): MoveChoice {
  if (m === 'stellung') return 'halten';
  if (m === 'warten' || m === 'hinterhalt') return 'abwarten';
  return m;
}

/** Kurzbeschreibung der Befehle eines Trupps. */
export function ordersText(o: Orders): string {
  const tgt = TARGET_LABEL[o.target][1] + (o.target === 'naechster' ? '' : ` (${o.strict ? 'nur dieses Ziel' : 'bevorzugt'})`);
  const mv = o.move === 'flanke' && o.path?.length ? 'Flanke auf eigenem Weg: folgt dem gezeichneten Weg, bis ein Feind nah ist, dann Angriff.' : MOVE_LABEL[o.move][1].replace('die gewählten Sekunden', `${o.wait} Sekunden`);
  return `${tgt}\n${mv}`;
}

/** Kurzer Name der Befehle, z. B. „Reiter (streng) · Halten“. */
export function ordersShort(o: Orders): string {
  const t = TARGET_LABEL[o.target][0] + (o.target === 'naechster' ? '' : o.strict ? ' (nur)' : ' (bevorzugt)');
  const m = o.move === 'warten' ? `Abwarten ${o.wait} s` : o.move === 'flanke' && o.path?.length ? 'Flanke (eigener Weg)' : MOVE_LABEL[o.move][0];
  return `${t} · ${m}`;
}


/** Bezeichnung und Erklärung der Verbandsverhalten. */
export const GROUP_LABEL: Record<keyof GroupOrders, [string, string]> = {
  beistand: ['Beistand', 'Wird ein Trupp des Verbands angegriffen oder beschossen, greifen alle den Angreifer an. Halten, Warten und Hinterhalt gelten dann nicht mehr.'],
  geschlossen: ['Geschlossen', 'Geschlossen vorrücken: alle im Tempo des langsamsten Trupps und auf einer Höhe, bis der Verband kämpft.'],
  ziel: ['Gemeinsames Ziel', 'Alle greifen den Feind an, der der Mitte des Verbands am nächsten ist. Bündelt Angriffe und Beschuss.'],
};
export const GROUP_TRIGGER_TEXT = 'In jedem Verband gilt: Sobald ein Trupp kämpft, enden Abwarten und Hinterhalt für alle.';
export const GUARD_TEXT = 'Leibwache: Der Trupp bleibt vor seinem Schützling und greift alles an, was ihn angreift.';

export function groupShort(o: GroupOrders | undefined): string {
  if (!o) return '';
  return (Object.keys(GROUP_LABEL) as (keyof GroupOrders)[]).filter((k) => o[k]).map((k) => GROUP_LABEL[k][0]).join(' · ') || 'ohne Verhalten';
}
