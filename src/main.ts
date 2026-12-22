import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/cyrillic-400.css';
import '@fontsource/eb-garamond/cyrillic-600.css';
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
import { logError, logStart, logWarn } from './platform/logging';
import { getSettings, updateSettings } from './platform/save';
import { setTextSize } from './gfx/ui';
import { getLanguage, setLanguage, setMissingHandler, systemLanguage, t } from './i18n';
import { fitHires, installHires, watchHires } from './gfx/hires';
import { installParticleShare, setQuality } from './gfx/quality';
import { applyPageLanguage, installCjkWrap, loadLangFonts } from './gfx/langSupport';
import { setNoticeText } from './platform/storage';
import { installErrorHandlers } from './ui/errorScreen';
import { mergeBindings } from './input/actions';
import { onAction, setBindings, startInput } from './input/hub';
import { installFocus } from './gfx/focus';
import { desktop } from './platform/desktop';
import { isFullscreen, onFullscreenChange, setFullscreen } from './platform/display';

logStart();
setLanguage(getSettings().language ?? systemLanguage(navigator.language));
setMissingHandler((key) => logError('Text fehlt', key));
installErrorHandlers(() => ({
  title: t('error.title'),
  body: t('error.body'),
  reload: t('error.reload'),
  copy: t('error.copy'),
  copied: t('error.copied'),
}));
applyPageLanguage();
setNoticeText((n) => t(`notice.${n}`));
setBindings(mergeBindings(getSettings().keys));
setTextSize(getSettings().textSize ?? 100);
installCjkWrap();
setQuality(getSettings().quality ?? 'hoch');
installHires();
installParticleShare();

async function start() {
  try {
    await Promise.all([
      document.fonts.load('700 32px Cinzel'),
      document.fonts.load('900 32px Cinzel'),
      document.fonts.load('400 18px "EB Garamond"'),
      document.fonts.load('600 18px "EB Garamond"'),
      loadLangFonts(getLanguage()),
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
  // Hörproben für Tests (Pegel prüfen); lädt erst bei Bedarf
  (window as unknown as { __audioPreview: unknown }).__audioPreview = (what: string, bars?: number, wav?: boolean) =>
    import('./audio/preview').then((m) => m.renderPreview(what, bars, wav));
  game.events.once(Phaser.Core.Events.READY, () => startInput(game.canvas));
  installFocus(game);
  // Desktop-App: Vollbild aus den Einstellungen (im Browser verlangt das eine Spieleraktion).
  if (desktop) {
    if (getSettings().fullscreen) setFullscreen(true);
    // F11 und Alt+Enter gelten auch beim nächsten Start
    onFullscreenChange(() => updateSettings({ fullscreen: isFullscreen() }));
  }
  onAction((a) => {
    if (a === 'mute') sfx.toggleMute();
  });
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
    fitHires(game);
  };
  refit();
  // Phaser misst nach dem Start noch einmal nach und setzt dabei die Fläche zurück
  game.events.once(Phaser.Core.Events.READY, refit);
  watchHires(game);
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
}

start();
