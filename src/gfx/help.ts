// Hilfe: Regelseiten als Fenster über der aktuellen Szene.
import { MOBILE } from './mobile';
import Phaser from 'phaser';
import { DEPTH_UI } from './field';
import { H, W } from './iso';
import { button, COLOR, panel, text, title } from './ui';
import { TERRAIN } from '../sim/terrain';
import { loadoutCost } from '../sim/units';
import { ARCHETYPES } from '../game/archetypes';
import { MOVE_CHOICES, MOVE_LABEL, PATH_ATTACK_TEXT, PATH_HOLD_TEXT, PATH_TEXT } from '../game/orderText';

interface Page {
  name: string;
  body: () => string;
}

const PAGES: Page[] = [
  {
    name: 'Ablauf',
    body: () =>
      [
        'Wellen-Modus: ein endloser Feldzug. Jede Welle läuft gleich ab (die Kampagne hat eine eigene Seite):',
        '',
        '1. Feldlager: Du siehst die nächste feindliche Welle schon vorher. Wirb mit Gold Trupps an („Anwerben ▸“), gib ihnen Befehle und stelle sie in deinen drei Reihen auf.',
        '2. Schlacht: Die Einheiten kämpfen selbstständig. Du kannst nur zuschauen, die Geschwindigkeit ändern und Trupps anklicken.',
        '3. Sieg: +250 Gold, und dein ganzes Heer steht in der nächsten Welle wieder bereit. Gefallene sind nicht verloren.',
        '4. Niederlage: Der Feldzug endet. Gespeichert wird die höchste Welle je Fraktion.',
        '',
        'Gold: Entlassen erstattet im Feldlager immer den vollen Preis. Probiere also ruhig herum.',
        'Der Gegner bekommt jede Welle mehr Gold. Hat er mehr, als er für 36 Trupps ausgeben kann, werden seine Trupps zu Veteranen mit mehr Leben und Schaden.',
      ].join('\n'),
  },
  {
    name: 'Kampagne',
    body: () =>
      [
        'Die Kampagne ist ein Feldzug durch drei Regionen (Menschen: Grenzmark, Schwarzmoor, Aschberge; Orks umgekehrt). Jeder Lauf erzeugt neue Wege. Wer verliert, fängt von vorn an.',
        '',
        'Start: Du stellst deinen Helden zusammen: Name, Truppart (eine der 9 Trupparten; ihr Preis geht vom Startgold ab) und zwei Boni, die für alle eigenen Trupps gelten. Weitere Boni schaltest du in der Ruhmeshalle mit Ruhm frei. Der Rivale wird zufällig erzeugt: Truppart, Kriegsordnung, zwei Boni, Banner und Wetter seiner Festungen. Jede gewonnene Schlacht verrät eine Angabe über ihn, vor seiner Festung weißt du alles (Karte: „Held und Rivale ▸“). Seine Boni gelten nur in seinen Festungen. Alle seine Heere folgen seiner Kriegsordnung (Anteile von Fußvolk, Schützen, Reitern und Gerät); seine Truppart macht etwa ein Viertel aus, keine Truppart kommt öfter als 3-mal vor. Er stellt sich nicht auf dein Heer ein. Jede Schlacht auf der Karte zeigt den Auftrag des Feindheers (⚔ Hauptheer, 🐎 Vorhut mit vielen Reitern, 🏹 Schützenposten, ⚙ Tross mit Steinschleudern), so kannst du deinen Weg danach wählen. Dazu stellt er sich jedes Mal in einer anderen Schlachtordnung auf (Keil, starke Flanken, tief gestaffelt, breite Linie).',
        'Karte: Wähle den nächsten Ort auf einem der Wege: Schlacht ⚔, schwere Schlacht ☠, Dorf ⌂ (Archetypen beim nächsten Anwerben 25 % billiger), Feldlager ▲ (alles kostenlos geheilt), Schmiede ⚒ (ein Trupp steigt auf). Am Ende jeder Region wartet die Festung ♜ mit dem Rivalen. In Region 1 und 2 flieht er bei halbem Leben, in Region 3 kämpft er bis zum Tod. Nach der Festung folgt eine Rast.',
        'Anführer: Er kämpft in jeder Schlacht als eigener Trupp mit (Krone), ist danach wieder heil und darf nicht fallen, sonst ist der Feldzug verloren.',
        'Heer: Nur Archetypen, höchstens 12 Trupps. Gefallene Figuren fehlen, Verwundete bleiben verwundet. Heilen kostet Gold (Trupp anklicken oder ☰ → „Alle heilen“), im Feldlager ist es kostenlos. Entlassen bringt die Hälfte der lebenden Kraft.',
        'Veteranen: Nach 2 überlebten Schlachten wird ein Trupp Veteran (+10 % Leben und Schaden), nach 5 Elite (+20 %). Winkel über dem Trupp zeigen den Rang.',
        'Bedingungen: Viele Schlachten haben Wetter oder Boden (Symbol am Ort), schwere Schlachten und Festungen immer. Sie gelten für beide Seiten: Regen (Fernkampf −25 %), Nebel (Schützen 4 Felder), Nacht (Schützen −2 Felder), Glutsommer, Frost, Schlamm, Glatteis.',
        'Festungen: Region 1 bringt nach 20 s Verstärkung am Rand, Region 2 einen Fluss mit zwei Furten, Region 3 eine Palisade mit zwei Lücken (Schützen dahinter −50 % Fernkampfschaden, Steinschleudern zerschlagen sie).',
        'Banner: Schwere Schlachten bringen ein Banner, Festungen eines aus zweien zur Wahl. Ein Trupp trägt es (Trupp anklicken, „⚑“); es wirkt im Umkreis von 2 Feldern. Höchstens drei werden getragen, der Rest lässt sich auf der Karte für die Hälfte verkaufen. Fällt der Träger, ist das Banner nur für diese Schlacht weg. Auch der Feind trägt Banner.',
        'Ruhm: Siege bringen Ruhm, auch wenn der Lauf später verloren geht. In der Ruhmeshalle (Hauptmenü) schaltest du damit Banner und Heldenboni frei, je Fraktion. Ohne freigeschaltete Banner bringen schwere Schlachten mehr Gold.',
      ].join('\n'),
  },
  {
    name: 'Kampf',
    body: () =>
      [
        'Schaden: Jeder Treffer macht den Schaden des Trupps (±10 % Zufall), verändert durch Boni gegen Fußtruppen, Reiter oder Kriegsgerät.',
        'Rüstung: Jeder Rüstungspunkt zieht 2 Schaden ab, bei Reiterhieben 3. Mindestens ein Fünftel des Schadens kommt immer durch.',
        'Schild: 25 % weniger Fernkampfschaden (Schildwall, Speerträger, Ritter).',
        '',
        'Schützen: Ein Schützentrupp schießt, bis ein Teil von ihm im Nahkampf angegriffen wird. Dann zieht der ganze Trupp die Nahkampfwaffe und kämpft, bis kein Feind mehr näher als 1 Feld steht.',
        'Reiterschützen weichen Nahkämpfern aus und schießen im Zurückreiten weiter.',
        'Steinschleuder: trifft mit Flächenschaden, aber nichts, was näher als 3 Felder ist. Im Nahkampf wehrt sich ihre Mannschaft.',
        '',
        'Im Feldlager zeigt der Reiter „Profil“ eines Trupps alle Werte: Leben, Rüstung, Tempo, Schaden, Abklingzeit, Reichweite und Boni.',
      ].join('\n'),
  },
  {
    name: 'Einheiten',
    body: () => {
      const out = [
        'Beide Seiten haben dieselben 9 Trupparten, nur mit anderen Namen (Menschen / Orks). Fußtrupps haben 9 Krieger, Reiter 3, Kriegsgerät 1 Maschine.',
        '',
      ];
      for (const a of ARCHETYPES) {
        out.push(
          `${a.name.menschen} / ${a.name.orks} (${loadoutCost(a.unit)} Gold): ${a.desc} Stark gegen ${a.strong}, schwach gegen ${a.weak}.`,
        );
      }
      return out.join('\n');
    },
  },
  {
    name: 'Gelände',
    body: () => {
      const out = [
        'Jede Welle liegen je ein 3×3-Stück Wald, Sumpf, Hügel und Ruinen an zufälliger Stelle. Klick auf ein Feld zeigt seine Wirkung.',
        '',
      ];
      for (const id of [1, 2, 3, 4] as const) out.push(`${TERRAIN[id].name}: ${TERRAIN[id].lines.join(' · ')}`);
      return out.join('\n');
    },
  },
  {
    name: 'Befehle',
    body: () => {
      const out = [
        'Jeder Trupp greift immer den nächsten Feind an. Du gibst ihm einen Bewegungsbefehl (Feldlager → Trupp anklicken → „Befehle“). Über dem Trupp zeigt ein Abzeichen die Bewegung, ein Pfeil auf dem Feld zeigt beim gewählten Trupp, was er vorhat. Auch der Gegner gibt seinen Trupps Befehle – du siehst sie vor der Schlacht: als Abzeichen, beim Antippen eines Feindes, in der Gegnerliste und mit dem Knopf „Feindpläne“ für alle auf einmal. So kannst du gezielt kontern.',
        '',
        'BEWEGUNG',
      ];
      for (const m of MOVE_CHOICES) out.push(`• ${MOVE_LABEL[m][1]}`);
      out.push(`• ${PATH_TEXT}`, `• ${PATH_ATTACK_TEXT}`, `• ${PATH_HOLD_TEXT}`);
      return out.join('\n');
    },
  },
  {
    name: 'Bedienung',
    body: () =>
      [
        'Feldlager:',
        '• Klick auf einen Trupp: Profil mit allen Werten, Reichweite und Befehle',
        '• Trupp ziehen: auf ein freies Feld stellen oder mit einem anderen Trupp tauschen',
        '• Umschalt + Klick oder Rahmen aufziehen: mehrere Trupps wählen und gemeinsam verschieben',
        '• „Zurück“ (oder Strg+Z) nimmt den letzten Schritt zurück',
        '• Klick auf ein Geländefeld zeigt seine Wirkung, Klick auf einen Feind seine Werte',
        '• ☰ unten: Alle entlassen, Hilfe, Ton und Hauptmenü',
        '',
        'Schlacht:',
        '• 1×, 2×, 4× Geschwindigkeit oder „Überspringen“',
        '• Klick auf eine Einheit zeigt ihren Trupp: Figuren, Leben, Befehl und aktuelle Waffe',
        '',
        'Taste M schaltet den Ton stumm. Auf Touch-Geräten löst kurzes Antippen sofort aus, langes Drücken zeigt nur die Erklärung. Tipp fürs Handy: Im Browser „Teilen“ → „Zum Home-Bildschirm“, dann startet Blutfront wie eine App ohne Browserleisten.',
      ].join('\n'),
  },
];

