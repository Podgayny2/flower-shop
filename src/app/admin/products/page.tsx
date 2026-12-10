import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { categories, products } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { can } from '@/lib/permissions';
import { toggleStock } from '../actions';
import { Flash, money, one, type SP } from '../ui';

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const staff = await requireStaff('products.stock', '/admin/products');
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 80), cat = Number.parseInt(one(sp.cat), 10) || 0;
  const conds: SQL[] = [];
  if (q) { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; conds.push(or(ilike(products.title, like), ilike(products.slug, like))!); }
  if (cat) conds.push(eq(products.categoryId, cat));
  const [rows, cats] = await Promise.all([
    db.select({ p: products, cat: categories.title, img: sql<string | null>`(select count(*)::int from product_images pi where pi.product_id = ${products.id})` })
      .from(products).leftJoin(categories, eq(products.categoryId, categories.id)).where(conds.length ? and(...conds) : undefined).orderBy(desc(products.createdAt)).limit(300),
    db.select().from(categories).orderBy(categories.sortOrder),
  ]);
  const edit = can(staff.role, 'products.edit');
  return (
    <>
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="Название" className="input !w-56" aria-label="Поиск" />
          <select name="cat" defaultValue={cat || ''} className="input !w-52" aria-label="Категория"><option value="">Все категории</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
          <button className="btn btn-quiet btn-sm">Найти</button>
        </form>
        {edit && <a href="/admin/products/new" className="btn btn-primary btn-sm">+ Добавить товар</a>}
      </div>
      <div className="mt-5 overflow-x-auto"><table className="tbl"><thead><tr><th>Товар</th><th>Категория</th><th>Цена</th><th>Фото</th><th>Отметки</th><th>В наличии</th></tr></thead><tbody>
        {rows.map(({ p, cat: c, img }) => (
          <tr key={p.id}>
            <td>{edit ? <a className="underline" href={`/admin/products/${p.id}`}>{p.title}</a> : p.title}</td><td>{c ?? '—'}</td>
            <td>{p.priceKop === null ? <span className="text-red-800">не указана</span> : money(p.priceKop)}</td><td>{String(img)}</td>
            <td className="space-x-1">{p.isHidden && <span className="badge">скрыт</span>}{p.isNew && <span className="badge">новинка</span>}{p.isPopular && <span className="badge">популярный</span>}</td>
            <td><form action={toggleStock}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="value" value={p.inStock ? '0' : '1'} />
              <button className="btn btn-quiet btn-sm" title="Переключить наличие">{p.inStock ? 'Да — снять' : 'Нет — вернуть'}</button></form></td>
          </tr>
        ))}
        {!rows.length && <tr><td colSpan={6} className="text-ink-soft">Товаров пока нет{edit ? ': добавьте первый.' : '.'}</td></tr>}
      </tbody></table></div>
      <p className="mt-4 text-sm text-ink-soft">Товар без цены не продаётся: покупатель увидит «Цена: требует уточнения», а заказать его нельзя, пока цена не указана.</p>
    </>
  );
}
