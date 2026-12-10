import type { Metadata } from 'next';
import ProductCard from '@/components/ProductCard';
import { SORTS, getCategories, listProducts, parseSort } from '@/lib/catalog';

export const metadata: Metadata = { title: 'Каталог' };
export const dynamic = 'force-dynamic';

type SP = { q?: string; category?: string; sort?: string };
const href = (sp: SP) => { const u = new URLSearchParams(); Object.entries(sp).forEach(([k, v]) => v && u.set(k, v)); const s = u.toString(); return s ? `/catalog?${s}` : '/catalog'; };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sort = parseSort(sp.sort);
  const [cats, items] = await Promise.all([getCategories(), listProducts({ q: sp.q, category: sp.category, sort })]);
  return (
    <div className="wrap py-12 sm:py-16">
      <h1 className="text-5xl sm:text-6xl">Каталог</h1>
      <form action="/catalog" className="mt-8 flex flex-wrap gap-3" role="search">
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <input type="search" name="q" defaultValue={sp.q ?? ''} placeholder="Поиск по названию и составу" aria-label="Поиск" className="min-w-0 flex-1 rounded-full border border-sand bg-milk px-5 py-3" />
        <select name="sort" defaultValue={sort} aria-label="Сортировка" className="rounded-full border border-sand bg-milk px-4 py-3">
          {SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <button className="btn btn-primary">Найти</button>
      </form>
      <nav aria-label="Категории" className="mt-6 flex flex-wrap gap-2">
        {[{ slug: '', title: 'Все' }, ...cats].map((c) => (
          <a key={c.slug} href={href({ q: sp.q, sort: sp.sort, category: c.slug })} aria-current={(sp.category ?? '') === c.slug ? 'true' : undefined}
             className={`rounded-full border px-4 py-1.5 ${(sp.category ?? '') === c.slug ? 'border-sage bg-sage text-milk' : 'border-sand hover:bg-linen'}`}>{c.title}</a>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-16 max-w-prose text-ink-soft">{sp.q || sp.category ? 'Ничего не найдено. Попробуйте другой запрос или выберите «Все».' : 'Товары пока не добавлены. Их можно загрузить в админке.'}</p>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      )}
    </div>
  );
}