/** Öffnet das Hilfefenster. */
export function openHelp(scene: Phaser.Scene, start = 0) {
  const D = DEPTH_UI + 40;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    return o;
  };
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
  add(
    scene.add
      .zone(x0, y0, PW, PH)
      .setOrigin(0)
      .setInteractive()
      .setDepth(D + 1),
  );
  add(title(scene, x0 + 24, y0 + 14, 'Kriegshandbuch', M ? 30 : 28)).setDepth(D + 2);
  add(
    button(scene, x0 + PW - (M ? 34 : 26), y0 + (M ? 34 : 28), M ? 48 : 30, M ? 48 : 30, '×', close, { size: M ? 26 : 18 }).container,
  ).setDepth(D + 3);
  const body = add(
    text(scene, x0 + 28, y0 + (M ? 124 : 112), '', FS, COLOR.text, { wordWrap: { width: PW - 56 }, lineSpacing: 3 }),
  ).setDepth(D + 2);
  const tabs = PAGES.map((pg, i) => {
    const b = button(scene, x0 + 24 + TW / 2 + i * (TW + 6), y0 + (M ? 84 : 76), TW, M ? 44 : 30, pg.name, () => show(i), {
      size: M ? 19 : 15,
    });
    add(b.container).setDepth(D + 3);
    return b;
  });
  const show = (i: number) => {
    tabs.forEach((b, k) => b.setActive(k === i));
    body.setFontSize(FS).setText(PAGES[i].body());
    // Zu lange Seiten etwas kleiner setzen
    let size = FS;
    while (body.height > PH - (M ? 140 : 130) && size > 11) {
      size--;
      body.setFontSize(size);
    }
  };
  show(start);
}

/** Runder „?“-Knopf, der die Hilfe öffnet. */
export function helpButton(scene: Phaser.Scene, x: number, y: number, size = 28) {
  return button(scene, x, y, size, size, '?', () => openHelp(scene), { size: Math.round(size * 0.6) });
}
