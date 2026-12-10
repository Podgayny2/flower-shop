import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { categories, productImages, productOptions, products } from '@/db/schema';
import { requireStaff } from '@/lib/admin';
import { can } from '@/lib/permissions';
import { Flash, type SP } from '../../ui';
import ProductForm from '../ProductForm';

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const staff = await requireStaff('products.edit', `/admin/products/${id}`);
  const pid = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  const [p] = pid ? await db.select().from(products).where(eq(products.id, pid)).limit(1) : [];
  if (!p) notFound();
  const [cats, options, images] = await Promise.all([
    db.select({ id: categories.id, title: categories.title }).from(categories).orderBy(categories.sortOrder),
    db.select().from(productOptions).where(eq(productOptions.productId, p.id)).orderBy(productOptions.sortOrder, productOptions.id),
    db.select().from(productImages).where(eq(productImages.productId, p.id)).orderBy(productImages.sortOrder, productImages.id),
  ]);
  return (
    <>
      <Flash sp={await searchParams} />
      <a href="/admin/products" className="text-ink-soft hover:underline">← Все товары</a>
      <h2 className="mb-2 mt-3 text-4xl">{p.title}</h2>
      <p className="mb-6 text-ink-soft">{p.isHidden ? 'Скрыт с сайта' : <a className="underline" href={`/catalog/${p.slug}`} target="_blank" rel="noopener">Открыть на сайте</a>}</p>
      <ProductForm p={p} cats={cats} options={options} images={images} canDelete={can(staff.role, 'products.delete')} />
    </>
  );
}
