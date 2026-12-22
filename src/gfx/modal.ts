// Abgedunkelter Hintergrund großer Fenster (Einstellungen, Steuerung, Handbuch). Solange einer da ist, pausiert die Schlacht.
import Phaser from 'phaser';
import { H, W } from './iso';

const open = new WeakMap<Phaser.Scene, Set<Phaser.GameObjects.Rectangle>>();

/** Dunkelt den Bildschirm hinter einem Fenster ab und fängt Klicks daneben. */
export function dimScreen(scene: Phaser.Scene, depth: number): Phaser.GameObjects.Rectangle {
  const dim = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setDepth(depth).setInteractive();
  const set = open.get(scene) ?? new Set();
  open.set(scene, set.add(dim));
  // Gilt auch, wenn die Szene wechselt und das Fenster mit ihr verschwindet
  dim.once(Phaser.GameObjects.Events.DESTROY, () => set.delete(dim));
  return dim;
}

/** Ist in dieser Szene gerade ein großes Fenster offen? */
export const windowOpen = (scene: Phaser.Scene) => !!open.get(scene)?.size;
