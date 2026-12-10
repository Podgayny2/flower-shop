import { rub } from '@/lib/site';
import type { CardItem } from '@/lib/catalog';
import { thumbOf } from '@/lib/images-shared';

// Место под реальное фото. Случайные и сгенерированные изображения не используются.
export function PhotoSlot({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center bg-linen text-center text-sm text-ink-soft ${className}`} role="img" aria-label="Фотография будет добавлена">
      <span className="max-w-[14ch]">Здесь будет фото</span>
    </div>
  );
}

export default function ProductCard({ p }: { p: CardItem }) {
  const body = (
    <>
      <div className="relative overflow-hidden rounded-t-[999px] rounded-b-xl border border-sand">
        {p.image
          ? <img src={`/uploads/${thumbOf(p.image)}`} alt={p.title} loading="lazy" className="aspect-[4/5] w-full object-cover" />
          : <PhotoSlot className="aspect-[4/5] transition-colors group-hover:bg-blush/60" />}
        {(p.isNew || !p.inStock) && (
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-milk px-3 py-1 text-sm">{p.inStock ? 'Новинка' : 'Нет в наличии'}</span>
        )}
      </div>
      <h3 className="mt-4 text-2xl">{p.title}</h3>
      <p className="mt-1 text-ink-soft">{p.priceKop === null ? 'Цена: требует уточнения' : rub(p.priceKop)}</p>
    </>
  );
  return <article className="group">{p.slug ? <a href={`/catalog/${p.slug}`} className="block">{body}</a> : body}</article>;
}
