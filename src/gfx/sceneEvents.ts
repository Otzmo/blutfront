// Ereignisse einer Szene, die nur bis zu ihrem Ende gelten.
import Phaser from 'phaser';

/** Hört auf ein Szenen-Ereignis, bis die Szene endet. Phaser räumt das nicht selbst auf: Sonst käme mit jedem Neuaufbau eine Kopie dazu. */
export function whileActive(scene: Phaser.Scene, event: string, fn: () => void) {
  scene.events.on(event, fn);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(event, fn));
}
