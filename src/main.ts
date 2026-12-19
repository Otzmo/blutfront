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
import { CampaignSetupScene } from './scenes/CampaignSetupScene';
import { MapScene } from './scenes/MapScene';
import { FameScene } from './scenes/FameScene';
import { sfx } from './audio/sfx';
import { logStart, logWarn } from './platform/logging';
import { setNoticeText } from './platform/storage';
import { installErrorHandlers } from './ui/errorScreen';

logStart();
installErrorHandlers(() => ({
  title: 'Ein Fehler ist aufgetreten',
  body: 'Das Spiel muss neu geladen werden. Dein Spielstand wurde nicht überschrieben. Das Protokoll hilft uns bei der Fehlersuche.',
  reload: 'Neu laden',
  copy: 'Protokoll kopieren',
  copied: 'Kopiert',
}));
setNoticeText(
  (n) =>
    ({
      backup: 'Ein Spielstand war beschädigt. Die letzte Sicherung wurde geladen.',
      lost: 'Ein Spielstand war beschädigt und konnte nicht geladen werden. Er bleibt für die Fehlersuche erhalten.',
      writeFailed: 'Speichern fehlgeschlagen. Ist der Speicher voll?',
    })[n],
);

async function start() {
  try {
    await Promise.all([
      document.fonts.load('700 32px Cinzel'),
      document.fonts.load('900 32px Cinzel'),
      document.fonts.load('400 18px "EB Garamond"'),
      document.fonts.load('600 18px "EB Garamond"'),
    ]);
  } catch (e) {
    logWarn(`Schriften nicht geladen, Ersatzschriften: ${String(e)}`);
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#050404',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true },
    scene: [BootScene, MenuScene, DeployScene, BattleScene, EndScene, CampaignSetupScene, MapScene, FameScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game;
  // Handy: Manche Browser (z. B. iOS, In-App-Browser) melden mehr Höhe, als sichtbar ist.
  // Darum den wirklich sichtbaren Bereich messen und das Spiel genau dort einpassen.
  const box = document.getElementById('game')!;
  const refit = () => {
    const vv = window.visualViewport;
    const w = Math.round(vv?.width ?? window.innerWidth);
    const h = Math.round(Math.min(vv?.height ?? window.innerHeight, window.innerHeight));
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    box.style.top = `${Math.round(vv?.offsetTop ?? 0)}px`;
    box.style.left = `${Math.round(vv?.offsetLeft ?? 0)}px`;
    game.scale.refresh();
  };
  refit();
  window.visualViewport?.addEventListener('resize', refit);
  window.visualViewport?.addEventListener('scroll', refit);
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', () => {
    refit();
    setTimeout(refit, 300);
    setTimeout(refit, 800);
  });

  // Audio darf erst nach einer Nutzeraktion starten.
  const unlock = () => sfx.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') sfx.toggleMute();
  });
}

start();
