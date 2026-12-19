import { desktop } from './desktop';
import { logError } from './logging';

/** Vollbild: in der Desktop-App über das Fenster, im Browser über die Fullscreen-API. */
export function isFullscreen(): boolean {
  if (desktop) return desktop.isFullscreen();
  return !!document.fullscreenElement;
}

/** Schaltet Vollbild um. Im Browser nur direkt nach einer Spieleraktion erlaubt (Klick, Taste). */
export function setFullscreen(on: boolean): void {
  if (desktop) {
    desktop.setFullscreen(on);
    return;
  }
  if (on === !!document.fullscreenElement) return;
  const req = on ? document.documentElement.requestFullscreen() : document.exitFullscreen();
  req.catch((e: unknown) => logError('Vollbild nicht umschaltbar', e));
}

/** Ruft `fn` auf, wenn sich das Vollbild ändert (auch durch F11 oder Esc im Browser). */
export function onFullscreenChange(fn: () => void): () => void {
  document.addEventListener('fullscreenchange', fn);
  return () => document.removeEventListener('fullscreenchange', fn);
}
