import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-600.css';
import Phaser from 'phaser';
import { H, W } from './gfx/iso';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { DeployScene } from './scenes/DeployScene';
import { BattleScene } from './scenes/BattleScene';
import { EndScene } from './scenes/EndScene';
import { sfx } from './audio/sfx';

async function start() {
  try {
    await Promise.all([
      document.fonts.load('700 32px Cinzel'),
      document.fonts.load('900 32px Cinzel'),
      document.fonts.load('400 18px "EB Garamond"'),
      document.fonts.load('600 18px "EB Garamond"'),
    ]);
  } catch { /* Fallback-Schriften genügen */ }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#050404',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true },
    scene: [BootScene, MenuScene, DeployScene, BattleScene, EndScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game;
  // Handy: Adressleiste ein-/ausblenden oder Drehen ändert die sichtbare Höhe, dann neu einpassen.
  const refit = () => game.scale.refresh();
  window.visualViewport?.addEventListener('resize', refit);
  window.addEventListener('orientationchange', () => setTimeout(refit, 300));

  // Audio darf erst nach einer Nutzeraktion starten.
  const unlock = () => sfx.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  window.addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') sfx.toggleMute(); });
}

start();
