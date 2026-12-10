import { desc, ilike, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { ROLE_LABELS } from '@/lib/permissions';
import { Flash, fmtDate, one, type SP } from '../ui';

export default async function UsersPage({ searchParams }: { searchParams: SP }) {
  await requireStaff('users.view', '/admin/users');
  const sp = await searchParams, q = one(sp.q).trim().slice(0, 80);
  const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const rows = await db.select({
    u: users,
    orders: sql<number>`(select count(*)::int from orders o where o.user_id = ${users.id})`,
    balance: sql<number>`(select coalesce(sum(amount), 0)::int from bonus_transactions b where b.user_id = ${users.id})`,
  }).from(users).where(like ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.phone, like)) : undefined).orderBy(desc(users.createdAt)).limit(100);
  return (
    <>
      <Flash sp={sp} />
      <form method="get" className="flex gap-2"><input name="q" defaultValue={q} placeholder="Имя, почта или телефон" className="input !w-72" aria-label="Поиск" /><button className="btn btn-quiet btn-sm">Найти</button></form>
      <div className="mt-5 overflow-x-auto"><table className="tbl"><thead><tr><th>Клиент</th><th>Контакты</th><th>Роль</th><th>Заказов</th><th>Бонусы</th><th>Регистрация</th></tr></thead><tbody>
        {rows.map(({ u, orders, balance }) => (
          <tr key={u.id}><td><a className="underline" href={`/admin/users/${u.id}`}>{u.name}</a></td><td>{u.email}<br />{u.phone}</td><td>{ROLE_LABELS[u.role] ?? u.role}</td><td>{String(orders)}</td><td>{String(balance)}</td><td>{fmtDate(u.createdAt)}</td></tr>
        ))}
        {!rows.length && <tr><td colSpan={6} className="text-ink-soft">Никого не найдено.</td></tr>}
      </tbody></table></div>
    </>
  );
}
