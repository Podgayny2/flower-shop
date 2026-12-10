import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { categories, favorites, productImages, productOptions, products } from '@/db/schema';

export type Sort = 'popular' | 'new' | 'price_asc' | 'price_desc';
export const SORTS: [Sort, string][] = [['popular', 'По популярности'], ['new', 'Сначала новинки'], ['price_asc', 'Сначала дешевле'], ['price_desc', 'Сначала дороже']];
export const parseSort = (v?: string): Sort => (SORTS.some(([k]) => k === v) ? (v as Sort) : 'popular');

export type CardItem = { slug: string | null; title: string; priceKop: number | null; inStock: boolean; isNew: boolean; isPopular: boolean; image: string | null };

export async function getCategories() {
  return db.select().from(categories).where(eq(categories.isActive, true)).orderBy(categories.sortOrder);
}

export async function listProducts(o: { q?: string; category?: string; sort: Sort }): Promise<CardItem[]> {
  const conds = [eq(products.isHidden, false)];
  const q = o.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; // спецсимволы LIKE экранируются, значения передаются параметрами
    conds.push(or(ilike(products.title, like), ilike(products.description, like), ilike(products.composition, like))!);
  }
  if (o.category) conds.push(eq(categories.slug, o.category));
  const order =
    o.sort === 'price_asc' ? [sql`${products.priceKop} asc nulls last`] :
    o.sort === 'price_desc' ? [sql`${products.priceKop} desc nulls last`] :
    o.sort === 'new' ? [desc(products.createdAt)] : [desc(products.popularity), desc(products.createdAt)];
  return db.select({
    slug: products.slug, title: products.title, priceKop: products.priceKop, inStock: products.inStock,
    isNew: products.isNew, isPopular: products.isPopular,
    image: sql<string | null>`(select path from product_images pi where pi.product_id = ${products.id} order by pi.sort_order, pi.id limit 1)`,
  }).from(products).leftJoin(categories, eq(products.categoryId, categories.id)).where(and(...conds)).orderBy(...order).limit(60);
}

export async function getProduct(slug: string) {
  const [p] = await db.select({ p: products, categoryTitle: categories.title }).from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id)).where(and(eq(products.slug, slug), eq(products.isHidden, false))).limit(1);
  if (!p) return null;
  const [images, options] = await Promise.all([
    db.select().from(productImages).where(eq(productImages.productId, p.p.id)).orderBy(productImages.sortOrder, productImages.id),
    db.select().from(productOptions).where(eq(productOptions.productId, p.p.id)).orderBy(productOptions.sortOrder, productOptions.id),
  ]);
  return { ...p.p, categoryTitle: p.categoryTitle, images, options };
}

export async function listFavorites(userId: number): Promise<CardItem[]> {
  return db.select({
    slug: products.slug, title: products.title, priceKop: products.priceKop, inStock: products.inStock,
    isNew: products.isNew, isPopular: products.isPopular,
    image: sql<string | null>`(select path from product_images pi where pi.product_id = ${products.id} order by pi.sort_order, pi.id limit 1)`,
  }).from(favorites).innerJoin(products, eq(favorites.productId, products.id))
    .where(and(eq(favorites.userId, userId), eq(products.isHidden, false))).orderBy(desc(favorites.createdAt));
}

// Для главной страницы: товары с отметкой «Популярный» или «Новинка» (отмечаются в админке).
export async function listFlagged(kind: 'popular' | 'new', limit = 4): Promise<CardItem[]> {
  return db.select({
    slug: products.slug, title: products.title, priceKop: products.priceKop, inStock: products.inStock,
    isNew: products.isNew, isPopular: products.isPopular,
    image: sql<string | null>`(select path from product_images pi where pi.product_id = ${products.id} order by pi.sort_order, pi.id limit 1)`,
  }).from(products).where(and(eq(products.isHidden, false), kind === 'new' ? eq(products.isNew, true) : eq(products.isPopular, true)))
    .orderBy(kind === 'new' ? desc(products.createdAt) : desc(products.popularity), desc(products.createdAt)).limit(limit);
}

// «Наши работы»: все фотографии видимых товаров. Каждая фотография привязана к своему товару и категории.
export type Work = { path: string; title: string; slug: string; categorySlug: string | null; categoryTitle: string | null };
export async function listWorks(limit = 200): Promise<Work[]> {
  return db.select({ path: productImages.path, title: products.title, slug: products.slug, categorySlug: categories.slug, categoryTitle: categories.title })
    .from(productImages).innerJoin(products, eq(productImages.productId, products.id)).leftJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.isHidden, false)).orderBy(desc(products.popularity), products.id, productImages.sortOrder, productImages.id).limit(limit);
}

// Фото первого экрана, если ни один товар ещё не отмечен «Популярный»: товар с фотографией и самым высоким порядковым весом.
export async function getHeroPhoto(): Promise<{ image: string; title: string } | null> {
  const [r] = await db.select({ image: productImages.path, title: products.title }).from(productImages)
    .innerJoin(products, eq(productImages.productId, products.id)).where(eq(products.isHidden, false))
    .orderBy(desc(products.popularity), products.id, productImages.sortOrder, productImages.id).limit(1);
  return r ?? null;
}
