import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AddToCart from '@/components/AddToCart';
import FavoriteButton from '@/components/FavoriteButton';
import { PhotoSlot } from '@/components/ProductCard';
import { getProduct } from '@/lib/catalog';
import { rub } from '@/lib/site';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  return { title: p?.title ?? 'Товар не найден' };
}

export default async function ProductPage({ params }: P) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const facts: [string, string | null][] = [['Состав', p.composition], ['Размер', p.size]];
  return (
    <div className="wrap py-10 sm:py-16">
      <a href="/catalog" className="text-ink-soft hover:text-ink">Назад в каталог</a>
      <div className="mt-6 grid gap-10 md:grid-cols-2 lg:gap-16">
        <div className="space-y-3">
          {p.images.length === 0
            ? <div className="overflow-hidden rounded-t-[999px] rounded-b-2xl border border-sand"><PhotoSlot className="aspect-[4/5]" /></div>
            : p.images.map((im, i) => <img key={im.id} src={`/uploads/${im.path}`} alt={i === 0 ? p.title : ''} className="w-full rounded-2xl border border-sand object-cover" />)}
        </div>
        <div>
          {p.categoryTitle && <p className="text-ink-soft">{p.categoryTitle}</p>}
          <h1 className="mt-1 text-5xl">{p.title}</h1>
          <p className="mt-4 text-3xl">{p.priceKop === null ? 'Цена: требует уточнения' : rub(p.priceKop)}</p>
          {p.description && <p className="mt-5 max-w-prose">{p.description}</p>}
          <dl className="mt-6 space-y-2">
            {facts.map(([k, v]) => v && <div key={k} className="flex gap-3"><dt className="w-20 shrink-0 text-ink-soft">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <div className="mt-8"><AddToCart productId={p.id} basePriceKop={p.priceKop} options={p.options} inStock={p.inStock} /></div>
          <div className="mt-4"><FavoriteButton id={p.id} /></div>
        </div>
      </div>
    </div>
  );
}
