// Zoom im Feldlager: Mausrad, zwei Finger, rechte Maustaste verschiebt, Q/E bzw. LB/RB, Knöpfe − / + links über der Leiste.
// Zurück zeigt wieder die ganze Karte, wenn kein Fenster offen ist (die Fenster beantworten Zurück zuerst).
import { sceneActions } from '../../gfx/focus';
import { PANEL_TOP } from '../../gfx/iso';
import { MOBILE } from '../../gfx/mobile';
import { button } from '../../gfx/ui';
import type { DeployScene } from '../DeployScene';

export function setupDeployZoom(scene: DeployScene) {
  const zc = scene.zc;
  const zoomBy = (k: number) => zc.apply(zc.zoom * k);
  sceneActions(scene, {
    // Reiterwechsel im Trupp-Fenster geht vor (wird vorher angemeldet)
    tabNext: () => {
      zoomBy(1.25);
      return true;
    },
    tabPrev: () => {
      zoomBy(0.8);
      return true;
    },
    back: () => {
      if (zc.zoom <= 1.001) return false;
      zc.apply(1);
      return true;
    },
  });
  // Handy: Zoomen mit zwei Fingern, daher ohne Knöpfe
  if (MOBILE) return;
  const y = PANEL_TOP - 30;
  button(scene, 36, y, 40, 40, '−', () => zoomBy(1 / 1.25), { size: 20 });
  button(scene, 82, y, 40, 40, '+', () => zoomBy(1.25), { size: 20 });
}
