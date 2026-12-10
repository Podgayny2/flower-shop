import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { notificationLog, orderItems, orders, stores } from '@/db/schema';
import { CHANNEL_LABELS, configuredAdminChannels, adminEmails, emailConfigured, sendEmail, sendMax, sendTelegram, type Channel } from './channels';
import { adminText, customerText, type NotifyEvent, type NotifyOrder } from './templates';

const siteUrl = () => process.env.SITE_URL || '';

async function log(orderId: number | null, event: string, audience: 'admin' | 'customer', channel: Channel, ok: boolean, error?: string) {
  try { await db.insert(notificationLog).values({ orderId, event, audience, channel, ok, error: error?.slice(0, 300) ?? null }); } catch (e) { console.error('[УВЕДОМЛЕНИЯ] не удалось записать журнал', e); }
}

async function loadOrder(orderId: number): Promise<NotifyOrder | null> {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) return null;
  const [items, st] = await Promise.all([
    db.select({ title: orderItems.title, optionName: orderItems.optionName, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(orderItems.id),
    o.storeId ? db.select({ address: stores.address }).from(stores).where(eq(stores.id, o.storeId)).limit(1) : Promise.resolve([]),
  ]);
  return { id: o.id, number: o.number, publicToken: o.publicToken, status: o.status, customerName: o.customerName, phone: o.phone, email: o.email, deliveryType: o.deliveryType, address: o.address, storeAddress: st[0]?.address ?? null, deliveryDate: o.deliveryDate, deliveryTime: o.deliveryTime, totalKop: o.totalKop, bonusUsed: o.bonusUsed, paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, comment: o.comment, items };
}

// Отправка администратору по всем настроенным каналам. Сбой одного канала не мешает остальным.
export async function sendToAdmins(subject: string, text: string): Promise<{ channel: Channel; ok: boolean; error?: string }[]> {
  const jobs: Record<Channel, () => Promise<void>> = {
    telegram: () => sendTelegram(text), max: () => sendMax(text), email: () => sendEmail(adminEmails(), subject, text),
  };
  return Promise.all(configuredAdminChannels().map(async (channel) => {
    try { await jobs[channel](); return { channel, ok: true }; } catch (e) { return { channel, ok: false, error: (e as Error).message }; }
  }));
}

// Главная точка входа. НИКОГДА не бросает исключений: сбой уведомления не должен ломать оформление заказа, оплату или смену статуса.
// Ошибки пишутся в журнал сервера и в таблицу notification_log (видны в карточке заказа).
export async function notifyOrder(event: NotifyEvent, orderId: number, extra: { status?: string } = {}): Promise<void> {
  try {
    const o = await loadOrder(orderId);
    if (!o) return;
    const a = adminText(event, o, siteUrl(), extra);
    for (const r of await sendToAdmins(a.subject, a.text)) {
      await log(o.id, event, 'admin', r.channel, r.ok, r.error);
      if (!r.ok) console.error(`[УВЕДОМЛЕНИЯ] ${CHANNEL_LABELS[r.channel]}: ${r.error}`);
    }
    const c = customerText(event, o, siteUrl(), extra);
    if (c && o.email && emailConfigured()) {
      try { await sendEmail(o.email, c.subject, c.text); await log(o.id, event, 'customer', 'email', true); }
      catch (e) { await log(o.id, event, 'customer', 'email', false, (e as Error).message); console.error(`[УВЕДОМЛЕНИЯ] письмо клиенту: ${(e as Error).message}`); }
    }
  } catch (e) { console.error('[УВЕДОМЛЕНИЯ] ошибка', e); }
}
// Запуск «в фоне»: ответ клиенту не ждёт отправки.
export const notifyInBackground = (event: NotifyEvent, orderId: number, extra: { status?: string } = {}) => { void notifyOrder(event, orderId, extra); };

export async function recentFailures(orderId: number) {
  return db.select().from(notificationLog).where(and(eq(notificationLog.orderId, orderId), eq(notificationLog.ok, false))).orderBy(desc(notificationLog.createdAt)).limit(5);
}
