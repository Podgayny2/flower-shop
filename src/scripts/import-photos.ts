// Импорт реальных фотографий работ магазина в каталог.
// Использование: npm run photos:import            (берёт import/manifest.json и import/photos/)
//                npm run photos:import -- <папка>  (папка с manifest.json и фотографиями)
// Что делает: оптимизирует каждое фото (WebP + миниатюра, без метаданных), создаёт товар в нужной категории и привязывает к нему фото.
// Цена, состав, размер и описание НЕ придумываются: цена остаётся пустой, состав и размер получают пометку «Требует уточнения».
// Безопасно запускать повторно: товары, которые уже есть (по slug), пропускаются.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { categories, productImages, products } from '../db/schema';
import { TBD } from '../lib/site';
import { deleteImageFiles, saveProductImageBuffer } from '../lib/images';

type Item = { slug: string; title: string; category: string; popularity?: number; images: string[] };

async function main() {
  const dir = path.resolve(process.argv[2] ?? 'import');
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8')) as { products: Item[] };
  const cats = new Map((await db.select().from(categories)).map((c) => [c.slug, c.id]));
  let created = 0, skipped = 0;
  for (const it of manifest.products) {
    const categoryId = cats.get(it.category);
    if (!categoryId) throw new Error(`Категория «${it.category}» не найдена. Сначала выполните: npm run db:seed`);
    if ((await db.select({ id: products.id }).from(products).where(eq(products.slug, it.slug)).limit(1)).length) { skipped++; console.log(`пропущено (уже есть): ${it.title}`); continue; }
    const saved: string[] = [];
    try {
      for (const f of it.images) saved.push(await saveProductImageBuffer(await readFile(path.join(dir, 'photos', f)), f));
      await db.transaction(async (tx) => {
        const [p] = await tx.insert(products).values({ slug: it.slug, title: it.title, composition: TBD, size: TBD, priceKop: null, categoryId, popularity: it.popularity ?? 0 }).returning({ id: products.id });
        await tx.insert(productImages).values(saved.map((pth, i) => ({ productId: p.id, path: pth, sortOrder: i })));
      });
      created++; console.log(`добавлено: ${it.title} (фото: ${saved.length})`);
    } catch (e) {
      for (const s of saved) await deleteImageFiles(s); // не оставляем «осиротевших» файлов
      throw e;
    }
  }
  console.log(`Готово. Добавлено товаров: ${created}, пропущено: ${skipped}.`);
}
main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
