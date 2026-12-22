// Verständlicher Fehlerbildschirm (HTML über dem Spiel) bei unerwarteten Fehlern.
import { takeInput } from '../input/hub';
import { logError, readLog } from '../platform/logging';
import { blockWrites } from '../platform/storage';

let shown = false;

export interface ErrorTexts {
  title: string;
  body: string;
  reload: string;
  copy: string;
  copied: string;
}

export function showErrorScreen(t: ErrorTexts) {
  if (shown) return;
  shown = true;
  const box = document.createElement('div');
  box.id = 'error-screen';
  box.setAttribute('role', 'alertdialog');
  box.style.cssText =
    'position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;' +
    'background:rgba(8,5,4,.94);color:#e8d9b8;font:20px "EB Garamond",serif;text-align:center;padding:24px';
  const h = document.createElement('h1');
  h.textContent = t.title;
  h.style.cssText = 'font:900 34px Cinzel,serif;color:#d9a441;margin:0';
  const p = document.createElement('p');
  p.textContent = t.body;
  p.style.maxWidth = '640px';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:16px';
  const buttons: HTMLButtonElement[] = [];
  const btn = (label: string, on: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'font:600 20px "EB Garamond",serif;padding:10px 22px;background:#5a1d16;color:#f3e6c8;border:2px solid #8a7a60;cursor:pointer';
    b.onclick = on;
    b.onfocus = () => (b.style.borderColor = '#f2d58a');
    b.onblur = () => (b.style.borderColor = '#8a7a60');
    buttons.push(b);
    row.appendChild(b);
    return b;
  };
  const reload = btn(t.reload, () => location.reload());
  const copy = btn(t.copy, () => {
    navigator.clipboard.writeText(readLog()).then(
      () => (copy.textContent = t.copied),
      (e) => logError('Protokoll nicht kopierbar', e),
    );
  });
  box.append(h, p, row);
  document.body.appendChild(box);
  reload.focus();
  // Tastatur und Controller: Richtungen wechseln den Knopf, Bestätigen löst ihn aus
  takeInput((a) => {
    const i = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
    if (a === 'confirm') buttons[i].click();
    else if (a === 'left' || a === 'up') buttons[Math.max(0, i - 1)].focus();
    else if (a === 'right' || a === 'down') buttons[Math.min(buttons.length - 1, i + 1)].focus();
  });
}

/** Unbehandelte Fehler: ins Protokoll, nichts mehr speichern, Fehlerbildschirm. */
export function installErrorHandlers(texts: () => ErrorTexts) {
  const fail = (context: string, err: unknown) => {
    logError(context, err);
    blockWrites();
    showErrorScreen(texts());
  };
  window.addEventListener('error', (e) => fail('Unbehandelter Fehler', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => fail('Unbehandelte Ablehnung', e.reason));
}
