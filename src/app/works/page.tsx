import type { Metadata } from 'next';
import WorksGallery from '@/components/WorksGallery';
import { listWorks } from '@/lib/catalog';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Наши работы', description: 'Фотографии букетов и композиций, которые мы собрали для наших клиентов.' };

export default async function WorksPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const all = await listWorks();
  const sp = await searchParams;
  // Фильтр показывает только те категории, в которых есть фотографии.
  const cats = [...new Map(all.filter((w) => w.categorySlug).map((w) => [w.categorySlug!, w.categoryTitle!])).entries()];
  const current = cats.some(([s]) => s === sp.category) ? sp.category : undefined;
  const works = current ? all.filter((w) => w.categorySlug === current) : all;
  const chip = (active: boolean) => `rounded-full border px-4 py-1.5 text-sm transition-colors ${active ? 'border-sage bg-sage text-milk' : 'border-sand hover:bg-linen'}`;
  return (
    <div className="wrap py-10 sm:py-16">
      <h1 className="text-5xl sm:text-6xl">Наши работы</h1>
      <p className="mt-4 max-w-prose text-ink-soft">Настоящие букеты и композиции, собранные в нашем салоне. Нажмите на фотографию, чтобы рассмотреть её крупнее.</p>
      {cats.length > 1 && (
        <nav aria-label="Категории" className="mt-8 flex flex-wrap gap-2">
          <a href="/works" className={chip(!current)}>Все работы</a>
          {cats.map(([slug, title]) => <a key={slug} href={`/works?category=${slug}`} className={chip(slug === current)}>{title}</a>)}
        </nav>
      )}
      <div className="mt-10">
        {works.length === 0 ? <p className="text-ink-soft">Фотографии работ скоро появятся.</p> : <WorksGallery works={works} />}
      </div>
    </div>
  );
}
