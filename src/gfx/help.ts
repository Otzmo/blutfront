// Hilfe: Regelseiten als Fenster über der aktuellen Szene.
import { MOBILE } from './mobile';
import Phaser from 'phaser';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, panel, text, title } from './ui';
import { TERRAIN } from '../sim/terrain';
import { GROUP_LABEL, GROUP_TRIGGER_TEXT, GUARD_TEXT, MOVE_LABEL, PREFER_TEXT, STRICT_TEXT, TARGET_LABEL } from '../game/orderText';
import { GROUP_FLAGS, TARGET_ORDERS } from '../sim/types';

interface Page { name: string; body: () => string }

const PAGES: Page[] = [
  {
    name: 'Ablauf',
    body: () => [
      'Wellen-Modus: ein endloser Feldzug. Jede Welle läuft gleich ab (die Kampagne hat eine eigene Seite):',
      '',
      '1. Feldlager: Du siehst die nächste feindliche Welle schon vorher. Wirb mit Gold Trupps an, rüste sie aus, gib ihnen Befehle und stelle sie in deinen drei Reihen auf.',
      '2. Schlacht: Die Einheiten kämpfen selbstständig. Du kannst nur zuschauen, die Geschwindigkeit ändern und Trupps anklicken.',
      '3. Sieg: +250 Gold, und dein ganzes Heer steht in der nächsten Welle wieder bereit. Gefallene sind nicht verloren.',
      '4. Niederlage: Der Feldzug endet. Gespeichert wird die höchste Welle je Fraktion.',
      '',
      'Gold: Umrüsten und Entlassen erstatten immer den vollen Preis. Probiere also ruhig herum.',
      'Der Gegner bekommt jede Welle mehr Gold. Hat er mehr, als er für 36 Trupps ausgeben kann, werden seine Trupps zu Veteranen mit mehr Leben und Schaden.',
    ].join('\n'),
  },
  {
    name: 'Kampagne',
    body: () => [
      'Die Kampagne ist ein Feldzug durch drei Regionen (Menschen: Grenzmark, Schwarzmoor, Aschberge; Orks umgekehrt). Jeder Lauf erzeugt neue Wege. Wer verliert, fängt von vorn an.',
      '',
      'Start: Du wählst deinen Anführer und deinen Rivalen. Beide geben zwei Boni für bestimmte Archetypen. Die Boni des Rivalen gelten nur in seinen Bossschlachten. Er kauft aber den ganzen Lauf über bevorzugt seine Archetypen.',
      'Karte: Wähle den nächsten Ort auf einem der Wege: Schlacht ⚔, schwere Schlacht ☠, Dorf ⌂ (Archetypen beim nächsten Anwerben 25 % billiger), Feldlager ▲ (alles kostenlos geheilt), Schmiede ⚒ (ein Trupp steigt auf). Am Ende jeder Region wartet die Festung ♜ mit dem Rivalen. In Region 1 und 2 flieht er bei halbem Leben, in Region 3 kämpft er bis zum Tod. Nach der Festung folgt eine Rast.',
      'Anführer: Er kämpft in jeder Schlacht als eigener Trupp mit (Krone), ist danach wieder heil und darf nicht fallen, sonst ist der Feldzug verloren. Gib ihm eine Leibwache.',
      'Heer: Nur Archetypen, höchstens 12 Trupps. Gefallene Figuren fehlen, Verwundete bleiben verwundet. Heilen kostet Gold (Trupp anklicken oder ☰ → „Alle heilen“), im Feldlager ist es kostenlos. Entlassen bringt die Hälfte der lebenden Kraft.',
      'Veteranen: Nach 2 überlebten Schlachten wird ein Trupp Veteran (+10 % Leben und Schaden), nach 5 Elite (+20 %). Winkel über dem Trupp zeigen den Rang.',
      'Bedingungen: Viele Schlachten haben Wetter oder Boden (Symbol am Ort), schwere Schlachten und Festungen immer. Sie gelten für beide Seiten: Regen (Fernkampf −25 %), Nebel (Schützen 4 Felder), Nacht (−2 Felder, Hinterhalt +25 %), Glutsommer, Frost, Schlamm, Glatteis.',
      'Festungen: Region 1 bringt nach 20 s Verstärkung am Rand, Region 2 einen Fluss mit zwei Furten, Region 3 eine Palisade mit zwei Lücken (Schützen dahinter −50 % Fernkampfschaden, Steinschleudern zerschlagen sie).',
      'Banner: Schwere Schlachten bringen ein Banner, Festungen eines aus zweien zur Wahl. Ein Trupp trägt es (Trupp anklicken, „⚑“); es wirkt im Umkreis von 2 Feldern. Höchstens drei werden getragen, der Rest lässt sich auf der Karte für die Hälfte verkaufen. Fällt der Träger, ist das Banner nur für diese Schlacht weg. Auch der Feind trägt Banner.',
      'Ruhm: Siege bringen Ruhm, auch wenn der Lauf später verloren geht. In der Ruhmeshalle (Hauptmenü) schaltest du damit Banner frei, je Fraktion. Ohne freigeschaltete Banner bringen schwere Schlachten mehr Gold.',
    ].join('\n'),
  },
  {
    name: 'Kampf',
    body: () => [
      'Schaden: Jeder Treffer macht den Schaden der Waffe (±10 % Zufall), verändert durch Boni gegen Fußtruppen, Reiter oder Kriegsgerät.',
      'Rüstung: Jeder Rüstungspunkt zieht 2 Schaden ab. Mindestens ein Fünftel des Schadens kommt immer durch.',
      '',
      'Ansturm: Säbelreiter und Streitwagen, die eine Weile Anlauf genommen haben, treffen den ersten Schlag mit Ansturm-Bonus. Wald und Sumpf verhindern ihn.',
      'Flächenschaden: Steinschleuder, Kriegswagen und Streitwagen treffen mehrere Gegner. Die Speerschleuder durchschlägt eine ganze Reihe.',
      'Schild: +1 Rüstung und 25 % weniger Fernkampfschaden. Nur mit einhändiger Nahkampfwaffe (Schwert, Axt, Speer, Säbel, Lanze) und ohne Bogen oder Armbrust.',
      'Zweitwaffe: Ohne Schild kann ein Trupp mit einhändiger Waffe eine zweite einhändige Waffe führen. Jeder Hieb macht zusätzlich die Hälfte ihres Schadens, und ihr Bonus zählt zum Bonus der Hauptwaffe (zwei Äxte: +50 % gegen Fußtruppen, Schwert und Axt: +25 %). Preis: Waffe + 30 Gold.',
      '',
      'Zwei Waffen: Jeder Fußtrupp und Reiter trägt immer eine Nahkampfwaffe und kann zusätzlich eine Fernkampfwaffe bekommen. Ein Schützentrupp schießt, bis ein Teil von ihm im Nahkampf angegriffen wird. Dann zieht der ganze Trupp die Nahkampfwaffe und kämpft, bis kein Feind mehr näher als 1 Feld steht. Schützen zu Fuß machen im Nahkampf nur halben Schaden, berittene Schützen vollen.',
      'Kriegsgerät mit Fernkampf wehrt sich im Nahkampf mit seiner Mannschaft. Die Steinschleuder trifft nichts, was näher als 3,5 Felder ist.',
    ].join('\n'),
  },
  {
    name: 'Einheiten',
    body: () => [
      'Fußtrupp (9 Krieger): billig und vielseitig. Nahkampfwaffen Schwert, Axt oder Speer, dazu optional Schleuder, Bogen oder Armbrust.',
      'Reiter (3 Reiter): schnell und wuchtig. Säbel jagen Schützen und Kriegsgerät. Lanzen schlagen viel härter zu als Säbel. Reiterbogen weichen Nahkämpfern aus und schießen im Zurückreiten weiter, die Reiterarmbrust reitet auf Schussweite heran und bleibt dann stehen. Reiterwaffen haben keine Boni gegen Grundtypen.',
      'Kriegsgerät (1 Maschine): teuer und mächtig. Stein- und Speerschleuder schießen sehr weit, der Kriegswagen ist eine rollende Festung, der Streitwagen mäht durch Linien.',
      '',
      'Rüstung: Leicht (+0, schneller), Mittel (+2), Schwer (+4, langsamer), dazu wahlweise ein Schild (+1). Kriegsgerät kann beschlagen werden (+3).',
      '',
      'Konter in Kürze:',
      '• Speer gegen Reiter',
      '• Harte Einzeltreffer (Axt, Armbrust) verlieren an Rüstung weniger als viele leichte',
      '• Säbel-Reiter gegen Schützen und Kriegsgerät hinter der Front',
      '',
      'Im Feldlager zeigt ein Klick auf einen Trupp alle Werte. Fährst du über eine Waffe, siehst du die Werte vorab.',
    ].join('\n'),
  },
  {
    name: 'Gelände',
    body: () => {
      const out = ['Jede Welle liegen je ein 3×3-Stück Wald, Sumpf, Hügel und Ruinen an zufälliger Stelle. Klick auf ein Feld zeigt seine Wirkung.', ''];
      for (const id of [1, 2, 3, 4] as const) out.push(`${TERRAIN[id].name}: ${TERRAIN[id].lines.join(' · ')}`);
      return out.join('\n');
    },
  },
  {
    name: 'Befehle',
    body: () => {
      const out = ['Jeder Trupp bekommt einen Ziel- und einen Bewegungsbefehl (Feldlager → Trupp anklicken → „Befehle“). Über dem Trupp zeigt ein Abzeichen Bewegung und Ziel, ein Pfeil auf dem Feld zeigt beim gewählten Trupp, was er vorhat. Auch der Gegner gibt seinen Trupps Befehle – du siehst sie vor der Schlacht: als Abzeichen, beim Antippen eines Feindes, in der Gegnerliste und mit dem Knopf „Feindpläne“ für alle auf einmal (Pfeile, Haltebalken, Kreise, Verbände). So kannst du gezielt kontern.', '', 'ZIEL'];
      for (const t of TARGET_ORDERS) out.push(`• ${TARGET_LABEL[t][1]}`);
      out.push(`• ${STRICT_TEXT}`, `• ${PREFER_TEXT}`, '', 'BEWEGUNG');
      for (const m of ['vorruecken', 'halten', 'stellung', 'warten', 'hinterhalt', 'flanke', 'abstand'] as const) out.push(`• ${MOVE_LABEL[m][1]}`);
      out.push('', 'VERBÄNDE (mehrere Trupps wählen → „Verband bilden“, bis 6 je Heer, Verhalten kombinierbar)', `• ${GROUP_TRIGGER_TEXT}`);
      for (const f of GROUP_FLAGS) out.push(`• ${GROUP_LABEL[f][1]}`);
      out.push(`• ${GUARD_TEXT}`);
      return out.join('\n');
    },
  },
  {
    name: 'Bedienung',
    body: () => [
      'Feldlager:',
      '• Klick auf einen Trupp: Werte, Reichweite, Ausrüstung und Befehle',
      '• Trupp ziehen: auf ein freies Feld stellen oder mit einem anderen Trupp tauschen',
      '• Umschalt + Klick oder Rahmen aufziehen: mehrere Trupps wählen und gemeinsam verschieben',
      '• „Zurück“ (oder Strg+Z) nimmt den letzten Schritt zurück',
      '• Klick auf ein Geländefeld zeigt seine Wirkung, Klick auf einen Feind seine Werte',
      '• ☰ unten: Alle entlassen, Hilfe, Ton und Hauptmenü',
      '• Archetypen-Modus (Haken im Hauptmenü): nur feste Trupps über „Anwerben ▸“, kein freies Ausrüsten, auch der Gegner nutzt nur Archetypen',
      '',
      'Schlacht:',
      '• 1×, 2×, 4× Geschwindigkeit oder „Überspringen“',
      '• Klick auf eine Einheit zeigt ihren Trupp: Figuren, Leben, Befehl und aktuelle Waffe',
      '',
      'Taste M schaltet den Ton stumm. Auf Touch-Geräten löst kurzes Antippen sofort aus, langes Drücken zeigt nur die Erklärung. Mit zwei Fingern zoomst und verschiebst du das Feld (im Feldlager und in der Schlacht). Tipp fürs Handy: Im Browser „Teilen“ → „Zum Home-Bildschirm“, dann startet Blutfront wie eine App ohne Browserleisten.',
    ].join('\n'),
  },
];

