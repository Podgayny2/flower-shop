import type { Metadata } from 'next';
import LogoutButton from '@/components/LogoutButton';
import { requireUser } from '@/lib/auth';
import { isStaff } from '@/lib/permissions';

export const metadata: Metadata = { title: 'Личный кабинет', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const TABS = [['Профиль', '/account'], ['Заказы', '/account/orders'], ['Избранное', '/account/favorites'], ['Бонусы', '/account/bonuses']] as const;

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <div className="wrap py-12 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-5xl sm:text-6xl">Личный кабинет</h1><p className="mt-2 text-ink-soft">{u.name}</p></div>
        <div className="flex items-center gap-3">{isStaff(u.role) && <a href="/admin" className="btn btn-quiet btn-sm">Админ-панель</a>}<LogoutButton /></div>
      </div>
      <nav aria-label="Разделы кабинета" className="mt-8 flex flex-wrap gap-2 border-b border-sand pb-4">
        {TABS.map(([t, h]) => <a key={h} href={h} className="btn btn-quiet !px-5 !py-2">{t}</a>)}
      </nav>
      <div className="mt-10">{children}</div>
    </div>
  );
}
