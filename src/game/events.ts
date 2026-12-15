// Zufällige Ereignisse zwischen den Schlachten.
import { hashInts, Rng } from '../sim/rng';
import { FACTION_UNITS, UNITS, type UnitKind } from '../sim/units';
import { RELICS } from './relics';
import { addUpgrade, randomRelic } from './rewards';
import { addSquad, type RunState } from './run';

export interface EventOption {
  label: string;
  desc: string;
  /** Wendet die Wahl an und liefert den Ergebnistext. */
  apply(run: RunState): string;
}

export interface GameEvent {
  id: string;
  title: string;
  text: string;
  options(run: RunState, rng: Rng): EventOption[];
}

/** Nach diesen geschlagenen Wellen folgt ein Ereignis. */
const EVENT_AFTER_WAVES = [2, 4, 7];

function kindsOf(run: RunState, pred: (k: UnitKind) => boolean): UnitKind[] {
  return FACTION_UNITS[run.faction].filter(pred);
}

const EVENTS: GameEvent[] = [
  {
    id: 'schrein',
    title: 'Der verfluchte Schrein',
    text: 'Zwischen verkohlten Bäumen steht ein Schrein aus schwarzem Stein. Wer ihm Blut opfert, so heißt es, erhält die Gunst alter Mächte.',
    options(run, rng) {
      const relic = randomRelic(run, rng);
      const victim = run.squads.length > 3 ? run.squads[rng.int(run.squads.length)] : null;
      const opts: EventOption[] = [];
      if (relic && victim) {
        opts.push({
          label: 'Blut opfern',
          desc: `Ein Trupp ${UNITS[victim.kind].name} wird geopfert. Du erhältst das Relikt „${RELICS[relic].name}“: ${RELICS[relic].desc}`,
          apply(r) {
            r.squads = r.squads.filter((s) => s.id !== victim.id);
            r.relics = [...(r.relics ?? []), relic];
            return `Der Schrein trinkt. „${RELICS[relic].name}“ gehört nun deinem Heer.`;
          },
        });
      }
      opts.push({ label: 'Weiterziehen', desc: 'Kein Opfer, keine Gunst.', apply: () => 'Dein Heer zieht schweigend weiter.' });
      return opts;
    },
  },
  {
    id: 'soeldner',
    title: 'Söldner am Lagerfeuer',
    text: 'Ein Haufen abgerissener Söldner bietet seine Klingen an. Ihr Hauptmann verlangt keinen Sold, nur einen Anteil an der Beute der nächsten Schlacht.',
    options(run, rng) {
      const elites = kindsOf(run, (k) => UNITS[k].cost >= 150 && UNITS[k].role !== 'schwer');
      const kind = rng.pick(elites);
      return [
        {
          label: 'Anheuern',
          desc: `+1 Trupp ${UNITS[kind].name}. Die nächste Welle ist dafür 15% stärker, weil die Kunde vom Pakt den Feind erreicht.`,
          apply(r) {
            addSquad(r, kind);
            r.nextWaveBuff = (r.nextWaveBuff ?? 0) + 15;
            return `${UNITS[kind].name} schließen sich dir an. Der Feind rüstet sich.`;
          },
        },
        { label: 'Ablehnen', desc: 'Du traust keinem, der für Geld stirbt.', apply: () => 'Die Söldner spucken aus und verschwinden im Nebel.' },
      ];
    },
  },
  {
    id: 'blutmond',
    title: 'Blutmond',
    text: 'Der Mond färbt sich rot. Deine Krieger werden unruhig, manche sprechen von einem Omen, andere von einer Gelegenheit.',
    options(run, rng) {
      const relic = randomRelic(run, rng);
      const kinds = [...new Set(run.squads.map((s) => s.kind))];
      const kind = rng.pick(kinds.length ? kinds : FACTION_UNITS[run.faction]);
      const opts: EventOption[] = [];
      if (relic) {
        opts.push({
          label: 'Die Schlacht suchen',
          desc: `Die nächste Welle ist 25% stärker. Dafür erhältst du sofort „${RELICS[relic].name}“: ${RELICS[relic].desc}`,
          apply(r) {
            r.relics = [...(r.relics ?? []), relic];
            r.nextWaveBuff = (r.nextWaveBuff ?? 0) + 25;
            return `Unter dem Blutmond findest du „${RELICS[relic].name}“. Der Feind aber auch dich.`;
          },
        });
      }
      opts.push({
        label: 'Im Lager wachen',
        desc: `Ruhe und Gebete: alle ${UNITS[kind].name} erhalten +10% Lebenspunkte.`,
        apply(r) {
          addUpgrade(r, kind, 'hp', 10);
          return `Die Nacht vergeht. Deine ${UNITS[kind].name} sind ausgeruht.`;
        },
      });
      return opts;
    },
  },
  {
    id: 'schmiede',
    title: 'Die verlassene Schmiede',
    text: 'Im Ruinendorf steht eine Schmiede, die Esse noch warm. Die Zeit reicht für eine Arbeit.',
    options(run, rng) {
      const owned = [...new Set(run.squads.map((s) => s.kind))];
      const melee = owned.filter((k) => UNITS[k].projectile === 'none');
      const ranged = owned.filter((k) => UNITS[k].projectile !== 'none');
      const a = rng.pick(melee.length ? melee : kindsOf(run, (k) => UNITS[k].role === 'nahkampf'));
      const b = rng.pick(ranged.length ? ranged : kindsOf(run, (k) => UNITS[k].role === 'fernkampf'));
      return [
        {
          label: 'Rüstungen flicken',
          desc: `Alle ${UNITS[a].name}: +1 Rüstung.`,
          apply(r) { addUpgrade(r, a, 'armor', 1); return `Die ${UNITS[a].name} tragen nun bessere Rüstung.`; },
        },
        {
          label: 'Waffen schärfen',
          desc: `Alle ${UNITS[b].name}: +20% Schaden.`,
          apply(r) { addUpgrade(r, b, 'dmg', 20); return `Die Waffen der ${UNITS[b].name} sind geschärft.`; },
        },
      ];
    },
  },
  {
    id: 'verwundete',
    title: 'Verwundete am Wegesrand',
    text: 'Am Straßenrand liegen Überlebende einer zerschlagenen Kompanie. Sie könnten kämpfen, aber sie würden dein Heer verlangsamen.',
    options(run) {
      const melee = FACTION_UNITS[run.faction][0];
      return [
        {
          label: 'Aufnehmen',
          desc: `+1 Trupp ${UNITS[melee].name}, aber alle ${UNITS[melee].name} sind 10% langsamer.`,
          apply(r) {
            addSquad(r, melee);
            addUpgrade(r, melee, 'speed', -10);
            return `Die Verwundeten reihen sich ein, humpelnd, aber mit Hass im Blick.`;
          },
        },
        {
          label: 'Zurücklassen',
          desc: 'Dein Heer marschiert schneller: alle eigenen Einheitenarten +8% Tempo.',
          apply(r) {
            for (const k of new Set(r.squads.map((s) => s.kind))) addUpgrade(r, k, 'speed', 8);
            return 'Du lässt sie zurück. Niemand blickt sich um.';
          },
        },
      ];
    },
  },
];

export function eventById(id: string): GameEvent | undefined {
  return EVENTS.find((e) => e.id === id);
}

/** Wählt nach bestimmten Wellen ein noch nicht gesehenes Ereignis. */
export function rollEvent(run: RunState): string | null {
  const beaten = run.wave - 1;
  if (!EVENT_AFTER_WAVES.includes(beaten)) return null;
  const rng = new Rng(hashInts(run.seed, beaten, 0xe7e7));
  const seen = new Set(run.seenEvents ?? []);
  const free = EVENTS.filter((e) => !seen.has(e.id));
  return free.length ? rng.pick(free).id : null;
}

export function eventOptions(run: RunState, ev: GameEvent): EventOption[] {
  const rng = new Rng(hashInts(run.seed, run.wave, ev.id.length, 0x0b7));
  return ev.options(run, rng);
}
