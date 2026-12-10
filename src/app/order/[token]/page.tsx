import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOrderByToken } from '@/lib/order';
import { STATUS_LABELS } from '@/lib/order-constants';
import { rub } from '@/lib/site';
import PayButton from '@/components/PayButton';
import { getPaymentState } from '@/lib/payments/config';
import { syncOrderPayments } from '@/lib/payments/service';

export const metadata: Metadata = { title: 'Ваш заказ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  let o = await getOrderByToken((await params).token);
  if (!o) notFound();
  // Клиент мог вернуться со страницы оплаты раньше, чем пришло уведомление: уточняем итог у провайдера сами.
  if (o.paymentStatus === 'pending') { await syncOrderPayments(o.id); o = (await getOrderByToken(o.publicToken))!; }
  const courier = o.deliveryType === 'courier';
  const online = o.paymentMethod === 'online';
  const canPay = online && o.paymentStatus !== 'paid' && o.status !== 'cancelled' && (await getPaymentState()).active;
  return (
    <div className="wrap max-w-3xl py-12 sm:py-16">
      <h1 className="text-5xl sm:text-6xl">Заказ № {o.number}</h1>
      <p className="mt-4 text-lg">Спасибо, {o.customerName}! Мы получили заказ и свяжемся с вами по телефону {o.phone}.</p>
      <p className="mt-2 text-ink-soft">Статус: {STATUS_LABELS[o.status] ?? o.status}{online ? `, оплата: ${o.paymentStatus === 'paid' ? 'получена' : 'не получена'}` : ''}. Сохраните эту страницу: по ссылке можно следить за заказом.</p>
      {online && (
        <section className="mt-8 rounded-2xl border border-sand bg-linen p-6">
          {o.paymentStatus === 'paid'
            ? <p className="text-lg">Оплата получена. Спасибо!</p>
            : o.status === 'cancelled'
              ? <p>Заказ отменён, оплата не требуется.</p>
              : <>
                  <p className="text-lg">{o.paymentStatus === 'pending' ? 'Оплата ещё не подтверждена банком.' : 'Заказ ожидает оплаты.'}</p>
                  <p className="mt-1 text-ink-soft">К оплате: {rub(o.totalKop)}. Если вы уже заплатили, подождите минуту и обновите страницу.</p>
                  <div className="mt-4">{canPay ? <PayButton token={o.publicToken} label={o.paymentStatus === 'pending' ? 'Открыть страницу оплаты' : 'Оплатить онлайн'} /> : <p className="text-ink-soft">Онлайн-оплата сейчас недоступна, мы свяжемся с вами и согласуем оплату.</p>}</div>
                </>}
        </section>
      )}
      <ul className="mt-8 divide-y divide-sand border-y border-sand">
        {o.items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-3"><span>{i.title}{i.optionName ? `, ${i.optionName}` : ''} × {i.qty}</span><span>{rub(i.lineTotalKop)}</span></li>)}
      </ul>
      <p className="mt-4 flex justify-between"><span>Товары</span><span>{rub(o.subtotalKop)}</span></p>
      <p className="flex justify-between"><span>Доставка</span><span>{courier ? (o.deliveryFeeKop ? rub(o.deliveryFeeKop) : 'уточнит менеджер') : 'не нужна'}</span></p>
      {o.bonusUsed > 0 && <p className="flex justify-between"><span>Оплачено бонусами</span><span>−{rub(o.bonusUsed * 100)}</span></p>}
      <p className="mt-2 flex justify-between text-2xl"><span>Итого</span><span>{rub(o.totalKop)}</span></p>
      <dl className="mt-8 grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
        <dt className="text-ink-soft">Получение</dt><dd>{courier ? `Курьер: ${o.address}` : `Самовывоз: ${o.store?.address ?? ''}${o.store?.floor ? `, ${o.store.floor}` : ''}`}</dd>
        <dt className="text-ink-soft">Дата и время</dt><dd>{o.deliveryDate.split('-').reverse().join('.')}, {o.deliveryTime}</dd>
        {o.recipientName && <><dt className="text-ink-soft">Получатель</dt><dd>{o.recipientName}{o.recipientPhone ? `, ${o.recipientPhone}` : ''}</dd></>}
        {o.cardText && <><dt className="text-ink-soft">Открытка</dt><dd className="whitespace-pre-line">{o.cardText}</dd></>}
        {o.comment && <><dt className="text-ink-soft">Комментарий</dt><dd className="whitespace-pre-line">{o.comment}</dd></>}
      </dl>
      <a href="/catalog" className="btn btn-quiet mt-10">Вернуться в каталог</a>
    </div>
  );
}
