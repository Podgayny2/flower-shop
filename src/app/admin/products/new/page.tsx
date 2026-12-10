import { db } from '@/db';
import { categories } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { Flash, type SP } from '../../ui';
import ProductForm from '../ProductForm';

export default async function NewProduct({ searchParams }: { searchParams: SP }) {
  await requireStaff('products.edit', '/admin/products/new');
  const cats = await db.select({ id: categories.id, title: categories.title }).from(categories).orderBy(categories.sortOrder);
  return (<><Flash sp={await searchParams} /><a href="/admin/products" className="text-ink-soft hover:underline">← Все товары</a><h2 className="mb-6 mt-3 text-4xl">Новый товар</h2><ProductForm cats={cats} /></>);
}
