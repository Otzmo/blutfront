// Bildschirmfüllende Fenster (Kartenfenster, Einstellungen, Steuerung, Handbuch): Dahinter ist nichts zu sehen und nichts
// anklickbar. Solange eins offen ist, pausiert die Schlacht.
import Phaser from 'phaser';
import { H, W } from './iso';
import { MOBILE } from './mobile';
import { button, panel } from './ui';

const open = new WeakMap<Phaser.Scene, Set<Phaser.GameObjects.Rectangle>>();

/** Deckt den ganzen Bildschirm undurchsichtig ab und fängt alle Klicks. */
export function coverScreen(scene: Phaser.Scene, depth: number): Phaser.GameObjects.Rectangle {
  const cover = scene.add.rectangle(0, 0, W, H, 0x0c0806, 1).setOrigin(0).setDepth(depth).setInteractive();
  const set = open.get(scene) ?? new Set();
  open.set(scene, set.add(cover));
  // Gilt auch, wenn die Szene wechselt und das Fenster mit ihr verschwindet
  cover.once(Phaser.GameObjects.Events.DESTROY, () => set.delete(cover));
  return cover;
}

/** Holzfenster über den ganzen Bildschirm; belegt die Tiefen `depth` und `depth + 1`. */
export function fullPanel(scene: Phaser.Scene, depth: number) {
  const cover = coverScreen(scene, depth);
  return { cover, frame: panel(scene, 0, 0, W, H, 1).setDepth(depth + 1) };
}

/** Schließen-Knopf „×“ oben rechts im bildschirmfüllenden Fenster; `inset` = Abstand der Mitte vom Rand. */
export function closeCorner(scene: Phaser.Scene, depth: number, onClose: () => void, inset = 40) {
  const s = MOBILE ? 52 : 38;
  return button(scene, W - inset, 40, s, s, '×', onClose, { size: MOBILE ? 28 : 22 }).container.setDepth(depth);
}

/** Ist in dieser Szene gerade ein bildschirmfüllendes Fenster offen? */
export const windowOpen = (scene: Phaser.Scene) => !!open.get(scene)?.size;
