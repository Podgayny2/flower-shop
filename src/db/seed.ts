import 'dotenv/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { categories, products, productOptions, settings, stores } from './schema';
import { STORES } from '../lib/site';

// Запуск: npm run db:seed        — только направления каталога.
//         SEED_DEMO=1 npm run db:seed — ещё и ДЕМО-товары (для проверки интерфейса, не для публикации).
const CATS: [string, string][] = [
  ['gotovye-bukety', 'Готовые букеты'], ['monobukety', 'Монобукеты'], ['avtorskie-kompozitsii', 'Авторские композиции'],
  ['rozy-i-tsvety-poshtuchno', 'Розы и цветы поштучно'], ['podarochnye-nabory', 'Подарочные наборы'], ['otkrytki-i-dop-tovary', 'Открытки и дополнительные товары'],
];
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
async function main() {
  for (const [i, [slug, title]] of CATS.entries()) await db.insert(categories).values({ slug, title, sortOrder: i }).onConflictDoNothing();
  if ((await db.select().from(stores).limit(1)).length === 0) {
    for (const [i, st] of STORES.entries()) await db.insert(stores).values({ name: st.name, address: st.address, floor: st.floor, phones: st.phones.map((p) => p.label), hours: st.hours, sortOrder: i });
  }
  // Стартовые правила бонусов (меняются в админке на Этапе 7). Существующие значения не перезаписываются.
  await db.insert(settings).values([{ key: 'bonus_accrual_percent', value: '5' }, { key: 'bonus_max_pay_percent', value: '30' }]).onConflictDoNothing();
  if (process.env.SEED_DEMO) {
    const cats = await db.select().from(categories);
    for (let n = 1; n <= 6; n++) {
      const [p] = await db.insert(products).values({
        slug: `demo-${n}`, title: `Демо-букет ${n}`, description: 'Демонстрационный товар. Удалите его в админке перед запуском.',
        composition: n % 2 ? 'Требует уточнения' : null, size: 'Требует уточнения', priceKop: n === 5 ? null : (2500 + n * 700) * 100,
        categoryId: cats[n % cats.length].id, inStock: n !== 4, isNew: n > 4, isPopular: n < 3, popularity: 10 - n,
      }).onConflictDoNothing().returning();
      if (p && n === 1) await db.insert(productOptions).values([{ productId: p.id, name: 'Без упаковки', priceDeltaKop: 0 }, { productId: p.id, name: 'Подарочная упаковка', priceDeltaKop: 30000, sortOrder: 1 }]);
    }
  }
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
