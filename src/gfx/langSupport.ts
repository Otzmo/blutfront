// Was andere Sprachen über die Texte hinaus brauchen: Schriftzeichen nachladen und chinesischen Zeilenumbruch.
import Phaser from 'phaser';
import { getLanguage, t, type Lang } from '../i18n';
import { hasCjk, wrapCjk } from './cjkWrap';
import { logWarn } from '../platform/logging';

/** Beispielzeichen je Sprache, damit der Browser die passenden Schriftteile vor dem ersten Zeichnen lädt. */
const SAMPLE: Partial<Record<Lang, string>> = { ru: 'Жжё', fr: 'œéç', es: 'ñ¿¡' };

/** Texte der Seite außerhalb des Spielfelds (Hinweis zum Drehen des Handys) in der gewählten Sprache. */
export function applyPageLanguage() {
  document.documentElement.lang = getLanguage();
  const turn = document.getElementById('turn-text');
  if (turn) turn.textContent = t('page.turn');
}

/** Lädt die Schriftteile der Sprache (Kyrillisch usw.). Chinesisch nutzt die Schrift des Systems. */
export async function loadLangFonts(lang: Lang): Promise<void> {
  const sample = SAMPLE[lang];
  if (!sample) return;
  try {
    await Promise.all(['400 18px "EB Garamond"', '600 18px "EB Garamond"'].map((f) => document.fonts.load(f, sample)));
  } catch (e) {
    logWarn(`Schriftteile für ${lang} nicht geladen: ${String(e)}`);
  }
}

type WrapFn = (text: string, context: CanvasRenderingContext2D, width: number) => string;
type WrapProto = { basicWordWrap: WrapFn; advancedWordWrap: WrapFn; letterSpacing: number };

/** Phasers Umbruch kennt nur Leerzeichen; Text mit chinesischen Zeichen bricht stattdessen zwischen Zeichen um. */
export function installCjkWrap(): void {
  const proto = Phaser.GameObjects.Text.prototype as unknown as WrapProto;
  for (const name of ['basicWordWrap', 'advancedWordWrap'] as const) {
    const orig = proto[name];
    proto[name] = function (this: WrapProto, text, context, width) {
      if (!hasCjk(text)) return orig.call(this, text, context, width);
      const gap = this.letterSpacing;
      return wrapCjk(text, width, (s) => context.measureText(s).width + [...s].length * gap);
    };
  }
}
