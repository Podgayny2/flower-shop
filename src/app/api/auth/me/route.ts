import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { favorites, userAddresses } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  const u = await getCurrentUser();
  const headers = { 'Cache-Control': 'no-store' };
  if (!u) return NextResponse.json({ user: null, favorites: [], addresses: [] }, { headers });
  const [fav, addr] = await Promise.all([
    db.select({ id: favorites.productId }).from(favorites).where(eq(favorites.userId, u.id)),
    db.select({ id: userAddresses.id, label: userAddresses.label, address: userAddresses.address }).from(userAddresses).where(eq(userAddresses.userId, u.id)).orderBy(desc(userAddresses.id)),
  ]);
  return NextResponse.json({ user: { name: u.name, email: u.email, phone: u.phone }, favorites: fav.map((f) => f.id), addresses: addr }, { headers });
}
