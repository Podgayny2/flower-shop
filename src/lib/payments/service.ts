import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { orderItems, orders, paymentEvents, payments } from '@/db/schema';
import { notifyInBackground } from '../notify';
import { paymentsEnabled } from './config';
import { getProvider, type RemotePayment } from './provider';
import { buildReceiptLines, HANDLED_EVENTS } from './pure';

export class PaymentError extends Error {}
const REUSE_MINUTES = 30;

// Создаёт платёж (или возвращает ссылку на ещё действующий) и отдаёт адрес страницы оплаты у провайдера.
// Сумма берётся из заказа в базе — от клиента приходит только «хочу оплатить этот заказ».
export async function startOnlinePayment(orderId: number): Promise<{ url: string }> {
  const provider = getProvider();
  if (!(await paymentsEnabled())) throw new PaymentError('Онлайн-оплата сейчас недоступна. Позвоните нам — примем оплату по телефону или при получении.');
  return db.transaction(async (tx) => {
    // Блокировка заказа: два одновременных нажатия «Оплатить» не создадут два платежа.
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for('update');
    if (!o) throw new PaymentError('Заказ не найден.');
    if (o.paymentMethod !== 'online') throw new PaymentError('Для этого заказа выбрана оплата при получении.');
    if (o.status === 'cancelled') throw new PaymentError('Заказ отменён, оплатить его нельзя.');
    if (o.paymentStatus === 'paid') throw new PaymentError('Заказ уже оплачен.');
    if (o.totalKop < 100) throw new PaymentError('Сумма к оплате меньше 1 ₽.');

    const [last] = await tx.select().from(payments).where(and(eq(payments.orderId, o.id), eq(payments.status, 'pending'))).orderBy(desc(payments.createdAt)).limit(1);
    if (last?.confirmationUrl && last.amountKop === o.totalKop && Date.now() - last.createdAt.getTime() < REUSE_MINUTES * 60_000) return { url: last.confirmationUrl };

    const siteUrl = (process.env.SITE_URL || '').replace(/\/$/, '');
    if (!/^https?:\/\//.test(siteUrl)) throw new PaymentError('На сервере не задан SITE_URL — не к чему возвращать клиента после оплаты.');
    const wantReceipt = process.env.YOOKASSA_RECEIPT === '1';
    const items = wantReceipt ? await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(orderItems.id) : [];
    const remote = await provider.createPayment({
      amountKop: o.totalKop, description: `Заказ № ${o.number}`, orderNumber: o.number, idempotenceKey: randomUUID(),
      returnUrl: `${siteUrl}/order/${o.publicToken}`,
      receipt: wantReceipt ? { lines: buildReceiptLines(items, o.deliveryFeeKop, o.bonusUsed), email: o.email, phone: o.phone } : undefined,
    });
    await tx.insert(payments).values({ orderId: o.id, provider: provider.name, providerPaymentId: remote.id, status: 'pending', amountKop: o.totalKop, confirmationUrl: remote.confirmationUrl });
    await tx.update(orders).set({ paymentStatus: 'pending' }).where(eq(orders.id, o.id));
    return { url: remote.confirmationUrl! };
  });
}

// Применяет СОСТОЯНИЕ, полученное от провайдера по нашему API-запросу, к платежу и заказу. Безопасно вызывать сколько угодно раз:
// завершённый платёж повторно не обрабатывается, заказ оплачивается один раз.
type Applied = { r: 'applied' | 'ignored' | 'unknown'; orderId?: number; paid?: boolean; refund?: boolean };
export async function applyRemotePayment(remote: RemotePayment): Promise<'applied' | 'ignored' | 'unknown'> {
  const provider = getProvider().name;
  const out = await db.transaction(async (tx): Promise<Applied> => {
    const [p] = await tx.select().from(payments).where(and(eq(payments.provider, provider), eq(payments.providerPaymentId, remote.id))).limit(1).for('update');
    if (!p) return { r: 'unknown' };
    if (p.status !== 'pending') return { r: 'ignored' }; // уже итог: succeeded/canceled не меняются
    const [o] = await tx.select().from(orders).where(eq(orders.id, p.orderId)).limit(1).for('update');
    if (!o) return { r: 'unknown' };
    if (remote.amountKop !== p.amountKop) { console.error(`[ОПЛАТА] сумма платежа ${remote.id} не совпадает: у провайдера ${remote.amountKop}, у нас ${p.amountKop}. Платёж не засчитан.`); return { r: 'ignored' }; }

    if (remote.status === 'succeeded') {
      const duplicate = o.paymentStatus === 'paid';            // заказ уже оплачен другим платежом
      const needsRefund = duplicate || o.status === 'cancelled'; // деньги получены, а заказ отменён/оплачен дважды → вернуть вручную
      await tx.update(payments).set({ status: 'succeeded', paidAt: new Date(), refundState: needsRefund ? 'needed' : null }).where(eq(payments.id, p.id));
      if (!duplicate) await tx.update(orders).set({ paymentStatus: 'paid' }).where(eq(orders.id, o.id));
      return { r: 'applied', orderId: o.id, paid: !duplicate, refund: needsRefund };
    }
    if (remote.status === 'canceled') {
      await tx.update(payments).set({ status: 'canceled' }).where(eq(payments.id, p.id));
      const [still] = await tx.select({ id: payments.id }).from(payments).where(and(eq(payments.orderId, o.id), eq(payments.status, 'pending'))).limit(1);
      if (o.paymentStatus === 'pending' && !still) await tx.update(orders).set({ paymentStatus: 'unpaid' }).where(eq(orders.id, o.id)); // можно попробовать оплатить снова
      return { r: 'applied', orderId: o.id };
    }
    return { r: 'ignored' }; // pending / waiting_for_capture: ждём
  });
  // Уведомления только при реальном изменении (повторное уведомление провайдера сюда уже не дойдёт).
  if (out.orderId && out.paid) notifyInBackground('order_paid', out.orderId);
  if (out.orderId && out.refund) notifyInBackground('order_refund_needed', out.orderId);
  return out.r;
}

// Обработка серверного уведомления. Тело уведомления не доверяется: по номеру платежа мы сами спрашиваем у провайдера, что с ним.
export async function processWebhook(event: string, paymentId: string): Promise<'processed' | 'duplicate' | 'ignored'> {
  const provider = getProvider();
  if (!(HANDLED_EVENTS as readonly string[]).includes(event)) return 'ignored';
  const eventKey = `${event}:${paymentId}`;
  await db.insert(paymentEvents).values({ provider: provider.name, eventKey }).onConflictDoNothing();
  const [ev] = await db.select().from(paymentEvents).where(and(eq(paymentEvents.provider, provider.name), eq(paymentEvents.eventKey, eventKey))).limit(1);
  if (ev?.processedAt) return 'duplicate';
  // Чужие номера платежей не доходят до запроса к провайдеру.
  const [known] = await db.select({ id: payments.id }).from(payments).where(and(eq(payments.provider, provider.name), eq(payments.providerPaymentId, paymentId))).limit(1);
  if (known) await applyRemotePayment(await provider.getPayment(paymentId)); // ошибка сети → исключение → ответ 500 → провайдер повторит уведомление
  else console.warn(`[ОПЛАТА] уведомление про неизвестный платёж ${paymentId} пропущено`);
  await db.update(paymentEvents).set({ processedAt: new Date() }).where(and(eq(paymentEvents.provider, provider.name), eq(paymentEvents.eventKey, eventKey)));
  return 'processed';
}

// Запасной путь на случай, если уведомление не дошло: при открытии страницы заказа сами уточняем у провайдера судьбу ожидающих платежей.
export async function syncOrderPayments(orderId: number): Promise<void> {
  const provider = getProvider();
  if (!provider.isConfigured()) return;
  const pend = await db.select().from(payments).where(and(eq(payments.orderId, orderId), eq(payments.status, 'pending')));
  for (const p of pend) {
    try { await applyRemotePayment(await provider.getPayment(p.providerPaymentId)); }
    catch (e) { console.error(`[ОПЛАТА] не удалось проверить платёж ${p.providerPaymentId}:`, e); }
  }
}