/** Öffnet das Hilfefenster. */
export function openHelp(scene: Phaser.Scene, start = 0) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { objs.push(o); return o; };
  const close = () => objs.forEach((o) => o.destroy());
  const dim = add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setDepth(D).setInteractive());
  dim.on('pointerup', close);
  // Handy: fast der ganze Bildschirm, größere Schrift und Reiter
  const M = MOBILE;
  const PW = M ? W - 16 : 900;
  const PH = M ? H - 12 : 600;
  const FS = M ? 22 : 16;
  const TW = Math.min(M ? 196 : 134, Math.floor((PW - 48) / PAGES.length) - 6);
  const x0 = (W - PW) / 2;
  const y0 = (H - PH) / 2;
  add(panel(scene, x0, y0, PW, PH, 0.98)).setDepth(D + 1);
  add(scene.add.zone(x0, y0, PW, PH).setOrigin(0).setInteractive().setDepth(D + 1));
  add(title(scene, x0 + 24, y0 + 14, 'Kriegshandbuch', M ? 30 : 28)).setDepth(D + 2);
  add(button(scene, x0 + PW - (M ? 34 : 26), y0 + (M ? 34 : 28), M ? 48 : 30, M ? 48 : 30, '×', close, { size: M ? 26 : 18 }).container).setDepth(D + 3);
  const body = add(text(scene, x0 + 28, y0 + (M ? 124 : 112), '', FS, COLOR.text, { wordWrap: { width: PW - 56 }, lineSpacing: 3 })).setDepth(D + 2);
  const tabs = PAGES.map((pg, i) => {
    const b = button(scene, x0 + 24 + TW / 2 + i * (TW + 6), y0 + (M ? 84 : 76), TW, M ? 44 : 30, pg.name, () => show(i), { size: M ? 19 : 15 });
    add(b.container).setDepth(D + 3);
    return b;
  });
  const show = (i: number) => {
    tabs.forEach((b, k) => b.setActive(k === i));
    body.setFontSize(FS).setText(PAGES[i].body());
    // Zu lange Seiten etwas kleiner setzen
    let size = FS;
    while (body.height > PH - (M ? 140 : 130) && size > 11) { size--; body.setFontSize(size); }
  };
  show(start);
}

/** Runder „?“-Knopf, der die Hilfe öffnet. */
export function helpButton(scene: Phaser.Scene, x: number, y: number, size = 28) {
  return button(scene, x, y, size, size, '?', () => openHelp(scene), { size: Math.round(size * 0.6) });
}
