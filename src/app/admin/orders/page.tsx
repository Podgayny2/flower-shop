import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { orders } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { STATUS_LABELS } from '@/lib/order-constants';
import { Flash, fmtDate, fmtDay, money, one, statusLabel, type SP } from '../ui';

const PAGE = 40;
export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  await requireStaff('orders.view', '/admin/orders');
  const sp = await searchParams;
  const status = one(sp.status), q = one(sp.q).trim().slice(0, 60), date = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.date)) ? one(sp.date) : '', page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const conds: SQL[] = [];
  if (status in STATUS_LABELS) conds.push(eq(orders.status, status));
  if (date) conds.push(eq(orders.deliveryDate, date));
  if (q) { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; conds.push(or(ilike(orders.number, like), ilike(orders.customerName, like), ilike(orders.phone, like), ilike(orders.recipientName, like))!); }
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [tot]] = await Promise.all([
    db.select().from(orders).where(where).orderBy(desc(orders.createdAt)).limit(PAGE).offset((page - 1) * PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(orders).where(where),
  ]);
  const qs = (p: number) => { const u = new URLSearchParams(); if (status) u.set('status', status); if (q) u.set('q', q); if (date) u.set('date', date); u.set('page', String(p)); return `?${u}`; };
  return (
    <>
      <Flash sp={sp} />
      <form className="card grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]" method="get">
        <input name="q" defaultValue={q} placeholder="Номер, имя, телефон" className="input" aria-label="Поиск" />
        <select name="status" defaultValue={status} className="input" aria-label="Статус"><option value="">Все статусы</option>{Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input type="date" name="date" defaultValue={date} className="input" aria-label="Дата доставки" />
        <button className="btn btn-primary btn-sm">Найти</button>
      </form>
      <p className="mt-4 text-sm text-ink-soft">Найдено заказов: {tot.n}</p>
      <div className="mt-3 overflow-x-auto"><table className="tbl"><thead><tr><th>Заказ</th><th>Оформлен</th><th>Клиент</th><th>Получение</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>
        {rows.map((o) => (
          <tr key={o.id}>
            <td><a className="underline" href={`/admin/orders/${o.id}`}>№ {o.number}</a></td><td>{fmtDate(o.createdAt)}</td>
            <td>{o.customerName}<br /><span className="text-ink-soft">{o.phone}</span></td>
            <td>{o.deliveryType === 'courier' ? 'Курьер' : 'Самовывоз'}, {fmtDay(o.deliveryDate)}<br /><span className="text-ink-soft">{o.deliveryTime}</span></td>
            <td>{money(o.totalKop)}</td><td>{statusLabel(o.status)}</td>
          </tr>
        ))}
        {!rows.length && <tr><td colSpan={6} className="text-ink-soft">Заказов не найдено.</td></tr>}
      </tbody></table></div>
      <div className="mt-6 flex gap-3">
        {page > 1 && <a className="btn btn-quiet btn-sm" href={qs(page - 1)}>← Назад</a>}
        {page * PAGE < tot.n && <a className="btn btn-quiet btn-sm" href={qs(page + 1)}>Дальше →</a>}
      </div>
    </>
  );
}
