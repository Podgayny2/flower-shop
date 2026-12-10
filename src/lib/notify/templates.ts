import { STATUS_LABELS } from '../order-constants';

// Тексты уведомлений. Без базы и сети: проверяются обычными тестами.
export type NotifyOrder = {
  id: number; number: string; publicToken: string; status: string; customerName: string; phone: string; email: string | null;
  deliveryType: string; address: string; storeAddress: string | null; deliveryDate: string; deliveryTime: string;
  totalKop: number; bonusUsed: number; paymentMethod: string; paymentStatus: string; comment: string;
  items: { title: string; optionName: string | null; qty: number }[];
};
export type NotifyEvent = 'order_created' | 'order_paid' | 'order_refund_needed' | 'status_changed' | 'test';

const rub = (kop: number) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(kop / 100)} ₽`;
const day = (d: string) => d.split('-').reverse().join('.');
const payText = (o: NotifyOrder) => o.paymentMethod === 'online' ? (o.paymentStatus === 'paid' ? 'онлайн, оплачен' : 'онлайн, ждём оплату') : 'при получении';
const base = (siteUrl: string) => siteUrl.replace(/\/$/, '');

export function adminText(event: NotifyEvent, o: NotifyOrder, siteUrl: string, extra: { status?: string } = {}): { subject: string; text: string } {
  const link = `${base(siteUrl)}/admin/orders/${o.id}`;
  const lines = [
    `Заказ № ${o.number}`, `Сумма: ${rub(o.totalKop)}${o.bonusUsed ? ` (бонусами оплачено ${o.bonusUsed} ₽)` : ''}`, `Оплата: ${payText(o)}`,
    `Клиент: ${o.customerName}, ${o.phone}`,
    o.deliveryType === 'courier' ? `Доставка: ${o.address}` : `Самовывоз: ${o.storeAddress ?? 'магазин не указан'}`,
    `Когда: ${day(o.deliveryDate)}, ${o.deliveryTime}`,
    `Состав: ${o.items.map((i) => `${i.title}${i.optionName ? ` (${i.optionName})` : ''} × ${i.qty}`).join('; ')}`,
    ...(o.comment ? [`Комментарий клиента: ${o.comment}`] : []), `Открыть: ${link}`,
  ];
  const head: Record<NotifyEvent, string> = {
    order_created: '🌸 Новый заказ', order_paid: '✅ Заказ оплачен', order_refund_needed: '⚠️ Нужен возврат денег',
    status_changed: extra.status === 'cancelled' ? '❌ Заказ отменён' : `Статус заказа изменён: ${STATUS_LABELS[extra.status ?? o.status] ?? extra.status}`, test: 'Проверка',
  };
  const subj: Record<NotifyEvent, string> = {
    order_created: `Новый заказ № ${o.number}`, order_paid: `Заказ № ${o.number} оплачен`, order_refund_needed: `Нужен возврат: заказ № ${o.number}`,
    status_changed: extra.status === 'cancelled' ? `Заказ № ${o.number} отменён` : `Заказ № ${o.number}: ${STATUS_LABELS[extra.status ?? o.status] ?? ''}`, test: 'Проверка',
  };
  const extraLine = event === 'order_refund_needed' ? '\nПо этому заказу получены деньги, но заказ отменён или оплачен дважды. Верните платёж в личном кабинете ЮKassa и отметьте это в заказе.' : '';
  return { subject: subj[event], text: `${head[event]}\n\n${lines.join('\n')}${extraLine}` };
}

// Письма клиенту: только сообщения о его заказе. Рекламы нет.
export function customerText(event: NotifyEvent, o: NotifyOrder, siteUrl: string, extra: { status?: string } = {}): { subject: string; text: string } | null {
  const link = `${base(siteUrl)}/order/${o.publicToken}`, hi = `Здравствуйте, ${o.customerName}!`;
  const tail = `\n\nСтраница заказа: ${link}`;
  if (event === 'order_created') return { subject: `Заказ № ${o.number} принят`, text: `${hi}\n\nМы получили ваш заказ № ${o.number} на сумму ${rub(o.totalKop)}. Дата и время: ${day(o.deliveryDate)}, ${o.deliveryTime}. Мы свяжемся с вами по телефону ${o.phone}, если потребуется уточнить детали.${o.paymentMethod === 'online' && o.paymentStatus !== 'paid' ? '\n\nЗаказ ожидает оплаты — оплатить можно на странице заказа.' : ''}${tail}` };
  if (event === 'order_paid') return { subject: `Заказ № ${o.number} оплачен`, text: `${hi}\n\nОплата заказа № ${o.number} получена. Спасибо!${tail}` };
  if (event === 'status_changed' && extra.status && extra.status !== 'new') return { subject: `Заказ № ${o.number}: ${STATUS_LABELS[extra.status] ?? extra.status}`, text: `${hi}\n\nСтатус вашего заказа № ${o.number}: «${STATUS_LABELS[extra.status] ?? extra.status}».${tail}` };
  return null;
}
