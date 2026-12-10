import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { categories, products } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { can } from '@/lib/permissions';
import { deleteCategory, saveCategory } from '../actions';
import { Check, Flash, type SP } from '../ui';

export default async function CategoriesPage({ searchParams }: { searchParams: SP }) {
  const staff = await requireStaff('products.edit', '/admin/categories');
  const rows = await db.select({ c: categories, n: sql<number>`count(${products.id})::int` }).from(categories).leftJoin(products, eq(products.categoryId, categories.id)).groupBy(categories.id).orderBy(categories.sortOrder, categories.id);
  const del = can(staff.role, 'products.delete');
  return (
    <>
      <Flash sp={await searchParams} />
      <p className="mb-6 max-w-prose text-ink-soft">Новая категория сразу появляется в каталоге на сайте. Если выключить «Показывать на сайте», категория исчезнет из фильтров, а товары останутся.</p>
      <ul className="space-y-3">
        {rows.map(({ c, n }) => (
          <li key={c.id} className="card">
            <form action={saveCategory} className="grid items-end gap-3 sm:grid-cols-[1fr_7rem_auto_auto]">
              <input type="hidden" name="id" value={c.id} />
              <label><span className="label">Название ({n} тов.)</span><input name="title" defaultValue={c.title} required maxLength={80} className="input" /></label>
              <label><span className="label">Порядок</span><input name="sortOrder" type="number" min={0} defaultValue={c.sortOrder} className="input" /></label>
              <Check name="isActive" label="Показывать на сайте" on={c.isActive} />
              <button className="btn btn-quiet btn-sm">Сохранить</button>
            </form>
            {del && <form action={deleteCategory} className="mt-2"><input type="hidden" name="id" value={c.id} /><button className="text-sm text-red-800 underline">Удалить категорию</button> <span className="text-sm text-ink-soft">(товары останутся без категории)</span></form>}
          </li>
        ))}
      </ul>
      <form action={saveCategory} className="card mt-8 grid items-end gap-3 sm:grid-cols-[1fr_7rem_auto_auto]">
        <label><span className="label">Новая категория</span><input name="title" required maxLength={80} className="input" placeholder="Например: Свадебные букеты" /></label>
        <label><span className="label">Порядок</span><input name="sortOrder" type="number" min={0} defaultValue={rows.length} className="input" /></label>
        <Check name="isActive" label="Показывать на сайте" on /><button className="btn btn-primary btn-sm">Добавить</button>
      </form>
    </>
  );
}
