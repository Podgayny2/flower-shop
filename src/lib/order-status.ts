import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { bonusTransactions, orders, orderStatusHistory, payments } from '@/db/schema';
import { accrualFor } from './bonus-math';
import { notifyOrder } from './notify';
import { STATUS_LABELS } from './order-constants';

export const ACCRUAL_STATUS = 'done';              // бонусы начисляются только когда заказ стал «Выполнен»
export const FINAL_STATUSES = ['done', 'cancelled']; // из завершённых статусов вернуться нельзя
export const ORDER_STATUSES = Object.keys(STATUS_LABELS);

// Единственное место, где меняется статус заказа (его же будет вызывать админ-панель на Этапе 7).
// Всё в одной транзакции под блокировкой заказа: статус, история, начисление или возврат бонусов.
export async function changeOrderStatus(orderId: number, status: string, comment?: string | null): Promise<{ changed: boolean; reason?: string; accrued?: number; refunded?: number; moneyRefundNeeded?: boolean }> {
  if (!ORDER_STATUSES.includes(status)) throw new Error(`Неизвестный статус: ${status}`);
  const result = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for('update');
    if (!o) return { changed: false, reason: 'Заказ не найден' };
    if (o.status === status) return { changed: false, reason: 'Этот статус уже установлен' };
    if (FINAL_STATUSES.includes(o.status)) return { changed: false, reason: `Заказ уже «${STATUS_LABELS[o.status]}», статус изменить нельзя` };
    await tx.update(orders).set({ status }).where(eq(orders.id, o.id));
    await tx.insert(orderStatusHistory).values({ orderId: o.id, status, comment: comment ?? null });
    let accrued = 0, refunded = 0, moneyRefundNeeded = false;
    if (o.userId && status === ACCRUAL_STATUS) {
      const amount = accrualFor(o.subtotalKop, o.bonusUsed, o.bonusAccrualBps);
      if (amount > 0) {
        // уникальный индекс (order_id, kind) — вторая линия защиты от повторного начисления
        const r = await tx.insert(bonusTransactions).values({ userId: o.userId, orderId: o.id, amount, kind: 'accrual', comment: `Заказ № ${o.number}` }).onConflictDoNothing().returning({ id: bonusTransactions.id });
        if (r.length) accrued = amount;
      }
    }
    if (o.userId && status === 'cancelled' && o.bonusUsed > 0) {
      const r = await tx.insert(bonusTransactions).values({ userId: o.userId, orderId: o.id, amount: o.bonusUsed, kind: 'refund', comment: `Возврат бонусов: заказ № ${o.number} отменён` }).onConflictDoNothing().returning({ id: bonusTransactions.id });
      if (r.length) refunded = o.bonusUsed;
    }
    if (status === 'cancelled') {
      // Если заказ уже оплачен онлайн, деньги нужно вернуть клиенту (в личном кабинете ЮKassa). Помечаем платежи, чтобы про них не забыли.
      const r = await tx.update(payments).set({ refundState: 'needed' }).where(and(eq(payments.orderId, o.id), eq(payments.status, 'succeeded'), isNull(payments.refundState))).returning({ id: payments.id });
      moneyRefundNeeded = r.length > 0;
    }
    return { changed: true, accrued, refunded, moneyRefundNeeded };
  });
  // Уведомления после фиксации в базе. Ждём отправки (а не «в фоне»), чтобы это работало и в консольном скрипте; сбой отправки статус не откатывает.
  if (result.changed) {
    await notifyOrder('status_changed', orderId, { status });
    if (result.moneyRefundNeeded) await notifyOrder('order_refund_needed', orderId);
  }
  return result;
}
