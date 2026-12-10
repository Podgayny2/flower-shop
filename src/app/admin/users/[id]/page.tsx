import { notFound } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { bonusTransactions, orders, users } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { getBalance } from '@/lib/bonus';
import { ROLE_LABELS, STAFF_ROLES, can } from '@/lib/permissions';
import { adjustUserBonus, setUserRole } from '../../actions';
import { Field, Flash, fmtDate, money, statusLabel, type SP } from '../../ui';

const KINDS: Record<string, string> = { accrual: 'Начисление за заказ', redeem: 'Оплата бонусами', refund: 'Возврат при отмене', manual: 'Ручная корректировка', expire: 'Сгорание' };

export default async function UserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const staff = await requireStaff('users.view', `/admin/users/${id}`);
  const uid = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  const [u] = uid ? await db.select().from(users).where(eq(users.id, uid)).limit(1) : [];
  if (!u) notFound();
  const [balance, history, userOrders] = await Promise.all([
    getBalance(db, u.id),
    db.select().from(bonusTransactions).where(eq(bonusTransactions.userId, u.id)).orderBy(desc(bonusTransactions.createdAt), desc(bonusTransactions.id)).limit(50),
    db.select().from(orders).where(eq(orders.userId, u.id)).orderBy(desc(orders.createdAt)).limit(50),
  ]);
  return (
    <>
      <Flash sp={await searchParams} />
      <a href="/admin/users" className="text-ink-soft hover:underline">← Все клиенты</a>
      <h2 className="mt-3 text-4xl">{u.name} <span className="badge align-middle">{ROLE_LABELS[u.role] ?? u.role}</span></h2>
      <p className="mt-1 text-ink-soft">{[u.email, u.phone].filter(Boolean).join(' · ')} · с {fmtDate(u.createdAt)}</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card"><h3 className="text-2xl">Бонусы: {balance}</h3>
          {can(staff.role, 'bonuses.adjust') && (
            <form action={adjustUserBonus} className="mt-4 grid gap-3 sm:grid-cols-[8rem_8rem_1fr]">
              <input type="hidden" name="userId" value={u.id} />
              <select name="sign" className="input" aria-label="Действие"><option value="+">Начислить</option><option value="-">Списать</option></select>
              <input name="amount" type="number" min={1} max={1000000} required className="input" placeholder="Сколько" aria-label="Количество бонусов" />
              <input name="comment" required maxLength={300} className="input" placeholder="Причина (видна клиенту)" aria-label="Причина" />
              <div className="sm:col-span-3"><button className="btn btn-primary btn-sm">Применить</button></div>
            </form>
          )}
          <ul className="mt-5 divide-y divide-sand/60 text-sm">
            {history.map((h) => <li key={h.id} className="flex justify-between gap-4 py-2"><span>{KINDS[h.kind] ?? h.kind}{h.comment ? ` — ${h.comment}` : ''}<br /><span className="text-ink-soft">{fmtDate(h.createdAt)}</span></span><span className={h.amount > 0 ? 'text-sage-dark' : ''}>{h.amount > 0 ? '+' : ''}{h.amount}</span></li>)}
            {!history.length && <li className="py-2 text-ink-soft">Операций нет.</li>}
          </ul>
        </section>
        <section className="card"><h3 className="text-2xl">Заказы</h3>
          <ul className="mt-4 divide-y divide-sand/60 text-sm">
            {userOrders.map((o) => <li key={o.id} className="flex justify-between gap-4 py-2"><span><a className="underline" href={`/admin/orders/${o.id}`}>№ {o.number}</a> · {statusLabel(o.status)}<br /><span className="text-ink-soft">{fmtDate(o.createdAt)}</span></span><span>{money(o.totalKop)}</span></li>)}
            {!userOrders.length && <li className="py-2 text-ink-soft">Заказов нет.</li>}
          </ul>
        </section>
      </div>

      {can(staff.role, 'staff.manage') && (
        <section className="card mt-6"><h3 className="text-2xl">Роль</h3>
          {u.id === staff.id ? <p className="mt-3 text-ink-soft">Свою роль изменить нельзя. Это может сделать другой владелец.</p> : (
            <form action={setUserRole} className="mt-4 flex flex-wrap items-end gap-3">
              <input type="hidden" name="userId" value={u.id} />
              <Field label="Роль"><select name="role" defaultValue={u.role} className="input"><option value="customer">{ROLE_LABELS.customer} (без доступа в админку)</option>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></Field>
              <button className="btn btn-quiet btn-sm">Назначить</button>
            </form>
          )}
          <p className="mt-3 text-sm text-ink-soft">Менеджер: заказы и наличие товаров. Администратор: плюс товары, магазины, клиенты, бонусы, контент и доставка. Владелец: всё, включая правила бонусов и роли.</p>
        </section>
      )}
    </>
  );
}
