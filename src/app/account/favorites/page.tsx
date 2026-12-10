import ProductCard from '@/components/ProductCard';
import { requireUser } from '@/lib/auth';
import { listFavorites } from '@/lib/catalog';

export default async function FavoritesPage() {
  const u = await requireUser('/account/favorites');
  const list = await listFavorites(u.id);
  if (!list.length) return <div><p className="text-ink-soft">В избранном пока ничего нет. Нажмите «В избранное» на странице букета.</p><a href="/catalog" className="btn btn-primary mt-6">Перейти в каталог</a></div>;
  return <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => <ProductCard key={p.slug} p={p} />)}</div>;
}
