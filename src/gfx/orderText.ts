// Namen und Erklärungen der Befehle (Feldlager, Schlacht, Hilfe).
import { startOf, type MoveOrder, type Orders, type OrderStart } from '../core/types';
import { t } from '../i18n';

/** Kurzer Name eines Bewegungsbefehls. */
export const moveName = (m: MoveOrder): string => t(`order.${m}.name`);
/** Erklärung eines Bewegungsbefehls. */
export const moveText = (m: MoveOrder): string => t(`order.${m}.text`);

/** Beschriftung einer Startzeit auf ihrem Knopf. */
export const startName = (s: OrderStart): string =>
  s === 'nah' ? t('order.start.near') : s === 0 ? t('order.start.now') : t('deploy.seconds', { n: s });
/** Erklärung einer Startzeit. */
export const startText = (s: OrderStart): string =>
  s === 'nah' ? t('order.start.nearText') : s === 0 ? t('order.start.nowText') : t('order.start.afterText', { n: s });
/** Die Startzeiten auf einen Blick (Handbuch). */
export const startHelp = (): string => t('order.start.help');

export const pathText = (): string => t('order.path.draw');
export const pathAttackText = (): string => t('order.path.attack');
export const pathHoldText = (): string => t('order.path.hold');

/** Bewegungsbefehle in der Reihenfolge des Feldlagers. */
export const MOVE_CHOICES: readonly MoveOrder[] = ['vorruecken', 'flanke', 'abstand', 'halten'];

/** Kurzbeschreibung der Befehle eines Trupps. */
export function ordersText(o: Orders): string {
  const start = startOf(o);
  // Mit Startzeit zählt vor allem das Warten; die Bewegung zeigt schon ihr Knopf, und der Text muss ins Fenster passen.
  if (start !== 0) return startText(start);
  return o.move === 'flanke' && o.path?.length ? t(o.pathHold ? 'order.path.ownHoldText' : 'order.path.ownText') : moveText(o.move);
}

/** Kurzer Name der Befehle, z. B. „Vorrücken, nach 10 s“. */
export function ordersShort(o: Orders): string {
  const order = o.move === 'flanke' && o.path?.length ? t(o.pathHold ? 'order.path.ownHold' : 'order.path.own') : moveName(o.move);
  const start = startOf(o);
  if (start === 0) return order;
  return start === 'nah' ? t('order.start.shortNear', { order }) : t('order.start.shortAfter', { order, n: start });
}
