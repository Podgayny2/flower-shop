import type { Metadata } from 'next';
import { requireStaff } from '@/lib/admin';
import { ROLE_LABELS, can, type Perm } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';

export const metadata: Metadata = { title: 'Админ-панель', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const TABS: [string, string, Perm][] = [
  ['Заказы', '/admin/orders', 'orders.view'], ['Товары', '/admin/products', 'products.stock'], ['Категории', '/admin/categories', 'products.edit'],
  ['Магазины', '/admin/stores', 'stores.manage'], ['Клиенты', '/admin/users', 'users.view'], ['Настройки', '/admin/settings', 'settings.content'],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-4xl sm:text-5xl"><a href="/admin">Админ-панель</a></h1><p className="mt-2 text-ink-soft">{u.name} · {ROLE_LABELS[u.role]}</p></div>
        <LogoutButton />
      </div>
      <nav aria-label="Разделы админ-панели" className="mt-6 flex flex-wrap gap-2 border-b border-sand pb-4">
        {TABS.filter(([, , p]) => can(u.role, p)).map(([t, h]) => <a key={h} href={h} className="btn btn-quiet btn-sm">{t}</a>)}
      </nav>
      <div className="mt-8">{children}</div>
    </div>
  );
}
