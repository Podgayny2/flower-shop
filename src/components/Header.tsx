import CartLink from './CartLink';
import AccountLink from './AccountLink';
import { SITE } from '@/lib/site';
import { getStores } from '@/lib/stores';

const NAV = [
  ['Каталог', '/catalog'], ['Наши работы', '/works'], ['Популярное', '/#popular'], ['Доставка', '/#delivery'], ['Магазины', '/#stores'], ['Контакты', '/#contacts'],
] as const;

export default async function Header() {
  const phone = (await getStores())[0]?.phoneLinks.find((p) => p.href);
  return (
    <header className="sticky top-0 z-30 border-b border-sand/70 bg-milk/95 backdrop-blur">
      <div className="wrap flex h-16 items-center justify-between gap-2 sm:gap-6">
        <a href="/" className="whitespace-nowrap font-display text-2xl font-semibold tracking-tight">{SITE.name}</a>
        <nav aria-label="Основное меню" className="hidden items-center gap-5 xl:gap-8 lg:flex">
          {NAV.map(([t, h]) => <a key={h} href={h} className="whitespace-nowrap text-[0.95rem] text-ink-soft transition-colors hover:text-ink xl:text-base">{t}</a>)}
        </nav>
        <div className="ml-auto flex items-center gap-3 sm:gap-4">
          {phone && <a href={phone.href!} className="hidden whitespace-nowrap font-medium xl:block">{phone.label}</a>}
          <AccountLink />
          <CartLink />
        </div>
        {/* Мобильное меню без JavaScript */}
        <details className="group relative lg:hidden">
          <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-sand" aria-label="Открыть меню">
            <span className="block h-px w-5 bg-ink shadow-[0_-6px_0_#3A322C,0_6px_0_#3A322C]" />
          </summary>
          <nav aria-label="Мобильное меню" className="absolute right-0 top-14 w-64 rounded-2xl border border-sand bg-milk p-4 shadow-lg">
            {NAV.map(([t, h]) => <a key={h} href={h} className="block rounded-lg px-3 py-2.5 hover:bg-linen">{t}</a>)}
            <a href="/account" className="block rounded-lg px-3 py-2.5 hover:bg-linen">Личный кабинет</a>
            {phone && <a href={phone.href!} className="mt-2 block border-t border-sand px-3 pt-3 font-medium">{phone.label}</a>}
          </nav>
        </details>
      </div>
    </header>
  );
}
