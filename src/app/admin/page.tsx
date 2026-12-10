import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { orders } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { STATUS_LABELS } from '@/lib/order-constants';
import { Flash, fmtDate, money, statusLabel, type SP } from './ui';

export default async function AdminHome({ searchParams }: { searchParams: SP }) {
  await requireStaff();
  const sp = await searchParams;
  const [counts, fresh] = await Promise.all([
    db.select({ status: orders.status, n: sql<number>`count(*)::int` }).from(orders).groupBy(orders.status),
    db.select().from(orders).where(eq(orders.status, 'new')).orderBy(desc(orders.createdAt)).limit(10),
  ]);
  const n = new Map(counts.map((c) => [c.status, c.n]));
  return (
    <>
      <Flash sp={sp} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {Object.keys(STATUS_LABELS).map((s) => (
          <a key={s} href={`/admin/orders?status=${s}`} className="card block hover:bg-linen"><p className="text-3xl font-display">{n.get(s) ?? 0}</p><p className="text-sm text-ink-soft">{STATUS_LABELS[s]}</p></a>
        ))}
      </div>
      <h2 className="mt-10 text-3xl">Новые заказы</h2>
      {fresh.length === 0 ? <p className="mt-3 text-ink-soft">Новых заказов нет.</p> : (
        <div className="mt-4 overflow-x-auto"><table className="tbl"><thead><tr><th>Заказ</th><th>Оформлен</th><th>Клиент</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>
          {fresh.map((o) => <tr key={o.id}><td><a className="underline" href={`/admin/orders/${o.id}`}>№ {o.number}</a></td><td>{fmtDate(o.createdAt)}</td><td>{o.customerName}<br /><span className="text-ink-soft">{o.phone}</span></td><td>{money(o.totalKop)}</td><td>{statusLabel(o.status)}</td></tr>)}
        </tbody></table></div>
      )}
    </>
  );
}
