import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { stores } from '@/db/schema';
import { phoneHref } from './admin-utils';

// Активные магазины из базы (редактируются в админке). Телефоны хранятся как подписи, ссылка tel: строится из цифр.
export async function getStores() {
  const rows = await db.select().from(stores).where(eq(stores.isActive, true)).orderBy(stores.sortOrder, stores.id);
  return rows.map((s) => ({ ...s, phoneLinks: s.phones.map((label) => ({ label, href: phoneHref(label) ? `tel:${phoneHref(label)}` : null })) }));
}
