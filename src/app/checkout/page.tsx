import type { Metadata } from 'next';
import { asc, eq } from 'drizzle-orm';
import CheckoutForm from '@/components/CheckoutForm';
import { db } from '@/db';
import { stores } from '@/db/schema';
import { irkutskNow } from '@/lib/order';

export const metadata: Metadata = { title: 'Оформление заказа', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const list = await db.select({ id: stores.id, name: stores.name, address: stores.address, floor: stores.floor, hours: stores.hours }).from(stores).where(eq(stores.isActive, true)).orderBy(asc(stores.sortOrder), asc(stores.id));
  return <div className="wrap py-12 sm:py-16"><h1 className="text-5xl sm:text-6xl">Оформление заказа</h1><CheckoutForm stores={list} today={irkutskNow().date} /></div>;
}
