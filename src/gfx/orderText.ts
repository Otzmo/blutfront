// Namen und Erklärungen der Befehle (Feldlager, Schlacht, Hilfe).
import type { MoveOrder, Orders } from '../core/types';
import { t } from '../i18n';

/** Kurzer Name eines Bewegungsbefehls. */
export const moveName = (m: MoveOrder): string => t(`order.${m}.name`);
/** Erklärung eines Bewegungsbefehls. */
export const moveText = (m: MoveOrder, wait?: number): string =>
  t(`order.${m}.text`, { wait: wait === undefined ? t('order.waitChosen') : t('order.waitSeconds', { n: wait }) });

export const pathText = (): string => t('order.path.draw');
export const pathAttackText = (): string => t('order.path.attack');
export const pathHoldText = (): string => t('order.path.hold');

/** Bewegungsbefehle in der Reihenfolge des Feldlagers. */
export const MOVE_CHOICES: readonly MoveOrder[] = ['vorruecken', 'halten', 'warten', 'flanke', 'abstand'];

/** Kurzbeschreibung der Befehle eines Trupps. */
export function ordersText(o: Orders): string {
  if (o.move === 'flanke' && o.path?.length) return t(o.pathHold ? 'order.path.ownHoldText' : 'order.path.ownText');
  return moveText(o.move, o.wait);
}

/** Kurzer Name der Befehle, z. B. „Abwarten 10 s“. */
export function ordersShort(o: Orders): string {
  if (o.move === 'warten') return t('order.waitShort', { n: o.wait });
  if (o.move === 'flanke' && o.path?.length) return t(o.pathHold ? 'order.path.ownHold' : 'order.path.own');
  return moveName(o.move);
}
