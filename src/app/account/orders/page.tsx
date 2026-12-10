import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { orderItems, orders } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { STATUS_LABELS } from '@/lib/order-constants';
import { rub } from '@/lib/site';

export default async function OrdersPage() {
  const u = await requireUser('/account/orders');
  const list = await db.select().from(orders).where(eq(orders.userId, u.id)).orderBy(desc(orders.createdAt), desc(orders.id)).limit(100);
  const items = list.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, list.map((o) => o.id))).orderBy(orderItems.id) : [];
  if (!list.length) return <div><p className="text-ink-soft">Заказов пока нет.</p><a href="/catalog" className="btn btn-primary mt-6">Перейти в каталог</a></div>;
  return (
    <ul className="space-y-6">
      {list.map((o) => (
        <li key={o.id} className="rounded-2xl border border-sand p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-2xl">Заказ № {o.number}</h2>
            <span className="rounded-full bg-linen px-4 py-1 text-base">{STATUS_LABELS[o.status] ?? o.status}</span>
          </div>
          <p className="mt-1 text-ink-soft">Оформлен {o.createdAt.toLocaleDateString('ru-RU', { timeZone: 'Asia/Irkutsk' })} · {o.deliveryType === 'courier' ? 'доставка' : 'самовывоз'} на {o.deliveryDate.split('-').reverse().join('.')}, {o.deliveryTime}</p>
          <ul className="mt-4 space-y-1">
            {items.filter((i) => i.orderId === o.id).map((i) => <li key={i.id} className="flex justify-between gap-4"><span>{i.title}{i.optionName ? `, ${i.optionName}` : ''} × {i.qty}</span><span>{rub(i.lineTotalKop)}</span></li>)}
          </ul>
          <p className="mt-4 flex items-center justify-between border-t border-sand pt-4"><a className="underline" href={`/order/${o.publicToken}`}>Подробнее</a><span className="text-xl">Итого {rub(o.totalKop)}</span></p>
        </li>
      ))}
    </ul>
  );
}
