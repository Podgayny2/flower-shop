import { notFound } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { orderItems, orderNotes, orders, orderStatusHistory, payments, stores, users } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { recentFailures } from '@/lib/notify';
import { CHANNEL_LABELS, type Channel } from '@/lib/notify/channels';
import { STATUS_LABELS } from '@/lib/order-constants';
import { FINAL_STATUSES } from '@/lib/order-status';
import { can } from '@/lib/permissions';
import { addOrderNote, markRefundDone, setOrderStatus } from '../../actions';
import { Flash, fmtDate, fmtDay, money, statusLabel, type SP } from '../../ui';

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const staff = await requireStaff('orders.view', `/admin/orders/${id}`);
  const oid = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  const [o] = oid ? await db.select().from(orders).where(eq(orders.id, oid)).limit(1) : [];
  if (!o) notFound();
  const sp = await searchParams;
  const [items, history, notes, [store], [cust], pays, fails] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(orderItems.id),
    db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, o.id)).orderBy(desc(orderStatusHistory.createdAt), desc(orderStatusHistory.id)),
    db.select({ n: orderNotes, author: users.name }).from(orderNotes).leftJoin(users, eq(orderNotes.authorId, users.id)).where(eq(orderNotes.orderId, o.id)).orderBy(desc(orderNotes.createdAt)),
    o.storeId ? db.select().from(stores).where(eq(stores.id, o.storeId)).limit(1) : Promise.resolve([]),
    o.userId ? db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, o.userId)).limit(1) : Promise.resolve([]),
    db.select().from(payments).where(eq(payments.orderId, o.id)).orderBy(desc(payments.createdAt)),
    recentFailures(o.id),
  ]);
  const payLabel = o.paymentMethod === 'online' ? (o.paymentStatus === 'paid' ? 'оплачен онлайн' : o.paymentStatus === 'pending' ? 'онлайн: ждём оплату' : 'онлайн: не оплачен') : 'при получении';
  const payStatusRu: Record<string, string> = { pending: 'ожидает', succeeded: 'оплачен', canceled: 'отменён' };
  const final = FINAL_STATUSES.includes(o.status), canManage = can(staff.role, 'orders.manage');
  const row = (k: string, v: React.ReactNode) => <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5"><dt className="text-ink-soft">{k}</dt><dd>{v || '—'}</dd></div>;
  return (
    <>
      <Flash sp={sp} />
      <a href="/admin/orders" className="text-ink-soft hover:underline">← Все заказы</a>
      <h2 className="mt-3 text-4xl">Заказ № {o.number} <span className="badge align-middle">{statusLabel(o.status)}</span></h2>
      <p className="mt-1 text-ink-soft">Оформлен {fmtDate(o.createdAt)} · оплата: {payLabel}</p>
      {pays.some((x) => x.refundState === 'needed') && <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-900">Нужен возврат денег клиенту: по этому заказу есть оплаченный онлайн платёж, а заказ отменён или оплачен дважды. Верните деньги в личном кабинете ЮKassa и отметьте это ниже.</p>}

      {fails.length > 0 && <p role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">Не все уведомления по этому заказу дошли: {fails.map((f) => `${f.audience === 'admin' ? 'администратору' : 'клиенту'}, ${CHANNEL_LABELS[f.channel as Channel] ?? f.channel} (${fmtDate(f.createdAt)}): ${f.error ?? 'ошибка'}`).join('; ')}. Проверьте настройки в разделе «Настройки» и позвоните клиенту при необходимости.</p>}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card"><h3 className="text-2xl">Клиент и получение</h3><dl className="mt-3">
          {row('Имя', cust && can(staff.role, 'users.view') ? <a className="underline" href={`/admin/users/${cust.id}`}>{o.customerName}</a> : o.customerName)}
          {row('Аккаунт', cust ? 'зарегистрирован' : 'без регистрации')}
          {row('Телефон', <a href={`tel:${o.phone}`} className="underline">{o.phone}</a>)}{row('Почта', o.email)}
          {row('Получение', o.deliveryType === 'courier' ? 'Курьер' : 'Самовывоз')}
          {row(o.deliveryType === 'courier' ? 'Адрес' : 'Магазин', o.deliveryType === 'courier' ? o.address : store ? `${store.name}, ${store.address}` : 'магазин удалён')}
          {row('Дата и время', `${fmtDay(o.deliveryDate)}, ${o.deliveryTime}`)}
          {row('Получатель', [o.recipientName, o.recipientPhone].filter(Boolean).join(', '))}
          {row('Текст открытки', o.cardText)}{row('Комментарий', o.comment)}
        </dl></section>

        <section className="card"><h3 className="text-2xl">Состав и сумма</h3>
          <ul className="mt-3 divide-y divide-sand/60">{items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-2"><span>{i.title}{i.optionName ? ` (${i.optionName})` : ''} × {i.qty}</span><span>{money(i.lineTotalKop)}</span></li>)}</ul>
          <dl className="mt-3 space-y-1 border-t border-sand pt-3">
            <div className="flex justify-between"><dt>Товары</dt><dd>{money(o.subtotalKop)}</dd></div>
            <div className="flex justify-between"><dt>Доставка</dt><dd>{money(o.deliveryFeeKop)}</dd></div>
            {o.bonusUsed > 0 && <div className="flex justify-between"><dt>Оплачено бонусами</dt><dd>−{money(o.bonusUsed * 100)}</dd></div>}
            <div className="flex justify-between text-xl font-medium"><dt>К оплате</dt><dd>{money(o.totalKop)}</dd></div>
          </dl>
        </section>
      </div>

      {(pays.length > 0 || o.paymentMethod === 'online') && (
        <section className="card mt-6"><h3 className="text-2xl">Онлайн-оплата</h3>
          {!pays.length ? <p className="mt-3 text-ink-soft">Клиент выбрал онлайн-оплату, но платёж ещё не создан (не нажимал «Оплатить»).</p> : (
            <ul className="mt-3 divide-y divide-sand/60">{pays.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>{money(x.amountKop)} · {payStatusRu[x.status] ?? x.status} · {fmtDate(x.paidAt ?? x.createdAt)}<span className="block text-sm text-ink-soft">№ в ЮKassa: {x.providerPaymentId}{x.refundState === 'needed' ? ' · нужен возврат' : x.refundState === 'done' ? ' · деньги возвращены' : ''}</span></span>
                {x.refundState === 'needed' && can(staff.role, 'payments.manage') && <form action={markRefundDone}><input type="hidden" name="paymentId" value={x.id} /><input type="hidden" name="orderId" value={o.id} /><button className="btn btn-quiet btn-sm">Деньги возвращены</button></form>}
              </li>))}</ul>
          )}
        </section>
      )}

      {canManage && (
        <section className="card mt-6"><h3 className="text-2xl">Статус заказа</h3>
          {final ? <p className="mt-3 text-ink-soft">Заказ завершён («{statusLabel(o.status)}»), статус изменить нельзя.</p> : (
            <form action={setOrderStatus} className="mt-3 grid gap-3 sm:grid-cols-[14rem_1fr_auto]">
              <input type="hidden" name="id" value={o.id} />
              <select name="status" defaultValue={o.status} className="input" aria-label="Новый статус">{Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <input name="comment" maxLength={300} placeholder="Комментарий к смене статуса (необязательно)" className="input" />
              <button className="btn btn-primary btn-sm">Сохранить</button>
            </form>
          )}
          <p className="mt-3 text-sm text-ink-soft">Бонусы начисляются автоматически один раз, когда заказ получает статус «{STATUS_LABELS.done}». При отмене списанные бонусы возвращаются клиенту. «{STATUS_LABELS.done}» и «{STATUS_LABELS.cancelled}» изменить потом нельзя.</p>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card"><h3 className="text-2xl">Внутренние комментарии</h3><p className="text-sm text-ink-soft">Клиент их не видит.</p>
          {canManage && <form action={addOrderNote} className="mt-3 flex gap-3"><input type="hidden" name="id" value={o.id} /><input name="text" required maxLength={1000} className="input" placeholder="Например: клиент просит позвонить за час до доставки" aria-label="Комментарий" /><button className="btn btn-quiet btn-sm">Добавить</button></form>}
          <ul className="mt-4 space-y-3">{notes.map(({ n, author }) => <li key={n.id}><p>{n.text}</p><p className="text-sm text-ink-soft">{author ?? 'Сотрудник'} · {fmtDate(n.createdAt)}</p></li>)}{!notes.length && <li className="text-ink-soft">Пока нет.</li>}</ul>
        </section>
        <section className="card"><h3 className="text-2xl">История статусов</h3>
          <ul className="mt-4 space-y-3">{history.map((h) => <li key={h.id}><p>{statusLabel(h.status)}{h.comment ? ` — ${h.comment}` : ''}</p><p className="text-sm text-ink-soft">{fmtDate(h.createdAt)}</p></li>)}</ul>
        </section>
      </div>
    </>
  );
}
